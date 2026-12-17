"""Simulated RF Telnet host for local UI tests (no WSL needed).

    python tests/fakehost.py [port] [--wmb]     # default port 2323

Default mode covers every /modern screen kind: login prompt -> password ->
"->" branch list -> MU# menu -> PR# form (fields, <data>, @error footer) and
L2# list.

--wmb mode simulates the real WMB warehouse host: number-key menus (as in
menu.xml) and screen templates loaded from tests/plantillas/wmb/ (the same
[field] / <data> layouts /modern renders). Flow: login -> Principal menu ->
1 Entradas -> 1 Recepcion Pedido (s_entsel.v1) -> Enter on the order number
(s_entlin.v6 line entry) -> Enter/Confirmar -> back to the menu.

Not a substitute for the live host (constitution 3); it is a smoke fixture.
"""
import asyncio
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
WMB_TEMPLATES = os.path.join(HERE, "plantillas", "wmb")

ITEMS = ["UBIC A-01-01  12 uds", "UBIC A-01-02   4 uds", "UBIC B-03-07  30 uds", "UBIC C-10-02   1 uds"]
ITEMS += ["UBIC D-04-%02d  %d uds" % (i, i * 3) for i in range(20)]  # lista larga: fuerza scroll
BRANCHES = ["V3_2_DEVELOP", "V4_0_DEVELOP", "salir"]

# Menus of the real WMB host (menu.xml): the number key selects the option.
WMB_MENUS: dict = {
    "principal": {
        "title": "MENU PRINCIPAL",
        "options": [("1", "Entradas"), ("2", "Salidas"), ("3", "Produccion"),
                    ("4", "Movimientos"), ("5", "Inventario"), ("6", "Utilidades"),
                    ("7", "Plantillas"), ("9", "Salir")],
        "next": {"1": "entradas", "7": "plantillas"},
    },
    "entradas": {
        "title": "ENTRADAS",
        "options": [("1", "Recepcion Pedido"), ("2", "Entrada produccion"),
                    ("3", "Devolucion de cliente"), ("4", "Destino palet"),
                    ("9", "Salir")],
        "next": {"1": "recepcion"},
    },
}

WMB_PEDIDO = "1234567890"  # fake order number loaded when Enter is pressed

# Catalogo de plantillas wmb disponibles (s_*.v1), ordenadas por nombre.
def wmb_templates():
    try:
        return sorted(f for f in os.listdir(WMB_TEMPLATES) if f.endswith(".v1"))
    except OSError:
        return []


def at(r, c, t):
    return f"\x1b[{r + 1};{c + 1}H{t}"


def cls():
    return "\x1b[H\x1b[2J"


def template(name):
    """Loads a WMB screen template, normalising CRLF to LF."""
    path = os.path.join(WMB_TEMPLATES, name)
    with open(path, "r", encoding="latin-1") as f:
        return f.read().replace("\r\n", "\n").replace("\r", "\n").rstrip("\n")


