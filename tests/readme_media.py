#!/usr/bin/env python3
"""Regenerates every image and the video of README.md.

    python tests/readme_media.py            # everything
    python tests/readme_media.py stills     # screenshots + cover only
    python tests/readme_media.py video      # demo.mp4 + demo.gif only

Needs: backend requirements, playwright, Pillow and ffmpeg (env PW_CHROMIUM =
browser binary, optional). Output: 02-DOCS/wiki/ftd/img/readme/.

The Telnet host below is scripted: it paints the same screen layouts as the
real RF app, with INVENTED data. Never point this at a real warehouse host:
the repository is public.
"""
import asyncio
import base64
import io
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "02-DOCS" / "wiki" / "ftd" / "img" / "readme"
HOST_PORT, WEB_PORT = 2963, 2973
BASE = f"http://127.0.0.1:{WEB_PORT}"
PHONE = {"width": 380, "height": 760}

# ------------------------------------------------------------- scripted host

MENUS = {
    "principal": ("Principal", ["1. Entradas", "2. Salidas", "3. Inventario", "4. Reposiciones", "5. Utilidades", "9. Salir"]),
    "entradas": ("Entradas", ["1. Recepcion albaran", "2. Devoluciones", "3. Destino palet", "9. Salir"]),
}
NEXT = {("principal", "1"): "entradas", ("principal", "3"): "inventario", ("entradas", "1"): "albaran", ("entradas", "9"): "principal"}
LISTS = {
    "proveedores": ("L2#     Sel.Proveedor", ["PAPELERA NORTE", "GRAFICAS DEL SUR", "EMBALAJES LUNA", "TINTAS IRIS"]),
    "albaranes": ("L2#     Sel.Albaran", ["0000104%03d %02d/01/26" % (i * 7 + 11, i + 2) for i in range(10)]),
    "inventario": ("L3# Seleccionar Inventario", ["000%03d %02d/01/26" % (i + 41, i + 5) for i in range(5)]),
}
LINE = "-" * 25
SEQ = {"\x1bOA": "UP", "\x1b[A": "UP", "\x1bOB": "DOWN", "\x1b[B": "DOWN", "\x1bOP": "F1", "\r": "ENTER", "\x1b": "ESC"}
SEQ_RE = re.compile("|".join(re.escape(k) for k in sorted(SEQ, key=len, reverse=True)) + "|[^\x1b\r]+")


