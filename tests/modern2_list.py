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
        # Real RF app screens, as the test host tags them AND as production
        # paints them (no "XX#" on the title, no "ZZ" on the status bar): the
        # title never repeats in the body, the status bar becomes key buttons,
        # a message is a dialog and a list is a list.
        probe3 = page.evaluate("""() => {
            const pad = (o) => { const r = Array(25).fill(''); Object.keys(o).forEach(k => r[k] = o[k]); return r; };
            const draw = (rows, cursor) => {
                const root = document.createElement('div'), title = document.createElement('h1');
                const kind = WebTRFParser.render(root, { rows: pad(rows), cursor }, { titleEl: title });
                return { kind, title: title.textContent, body: root.querySelector('.m-body').textContent,
                         keys: [...root.querySelectorAll('.m-action')].map(a => a.dataset.key + ' ' + a.querySelector('.m-action-label').textContent),
                         msg: root.querySelector('.m-message').hidden ? '' : root.querySelector('.m-message').textContent,
                         items: [...root.querySelectorAll('.m-list-row')].map(r => r.textContent.trim()),
                         dialog: (root.querySelector('.m-dialog-text') || {}).textContent || '' };
            };
            const form = { 2: 'Su.Albaran   [          ]', 3: 'Pedido       [          ]', 10: 'Recepcionar(S/N)      [ ]' };
            const list = { 1: ' 000001 01/01/26', 2: ' 000002 02/01/26' };
            const info = { 1: 'No hay preparaciones', 2: 'pendientes' };
            return {
                formTest: draw(Object.assign({ 0: 'E2#  Seleccionar Albaran', 11: 'ZZ1Buscar 2Listado' }, form), [2, 14]),
                formProd: draw(Object.assign({ 0: '     Seleccionar Albaran', 11: 'F1-Buscar F2-Listado' }, form), [2, 14]),
                listTest: draw(Object.assign({ 0: 'L3# Seleccionar Inventario', 11: 'ZZEnter' }, list), [2, 0]),
                listProd: draw(Object.assign({ 0: '    Seleccionar Inventario', 11: 'Enter' }, list), [2, 0]),
                infoTest: draw(Object.assign({ 0: 'M0#         Info', 11: 'ZZ' }, info), [1, 0]),
                infoProd: draw(Object.assign({ 0: '            Info' }, info), [1, 0]),
                menuTest: draw({ 0: 'MU#       Principal', 1: '1. Entradas', 2: '9. Salir', 11: 'ZZoperario1' }, [11, 15]),
                menuProd: draw({ 0: '          Principal', 1: '1. Entradas', 2: '9. Salir', 11: 'operario1' }, [11, 15]),
                listStatusProd: draw(Object.assign({ 0: '    Seleccionar Inventario', 11: 'Albaran no existe' }, list), [1, 0]),
                errDialog: (() => { const root = document.createElement('div');
                    WebTRFParser.render(root, { rows: pad({ 0: 'ME#         ERROR', 1: 'Fallo de proceso' }), cursor: [1, 0] }, {});
                    const d = root.querySelector('.m-dialog'); return d.className + '|' + d.getAttribute('role'); })(),
                errTest: draw(Object.assign({ 0: 'E2#  Seleccionar Albaran', 11: '#Albaran no existe' }, form), [2, 14]),
            };
        }""")
        # Option picker with a pager row: "<ENTER>-Mas..." is a button, not a data field.
        pager = page.evaluate("""() => {
            const rows = Array(25).fill(''); const sent = [];
            rows[0] = 'L1#      Motivo'; rows[1] = '1.- Inventario'; rows[2] = '2.- Perdida (-)'; rows[9] = '<ENTER>-Mas...';
            rows[10] = '            Opcion   [  ]'; rows[11] = 'ZZEsc-Salir';
            const root = document.createElement('div');
            const kind = WebTRFParser.render(root, { rows, cursor: [10, 24] }, { send: m => sent.push(m) });
            const b = root.querySelector('.m-pager'); b.click();
            return { kind, text: b.textContent, sent, values: root.querySelectorAll('.m-value').length };
        }""")
        assert pager == {"kind": "form", "text": "Mas...", "sent": [{"type": "key", "name": "ENTER"}], "values": 0}, pager
        for name in ("formTest", "formProd"):
            f = probe3[name]
            assert f["kind"] == "form" and f["title"] == "Seleccionar Albaran", (name, f)
            assert "Seleccionar Albaran" not in f["body"] and "#" not in f["body"], (name, f)
            assert f["keys"] == ["F1 Buscar", "F2 Listado"] and f["msg"] == "", (name, f)
        for name in ("listTest", "listProd"):
            l = probe3[name]
            assert l["kind"] == "list" and l["items"] == ["000001 01/01/26", "000002 02/01/26"], (name, l)
            assert l["title"] == "Seleccionar Inventario" and l["msg"] == "" and l["keys"] == [], (name, l)
        for name in ("infoTest", "infoProd"):
            i = probe3[name]
            assert i["kind"] == "message" and i["dialog"] == "No hay preparaciones pendientes" and i["title"] == "Info", (name, i)
        for name in ("menuTest", "menuProd"):
            assert probe3[name]["kind"] == "menu" and probe3[name]["msg"] == "operario1" and probe3[name]["title"] == "Principal", (name, probe3[name])
        # production: unmarked text on the status bar of a list is a message, never a row
        ls = probe3["listStatusProd"]
        assert ls["kind"] == "list" and len(ls["items"]) == 2 and ls["msg"] == "Albaran no existe", ls
        assert "is-error" in probe3["errDialog"] and probe3["errDialog"].endswith("|alert"), probe3["errDialog"]
        assert probe3["errTest"]["msg"] == "Albaran no existe", probe3["errTest"]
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
        # A field followed by description rows keeps room for a 13-digit code
        # beside its label, and an error is on screen even on a tall form.
        page.set_viewport_size({"width": 380, "height": 640})
        geo = page.evaluate("""() => {
            const rows = Array(25).fill('');
            Object.assign(rows, { 0: 'E5#    Recibir linea', 1: 'Referencia[8400001234567]', 2: '<CUADERNO A5 RAYAS      >', 3: '<TAPA DURA AZUL         >',
                4: '-------------------------', 5: 'Pedida       <240       >', 6: 'Recibida     [          ]', 7: 'Lote         [          ]',
                8: 'Ubicacion    <A-01-03   >', 10: 'Confirmar(S/N)        [ ]', 11: '#Referencia no existe' });
            const root = document.getElementById('screen');
            WebTRFParser.render(root, { rows, cursor: [1, 11] }, {});
            root.scrollTop = 0;
            const box = (q) => root.querySelector(q).getBoundingClientRect(), i = root.querySelector('.m-input');
            return { cut: i.scrollWidth - i.clientWidth, sameLine: box('.m-label').bottom > box('.m-input').top,
                     tall: root.scrollHeight > root.clientHeight, below: box('.m-message').bottom - root.getBoundingClientRect().bottom };
        }""")
        assert geo["tall"] and geo["cut"] <= 0 and geo["sameLine"] and geo["below"] <= 0, geo
        # S/N only work while the host cursor is on their field, also after a
        # reconnection; then no other input takes the focus.
        sn = page.evaluate("""() => {
            const rows = Array(25).fill('');
            Object.assign(rows, { 0: 'E2#  Seleccionar Albaran', 2: 'Su.Albaran   [0000104025]', 10: 'Recepcionar(S/N)      [ ]' });
            const root = document.getElementById('screen'), draw = (cursor) => {
                const sent = [];
                WebTRFParser.render(root, { rows, cursor }, { send: m => sent.push(m.text) });
                root.querySelectorAll('.m-sn-btn').forEach(b => b.click());
                return sent;
            };
            return { away: draw([2, 14]), on: draw([10, 23]) };
        }""")
        assert sn == {"away": [], "on": ["S", "N"]}, sn
        snap = lambda r, c: page.evaluate("""(cursor) => {
            const rows = Array(25).fill('');
            Object.assign(rows, { 0: 'E2#  Seleccionar Albaran', 2: 'Su.Albaran   [0000104025]', 10: 'Recepcionar(S/N)      [ ]' });
            rfSocket.onmessage({ data: JSON.stringify({ type: 'screen', rows, cursor }) });
            return { off: document.querySelectorAll('.m-sn-btn:disabled').length, focus: document.activeElement.tagName };
        }""", [r, c])
        assert snap(10, 23) == {"off": 0, "focus": "BODY"}
        assert snap(2, 14) == {"off": 2, "focus": "INPUT"}
        # the socket drops and comes back before the host repaints
        assert page.evaluate("""() => { rfSocket.onclose({}); rfSocket.onopen();
            return [document.querySelectorAll('.m-sn-btn:disabled').length, document.querySelector('.m-input').readOnly]; }""") == [2, False]
        assert not errors, errors
        browser.close()
    print("modern2 list OK")
finally:
    web.terminate(); host.terminate()
