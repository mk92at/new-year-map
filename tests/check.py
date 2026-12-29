"""Checks times, search, sound and layout. Run: uv run --with playwright --with "tzdata==2026.6" python tests/check.py <url> [screenshot folder]"""
import io, json, math, struct, sys, wave
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright
url = sys.argv[1]; out = Path(sys.argv[2]) if len(sys.argv) > 2 else None; res = []
D = Path(__file__).resolve().parent.parent / "data"; M = json.loads((D / "map.json").read_text(encoding="utf-8")); C = json.loads((D / "cities.json").read_text(encoding="utf-8"))
def ok(n, w, z=""): res.append(bool(w)); print("ok   " if w else "FAIL ", n, z, flush=True)
def page(p, tz="Europe/Vienna", q="", w=1280, h=720):
    b = p.chromium.launch(channel="chrome", args=["--mute-audio"]); s = b.new_context(viewport={"width": w, "height": h}, timezone_id=tz, locale="en-US").new_page(); s.errors = []; s.on("pageerror", lambda e: s.errors.append(str(e))); s.goto(url + q); s.wait_for_selector("body[data-ready]"); return b, s
def data(_):
    ny = datetime(2027, 1, 1, tzinfo=timezone.utc); bad = [t for t, o in zip(C["tz"], C["offset"]) if t != "Asia/Urumqi" and abs((ny - datetime(2027, 1, 1, tzinfo=ZoneInfo(t))).total_seconds() / 3600 - o) > 1e-9]
    ok("418 zones match the IANA database", not bad and len(C["tz"]) > 400, bad); u = [s["utc"] for s in M["steps"]]; ok("every zone has a step", set(C["offset"]) == set(u), set(C["offset"]) ^ set(u)); ok("steps in order, share reaches 100 %", u == sorted(u, reverse=True) and M["steps"][-1]["share"] == 1)
def places(_):
    with sync_playwright() as p:
        b, s = page(p); r = s.evaluate("""() => { const all = Intl.supportedValuesOf('timeZone'), miss = all.filter(z => !places.tz.includes(places.alias[z] || z)); 
          const wrong = places.tz.filter((z, i) => { try { const f = new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }); return f.format(NEWYEAR - places.offset[i] * HOUR) !== '1/1, 00:00'; } catch { return true; } }); return [all.length, miss, wrong]; }"""); ok("browser zones known to the page", all(m in ("UTC",) or m.startswith("Etc/") or m.startswith("Antarctica/") for m in r[1]), r[1]); print("      browser's own zone data disagrees for:", r[2])
        f = s.evaluate("['wien', 'Zurich', 'sao pau', 'reykj', 'new york', 'München', 'Tokio', 'mumbai'].map(q => [q, search(q).slice(0, 2).map(c => c[0]).join(' / ')])"); ok("search finds local names", dict(f)["wien"] == "Vienna" and dict(f)["München"] == "Munich" and dict(f)["Tokio"] == "Tokyo" and dict(f)["Zurich"] == "Zürich", f)
        s.click("#b-place"); s.fill("#q", "Auckl"); s.keyboard.press("Enter"); s.wait_for_timeout(200); ok("choose a city", "in Auckland" in s.inner_text("#clock")); s.reload(); s.wait_for_selector("body[data-ready]"); ok("city survives a reload", "in Auckland" in s.inner_text("#clock")); s.click("#b-lang"); ok("language switch", "Mitternacht in Auckland" in s.inner_text("#mine")); ok("no errors (places)", not s.errors, s.errors); b.close()
        for tz, city in [("Asia/Calcutta", "Mumbai"), ("America/Buenos_Aires", "Buenos Aires"), ("Pacific/Chatham", "Waitangi"), ("America/St_Johns", "St. John's"), ("Etc/UTC", "London"), ("Asia/Kathmandu", "Kathmandu")]:
            b, s = page(p, tz); t = s.inner_text("#clock span"); ok(f"{tz} finds a city", city in t, t); b.close()
def run(_):
    with sync_playwright() as p:      # every one of the 37 midnights
        b, s = page(p, q="?t=2026-12-31T09:00:00Z"); r = s.evaluate("""() => { const o = []; for (const s of steps) { for (const d of [-9.5, 0.2, 30]) { shift = s.t + d * SEC - Date.now(); draw(); o.push([s.utc, d, $('#next').textContent, $('#big').hidden, s.el.getAttribute('class')]); } } return o; }""")
        ok("37 midnights: number before, wishes after", len(r) == 111 and all((x[3] is False and "next" in x[4]) if x[1] < 0 else (x[3] and "now" in x[4] and "Happy New Year, " in x[2]) for x in r), [x for x in r if (x[3] if x[1] < 0 else "now" not in x[4])][:3]); ok("no errors (run)", not s.errors, s.errors); b.close()
