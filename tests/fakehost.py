"""Simulated RF Telnet host for local UI tests (no WSL needed).

    python tests/fakehost.py [port] [--wmb]            # default port 2323
    python tests/fakehost.py [port] --show s_entlin.v6 [--rows 25]

Default mode covers every /modern screen kind: login prompt -> password ->
"->" branch list -> MU# menu -> PR# form (fields, <data>, @error footer) and
L2# list.

--wmb mode simulates the real WMB warehouse host: number-key menus (as in
menu.xml) and screen templates loaded from tests/plantillas/wmb/ (the same
[field] / <data> layouts /modern renders). Flow: login -> Principal menu ->
1 Entradas -> 1 Recepcion Pedido (s_entsel.v1) -> Enter on the order number
(s_entlin.v6 line entry) -> Enter/Confirmar -> back to the menu.

--show <template> pins the host to one WMB template (e.g. s_usuari.v1): the
template is printed as-is (40 cols, CRLF normalised, cursor on the first
[field] when there is one) and every key press echoes it back. This is the
iteration loop for /modern2: one template at a time, terminal vs. web.

Not a substitute for the live host (constitution 3); it is a smoke fixture.
"""
import asyncio
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
WMB_TEMPLATES = os.path.join(HERE, "plantillas", "wmb")

ITEMS = ["UBIC A-01-01  12 uds", "UBIC A-01-02   4 uds", "UBIC B-03-07  30 uds", "UBIC C-10-02   1 uds"]
ITEMS += ["UBIC D-04-%02d  %d uds" % (i, i * 3) for i in range(19)]  # lista larga: fuerza scroll (23 filas + pie = 25)
BRANCHES = ["V3_2_DEVELOP", "V4_0_DEVELOP", "salir"]

