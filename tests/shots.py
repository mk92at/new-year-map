"""Screenshots. Run: uv run --with playwright python tests/shots.py <url> <out>"""
import sys
from playwright.sync_api import sync_playwright
url, out = sys.argv[1:3]
S = [("wide", 1920, 1080, "2026-12-31T22:14:00Z", "Europe/Vienna", "en"), ("ny", 1440, 900, "2027-01-01T05:00:21Z", "America/New_York", "en"), ("phone", 390, 844, "2026-12-31T12:59:55Z", "Asia/Kolkata", "en"), ("de", 1600, 900, "2026-12-31T09:10:00Z", "Australia/Sydney", "de"), ("ultra", 2560, 720, "2027-01-01T06:20:00Z", "Pacific/Honolulu", "en"), ("end", 1280, 720, "2027-01-01T12:00:00Z", "Pacific/Pago_Pago", "en")]
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    for n, w, h, t, tz, l in S:
        s = b.new_context(viewport={"width": w, "height": h}, timezone_id=tz).new_page(); e = []; s.on("pageerror", lambda x: e.append(str(x))); s.on("console", lambda m: m.type == "error" and e.append(m.text)); s.goto(f"{url}?t={t}&lang={l}"); s.wait_for_selector("body[data-ready]"); s.wait_for_timeout(700)
        print(n, s.inner_text("header").split("\n")[:4], "overflow", s.evaluate("document.documentElement.scrollWidth-innerWidth"), s.evaluate("document.documentElement.scrollHeight-innerHeight"), e); s.screenshot(path=f"{out}/{n}.png")
    b.close()