class Host:
    start = "login"  # state of the next connection: a still opens right on its screen

    def __init__(self):
        self.go(Host.start)

    def go(self, state):
        self.state, self.cur, self.foot = state, 0, ""
        self.val = {}
        if state == "albaran_lleno":
            self.state, self.val = "albaran", {"alb": "0000104025", "ped": "000482", "num": "000482"}
        if state in ("linea_error", "linea_llena"):
            self.state = "linea"
            if state == "linea_error":
                self.foot = "#Referencia 999 no existe"
            else:
                self.article()

    def article(self):
        self.val = {"ref": "8400001234567", "d1": "CUADERNO A5 RAYAS", "d2": "TAPA DURA AZUL", "ped": "240", "ubc": "A-01-03"}
        self.cur = 1

    def field(self, key, width):
        return self.val.get(key, "").ljust(width)[:width]

    def fields(self):  # (key, row, col) of the editable fields, in host order
        return {"login": [("op", 3, 1), ("pas", 7, 13), ("ok", 10, 23)],
                "albaran": [("alb", 2, 14), ("ped", 3, 14), ("sn", 10, 23)],
                "linea": [("ref", 1, 11), ("rec", 6, 14), ("lot", 7, 14), ("sn", 10, 23)]}.get(self.state, [])

    def rows(self):
        f, s = self.field, self.state
        if s in MENUS:
            return ["MU#" + MENUS[s][0].center(20)] + MENUS[s][1], "ZZoperario demo", (11, 15)
        if s in LISTS:
            return [LISTS[s][0]] + [" " + i for i in LISTS[s][1]], "ZZEnter", (1 + self.cur, 0)
        if s == "aviso":
            return ["M0#         Info", "Linea recibida:", "24 uds en A0103"], "ZZ", (1, 0)
        if s == "login":
            body = ["L0#      Terminal RF", "", "Login operario :", f"[{f('op', 16)}]", f"<{f('nom', 23)}>", "", LINE,
                    f"Password:   [{f('pas', 11)}]", LINE, "", f"Confirmar ...  :      [{f('ok', 1)}]"]
        elif s == "albaran":
            body = ["E2#  Seleccionar Albaran", "", f"Su.Albaran   [{f('alb', 10)}]", f"Pedido       [{f('ped', 10)}]", "",
                    f"Albaran      <{f('num', 10)}>", "", "", "", "", f"Recepcionar(S/N)      [{f('sn', 1)}]"]
        else:
            body = ["E5#    Recibir linea", f"Referencia[{f('ref', 13)}]", f"<{f('d1', 23)}>", f"<{f('d2', 23)}>", LINE,
                    f"Pedida       <{f('ped', 10)}>", f"Recibida     [{f('rec', 10)}]", f"Lote         [{f('lot', 10)}]",
                    f"Ubicacion    <{f('ubc', 10)}>", LINE, f"Confirmar(S/N)        [{f('sn', 1)}]"]
        _, r, c = self.fields()[self.cur]
        foot = self.foot or {"login": "F1-Password", "albaran": "F1-Buscar F2-Listado", "linea": "F1-Info F2-Lotes"}[s]
        return body, foot, (r, c + len(self.val.get(self.fields()[self.cur][0], "")))

    def screen(self):
        rows, foot, (r, c) = self.rows()
        out = "\x1b[H\x1b[2J" + "".join(f"\x1b[{i + 1};1H{t}" for i, t in enumerate(rows))
        return out + f"\x1b[12;1H{foot}\x1b[{r + 1};{c + 1}H"

    def feed(self, data):
        for part in SEQ_RE.findall(data):
            before = self.state
            self.key(SEQ[part]) if part in SEQ else self.text(part)
            if self.state != before and part not in SEQ:
                return  # a menu digit: its trailing Enter is not for the next screen

    def text(self, t):
        if self.state in MENUS:
            if (self.state, t[0]) in NEXT:
                self.go(NEXT[self.state, t[0]])
        elif self.fields():
            key = self.fields()[self.cur][0]
            self.val[key] = "*" * len(t) if key == "pas" else self.val.get(key, "") + t

    def key(self, k):
        s = self.state
        if s in LISTS:
            n = len(LISTS[s][1])
            if k in ("UP", "DOWN"):
                self.cur = max(0, min(n - 1, self.cur + (1 if k == "DOWN" else -1)))
            elif k == "ENTER":
                self.go({"proveedores": "albaranes", "albaranes": "albaran_lleno"}.get(s, "principal"))
            elif k == "ESC":
                self.go("principal" if s == "inventario" else "albaran")
        elif k == "ESC":
            self.go({"albaran": "entradas", "linea": "albaran"}.get(s, "principal"))
        elif s == "albaran" and k == "F1":
            self.go("proveedores")
        elif s == "aviso" and k == "ENTER":
            self.go("principal")
        elif self.fields() and k == "ENTER":
            self.enter(self.fields()[self.cur][0])

    def enter(self, key):
        self.foot = ""
        v = self.val.get(key, "")
        if key == "op":
            self.val["nom"], self.cur = "OPERARIO DEMO", 1
        elif key == "pas":
            self.val["ok"], self.cur = "S", 2
        elif key == "ok":
            self.go("principal")
        elif key == "ref" and not v.startswith("84"):
            self.val, self.foot = {}, f"#Referencia {v} no existe"
        elif key == "ref":
            self.article()
        elif key == "sn" and v.upper() == "S":
            self.go("linea" if self.state == "albaran" else "aviso")
        else:
            self.cur = min(self.cur + 1, len(self.fields()) - 1)


async def serve(reader, writer):
    host = Host()
    writer.write(host.screen().encode("latin-1"))
    while data := await reader.read(512):
        host.feed(data.decode("latin-1"))
        writer.write(host.screen().encode("latin-1"))
        await writer.drain()
    writer.close()


# ------------------------------------------------------------------- stills

