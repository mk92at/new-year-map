"""Builds data/map.json and data/cities.json for the turn of the year in YEAR.

Sources: timezone-boundary-builder (ODbL, OpenStreetMap contributors) for the zones, Natural Earth (public domain) for land
and borders, IANA tzdata for the instants, GeoNames cities5000 (CC BY 4.0) for cities, World Bank SP.POP.TOTL (CC BY 4.0).
Coordinates: x = longitude, y = -latitude, cut at 169 degrees west so that Chukotka and Tonga sit on the right edge.
On land the midnight line follows the time zones, near the coast the nearest land, on the high seas 15 degrees per hour.
At sea it is then drawn as one calm curve, land always stays on its own side.
Run: uv run --with numpy --with scipy --with scikit-image --with pillow --with shapely --with babel --with "tzdata==2026.6" python tools/build_data.py
Needs node (npx mapshaper). Raw files are downloaded to tools/raw once."""
import csv, io, json, re, shutil, subprocess, urllib.request, zipfile
from collections import defaultdict
from datetime import datetime, timezone
from importlib.resources import files
from pathlib import Path
from zoneinfo import ZoneInfo
import numpy as np, tzdata
from babel import Locale
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from skimage.measure import find_contours
YEAR = 2027; RELEASE = "2026f"; CUT = -169.0
HERE = Path(__file__).resolve().parent; RAW = HERE / "raw"; RAW.mkdir(exist_ok=True); OUT = HERE.parent / "data"
def load(name, url):
    p = RAW / name
    if not p.exists(): print("download", name, flush=True); urllib.request.urlretrieve(url, p)
    return p
NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
load("land.json", NE + "ne_10m_land.geojson"); load("grenzen.json", NE + "ne_50m_admin_0_boundary_lines_land.geojson")
load("cities5000.zip", "https://download.geonames.org/export/dump/cities5000.zip")
load("weltbank.json", "https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?format=json&per_page=20000&mrnev=1")
if not (RAW / "zonen_roh.json").exists():
    z = load("timezones-now.zip", f"https://github.com/evansiroky/timezone-boundary-builder/releases/download/{RELEASE}/timezones-now.geojson.zip")
    with zipfile.ZipFile(z) as a, a.open(next(n for n in a.namelist() if n.endswith("json"))) as q, open(RAW / "zonen_roh.json", "wb") as d: shutil.copyfileobj(q, d)
assert tzdata.IANA_VERSION == RELEASE, tzdata.IANA_VERSION
NY = datetime(YEAR, 1, 1, tzinfo=timezone.utc)
def offset(tz): return 8.0 if tz == "Asia/Urumqi" else (NY - datetime(YEAR, 1, 1, tzinfo=ZoneInfo(tz))).total_seconds() / 3600   # China has one official time
if not (RAW / "zones_small.json").exists():
    subprocess.run([shutil.which("npx"), "-y", "mapshaper@0.6", "-i", "zonen_roh.json", "-simplify", "6%", "keep-shapes", "-clip", "land.json", "-simplify", "14%", "keep-shapes", "-o", "zones_small.json", "precision=0.01", "format=geojson"], cwd=RAW, check=True)
def path(poly):
    lon = [p[0] for p in poly[0]]; shift = 360 if sum(lon) / len(lon) < CUT else 0; s = ""
    for ring in poly:
        pts = []
        for x, y in ring[:-1]:
            q = (round(x + shift, 2), round(-y, 2))
            if not pts or q != pts[-1]: pts.append(q)
        if len(pts) > 2: s += "M" + "L".join(f"{x:g} {y:g}" for x, y in pts) + "Z"
    return s
zones = defaultdict(str)
for f in json.load(open(RAW / "zones_small.json", encoding="utf-8"))["features"]:
    g = f["geometry"]
    if g: zones[offset(f["properties"]["tzid"])] += "".join(path(p) for p in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]) if max(y for _, y in p[0]) > -60)
borders = ""
for f in json.load(open(RAW / "grenzen.json", encoding="utf-8"))["features"]:
    g = f["geometry"]
    for l in ([g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]):
        l = LineString([(x + (360 if x < CUT else 0), -y) for x, y in l]).simplify(.08); borders += "M" + "L".join(f"{x:.2f} {y:.2f}" for x, y in l.coords)