# Menus of the real WMB host (menu.xml): the number key selects the option.
WMB_MENUS: dict = {
    "principal": {
        "title": "MENU PRINCIPAL",
        "options": [("1", "Entradas"), ("2", "Salidas"), ("3", "Produccion"),
                    ("4", "Movimientos"), ("5", "Inventario"), ("6", "Utilidades"),
                    ("9", "Salir")],
        "next": {"1": "entradas"},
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


def at(r, c, t):
    return f"\x1b[{r + 1};{c + 1}H{t}"


def cls():
    return "\x1b[H\x1b[2J"


def template(name):
    """Loads a WMB screen template, normalising CRLF to LF."""
    path = os.path.join(WMB_TEMPLATES, name)
    with open(path, "r", encoding="latin-1") as f:
        return f.read().replace("\r\n", "\n").replace("\r", "\n").rstrip("\n")


def template_rows(name):
    """Template as screen rows, padded to the 25x40 grid like the real host."""
    lines = template(name).split("\n")
    rows = [l[:40].ljust(40) for l in lines[:25]]
    rows += [""] * (25 - len(rows))
    return rows


def self_show_edit(h, ch):
    """Pinned mode: type `ch` into the template at the cursor position.

    The real host inserts characters inside the [field] under the cursor.
    This mutates the pinned template rows so the web render can be exercised
    end to end (typed value -> host echo -> re-render). Cursor advances one
    column; Enter is ignored (screen stays put, like a form not yet valid).
    """
    if not hasattr(h, "_show_rows"):
        h._show_rows = template_rows(h.show)
        h._cur = first_field(h._show_rows)
    rows = h._show_rows
    r, c = h._cur
    if r >= len(rows):
        return
    line = rows[r]
    if ch == "\r":
        return  # Enter: no state change in pinned mode
    if len(line) > c:
        rows[r] = line[:c] + ch + line[c + 1:]
    else:
        rows[r] = line + ch
    h._cur = (r, c + 1)


def first_field(rows):
    """Row/col of the first [field] in a template — where the host parks the cursor."""
    for r, line in enumerate(rows):
        m = re.search(r"\[", line)
        if m:
            return r, m.start() + 1
    for r, line in enumerate(rows):  # fall back to the first <data>
        m = re.search(r"<", line)
        if m:
            return r, m.start() + 1
    return 0, 0


class Host:
    def __init__(self, wmb=False, show=None, footer=None):
        self.wmb = wmb
        self.show = show  # template name pinned by --show (see template_rows)
        self.footer = footer  # --footer "F3-Salir F5-Refresc ESC-Volver"
        self.state = "login"
        self.cur = 0
        self.line = b""
        self.error = ""
        self.ubic = ""
        # WMB state
        self.menu = "principal"
        self.pedido = ""

    def screen(self):
        if self.show:
            return self.screen_show()
        return self.screen_wmb() if self.wmb else self.screen_legacy()

    def screen_show(self):
        """Pinned-template mode: the template is the whole screen.

        Typed characters land in `_show_rows` (see self_show_edit), so the
        screen echoes the input back like the real host."""
        rows = getattr(self, "_show_rows", None) or template_rows(self.show)
        r, c = getattr(self, "_cur", None) or first_field(rows)
        out = cls()
        for i, line in enumerate(rows):
            if line.strip():
                out += at(i, 0, line)
        # Templates keep only the body; the real host paints its function-key
        # line separately (row 11+). --footer injects it so the web render can
        # be compared against the full terminal screen.
        if self.footer:
            out += at(11, 0, self.footer[:40])
        return out + at(r, c, "")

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
            # Pie en la fila 11, como el host real; la lista larga la salta
            # (filas 1-10 y 12-24) para no pisarlo.
            row = lambda i: 1 + i if i < 10 else 2 + i
            for i, t in enumerate(ITEMS):
                out += at(row(i), 0, t)
            return out + at(11, 0, "F3-Salir") + at(row(self.cur), 0, "")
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
       b"\x1bOR": "F3", b"\x1b[15~": "F5", b"\r": "ENTER"}


SEQ_RE = re.compile(b"|".join(re.escape(k) for k in sorted(SEQ, key=len, reverse=True)) + b"|\x1b|[^\x1b]+", re.S)


async def handle(r, w, wmb, show=None, footer=None):
    h = Host(wmb=wmb, show=show, footer=footer)
    w.write(h.screen().encode("latin-1"))
    await w.drain()
    while True:
        d = await r.read(256)
        if not d:
            break
        if show:
            # Pinned mode: echo typed characters INTO the template's first
            # [field] (like the real host does at the cursor) so the web
            # input flow can be exercised end to end; every key press then
            # re-renders the mutated screen.
            txt = d.decode("latin-1", "ignore").replace("\x1b", "^")
            print(f"[show] input: {txt!r}", flush=True)
            for ch in txt:
                if ch == "^":
                    continue  # escape sequence: ignore in pinned mode
                self_show_edit(h, ch)
            out = h.screen()
        elif h.state in ("login", "password"):
            h.line += d
            if b"\r" in h.line:
                h.line = b""
                h.state = "password" if h.state == "login" else ("menu" if h.wmb else "branch")
                out = "\r\n" + h.screen()
            else:
                out = d.decode("latin-1") if h.state == "login" else ""
        else:
            enterable = h.state in ("form", "recepcion", "linea")
            # One read can carry several keys (a tap on a far list row sends
            # N arrows at once): split it into known sequences like a real host.
            for part in (SEQ_RE.findall(d) if d not in SEQ else [d]):
                if part in SEQ and not (part == b"\r" and enterable):
                    h.key(SEQ[part])
                elif part == b"\x1b":
                    h.key("ESC")
                elif not part.startswith(b"\x1b"):
                    h.text(part)
            out = h.screen()
        w.write(out.encode("latin-1"))
        await w.drain()


async def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    wmb = "--wmb" in sys.argv
    show = None
    footer = None
    if "--show" in sys.argv:
        show = sys.argv[sys.argv.index("--show") + 1]
        # the template name consumed by --show is not a positional arg
        args = [a for a in args if a != show]
        rows = template_rows(show)
        print(f"[show] pinned template {show}: {len([r for r in rows if r.strip()])} non-empty rows, "
              f"cursor at {first_field(rows)}", flush=True)
    if "--footer" in sys.argv:
        footer = sys.argv[sys.argv.index("--footer") + 1]
        args = [a for a in args if a != footer]
        print(f"[show] footer: {footer!r}", flush=True)
    port = int(args[0]) if args else 2323
    server = await asyncio.start_server(lambda r, w: handle(r, w, wmb, show, footer), "127.0.0.1", port)
    print(f"[fakehost] listening on 127.0.0.1:{port}" + (f" (show={show})" if show else (" (wmb)" if wmb else "")), flush=True)
    async with server:
        await server.serve_forever()


if __name__ == "__main__":
    asyncio.run(main())