STILLS = [  # file, path, host state, theme, action after load
    ("m2-login", "/modern2", "login", "dark", None),
    ("m2-menu", "/modern2", "principal", "dark", None),
    ("m2-formulario", "/modern2", "albaran_lleno", "dark", None),
    ("m2-lista", "/modern2", "albaranes", "dark", "list"),
    ("m2-error", "/modern2", "linea_error", "dark", None),
    ("m2-aviso", "/modern2", "aviso", "dark", None),
    ("m2-ajustes", "/modern2", "principal", "dark", "settings"),
    ("m2-tema-oscuro", "/modern2", "linea_llena", "dark", None),
    ("m2-tema-claro", "/modern2", "linea_llena", "light", None),
    ("m2-tema-sol", "/modern2", "linea_llena", "sun", None),
    ("modo-velocity", "/", "albaran_lleno", "dark", None),
    ("modo-modern", "/modern", "albaran_lleno", "dark", None),
]


def save_phone(png, name):
    """Rounded corners on transparency: it sits well on GitHub's light and dark pages."""
    img = Image.open(io.BytesIO(png)).convert("RGBA")
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, img.width - 1, img.height - 1), 44, fill=255)
    img.putalpha(mask)
    ImageDraw.Draw(img).rounded_rectangle((1, 1, img.width - 2, img.height - 2), 43, outline=(90, 98, 106, 255), width=3)
    img.save(OUT / f"{name}.webp", quality=88, method=6)


async def stills(browser):
    for name, path, state, theme, action in STILLS:
        Host.start = state
        ctx = await browser.new_context(viewport=PHONE, device_scale_factor=2, has_touch=True, is_mobile=True,
                                        reduced_motion="reduce")
        await ctx.add_init_script(f"localStorage.setItem('rf_visual_theme','{theme}')")
        page = await ctx.new_page()
        await page.goto(BASE + path)
        await page.wait_for_timeout(1800)
        if action == "list":
            await page.locator(".m-list-row").nth(3).tap()
        elif action == "settings":
            await page.tap("#settings-open")
        await page.wait_for_timeout(700)
        save_phone(await page.screenshot(), name)
        await ctx.close()
        print("still", name)

    page = await browser.new_page(viewport={"width": 1280, "height": 640}, device_scale_factor=2)
    shots = [base64.b64encode((OUT / f"{n}.webp").read_bytes()).decode() for n in ("m2-menu", "m2-tema-oscuro", "m2-lista")]
    await page.set_content(COVER.replace("%ICON%", ICON).replace("%A%", shots[0]).replace("%B%", shots[1]).replace("%C%", shots[2]))
    await page.wait_for_timeout(500)
    Image.open(io.BytesIO(await page.screenshot())).convert("RGB").save(OUT / "portada.webp", quality=90, method=6)
    await page.close()
    print("still portada")


ICON = """<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#ffc21a"/>
<path d="M17 16v32M23 16v32M27 16v32M33 16v32M40 16v32M44 16v32M49 16v32" stroke="#14171a" stroke-width="3"/></svg>"""

COMMON = """*{box-sizing:border-box;margin:0}body{font-family:'Inter','Segoe UI',sans-serif;color:#f1f3f2;overflow:hidden;
background:radial-gradient(70% 90% at 0% 0%,rgba(255,194,26,.20),transparent 60%),radial-gradient(60% 80% at 100% 100%,rgba(56,148,212,.24),transparent 60%),#0d1013}"""

COVER = "<style>" + COMMON + """
main{width:1280px;height:640px;position:relative}
.copy{position:absolute;left:72px;top:150px;width:520px}
.copy svg{width:72px;height:72px;display:block;margin-bottom:28px}
h1{font-size:70px;line-height:.98;letter-spacing:-.045em;font-weight:800}
p{margin-top:24px;font-size:25px;line-height:1.4;color:#b9c0c5;max-width:470px}
img{position:absolute;filter:drop-shadow(0 28px 44px rgba(0,0,0,.6))}
.a{left:592px;top:104px;width:232px}.c{left:1034px;top:104px;width:232px}.b{left:800px;top:58px;width:258px}
</style><main><div class="copy">%ICON%<h1>RF Web Bridge</h1><p>La aplicación RF del almacén, por fin táctil. Sin tocar el host.</p></div>
<img class="a" src="data:image/webp;base64,%A%"><img class="c" src="data:image/webp;base64,%C%"><img class="b" src="data:image/webp;base64,%B%"></main>"""

# -------------------------------------------------------------------- video