class Host:
    def __init__(self, wmb=False):
        self.wmb = wmb
        self.state = "login"
        self.cur = 0
        self.line = b""
        self.error = ""
        self.ubic = ""
        # WMB state
        self.menu = "principal"
        self.pedido = ""
        self.plantilla_idx = 0   # indice en wmb_templates()
        self.plantillas_page = 0 # pagina del catalogo (10 por pagina)

    def screen(self):
        return self.screen_wmb() if self.wmb else self.screen_legacy()

    def screen_legacy(self):
        s = self.state
        if s == "login":
            return "Ubuntu 22.04.5 LTS\r\nALMACEN-SIS01 login: "
        if s == "password":
            return "Password: "
        if s == "branch":
            out = cls() + "Selecciona el branch:\r\n\r\n"
            for i, b in enumerate(BRANCHES):
                out += ("-> " if i == self.cur else "   ") + b + "\r\n"
            return out + at(2 + self.cur, 0, "")
        if s == "menu":
            out = cls() + at(0, 0, "MU#MENU PRINCIPAL")
            for i, t in enumerate(["1 Entradas", "2 Salidas", "3 Inventario", "4 Consultas"]):
                out += at(1 + i, 0, t)
            return out + at(11, 0, "ESC-Salir") + at(1, 0, "")
        if s == "form":
            out = cls() + at(0, 0, "PR#ENTRADA MERCANCIA")
            out += at(2, 0, "Articulo:<12345678>")
            out += at(3, 0, "Desc: TORNILLO M8 x 40")
            out += at(5, 0, "Ubic:[" + self.ubic.ljust(10)[:10] + "]")
            out += at(6, 0, "Cant:[     ] Lote:[        ]")
            out += at(8, 0, "-" * 20)
            out += at(9, 0, "Pendiente: 120 uds")
            out += at(11, 0, ("@" + self.error) if self.error else "F3-Salir F5-Refresc ESC-Volver")
            return out + at(5, 6, "")
        if s == "list":
            out = cls() + at(0, 0, "L2#UBICACIONES")
            for i, t in enumerate(ITEMS):
                out += at(1 + i, 0, t)
            return out + at(11, 0, "F3-Salir") + at(1 + self.cur, 0, "")
        return cls() + "?"

    def screen_wmb(self):
        s = self.state
        if s == "login":
            return "TRF-WMB login: "
        if s == "password":
            return "Password: "
        if s == "menu":
            m = WMB_MENUS[self.menu]
            # Prefijo MU# para que /modern renderice el menu como tiles.
            out = cls() + at(0, 0, "MU#" + m["title"])
            for i, (key, text) in enumerate(m["options"]):
                out += at(1 + i, 0, key + " " + text)
            return out + at(11, 0, "9 Salir")
        if s == "recepcion":
            out = cls() + at(0, 0, "RE#REC. PEDIDO")
            for i, line in enumerate(template("s_entsel.v1").split("\n")[:10]):
                out += at(1 + i, 0, line)
            return out + at(11, 0, "ENTER-Siguiente ESC-Volver") + at(1, 9, "")
        if s == "linea":
            out = cls() + at(0, 0, "RE#LINEA " + self.pedido)
            for i, line in enumerate(template("s_entlin.v6").split("\n")[:10]):
                out += at(1 + i, 0, line)
            return out + at(11, 0, "ENTER-Confirmar ESC-Volver")
        if s == "plantillas":
            # Catalogo paginado de todas las plantillas (10 por pagina).
            # Prefijo L2# para que /modern lo renderice como lista navegable.
            files = wmb_templates()
            per = 10
            start = self.plantillas_page * per
            page = files[start:start + per]
            total_pages = max(1, (len(files) + per - 1) // per)
            out = cls() + at(0, 0, "L2#PLANTILLAS WMB")
            for i, name in enumerate(page):
                mark = "-> " if (start + i) == self.plantilla_idx else "   "
                out += at(1 + i, 0, mark + name.replace(".v1", ""))
            # Cursor en la fila seleccionada (la posee el host, como en L2#).
            sel_row = 1 + (self.plantilla_idx - start)
            footer = f"PAG {self.plantillas_page + 1}/{total_pages} "
            footer += "F5-Ant F6-Sig ENTER-Ver ESC-Volver"
            return out + at(11, 0, footer) + at(sel_row, 0, "")
        if s == "plantilla":
            # Vista de una plantilla concreta, con su nombre como titulo.
            name = wmb_templates()[self.plantilla_idx]
            out = cls() + at(0, 0, "PL#" + name.replace(".v1", "").upper())
            for i, line in enumerate(template(name).split("\n")[:10]):
                out += at(1 + i, 0, line)
            return out + at(11, 0, "ENTER-Volver ESC-Volver")
        return cls() + "?"

    def key(self, k):
        s = self.state
        if self.wmb:
            if s == "recepcion":
                if k == "ESC":
                    self.state = "menu"
                elif k == "ENTER":
                    self.state, self.pedido = "linea", WMB_PEDIDO
            elif s == "linea":
                if k in ("ESC", "ENTER"):
                    self.state, self.menu, self.pedido = "menu", "principal", ""
            elif s == "plantillas":
                files = wmb_templates()
                if k == "ESC":
                    self.state = "menu"
                elif k == "UP" and self.plantilla_idx > 0:
                    self.plantilla_idx -= 1
                elif k == "DOWN" and self.plantilla_idx < len(files) - 1:
                    self.plantilla_idx += 1
                elif k == "F5" and self.plantillas_page > 0:
                    self.plantillas_page -= 1
                elif k == "F6" and (self.plantillas_page + 1) * 10 < len(files):
                    self.plantillas_page += 1
                elif k == "ENTER" and files:
                    self.state = "plantilla"
            elif s == "plantilla":
                if k in ("ENTER", "ESC"):
                    self.state = "plantillas"
            return
        # --- legacy mode ---
        if s in ("branch", "list"):
            n = len(BRANCHES) if s == "branch" else len(ITEMS)
            if k in ("UP", "DOWN"):
                self.cur = max(0, min(n - 1, self.cur + (1 if k == "DOWN" else -1)))
            elif k == "ENTER":
                self.state, self.cur = "menu", 0
            elif k in ("F3", "ESC") and s == "list":
                self.state = "menu"
        elif s == "menu" and k == "ESC":
            self.state, self.cur = "branch", 0
        elif s == "form":
            if k in ("ESC", "F3"):
                self.state, self.error = "menu", ""
            elif k == "F5":
                self.error = ""

    def text(self, data):
        s = self.state
        if self.wmb:
            if s == "menu":
                ch = data[:1].decode("latin-1", "ignore")
                m = WMB_MENUS[self.menu]
                for opt_key, _ in m["options"]:
                    if ch != opt_key:
                        continue
                    if opt_key == "9":
                        self.state = "login"  # IDC_EXIT
                    elif opt_key in m["next"]:
                        nxt = m["next"][opt_key]
                        if nxt in WMB_MENUS:
                            self.menu = nxt          # otro menu (entradas...)
                        else:
                            self.state = nxt          # pantalla (recepcion...)
                            if nxt == "recepcion":
                                self.pedido = ""
                    return None
                return None
            if s in ("recepcion", "linea") and data[:1] == b"\r":
                if s == "recepcion":
                    self.state, self.pedido = "linea", WMB_PEDIDO
                else:
                    self.state, self.menu, self.pedido = "menu", "principal", ""
            return None
        # --- legacy mode ---
        if s == "menu":
            ch = data[:1]
            if ch == b"1":
                self.state, self.ubic, self.error = "form", "", ""
            elif ch == b"3":
                self.state, self.cur = "list", 0
            return None
        if s == "form":
            self.line += data
            if b"\r" in self.line:
                value = self.line.split(b"\r")[0].decode("latin-1").strip()
                self.line = b""
                if value.upper().startswith("X") or not value:
                    self.error = f"Ubicacion {value or '(vacia)'} no existe"
                else:
                    self.ubic, self.error = value, ""
            return None
        return None


SEQ = {b"\x1bOA": "UP", b"\x1b[A": "UP", b"\x1bOB": "DOWN", b"\x1b[B": "DOWN",
       b"\x1bOR": "F3", b"\x1b[15~": "F5", b"\x1b[17~": "F6", b"\r": "ENTER"}


async def handle(r, w, wmb):
    h = Host(wmb=wmb)
    w.write(h.screen().encode("latin-1"))
    await w.drain()
    while True:
        d = await r.read(256)
        if not d:
            break
        if h.state in ("login", "password"):
            h.line += d
            if b"\r" in h.line:
                h.line = b""
                h.state = "password" if h.state == "login" else ("menu" if h.wmb else "branch")
                out = "\r\n" + h.screen()
            else:
                out = d.decode("latin-1") if h.state == "login" else ""
        else:
            enterable = h.state in ("form", "recepcion", "linea")
            if d in SEQ and not (d == b"\r" and enterable):
                h.key(SEQ[d])
            elif d == b"\x1b":
                h.key("ESC")
            elif not d.startswith(b"\x1b"):
                h.text(d)
            out = h.screen()
        w.write(out.encode("latin-1"))
        await w.drain()


async def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    wmb = "--wmb" in sys.argv
    port = int(args[0]) if args else 2323
    server = await asyncio.start_server(lambda r, w: handle(r, w, wmb), "127.0.0.1", port)
    async with server:
        await server.serve_forever()


if __name__ == "__main__":
    asyncio.run(main())