num = lambda t: [(float(a), float(b)) for a, b in re.findall(r"(-?[\d.]+) (-?[\d.]+)", t)]
# The zone set files Xinjiang under +6; move it to +8 along the national border
lines = [LineString(num(l)) for l in borders.split("M")[1:] if len(num(l)) > 1]; keep = ""
for part in re.findall(r"[^Z]+Z", zones[6.0]):
    p = Polygon(num(part)).buffer(0)
    if not p.contains(Point(87.6, -43.8)): keep += part; continue
    for q in getattr(p.difference(unary_union([l for l in lines if l.intersects(p)]).buffer(.04)), "geoms", []):
        d = "M" + "L".join(f"{x:.2f} {y:.2f}" for x, y in q.exterior.coords[:-1]) + "Z"
        if q.contains(Point(87.6, -43.8)): zones[8.0] += d
        else: keep += d
zones[6.0] = keep
# Raster, 10 cells per degree
R, W, H, X0, Y0 = 10, 3600, 1350, -169, -78; rings = []
for u, d in zones.items():
    for ring in d.split("Z"):
        p = [((a - X0) * R, (b - Y0) * R) for a, b in num(ring)]
        if len(p) > 2: a = np.array(p); rings.append((abs(np.sum(a[:, 0] * np.roll(a[:, 1], 1) - a[:, 1] * np.roll(a[:, 0], 1))), u, p))
im = Image.new("F", (W, H), -99.0); dr = ImageDraw.Draw(im)
for _, u, p in sorted(rings, key=lambda r: -r[0]): dr.polygon(p, fill=u)
field = np.array(im); land = field > -90; dist, (iy, ix) = nd.distance_transform_edt(~land, return_indices=True)
lon = X0 + (np.arange(W) + .5) / R; lat = -(Y0 + (np.arange(H) + .5) / R); LON, LAT = np.meshgrid(lon, lat)
dl = np.interp(lat, [-60, -51, -45, -15.5, -11.5, -11.4, 3, 3.1, 48, 53, 65.5, 68, 75, 90], [180, 180, 187.5, 187.5, 191, 199, 199, 180, 180, 170, 191, 191, 180, 180])[:, None]   # date line
east = LON > dl; bay = (LON < -150) & (LAT < 5) & (LAT > -11.5)       # east: beyond the date line, bay: Kiribati at the left edge
sea = np.clip(np.round(LON / 15), -12, 12); sea[(LON > 180) & ~east] = 13; sea[east] = -11; sea[bay] = 14
near = dist < 3 * R; full = np.where(land, field, np.where(near & ~east & ~bay, field[iy, ix], sea))
m = ~land & (LON < -130); full[m] = sea[m]; full[~land & ~east & (LON > 163) & (LAT < -31)] = 13
full[(LON > 176) & ~east & (full < 0)] = 12; full[(LON > 176) & east & ~land] = -11
def tidy(m):
    for v in (True, False):
        l, _ = nd.label(m == v); size = np.bincount(l.ravel()); ld = np.bincount(l.ravel(), weights=land.ravel()); drop = (size < 60 * R * R) & (ld < 8 * R * R); drop[0] = False; m = np.where(drop[l], not v, m)
    return m
shore = nd.binary_dilation(land, iterations=R); hold = {}      # a margin of one degree around land keeps the side of that land
def calm(m):
    k = 2; s = (shore | (east & (LON > 0)))[::k, ::k]; v = np.where(land, m, m[iy, ix])[::k, ::k].astype(np.float32); v = np.where((east & (LON > 0))[::k, ::k], m[::k, ::k], v); f = m[::k, ::k].astype(np.float32)
    for _ in range(60): f = nd.gaussian_filter(f, 1.0 * R / k, mode="nearest"); f = np.where(s, v, f)
    f = nd.zoom(f, k, order=1)[:H, :W]; return np.where(land, m, f > .5)
