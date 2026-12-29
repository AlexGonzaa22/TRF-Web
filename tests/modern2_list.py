#!/usr/bin/env python3
"""/modern2: a host list (L2#/L3#) is a selectable, scrollable list.

    python tests/modern2_list.py     (venv in /tmp/trfvenv, optional env PW_CHROMIUM)

Walks fakehost to its L2# list and checks: every item is a row, the key
hints are footer buttons (not rows), a tap moves the HOST selection, the
selected row stays in view after the repaint, and arrow keys reach the host.
"""
import os
import subprocess
import sys

from touch_audit import ROOT, VENV, free_port, wait_listener

fake_port, k1 = free_port(2923)
web_port, k2 = free_port(2933)
k1.close(); k2.close()
host = subprocess.Popen([f"{VENV}/bin/python", "tests/fakehost.py", str(fake_port)], cwd=ROOT,
                        stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
web = subprocess.Popen([f"{VENV}/bin/python", "backend/main.py", "-H", "127.0.0.1", "-p", str(fake_port),
                        "--listen-port", str(web_port)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
try:
    assert wait_listener(web_port), "backend never listened"
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("PW_CHROMIUM"))
        page = browser.new_context(viewport={"width": 380, "height": 844}, has_touch=True, is_mobile=True).new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"http://127.0.0.1:{web_port}/modern2")

        def kind(k):
            page.wait_for_function("k => document.getElementById('screen').dataset.kind === k", arg=k, timeout=8000)

        def selected(i):
            page.wait_for_function(
                "i => { const r = document.querySelectorAll('.m-list-row')[i]; return r && r.classList.contains('is-selected'); }",
                arg=i, timeout=8000)

        kind("prompt"); page.fill("#m-cmd-t", "operario"); page.keyboard.press("Enter")
        page.wait_for_selector("#m-cmd-s"); page.fill("#m-cmd-s", "secreto"); page.keyboard.press("Enter")
        kind("pointer"); page.locator(".m-list-row.is-selected").click()
        kind("menu"); page.locator(".m-tile").nth(2).click()
        kind("list")

        rows = page.locator(".m-list-row")
        assert rows.count() == 23, rows.count()
        assert page.locator(".m-terminal").count() == 0, "no terminal dump on a list"
        assert page.locator('.m-action[data-key="F3"]').count() == 1, "F3-Salir is a footer button"
        assert not any("Salir" in t for t in rows.all_inner_texts()), "key hints are not list rows"
        # A row that merely CONTAINS a key name is still a list row, and a host
        # message on a list is shown (rows 1-10 are never dropped).
        probe = page.evaluate("""() => {
            const rows = Array(25).fill('');
            rows[0] = 'L2#PRUEBA'; rows[1] = 'UBIC F1-02-03   12 UD'; rows[2] = 'F2 ALMACEN NORTE';
            rows[3] = 'PALET ESC 4'; rows[4] = '@No hay ubicacion'; rows[11] = 'F3-Salir ESC-Volver'; rows[12] = '@Error de host';
            const root = document.createElement('div');
            WebTRFParser.render(root, { rows, cursor: [1, 0] }, {});
            return { rows: [...root.querySelectorAll('.m-list-row')].map(r => r.textContent),
                     keys: [...root.querySelectorAll('.m-action')].map(a => a.dataset.key),
                     msg: root.querySelector('.m-message').textContent };
        }""")
        assert probe["rows"] == ["UBIC F1-02-03   12 UD", "F2 ALMACEN NORTE", "PALET ESC 4", "@No hay ubicacion"], probe
        assert probe["keys"] == ["F3", "ESC"] and "Error de host" in probe["msg"], probe
        # Row 11 is the footer row whatever the separator; and with the host
        # cursor off the list a tap must send NOTHING (ENTER would open an
        # item the operator did not choose).
        probe2 = page.evaluate("""() => {
            const rows = Array(25).fill('');
            rows[0] = 'L2#PRUEBA'; rows[1] = 'UNO'; rows[2] = 'DOS'; rows[11] = 'F3 Salir';
            const root = document.createElement('div'), sent = [];
            WebTRFParser.render(root, { rows, cursor: [0, 0] }, { send: m => sent.push(m) });
            root.querySelectorAll('.m-list-row')[1].click();
            return { rows: [...root.querySelectorAll('.m-list-row')].map(r => r.textContent),
                     keys: [...root.querySelectorAll('.m-action')].map(a => a.dataset.key), sent };
        }""")
        assert probe2 == {"rows": ["UNO", "DOS"], "keys": ["F3"], "sent": []}, probe2
        selected(0)

        rows.nth(20).tap()                       # far below the fold: host moves 20 rows
        selected(20)
        page.wait_for_timeout(300)
        box = rows.nth(20).bounding_box()
        screen = page.locator("#screen").bounding_box()
        assert box["y"] >= screen["y"] and box["y"] + box["height"] <= screen["y"] + screen["height"] + 1, \
            "selected row must stay visible after the repaint"
        page.keyboard.press("ArrowUp")           # arrows go to the host, not to the scroll
        selected(19)
        page.keyboard.press("Enter")             # host: ENTER on a row = choose it
        kind("menu")
        assert not errors, errors
        browser.close()
    print("modern2 list OK")
finally:
    web.terminate(); host.terminate()