STAGE = "<!doctype html><meta charset=utf-8><style>" + COMMON + """
main{width:1280px;height:800px;position:relative}
.cap{position:absolute;left:72px;top:64px;width:650px;height:150px}
.cap b{display:block;font-size:44px;line-height:1.08;letter-spacing:-.03em;font-weight:800}
.cap span{display:block;margin-top:12px;font-size:22px;line-height:1.4;color:#b9c0c5}
.tty{position:absolute;left:72px;top:250px;width:650px;height:478px;border-radius:14px;background:#050607;border:1px solid #30363c;overflow:hidden}
.tty i{display:block;padding:12px 18px;font:600 15px 'Inter';color:#98a1a8;border-bottom:1px solid #22272c}
.tty pre{padding:16px 20px;font:600 22px/1.42 'DejaVu Sans Mono',monospace;color:#7ee28f}
.tty u{background:#7ee28f;color:#050607;text-decoration:none}
.phone{position:absolute;left:800px;top:20px;width:400px;height:760px;border-radius:44px;background:#050607;padding:10px;border:1px solid #434b53;
box-shadow:0 30px 60px rgba(0,0,0,.55)}
iframe{width:380px;height:740px;border:0;border-radius:34px;display:block}
#dot{position:absolute;width:52px;height:52px;margin:-26px;border-radius:50%;background:rgba(255,255,255,.35);border:3px solid #fff;opacity:0;pointer-events:none;
transition:left .32s cubic-bezier(.3,.7,.2,1),top .32s cubic-bezier(.3,.7,.2,1),opacity .15s,transform .12s}
#dot.on{opacity:1}#dot.down{transform:scale(.7);background:rgba(255,194,26,.75)}
</style><main><div class=cap><b id=t></b><span id=s></span></div>
<div class=tty><i>Lo que envía el host por Telnet</i><pre id=tty></pre></div>
<div class=phone><iframe id=f src="/modern2"></iframe></div><div id=dot></div></main><script>
const esc=c=>({'<':'&lt;','>':'&gt;','&':'&amp;'}[c]||c);let seen;
setInterval(()=>{const s=document.getElementById('f').contentWindow.__rfSnap;if(!s||s===seen)return;seen=s;
document.getElementById('tty').innerHTML=s.rows.slice(0,12).map((r,y)=>[...r.slice(0,40)].map((c,x)=>y===s.cursor[0]&&x===s.cursor[1]?'<u>'+esc(c)+'</u>':esc(c)).join('')).join('\\n')},40);
</script>"""


