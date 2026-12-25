#!/usr/bin/env python3
"""Accessibility audit of /modern2 with axe-core (WCAG 2.1 A/AA).

    npm i --prefix /tmp/axe axe-core
    python tests/a11y_audit.py --axe /tmp/axe/node_modules/axe-core/axe.min.js [template ...]

Sweeps the WMB templates (fakehost --show + backend + Playwright at 380x844)
in the three themes, plus the settings sheet, and prints the violations
grouped by rule / theme / element class. Exit 0 = none, 1 = violations.
Same harness as touch_audit.py (venv in /tmp/trfvenv).
"""
import collections
import os
import subprocess
import sys
from pathlib import Path

from touch_audit import FAKE_PORT, OUT, ROOT, VENV, WEB_PORT, free_port, wait_listener

THEMES = ("dark", "light", "sun")
RUN = """async (ctx) => {
    const r = await axe.run(ctx || document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }
    });
    const out = [];
    r.violations.forEach(v => v.nodes.forEach(n => out.push(
        [v.id, n.target.join(' ').replace(/:nth-child\\(\\d+\\)/g, ''),
         (n.any[0] && n.any[0].message || v.help).slice(0, 110)])));
    return out;
}"""


def main():
    args = sys.argv[1:]
    if "--axe" not in args:
        print(__doc__)
        return 2
    axe = Path(args[args.index("--axe") + 1]).read_text()
    names = [a for a in args if a != "--axe" and not a.endswith(".js")]
    templates = names or sorted(p.name for p in (ROOT / "tests" / "plantillas" / "wmb").glob("*.v*"))

    found = collections.OrderedDict()  # (rule, theme, target, msg) -> [templates]

    def record(theme, where, rows):
        for rule, target, msg in rows:
            found.setdefault((rule, theme, target, msg), []).append(where)

    from playwright.sync_api import sync_playwright
    fake_port, keep1 = free_port(FAKE_PORT)
    web_port, keep2 = free_port(WEB_PORT)
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("PW_CHROMIUM"))  # unset = bundled browser
        page = browser.new_context(viewport={"width": 380, "height": 844},
                                   has_touch=True, is_mobile=True).new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        sheet_done = False
        for template in templates:
            host = subprocess.Popen([f"{VENV}/bin/python", "tests/fakehost.py", str(fake_port), "--show", template],
                                    cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
            web = subprocess.Popen([f"{VENV}/bin/python", "backend/main.py", "-H", "127.0.0.1", "-p", str(fake_port),
                                    "--listen-port", str(web_port)],
                                   cwd=ROOT, stdout=open(OUT / "a11y-web.log", "wb"), stderr=subprocess.STDOUT)
            try:
                if not wait_listener(web_port):
                    print(f"!! {template}: backend never listened — skip")
                    continue
                page.goto(f"http://127.0.0.1:{web_port}/modern2", wait_until="networkidle")
                page.wait_for_function("document.getElementById('screen').dataset.kind", timeout=8000)
                page.wait_for_timeout(300)
                page.add_script_tag(content=axe)
                for theme in THEMES:
                    page.evaluate("t => document.documentElement.setAttribute('data-theme', t)", theme)
                    record(theme, template, page.evaluate(RUN, None))
                    if not sheet_done:
                        page.click("#settings-open")
                        record(theme, "AJUSTES", page.evaluate(RUN, "#settings"))
                        page.click("#settings-close")
                sheet_done = True
                print(".", end="", flush=True)
            finally:
                for p in (web, host):
                    p.terminate()
                for p in (web, host):
                    try:
                        p.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        p.kill()
        browser.close()
    keep1.close(); keep2.close()

    print()
    for (rule, theme, target, msg), where in found.items():
        print(f"{rule:28} {theme:5} {target[:60]:60} x{len(where):<3} {where[0]}  | {msg}")
    if errors:
        print(f"PAGE ERRORS: {errors[:3]}")
    print(f"\nRESULT: {len(found)} distinct violation(s) over {len(templates)} template(s)")
    return 1 if found or errors else 0


if __name__ == "__main__":
    sys.exit(main())