def outline(m, closed):
    f = nd.gaussian_filter(np.pad(m.astype(float), 1, constant_values=0) if closed else m.astype(float), 1.2); s = ""
    for c in find_contours(f, .5):
        l = LineString(c[:, ::-1]).simplify(.8)
        if l.length >= 60: s += "M" + "L".join(f"{round(X0 + (x - closed + .5) / R, 2):g} {round(Y0 + (y - closed + .5) / R, 2):g}" for x, y in l.coords) + ("Z" if closed else "")
    return s
# Cities
en, de = Locale("en").territories, Locale("de").territories; rows = []
with zipfile.ZipFile(RAW / "cities5000.zip") as a:
    for r in csv.reader(io.TextIOWrapper(a.open("cities5000.txt"), "utf-8"), delimiter="\t", quoting=csv.QUOTE_NONE): rows.append(r)
rows.sort(key=lambda r: -int(r[14])); seen, cities, tzs = set(), [], []
SHOW = {14: "Kiritimati", 13.75: "Chatham", 13: "Auckland", 12: "Suva", 11: "Sydney", 10.5: "Adelaide", 10: "Brisbane", 9.5: "Darwin", 9: "Tokyo", 8.75: "Eucla", 8: "Singapore", 7: "Bangkok", 6.5: "Yangon", 6: "Dhaka", 5.75: "Kathmandu", 5.5: "Mumbai", 5: "Karachi", 4.5: "Kabul", 4: "Dubai", 3.5: "Tehran", 3: "Istanbul", 2: "Cairo", 1: "Paris", 0: "London", -1: "Praia", -2: "Nuuk", -3: "Rio de Janeiro", -3.5: "St. John's", -4: "Santo Domingo", -5: "New York City", -6: "Mexico City", -7: "Denver", -8: "Los Angeles", -9: "Anchorage", -9.5: "Marquesas", -10: "Honolulu", -11: "Pago Pago"}
FIX = {"Kiritimati": (1.87, -157.4), "Chatham": (-43.95, -176.55), "Eucla": (-31.68, 128.88), "Marquesas": (-8.91, -140.1), "Pago Pago": (-14.28, -170.7)}
NAMES = {"Tokyo": "Tokio", "Singapore": "Singapur", "Yangon": "Rangun", "Tehran": "Teheran", "Cairo": "Kairo", "Mexico City": "Mexiko-Stadt", "Chatham": "Chathaminseln", "Eucla": "Eucla", "Kabul": "Kabul"}
spot = {}
for r in rows:
    name, la, lo, code, cc, pop, tz = r[1], float(r[4]), float(r[5]), r[7], r[8], int(r[14]), r[17]
    u = offset(tz)
    if SHOW.get(u) == name and u not in spot: spot[u] = (round(la, 2), round(lo, 2))
    if pop >= 60000 or code == "PPLC" or tz not in seen:
        seen.add(tz)
        if tz not in tzs: tzs.append(tz)
        cities.append([name, cc, round(la, 2), round(lo, 2), tzs.index(tz)])
for u, n in SHOW.items():
    if u not in spot: spot[u] = FIX[n]
for l in (files("tzdata") / "zoneinfo/zone.tab").read_text(encoding="utf-8").splitlines():   # places too small for GeoNames
    if l.startswith("#"): continue
    cc, pos, tz = l.split("\t")[:3]
    if tz in seen: continue
    a, b = re.match(r"([+-]\d+)([+-]\d+)", pos).groups(); f = lambda v, k: (1 if v[0] == "+" else -1) * (int(v[1:1 + k]) + int(v[1 + k:3 + k]) / 60)
    tzs.append(tz); seen.add(tz); cities.append([tz.split("/")[-1].replace("_", " "), cc, round(f(a, 2), 2), round(f(b, 3), 2), len(tzs) - 1])
alias = {}
for l in (files("tzdata") / "zoneinfo/tzdata.zi").read_text(encoding="utf-8").splitlines():   # browsers may report old names such as Asia/Calcutta
    if l.startswith("L "): _, target, old = l.split(); alias[old] = target
for old in list(alias):
    while alias[old] in alias: alias[old] = alias[alias[old]]