def tone(_):
    n = 44100 * 60; w = io.BytesIO(); f = wave.open(w, "wb"); f.setnchannels(1); f.setsampwidth(2); f.setframerate(44100); f.writeframes(b"".join(struct.pack("<h", int(9000 * math.sin(i * .05))) for i in range(n))); f.close()
    with sync_playwright() as p:
        b, s = page(p, q="?t=2026-12-31T22:59:20Z"); s.click("#b-sound"); s.wait_for_timeout(200); out and s.screenshot(path=str(out / "sound.png")); s.click("#b-on"); s.wait_for_function("Sound.on"); s.wait_for_timeout(500); st = s.evaluate("[Sound.state(), (steps.find(x => x.utc === 1).t - now()) / 1000]"); ok("built-in countdown waits for its 30 s", st[0]["plan"] is None and st[1] > 30, st)
        s.wait_for_function("Sound.state().plan", timeout=15000); d = s.evaluate("Sound.state().plan.in - (steps.find(x => x.utc === 1).t - now()) / 1000"); ok("music lands on midnight", abs(d) < .06, f"{d*1000:.0f} ms"); s.evaluate("shift += (steps.find(x => x.utc === 1).t - now()) - 1500"); s.wait_for_timeout(5500); ok("lyrics appear", "auld acquaintance" in s.inner_text("#sing"), s.inner_text("#sing")); out and s.screenshot(path=str(out / "sing.png"))
        s.click("#b-sound"); s.check("[name=before][value=file]"); s.wait_for_timeout(100); ok("file without a file turns sound off", not s.evaluate("Sound.on")); s.click("#b-on"); s.wait_for_timeout(200); ok("asks for a file", "Choose a file" in s.inner_text("#d-sound .error")); s.set_input_files("#f-before", {"name": "x.txt", "mimeType": "audio/wav", "buffer": b"nope"}); s.wait_for_timeout(400); ok("rejects a broken file", "cannot play" in s.inner_text("#d-sound .error"))
        s.set_input_files("#f-before", {"name": "song.wav", "mimeType": "audio/wav", "buffer": w.getvalue()}); s.wait_for_timeout(700); s.fill("#s-zero", "2:00"); s.keyboard.press("Tab"); s.click("#b-on"); s.wait_for_timeout(300); ok("rejects a second beyond the end", "3:12" in s.inner_text("#d-sound .error")); s.fill("#s-zero", "0:45"); s.keyboard.press("Tab"); s.wait_for_timeout(100); s.click("#b-on"); s.wait_for_function("Sound.on"); ok("own file sets the lead", s.evaluate("Sound.lead()") == 45); s.evaluate("shift += steps.find(x => x.utc === 0).t - now() - 20000"); s.wait_for_timeout(500); d = s.evaluate("Sound.state().plan.in - (steps.find(x => x.utc === 0).t - now()) / 1000"); ok("own file lands on midnight, joined late", abs(d) < .06, f"{d*1000:.0f} ms")
        s.reload(); s.wait_for_selector("body[data-ready]"); s.wait_for_timeout(300); ok("file survives a reload", s.evaluate("Sound.ready.then(() => Sound.names.before)") == "song.wav")
        ok("YouTube links", s.evaluate("['https://www.youtube.com/watch?v=abcdefghijk&t=3', 'https://youtu.be/abcdefghijk', 'https://example.com/x'].map(u => { Sound.cfg.tube = u; return Sound.tubeId(); })") == ["abcdefghijk", "abcdefghijk", ""]); ok("no errors (sound)", not s.errors, s.errors); b.close()
