"""Simulated RF Telnet host for local UI tests (no WSL needed).

    python tests/fakehost.py [port]          # default 2323
    python backend/main.py -H 127.0.0.1 -p 2323

Covers every /modern screen kind: login prompt -> password -> "->" branch
list -> MU# menu -> PR# form (fields, <data>, @error footer) and L2# list.
Not a substitute for the live host (constitution 3); it is a smoke fixture.
"""
import asyncio
import sys

ITEMS = ["UBIC A-01-01  12 uds", "UBIC A-01-02   4 uds", "UBIC B-03-07  30 uds", "UBIC C-10-02   1 uds"]
ITEMS += ["UBIC D-04-%02d  %d uds" % (i, i * 3) for i in range(20)]  # lista larga: fuerza scroll
BRANCHES = ["V3_2_DEVELOP", "V4_0_DEVELOP", "salir"]


def at(r, c, t):
    return f"\x1b[{r + 1};{c + 1}H{t}"


def cls():
    return "\x1b[H\x1b[2J"


class Host:
    def __init__(self):
        self.state = "login"
        self.cur = 0
        self.line = b""
        self.error = ""
        self.ubic = ""

    def screen(self):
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

    def key(self, k):
        s = self.state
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


async def handle(r, w):
    h = Host()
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
                h.state = "password" if h.state == "login" else "branch"
                out = "\r\n" + h.screen()
            else:
                out = d.decode("latin-1") if h.state == "login" else ""
        else:
            if d in SEQ and not (d == b"\r" and h.state == "form"):
                h.key(SEQ[d])
            elif d == b"\x1b":
                h.key("ESC")
            elif not d.startswith(b"\x1b"):
                h.text(d)
            out = h.screen()
        w.write(out.encode("latin-1"))
        await w.drain()


async def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 2323
    server = await asyncio.start_server(handle, "127.0.0.1", port)
    async with server:
        await server.serve_forever()


if __name__ == "__main__":
    asyncio.run(main())
