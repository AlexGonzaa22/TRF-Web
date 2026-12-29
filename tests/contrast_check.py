#!/usr/bin/env python3
"""/modern2 text contrast on the RENDERED pixels (glass, blur and backdrop included).

    python tests/contrast_check.py      (venv /tmp/trfvenv + Pillow, optional env PW_CHROMIUM)

axe-core cannot judge text over gradients or translucent layers, so this
measures it: text is made transparent, the page is screenshotted, and each
text element's colour is compared with the background pixels under it (the
10th-percentile worst, inside the element's border). Input values and
placeholders are measured too, and opacity/alpha fades the text colour.
Not covered: content below the fold of each screen.
WCAG AA: 4.5:1, or 3:1 for large text (>= 24px, or >= 18.66px bold).
"""
import io
import os
import subprocess
import sys

from PIL import Image

from touch_audit import ROOT, VENV, free_port, wait_listener

COLLECT = """() => [...document.querySelectorAll('body *')].filter(e => {
    if (e.closest('#scanner, .m-proxy, .m-sr, #flash, .m-conn-text')) return false;
    const field = e.matches('input:not([type=checkbox])') && (e.value || e.placeholder);
    if (!field && ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return false;
    const r = e.getBoundingClientRect();
    return r.width > 2 && r.height > 2 && r.bottom <= innerHeight && r.right <= innerWidth && r.top >= 0 && r.left >= 0
        && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
        && e.contains(document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)); // not covered
}).map(e => {
    const c = getComputedStyle(e), b = e.getBoundingClientRect(), bw = parseFloat(c.borderTopWidth) + 1;
    const r = { left: b.left + bw, top: b.top + bw, right: b.right - bw, bottom: b.bottom - bw }; // inside the border
    const px = parseFloat(c.fontSize), bold = parseInt(c.fontWeight) >= 700;
    // inputs: the typed value, or the placeholder when empty
    const isField = e.tagName === 'INPUT', color = isField && !e.value ? getComputedStyle(e, '::placeholder').color : c.color;
    let alpha = 1; // opacity of every ancestor fades the text too
    for (let n = e; n && n.nodeType === 1; n = n.parentElement) alpha *= parseFloat(getComputedStyle(n).opacity);
    return { name: (e.id ? '#' + e.id : '.' + e.className) + ' "' + (isField ? e.value || e.placeholder : e.textContent.trim()).slice(0, 18) + '"',
             box: [r.left, r.top, r.right, r.bottom], color, alpha, large: px >= 24 || (bold && px >= 18.66),
             off: e.disabled || !!e.closest(':disabled') };
})"""


def lum(rgb):
    def ch(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * ch(rgb[0]) + 0.7152 * ch(rgb[1]) + 0.0722 * ch(rgb[2])


def ratio(a, b):
    hi, lo = max(lum(a), lum(b)), min(lum(a), lum(b))
    return (hi + 0.05) / (lo + 0.05)


def check(page, where, bad):
    items = page.evaluate(COLLECT)
    page.add_style_tag(content="*{color:transparent!important;-webkit-text-fill-color:transparent!important;caret-color:transparent!important}"
                               "*::before,*::after,*::placeholder{color:transparent!important}")
    page.wait_for_timeout(150)
    img = Image.open(io.BytesIO(page.screenshot())).convert("RGB")
    page.evaluate("document.head.lastElementChild.remove()")
    for it in items:
        if it["off"]:
            continue  # disabled controls are exempt (WCAG 1.4.3)
        parts = [float(v) for v in it["color"][it["color"].index("(") + 1:-1].replace("/", ",").split(",")]
        fg, alpha = tuple(parts[:3]), it["alpha"] * (parts[3] if len(parts) > 3 else 1)
        x0, y0, x1, y1 = (int(v) for v in it["box"])
        # 10th percentile, not the minimum: a child icon or badge inside the box is not the text's background
        raw = img.crop((x0, y0, max(x1, x0 + 1), max(y1, y0 + 1))).tobytes()
        if alpha < 1:  # translucent text: what the eye gets is the text blended with what is behind it
            pixels = sorted(raw[i:i + 3] for i in range(0, len(raw), 3))
            mid = pixels[len(pixels) // 2]
            fg = tuple(fg[k] * alpha + mid[k] * (1 - alpha) for k in range(3))
        cache = {}
        ratios = sorted(cache.setdefault(raw[i:i + 3], ratio(fg, raw[i:i + 3])) for i in range(0, len(raw), 3))
        worst = ratios[len(ratios) // 10]
        if worst < (3 if it["large"] else 4.5):
            bad.append(f"{where}: {it['name']} {worst:.2f}:1")


def main():
    fake_port, k1 = free_port(2943)
    web_port, k2 = free_port(2953)
    k1.close(); k2.close()
    host = subprocess.Popen([f"{VENV}/bin/python", "tests/fakehost.py", str(fake_port)], cwd=ROOT,
                            stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    web = subprocess.Popen([f"{VENV}/bin/python", "backend/main.py", "-H", "127.0.0.1", "-p", str(fake_port),
                            "--listen-port", str(web_port)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    bad = []
    try:
        assert wait_listener(web_port), "backend never listened"
        from playwright.sync_api import sync_playwright
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get("PW_CHROMIUM"))
            for theme in ("dark", "light", "sun"):
                page = browser.new_context(viewport={"width": 380, "height": 844}, has_touch=True, is_mobile=True).new_page()
                page.add_init_script("localStorage.setItem('rf_visual_theme','%s')" % theme)
                page.goto(f"http://127.0.0.1:{web_port}/modern2")
                wait = page.wait_for_timeout

                def kind(k):
                    page.wait_for_function("k => document.getElementById('screen').dataset.kind === k", arg=k, timeout=8000)
                    wait(400)

                kind("prompt"); page.fill("#m-cmd-t", "operario")   # a typed value is measured too
                check(page, f"{theme}/login", bad); page.keyboard.press("Enter")
                page.wait_for_selector("#m-cmd-s"); page.fill("#m-cmd-s", "secreto"); page.keyboard.press("Enter")
                kind("pointer"); check(page, f"{theme}/rama", bad)
                page.locator(".m-list-row.is-selected").click()
                kind("menu"); check(page, f"{theme}/menu", bad)
                page.locator(".m-tile").first.click()
                kind("form"); check(page, f"{theme}/form", bad)
                page.keyboard.type("X99"); page.keyboard.press("Enter")
                page.wait_for_selector(".m-message:not([hidden])"); wait(700); check(page, f"{theme}/error", bad)
                page.keyboard.press("Escape"); kind("menu"); page.locator(".m-tile").nth(2).click()
                kind("list"); check(page, f"{theme}/lista", bad)
                page.click("#settings-open"); wait(300); check(page, f"{theme}/ajustes", bad)
                page.close()
            browser.close()
    finally:
        web.terminate(); host.terminate()
    print("\n".join(bad))
    print(f"\nRESULT: {len(bad)} text element(s) under WCAG AA contrast" if bad else "contrast OK (rendered pixels, 3 themes, 7 screens)")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
