#!/usr/bin/env python3
"""modern2 iteration loop: render one WMB template in the browser.

    python tests/render_template.py s_entlin.v6 [--keep]

Starts fakehost --show <template> on :2323 and backend on :8077 (ports are
auto-bumped when busy), opens /modern2 with Playwright, prints the terminal
rows (what the host shows) and the rendered web screen side by side, and
saves a screenshot to tmp/modern2/<template>.png.

This is the manual-compare helper for the modern2 rewrite: one template at
a time, terminal vs. web. Not a pass/fail test — Alex reviews the output.
"""
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
VENV = os.environ.get("TRF_VENV", "/tmp/trfvenv")
FAKE_PORT = 2323
WEB_PORT = 8077
OUT = ROOT / "tmp" / "modern2"
OUT.mkdir(parents=True, exist_ok=True)


def free_port(port):
    """Finds a free port and returns (port, socket). The caller must keep the
    socket open until the real server has bound the port, then close it."""
    s = socket.socket()
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    while True:
        try:
            s.bind(("127.0.0.1", port))
            return port, s
        except OSError:
            port += 1


def wait_http(port, timeout=15):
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


def start(cmd, log):
    f = open(OUT / log, "w")
    p = subprocess.Popen(cmd, stdout=f, stderr=subprocess.STDOUT, cwd=ROOT)
    return p


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        print(__doc__)
        return 1
    template = args[0]

    fake_port, keep1 = free_port(FAKE_PORT)
    web_port, keep2 = free_port(fake_port + 10)
    # The templates keep only the body; the real host paints its function-key
    # line separately. --footer injects a typical one so key hints get tested.
    footer = "F1-Ayuda F3-Salir F5-Refresc ESC-Volver" if "--footer" in sys.argv else None
    fake_cmd = [f"{VENV}/bin/python", "tests/fakehost.py", str(fake_port), "--show", template]
    if footer:
        fake_cmd += ["--footer", footer]
    host = None
    web = None
    try:
        host = start(fake_cmd, f"fakehost-{template}.log")
        keep1.close()  # the fakehost binds the port now
        web = start([f"{VENV}/bin/python", "backend/main.py", "-H", "127.0.0.1", "-p", str(fake_port),
                     "--listen-port", str(web_port)], f"backend-{template}.log")
        keep2.close()
        if not wait_http(web_port):
            tail = (OUT / f"backend-{template}.log").read_text()[-500:]
            raise RuntimeError(f"backend never listened on :{web_port}\n{tail}")
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            browser = p.chromium.launch()
            ctx = browser.new_context(viewport={"width": 412, "height": 860},
                                      device_scale_factor=2, has_touch=True)
            page = ctx.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: m.type == "error" and errors.append("console: " + m.text))
            page.goto(f"http://127.0.0.1:{web_port}/modern2")
            page.wait_for_function("document.getElementById('screen').dataset.kind", timeout=8000)
            page.wait_for_timeout(600)

            kind = page.evaluate("document.getElementById('screen').dataset.kind")
            title = page.evaluate("document.getElementById('title').textContent")
            shot = OUT / f"{template}.png"
            page.screenshot(path=str(shot))

            # terminal rows (what fakehost/pyte sends)
            rows = page.evaluate("window.__rfDebugRows || null")
            print(f"== {template} ==")
            print(f"kind={kind}  title={title!r}  screenshot={shot}")
            if errors:
                print(f"PAGE ERRORS: {errors}")
            # DOM summary
            summary = page.evaluate("""() => {
                const out = [];
                document.querySelectorAll('#screen .m-pair').forEach(pair => {
                    const label = pair.querySelector('.m-label');
                    const sub = pair.querySelector('.m-sub');
                    const input = pair.querySelector('input');
                    const value = pair.querySelector('.m-value');
                    const lab = label ? label.textContent : '';
                    const sb = sub ? '+' + sub.textContent : '';
                    const inGroup = pair.closest('.m-group-row, .m-bare-group') ? ' [in-group]' : '';
                    if (input) out.push('[input] ' + (lab || '(no label)') + sb + ' w=' + input.maxLength + ' value=' + JSON.stringify(input.value) + inGroup);
                    else if (value) out.push('[data] ' + lab + sb + ' = ' + JSON.stringify(value.textContent) + inGroup);
                });
                document.querySelectorAll('#screen .m-group-values .m-value').forEach(v => out.push('[group-value] ' + JSON.stringify(v.textContent)));
                document.querySelectorAll('#screen .m-kv').forEach(kv => out.push(`[kv] ${kv.textContent.trim()}`));
                document.querySelectorAll('#screen .m-text').forEach(t => out.push(`[text] ${t.textContent.trim()}`));
                document.querySelectorAll('#screen .m-message:not([hidden])').forEach(m => out.push(`[message] ${m.textContent.trim()}`));
                document.querySelectorAll('#screen .m-action').forEach(b => out.push("[action] " + b.dataset.key + ": " + (b.querySelector(".m-action-label")||{}).textContent + " [key=" + (b.querySelector(".m-action-key")||{}).textContent + "]"));
                return out;
            }""")
            if summary:
                for line in summary:
                    print("  " + line)
            # Raw terminal text as pyte sees it (the "terminal original")
            term = page.evaluate("""() => window.__rfSnap ?
                window.__rfSnap.rows.map(r => r.replace(/\\s+$/,'')).join('\\n') : ''""")
            print("  --- terminal rows (pyte) ---")
            for line in term.splitlines():
                print(f"  T|{line}")
            print("  --- web DOM ---")
            dom = page.evaluate("document.getElementById('screen').innerText")
            for line in dom.splitlines():
                if line.strip():
                    print(f"  W|{line.rstrip()}")
            print("  active element:", page.evaluate("document.activeElement?.tagName + (document.activeElement?.dataset?.row ? ' row='+document.activeElement.dataset.row : '')"))
            browser.close()
        return 0
    finally:
        for p in (web, host):
            if p and p.poll() is None:
                p.terminate()
        for p in (web, host):
            if p:
                try:
                    p.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    p.kill()
        for s in (keep1, keep2):
            try:
                s.close()
            except OSError:
                pass


if __name__ == "__main__":
    sys.exit(main())