group = defaultdict(list)
for x in set(alias) | set(alias.values()): group[alias.get(x, x)].append(x)
links = {x: next(t for t in members if t in tzs) for members in group.values() if any(t in tzs for t in members) for x in members if x not in tzs}
cc_used = sorted({c[1] for c in cities})
(OUT / "cities.json").write_text(json.dumps({"tz": tzs, "offset": [offset(t) for t in tzs], "alias": links, "countries": {c: [en.get(c, c), de.get(c, c)] for c in cc_used}, "cities": cities}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
# Countries and share of humanity per instant
wb = {r["country"]["id"]: r["value"] for r in json.loads((RAW / "weltbank.json").read_text(encoding="utf-8"))[1] if r["value"]}; wb["TW"] = 23_400_000
per = defaultdict(lambda: defaultdict(list))
home = {l.split("\t")[2]: l.split("\t")[0] for l in (files("tzdata") / "zoneinfo/zone.tab").read_text(encoding="utf-8").splitlines() if not l.startswith("#")}
for r in rows:
    if home.get(r[17], r[8]) == r[8]: per[r[8]][offset(r[17])].append((int(r[14]), r[1]))   # border towns filed under the neighbour's zone are left out
for c in cities:
    if home.get(tzs[c[4]], c[1]) == c[1] and not per[c[1]][offset(tzs[c[4]])]: per[c[1]][offset(tzs[c[4]])].append((0, c[0]))
share, lists = defaultdict(float), defaultdict(list)
for cc, by in per.items():
    total = sum(p for l in by.values() for p, _ in l) or 1
    for u, l in by.items():
        if not l or cc in ("AQ", "TF", "UM", "GS", "IO"): continue
        pop = wb.get(cc, 0) * sum(p for p, _ in l) / total; share[u] += pop
        tag = f" ({max(l)[1]})" if len([1 for v in by.values() if v]) > 1 else ""; short = {"HK": ("Hong Kong", "Hongkong"), "MO": ("Macao", "Macau"), "PS": ("Palestine", "Palästina"), "CD": ("DR Congo", "DR Kongo"), "CG": ("Congo", "Kongo"), "MM": ("Myanmar", "Myanmar")}.get(cc, (en.get(cc, cc), de.get(cc, cc)))
        lists[u].append((pop, short[0] + tag, short[1] + tag))
world = sum(share.values()); done = 0; steps = []
for u in sorted(SHOW, reverse=True):
    assert u in lists, u
    done += share[u]; mask = tidy(full >= u); front = (mask | east) & ~(bay & ~land) if u < 14 else np.zeros_like(mask); l = sorted(lists[u], key=lambda x: (-x[0], x[1])); n = SHOW[u]
    if u <= 13: front = tidy(calm(tidy(front))); mask = np.where(east | bay, mask, front)
    steps.append({"utc": u, "city": [n.replace("New York City", "New York"), NAMES.get(n, n).replace("New York City", "New York")], "pos": spot[u], "share": round(done / world, 6), "en": [x[1] for x in l], "de": [x[2] for x in l], "land": zones.get(u, ""), "sea": outline(mask, 1), "line": outline(front, 0) if u <= 13 else ""})
left = set(lists) - set(SHOW), set(zones) - set(SHOW); print("unused offsets", left)
edge = [(float(x), float(-y)) for y, x in zip(lat[::5], dl[::5, 0]) if x < 191]; date = "".join(("M" if i == 0 or abs(edge[i][1] - edge[i-1][1]) > 1 else "L") + f"{x:.1f} {y:.1f}" for i, (x, y) in enumerate(edge)) + "M-169 -5L-150 -5L-150 11.5L-169 11.5"
(OUT / "map.json").write_text(json.dumps({"year": YEAR, "tzdata": RELEASE, "borders": borders, "dateline": date, "steps": steps}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
for f in ("map", "cities"): print(f, round((OUT / f"{f}.json").stat().st_size / 1e6, 2), "MB")
print(len(cities), "cities,", len(tzs), "zones,", len(links), "aliases")
for s in steps: print(f'{s["utc"]:+6.2f} {s["share"]:.3f} {s["city"][0]:15} land {len(s["land"])} sea {len(s["sea"])} line {len(s["line"])} | {", ".join(s["en"][:5])}')
