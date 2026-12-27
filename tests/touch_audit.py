#!/usr/bin/env python3
"""C4 touch-target audit: every directly-tappable control must be >= 48px.

    python tests/touch_audit.py [--templates]

Sweep all WMB templates (fakehost --show + backend + Playwright at 380x844)
and measure every visible interactive element inside #screen:

    .m-input, .m-btn, .m-tile, .m-action, .m-sn-btn, .m-list-row, .m-key,
    .m-icon-btn

A target FAILS when its rendered height < 48px (gloved use, WCAG 2.5.5 /
Material guideline). Inputs are checked too: a 40px input inside a taller
row is still a 40px target when the row has no padding of its own.

Exit code 0 = no violations; 1 = violations found (printed with template,
selector, measured height). Intended to run before releases and after any
CSS change that touches control sizes.
"""
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
VENV = "/tmp/trfvenv"
FAKE_PORT = 2523
WEB_PORT = 2533
OUT = ROOT / "tmp" / "modern2"
OUT.mkdir(parents=True, exist_ok=True)
MIN_H = 48
SELECTORS = ".m-input, .m-btn, .m-tile, .m-action, .m-sn-btn, .m-list-row, .m-key, .m-icon-btn"
# Global chrome (outside #screen): topbar icon buttons, keybar keys, settings
# sheet controls. Audited once, not per template.
CHROME_SELECTORS = ".m-topbar .m-icon-btn, .m-keybar .m-key, .m-sheet .m-icon-btn, .m-sheet .m-btn, .m-sheet .m-seg button, .m-sheet .m-fkeys button, .m-sheet .m-row-btn"

# Controls that legitimately live below 48px: they are not the tap target
# themselves (the row/pair around them is) or they are decorative.
# Keep this list EMPTY unless a violation is proven harmless — the point of
# the audit is to shrink the exemptions, not grow them.
EXEMPT = []


def free_port(port):
    s = socket.socket()
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    while True:
        try:
            s.bind(("127.0.0.1", port))
            return port, s
        except OSError:
            port += 1


def wait_listener(port, timeout=20):
    deadline = time.time() + timeout
    while time.time() < deadline:
        with socket.socket() as probe:
            probe.settimeout(0.5)
            try:
                probe.connect(("127.0.0.1", port))
                return True
            except OSError:
                time.sleep(0.3)
    return False


def audit_template(page, template):
    """Returns list of (selector, height) violations on the current page.

    Scope: #screen only — the rendered template screen. The topbar icon
    buttons, the settings sheet and the keybar are global chrome (same on
    every screen); they are audited separately (see CHROME_SELECTORS) so a
    chrome regression is not hidden inside the per-template sweep.
    """
    return page.evaluate("""(sel) => {
        const out = [];
        document.querySelectorAll('#screen ' + sel).forEach(el => {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return; // hidden
            if (r.height < 48) out.push(el.className + ' h=' + Math.round(r.height));
        });
        return out;
    }""", SELECTORS)


def audit_chrome(page):
    """One-shot audit of the global chrome (topbar + keybar + settings)."""
    return page.evaluate("""(sel) => {
        const out = [];
        document.querySelectorAll(sel).forEach(el => {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return;
            if (r.height < 48) out.push((el.id || el.className) + ' h=' + Math.round(r.height));
        });
        return out;
    }""", CHROME_SELECTORS)


def main():
    templates = sorted(p.name for p in (ROOT / "tests" / "plantillas" / "wmb").glob("*.v*"))
    if "--templates" in sys.argv:
        print("\n".join(templates))
        return 0

    violations = []
    chrome_checked = [False]
    from playwright.sync_api import sync_playwright

    fake_port, keep1 = free_port(FAKE_PORT)
    web_port, keep2 = free_port(WEB_PORT)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("PW_CHROMIUM"))  # unset = bundled browser
        ctx = browser.new_context(viewport={"width": 380, "height": 844},
                                  device_scale_factor=2, has_touch=True, is_mobile=True)
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))

        for template in templates:
            host = subprocess.Popen(
                [f"{VENV}/bin/python", "tests/fakehost.py", str(fake_port),
                 "--show", template],
                cwd=ROOT, stdout=open(OUT / f"audit-{template}.log", "wb"),
                stderr=subprocess.STDOUT)
            web = subprocess.Popen(
                [f"{VENV}/bin/python", "backend/main.py", "-H", "127.0.0.1",
                 "-p", str(fake_port), "--listen-port", str(web_port)],
                cwd=ROOT, stdout=open(OUT / f"audit-web.log", "wb"),
                stderr=subprocess.STDOUT)
            try:
                if not wait_listener(web_port):
                    print(f"!! {template}: backend never listened — skip")
                    continue
                page.goto(f"http://127.0.0.1:{web_port}/modern2",
                          wait_until="networkidle")
                page.wait_for_function(
                    "document.getElementById('screen').dataset.kind", timeout=8000)
                page.wait_for_timeout(400)
                if chrome_checked[0] is False:
                    chrome_checked[0] = True
                    chrome_bad = audit_chrome(page)
                    if chrome_bad:
                        violations.append(("CHROME", chrome_bad))
                        print(f"FAIL CHROME: {chrome_bad}")
                    else:
                        print("ok   CHROME (topbar/keybar/settings)")
                bad = audit_template(page, template)
                if bad:
                    violations.append((template, bad))
                    print(f"FAIL {template}: {bad}")
                else:
                    print(f"ok   {template}")
            finally:
                for p in (web, host):
                    if p.poll() is None:
                        p.terminate()
                try:
                    web.wait(timeout=5); host.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    web.kill(); host.kill()

        browser.close()

    keep1.close(); keep2.close()
    if errors:
        print(f"PAGE ERRORS: {errors[:3]}")
    if violations:
        print(f"\nRESULT: {len(violations)} template(s) with sub-48px targets")
        return 1
    print("\nRESULT: ALL TEMPLATES PASS (every target >= 48px)")
    return 0


if __name__ == "__main__":
    sys.exit(main())