async def video(browser):
    Host.start = "login"
    ctx = await browser.new_context(viewport={"width": 1280, "height": 800}, has_touch=True)
    await ctx.add_init_script("localStorage.setItem('rf_visual_theme','dark');"
                              "Element.prototype.requestFullscreen = () => Promise.resolve()")
    page = await ctx.new_page()

    async def stage(route):
        await route.fulfill(content_type="text/html", body=STAGE)
    await page.route("**/escena", stage)
    await page.goto(BASE + "/escena")
    app = page.frame_locator("#f")
    await app.locator(".m-form").wait_for()

    tmp = Path(tempfile.mkdtemp())
    frames = []
    cdp = await ctx.new_cdp_session(page)

    async def on_frame(ev):
        f = tmp / f"{len(frames):05d}.jpg"
        f.write_bytes(base64.b64decode(ev["data"]))
        frames.append((f, ev["metadata"]["timestamp"]))
        await cdp.send("Page.screencastFrameAck", {"sessionId": ev["sessionId"]})
    cdp.on("Page.screencastFrame", lambda ev: asyncio.ensure_future(on_frame(ev)))

    async def say(title, sub):
        await page.evaluate("([t, s]) => { document.getElementById('t').textContent = t; document.getElementById('s').textContent = s; }", [title, sub])

    async def tap(loc, wait=900):
        box = await loc.bounding_box()
        x, y = box["x"] + min(box["width"] / 2, 150), box["y"] + box["height"] / 2
        await page.evaluate("([x, y]) => { const d = document.getElementById('dot'); d.style.left = x + 'px'; d.style.top = y + 'px'; d.classList.add('on'); }", [x, y])
        await page.wait_for_timeout(420)
        await page.evaluate("document.getElementById('dot').classList.add('down')")
        await page.wait_for_timeout(110)
        await page.touchscreen.tap(x, y)
        await page.wait_for_timeout(130)
        await page.evaluate("document.getElementById('dot').classList.remove('down', 'on')")
        await page.wait_for_timeout(wait)

    async def typed(text, wait=700, delay=70):
        await page.keyboard.type(text, delay=delay)
        await page.wait_for_timeout(180)
        await page.keyboard.press("Enter")
        await page.wait_for_timeout(wait)

    row = lambda i: app.locator(".m-list-row").nth(i)
    tile = lambda i: app.locator(".m-tile").nth(i)

    await say("Entra con tu operario", "La misma aplicación RF de siempre, con campos de verdad.")
    await page.wait_for_timeout(400)
    await cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 95})
    await page.wait_for_timeout(900)
    await typed("7")
    await typed("demo")
    await tap(app.locator('#keybar [data-key="ENTER"]'), 800)
    await say("Los menús son botones", "Se tocan con guantes: 48 px como mínimo.")
    await page.wait_for_timeout(700)
    await tap(tile(0), 700)
    await tap(tile(0), 700)
    await say("Busca sin teclear", "F1 abre el listado del host. Un toque marca la fila y otro la elige.")
    await page.wait_for_timeout(500)
    await tap(app.locator('.m-action[data-key="F1"]'), 800)
    await tap(row(2), 700)
    await tap(row(2), 800)
    await tap(row(4), 700)
    await tap(row(4), 900)
    # S goes wherever the host cursor is: walk the two fields first, like an operator
    await tap(app.locator('#keybar [data-key="ENTER"]'), 450)
    await tap(app.locator('#keybar [data-key="ENTER"]'), 450)
    await tap(app.locator(".m-sn-btn.is-yes"), 700)
    await say("Los errores se ven a la primera", "Aviso rojo siempre a la vista, vibración y pitido.")
    await page.wait_for_timeout(300)
    await typed("999", 1500, 110)
    await say("Escanea, cuenta y confirma", "El lector de códigos escribe en el campo activo.")
    await typed("8400001234567", 900, 12)
    await typed("24", 600, 130)
    await typed("L2601", 600, 90)
    await tap(app.locator(".m-sn-btn.is-yes"), 1100)
    await say("Línea recibida", "El host nunca supo que había una web delante.")
    await page.wait_for_timeout(1900)
    await cdp.send("Page.stopScreencast")
    state = await app.locator("#screen").get_attribute("data-kind")
    await page.wait_for_timeout(200)
    assert state == "message", f"the walk-through ended on {state!r}, not on the final notice"

    lst = tmp / "frames.txt"
    end = frames[-1][1] + 1.2
    lst.write_text("".join(f"file '{f}'\nduration {max(b - a, .001):.4f}\n" for (f, a), b in zip(frames, [t for _, t in frames[1:]] + [end]))
                   + f"file '{frames[-1][0]}'\n")
    src = ["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lst)]
    subprocess.run(src + ["-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-crf", "21", "-preset", "slow", "-movflags", "+faststart",
                          str(OUT / "demo.mp4")], check=True)
    subprocess.run(src + ["-vf", "fps=10,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];"
                          "[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle", str(OUT / "demo.gif")], check=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-sseof", "-0.5", "-i", str(OUT / "demo.mp4"), "-frames:v", "1",
                    str(OUT / "demo-poster.webp")], check=True)
    shutil.rmtree(tmp)
    await ctx.close()
    print(f"video {end - frames[0][1]:.1f} s, {len(frames)} frames")


async def main():
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    OUT.mkdir(parents=True, exist_ok=True)
    host = await asyncio.start_server(serve, "127.0.0.1", HOST_PORT)
    web = subprocess.Popen([sys.executable, "backend/main.py", "-H", "127.0.0.1", "-p", str(HOST_PORT), "--listen-host", "127.0.0.1",
                            "--listen-port", str(WEB_PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    try:
        await asyncio.sleep(3)
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(executable_path=os.environ.get("PW_CHROMIUM"))
            if what in ("all", "stills"):
                await stills(browser)
            if what in ("all", "video"):
                await video(browser)
            await browser.close()
    finally:
        web.terminate()
        host.close()


asyncio.run(main())