def language(_):
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome"); s = b.new_context(locale="de-AT", timezone_id="Europe/Vienna").new_page(); s.goto(url); s.wait_for_selector("body[data-ready]"); a = s.inner_text("#mine h2"); s.click("#b-lang"); s.reload(); s.wait_for_selector("body[data-ready]"); ok("English by default, a chosen language is kept", a == "Midnight in Vienna" and s.inner_text("#mine h2") == "Mitternacht in Wien", a); b.close()
def webcams(_):
    with sync_playwright() as p:
        b, s = page(p); seen = []; s.on("request", lambda r: "127.0.0.1" in r.url or seen.append(r.url)); s.route("**/*youtube*/**", lambda r: r.fulfill(body="<p>player</p>", content_type="text/html"))
        s.click("#b-cam"); s.wait_for_timeout(300); n = s.locator("#cams li").count(); ok("webcam list opens without contacting YouTube", n >= 8 and not [u for u in seen if "youtube" in u], (n, seen[:2])); out and s.screenshot(path=str(out / "cams.png"))
        ok("video links", s.evaluate("['https://www.youtube.com/watch?v=abcdefghijk&t=3','https://youtu.be/abcdefghijk?si=x','https://www.youtube.com/live/abcdefghijk?feature=share','youtube.com/watch?app=desktop&v=abcdefghijk','https://example.com/watch?v=abcdefghijk','https://www.youtube.com/@channel','javascript:alert(1)'].map(videoId)") == ["abcdefghijk"] * 4 + [""] * 3)
        s.fill("#c-url", "https://example.com/x"); s.click("#c-add"); ok("rejects a foreign link", "not a YouTube link" in s.inner_text("#d-cam .error")); s.fill("#c-url", "https://youtu.be/abcdefghijk"); s.fill("#c-name", "<b>Times Square</b>"); s.keyboard.press("Enter"); ok("own webcam on top, name shown as text", s.inner_text("#cams li:first-child .go") == "<b>Times Square</b>" and s.locator("#cams li").count() == n + 1)
        s.click("#cams li:first-child .go"); s.wait_for_timeout(200); ok("webcam plays muted", "embed/abcdefghijk?autoplay=1&mute=1" in (s.get_attribute("#cam iframe", "src") or "") and s.is_visible("#cam")); ok("page fits with a webcam", s.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        s.click("#c-close"); ok("closing removes the player", s.locator("#cam iframe").count() == 0 and s.is_hidden("#cam")); s.reload(); s.wait_for_selector("body[data-ready]"); s.click("#b-cam"); ok("own webcam survives a reload", "Times Square" in s.inner_text("#cams li:first-child")); s.click("#cams .del"); ok("own webcam can be removed", s.locator("#cams li").count() == n and s.evaluate("localStorage.cams") is None); ok("no errors (webcams)", not s.errors, s.errors); b.close()
def rendered(_):
    with sync_playwright() as p:      # loudness of the built-in music, rendered offline
        b, s = page(p); r = s.evaluate("""async () => { const o = new OfflineAudioContext(1, 44100 * 98, 44100), m = o.createGain(); m.gain.value = .8; m.connect(o.destination); Sound._render.use(o, m); const g = o.createGain(); g.connect(m); Sound._render.countdown(g, 31); Sound._render.auld(g, 31); const d = (await o.startRendering()).getChannelData(0), rms = [], peak = []; for (let i = 0; i < 98; i++) { let q = 0, k = 0; for (let j = i * 44100; j < (i + 1) * 44100; j++) { q += d[j] * d[j]; k = Math.max(k, Math.abs(d[j])); } rms.push(Math.round(20 * Math.log10(Math.sqrt(q / 44100) + 1e-9))); peak.push(+k.toFixed(2)); } let bin = ''; const w = new Int16Array(d.length); for (let i = 0; i < d.length; i++) w[i] = Math.max(-1, Math.min(1, d[i])) * 32767; const u = new Uint8Array(w.buffer); for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode(...u.subarray(i, i + 32768)); return [rms, Math.max(...peak), btoa(bin)]; }""")
        print("      dB per second:", r[0]); ok("built-in music has no gaps and grows", all(x > -45 for x in r[0][1:93]) and r[0][29] > r[0][3] + 6, f"peak {r[1]}"); 
        if out: import base64; f = wave.open(str(out / "builtin.wav"), "wb"); f.setnchannels(1); f.setsampwidth(2); f.setframerate(44100); f.writeframes(base64.b64decode(r[2])); f.close()
        b.close()
def layout(_):
    with sync_playwright() as p:
        bad = []; b, s = page(p, q="?t=2026-12-31T09:00:00Z")
        for w, h in [(360, 740), (390, 844), (768, 1024), (844, 390), (1280, 720), (1920, 1080), (2560, 720), (3840, 2160)]:
            s.set_viewport_size({"width": w, "height": h})
            for l in ("en", "de"):
                r = s.evaluate("""l => { lang = l; labels(); const o = []; for (const x of steps) for (const d of [-1800, 40]) { shift = x.t + d * SEC - Date.now(); drawn = ''; draw(); if (document.documentElement.scrollWidth > innerWidth) o.push([l, innerWidth, x.utc, d, 'wide']); const a = [...document.querySelectorAll('#pins b')].map(e => e.getBoundingClientRect()); if (a.some(q => q.left < 0 || q.right > innerWidth)) o.push([l, innerWidth, x.utc, d, 'pin']); if (a[1] && a[0].left < a[1].right && a[0].right > a[1].left && a[0].top < a[1].bottom && a[0].bottom > a[1].top) o.push([l, innerWidth, x.utc, d, 'pins overlap']); } return o; }""", l); bad += r
        ok("layout: 8 sizes, 2 languages, 74 moments", not bad, (len(bad), bad[:6])); b.close()
with ThreadPoolExecutor(3) as e: list(e.map(lambda f: f(0), [tone, places, layout, webcams, language, run, rendered, data]))
print(sum(res), "of", len(res), "passed"); sys.exit(not all(res))
