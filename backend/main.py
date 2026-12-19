"""Telnet-to-WebSocket bridge for warehouse RF gun screens.

Browser <--WebSocket(JSON)--> this server <--telnet--> RF host

The server keeps a pyte screen buffer fed by the telnet stream and pushes a
snapshot to the browser whenever the screen has been idle for SETTLE_MS
milliseconds. Key presses arrive as JSON messages, get translated through
KEYMAP and are written back to the telnet socket.
"""

import argparse
import asyncio
import json
import os
import re
import uuid
from contextlib import asynccontextmanager, suppress
from pathlib import Path

import pyte
import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

# ---------------------------------------------------------------------------
# Configuration (environment overridable)
# ---------------------------------------------------------------------------
TELNET_HOST = os.environ.get("RF_TELNET_HOST", "127.0.0.1")
TELNET_PORT = int(os.environ.get("RF_TELNET_PORT", "23"))
LISTEN_HOST = os.environ.get("RF_LISTEN_HOST", "0.0.0.0")
LISTEN_PORT = int(os.environ.get("RF_LISTEN_PORT", "8000"))
ENCODING = os.environ.get("RF_ENCODING", "latin-1")  # try "cp437" for IBM hosts
TERMINAL_TYPE = os.environ.get("RF_TERM", "vt100")
SCREEN_COLS = int(os.environ.get("RF_SCREEN_COLS", "40"))
SCREEN_ROWS = int(os.environ.get("RF_SCREEN_ROWS", "25"))
SETTLE_MS = int(os.environ.get("RF_SETTLE_MS", "150"))
ACCESS_TOKEN = os.environ.get("RF_ACCESS_TOKEN", "")
DEBUG = os.environ.get("RF_DEBUG", "").lower() in ("1", "true", "yes")
DEBUG_IO = os.environ.get("RF_DEBUG_IO", "").lower() in ("1", "true", "yes")
TELNET_USER = os.environ.get("RF_TELNET_USER", "")
TELNET_PASS = os.environ.get("RF_TELNET_PASS", "")
RECONNECT_GRACE = int(os.environ.get("RF_RECONNECT_GRACE", "60"))
# F2 — WebSocket keepalive: the backend sends a "ping" JSON frame every
# PING_INTERVAL seconds so idle mobile connections are not silently dropped
# by NAT/proxy timers. The browser replies with {"type":"pong"}.
PING_INTERVAL = int(os.environ.get("RF_PING_INTERVAL", "15"))
# Arrow encoding. "auto" behaves like a real VT100: SS3 (ESC O x) while the host
# has enabled application cursor mode (DECCKM, ESC[?1h), CSI (ESC [ x) otherwise.
# Lists on the host ignore SS3 arrows while DECCKM is off. "ss3"/"csi" force one.
ARROW_MODE = os.environ.get("RF_ARROW_MODE", "auto").lower()

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
MODERN_DIR = FRONTEND_DIR / "modern"
MODERN2_DIR = FRONTEND_DIR / "modern2"
APP_VERSION = "2.0.0"

# Escape sequences sent to the host for on-screen keys. Adjust to your host's
# terminal type (this table is the common VT100/xterm mapping).
KEYMAP = {
    "F1": "\x1bOP",
    "F2": "\x1bOQ",
    "F3": "\x1bOR",
    "F4": "\x1bOS",
    "F5": "\x1b[15~",
    "F6": "\x1b[17~",
    "F7": "\x1b[18~",
    "F8": "\x1b[19~",
    "ESC": "\x1b",
    "ENTER": "\r",
    "TAB": "\t",
    "BACKSPACE": "\x7f",
    "UP": "\x1bOA",
    "DOWN": "\x1bOB",
    "RIGHT": "\x1bOC",
    "LEFT": "\x1bOD",
}
ARROW_FINAL = {"UP": "A", "DOWN": "B", "RIGHT": "C", "LEFT": "D"}
DECCKM = 1 << 5  # pyte stores DEC private mode ?1 shifted left by 5


def arrow_sequence(name: str, screen_modes) -> str:
    """Encode an arrow key as a VT100 would for the host's current cursor mode."""
    if ARROW_MODE == "ss3" or (ARROW_MODE != "csi" and DECCKM in screen_modes):
        return "\x1bO" + ARROW_FINAL[name]
    return "\x1b[" + ARROW_FINAL[name]

# ---------------------------------------------------------------------------
# Minimal telnet negotiation: strip IAC sequences, refuse every option.
# ---------------------------------------------------------------------------
IAC, DONT, DO, WONT, WILL, SB, SE = 255, 254, 253, 252, 251, 250, 240
TTYPE, NAWS = 24, 31
TTYPE_IS, TTYPE_SEND = 0, 1


class TelnetFilter:
    """Incremental IAC filter; survives sequences split across reads.

    Refuses most options but answers TERMINAL-TYPE and NAWS (window size)
    negotiation, which Unix telnet servers require before painting a screen
    (otherwise they exit with "unknown terminal type").
    """

    def __init__(self, term_type: str, cols: int, rows: int) -> None:
        self._buf = b""
        self.term_type = term_type.encode("ascii")
        self.cols = cols
        self.rows = rows

    def _naws(self) -> bytes:
        def q(v: int) -> bytes:
            return bytes(((v >> 8) & 0xFF, v & 0xFF))
        return bytes((IAC, SB, NAWS)) + q(self.cols) + q(self.rows) + bytes((IAC, SE))

    def _on_subnegotiation(self, sub: bytes) -> bytes:
        if len(sub) >= 2 and sub[0] == TTYPE and sub[1] == TTYPE_SEND:
            return bytes((IAC, SB, TTYPE, TTYPE_IS)) + self.term_type + bytes((IAC, SE))
        return b""

    def feed(self, data: bytes) -> tuple[bytes, bytes]:
        self._buf += data
        clean = bytearray()
        reply = bytearray()
        i = 0
        n = len(self._buf)
        while i < n:
            b = self._buf[i]
            if b != IAC:
                clean.append(b)
                i += 1
                continue
            if i + 1 >= n:
                break  # incomplete sequence, wait for more data
            cmd = self._buf[i + 1]
            if cmd == IAC:
                clean.append(IAC)
                i += 2
            elif cmd in (DO, DONT, WILL, WONT):
                if i + 2 >= n:
                    break
                opt = self._buf[i + 2]
                if cmd == DO and opt == TTYPE:
                    reply += bytes((IAC, WILL, TTYPE))
                elif cmd == DO and opt == NAWS:
                    reply += bytes((IAC, WILL, NAWS)) + self._naws()
                elif cmd == DO:
                    reply += bytes((IAC, WONT, opt))
                elif cmd == WILL:
                    reply += bytes((IAC, DONT, opt))
                i += 3
            elif cmd == SB:
                end = self._buf.find(bytes((IAC, SE)), i)
                if end == -1:
                    break  # wait for the rest of the subnegotiation
                reply += self._on_subnegotiation(self._buf[i + 2:end])
                i = end + 2
            else:
                i += 2
        self._buf = self._buf[i:]
        return bytes(clean), bytes(reply)

# ---------------------------------------------------------------------------
# One retained BridgeSession per browser/user session
# ---------------------------------------------------------------------------
class BridgeSession:
    def __init__(self, session_id: str, ws: WebSocket) -> None:
        self.session_id = session_id
        self.ws = ws
        self.screen = pyte.Screen(SCREEN_COLS, SCREEN_ROWS)
        self.stream = pyte.Stream(self.screen)
        self.reader = None
        self.writer = None
        self.read_task = None
        self.settle_task = None
        self.expiry_task = None
        self.closed = False
        self.auth_prompt_buffer = ""
        self.username_sent = False
        self.password_sent = False

    async def start(self) -> None:
        if DEBUG and not DEBUG_IO:
            print(f"telnet -> connecting to {TELNET_HOST}:{TELNET_PORT} ...", flush=True)
        try:
            self.reader, self.writer = await asyncio.open_connection(TELNET_HOST, TELNET_PORT)
        except OSError as e:
            if DEBUG and not DEBUG_IO:
                print(f"telnet -> CONNECT FAILED: {e!r}", flush=True)
            raise
        if DEBUG or DEBUG_IO:
            print(f"session {self.session_id}: telnet connection established", flush=True)
        if DEBUG and not DEBUG_IO:
            print("telnet -> connected", flush=True)
        self.read_task = asyncio.create_task(self.read_loop())

    async def attach(self, ws: WebSocket) -> None:
        old_ws = self.ws
        self.ws = ws
        if DEBUG or DEBUG_IO:
            state = "replaced active websocket" if old_ws is not None else "reattached; reusing existing telnet connection"
            print(f"session {self.session_id}: {state}", flush=True)
        if self.expiry_task and not self.expiry_task.done():
            self.expiry_task.cancel()
            self.expiry_task = None
        if old_ws is not None and old_ws is not ws:
            with suppress(Exception):
                await old_ws.close()

    def detach(self, ws: WebSocket) -> None:
        if self.ws is not ws or self.closed:
            return
        self.ws = None
        if DEBUG or DEBUG_IO:
            print(f"session {self.session_id}: websocket detached; retaining telnet for {RECONNECT_GRACE}s", flush=True)
        self.expiry_task = asyncio.create_task(self.expire_after_grace())

    async def expire_after_grace(self) -> None:
        try:
            await asyncio.sleep(RECONNECT_GRACE)
            if self.ws is None:
                if DEBUG or DEBUG_IO:
                    print(f"session {self.session_id}: grace expired; closing telnet connection", flush=True)
                await self.close()
        except asyncio.CancelledError:
            pass

    async def send_auth_response(self, value: str, label: str) -> None:
        if not value or self.writer is None:
            return
        payload = value.encode(ENCODING, errors="replace") + b"\r"
        self.writer.write(payload)
        await self.writer.drain()
        if DEBUG or DEBUG_IO:
            print(f"host <- [telnet {label} sent]", flush=True)

    async def handle_auth_prompt(self, text: str) -> None:
        if not TELNET_USER and not TELNET_PASS:
            return
        self.auth_prompt_buffer = (self.auth_prompt_buffer + text)[-512:]
        if not self.username_sent and TELNET_USER and re.search(
            r"(?:login|user(?:name)?|user\s*id)\s*:\s*$",
            self.auth_prompt_buffer,
            re.IGNORECASE,
        ):
            self.username_sent = True
            self.auth_prompt_buffer = ""
            await self.send_auth_response(TELNET_USER, "username")
        elif not self.password_sent and TELNET_PASS and re.search(
            r"password\s*:\s*$", self.auth_prompt_buffer, re.IGNORECASE
        ):
            self.password_sent = True
            self.auth_prompt_buffer = ""
            await self.send_auth_response(TELNET_PASS, "password")

    async def read_loop(self) -> None:
        filt = TelnetFilter(TERMINAL_TYPE, SCREEN_COLS, SCREEN_ROWS)
        try:
            while True:
                data = await self.reader.read(4096)
                if not data:
                    if DEBUG or DEBUG_IO:
                        print(f"session {self.session_id}: telnet EOF; host closed the connection", flush=True)
                    break
                clean, reply = filt.feed(data)
                if reply and self.writer:
                    self.writer.write(reply)
                    await self.writer.drain()
                if clean:
                    if DEBUG or DEBUG_IO:
                        print(f"telnet <- {len(clean)} bytes: {clean[:120]!r}", flush=True)
                    text = clean.decode(ENCODING, errors="replace")
                    await self.handle_auth_prompt(text)
                    self.stream.feed(text)
                    self.schedule_settle()
        except (ConnectionError, OSError) as exc:
            if DEBUG or DEBUG_IO:
                print(f"session {self.session_id}: telnet read error: {exc!r}", flush=True)
        finally:
            await self.close()

    def schedule_settle(self) -> None:
        if self.settle_task and not self.settle_task.done():
            self.settle_task.cancel()
        self.settle_task = asyncio.create_task(self.settle_snapshot())

    async def settle_snapshot(self) -> None:
        await asyncio.sleep(SETTLE_MS / 1000)
        await self.send_snapshot()

    async def send_snapshot(self) -> None:
        ws = self.ws
        if ws is None or self.closed:
            return
        rows = [line for line in self.screen.display]
        if DEBUG and not DEBUG_IO:
            print(f"snapshot -> browser ({len(rows)} rows):", flush=True)
            for i, line in enumerate(rows):
                print(f"  {i:2d} |{line}|", flush=True)
        try:
            await ws.send_json(
                {
                    "type": "screen",
                    "rows": rows,
                    "cursor": [self.screen.cursor.y, self.screen.cursor.x],
                }
            )
        except Exception:
            if self.ws is ws:
                self.ws = None
                self.expiry_task = asyncio.create_task(self.expire_after_grace())

    async def handle(self, raw: str) -> None:
        try:
            msg = json.loads(raw)
        except json.JSONDecodeError:
            return
        if self.writer is None:
            return
        payload = b""
        kind = msg.get("type")
        if kind == "text":
            payload = str(msg.get("text", "")).encode(ENCODING, errors="replace")
            if msg.get("submit"):
                payload += b"\r"
        elif kind == "key":
            name = str(msg.get("name", "")).upper()
            if name in ARROW_FINAL:
                payload = arrow_sequence(name, self.screen.mode).encode("latin-1")
            else:
                payload = KEYMAP.get(name, "").encode("latin-1")
        elif kind == "raw":
            try:
                payload = bytes.fromhex(str(msg.get("data", "")))
            except ValueError:
                payload = b""
        if payload:
            if DEBUG or DEBUG_IO:
                print(f"host <- {payload!r}", flush=True)
            self.writer.write(payload)
            await self.writer.drain()

    async def close(self) -> None:
        if self.closed:
            return
        self.closed = True
        if DEBUG or DEBUG_IO:
            print(f"session {self.session_id}: closing session and telnet connection", flush=True)
        if self.expiry_task and not self.expiry_task.done():
            self.expiry_task.cancel()
        if self.settle_task and not self.settle_task.done():
            self.settle_task.cancel()
        if self.read_task and self.read_task is not asyncio.current_task() and not self.read_task.done():
            self.read_task.cancel()
        if self.writer is not None:
            with suppress(Exception):
                self.writer.close()
        ws = self.ws
        self.ws = None
        if ws is not None:
            with suppress(Exception):
                await ws.close()
        if SESSIONS.get(self.session_id) is self:
            SESSIONS.pop(self.session_id, None)


SESSIONS: dict[str, BridgeSession] = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    sessions = list(SESSIONS.values())
    if sessions and (DEBUG or DEBUG_IO):
        print(f"server shutdown: closing {len(sessions)} retained session(s) immediately", flush=True)
    await asyncio.gather(*(session.close() for session in sessions), return_exceptions=True)


app = FastAPI(title="RF Web Bridge", lifespan=lifespan)


@app.middleware("http")
async def revalidate_assets(request, call_next):
    # No fingerprinted assets: without this, browsers reuse old HTML/JS for hours
    # after a git pull. no-cache = always revalidate (cheap 304 via ETag).
    response = await call_next(request)
    response.headers.setdefault("Cache-Control", "no-cache")
    return response


@app.get("/modern")
async def modern_page():
    return FileResponse(MODERN_DIR / "modern.html")


@app.get("/modern2")
async def modern2_page():
    return FileResponse(MODERN2_DIR / "modern.html")


@app.get("/api/info")
async def api_info(token: str = ""):
    """Non-secret runtime facts for the /modern about box and the tray launcher.

    Never returns credentials; only whether auto-login is configured.
    """
    if ACCESS_TOKEN and token != ACCESS_TOKEN:
        return JSONResponse({"error": "unauthorized"}, status_code=401)
    return {
        "version": APP_VERSION,
        "telnet": f"{TELNET_HOST}:{TELNET_PORT}",
        "cols": SCREEN_COLS,
        "rows": SCREEN_ROWS,
        "auto_login": bool(TELNET_USER or TELNET_PASS),
        "reconnect_grace": RECONNECT_GRACE,
        "sessions": len(SESSIONS),
    }


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket):
    if ACCESS_TOKEN and ws.query_params.get("token") != ACCESS_TOKEN:
        await ws.close(code=4401)
        return
    await ws.accept()
    requested_id = ws.query_params.get("sid", "")
    try:
        session_id = str(uuid.UUID(requested_id))
    except (ValueError, AttributeError):
        session_id = str(uuid.uuid4())

    session = SESSIONS.get(session_id)
    if session is None or session.closed:
        if DEBUG or DEBUG_IO:
            print(f"session {session_id}: no retained session; opening new telnet connection", flush=True)
        session = BridgeSession(session_id, ws)
        try:
            await session.start()
        except OSError as e:
            with suppress(Exception):
                await ws.send_json({"type": "error", "text": "Telnet: " + repr(e)})
                await ws.close()
            return
        SESSIONS[session_id] = session
    else:
        await session.attach(ws)
        await session.send_snapshot()

    # F2 — keepalive ping loop: sends {"type":"ping"} every PING_INTERVAL
    # seconds while the WebSocket is open, so idle mobile sockets survive
    # NAT/proxy reaping. The browser answers {"type":"pong"} (ignored here).
    async def ping_loop() -> None:
        try:
            while True:
                await asyncio.sleep(PING_INTERVAL)
                await ws.send_json({"type": "ping"})
        except (WebSocketDisconnect, ConnectionError, OSError, RuntimeError):
            pass

    ping_task = asyncio.create_task(ping_loop())
    try:
        while True:
            raw = await ws.receive_text()
            await session.handle(raw)
    except (WebSocketDisconnect, ConnectionError, OSError, RuntimeError):
        pass
    finally:
        ping_task.cancel()
        with suppress(asyncio.CancelledError):
            await ping_task
        session.detach(ws)

app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="static")


def _parse_args():
    parser = argparse.ArgumentParser(
        prog="main.py",
        description="Telnet-to-WebSocket bridge for warehouse RF screens.",
    )
    parser.add_argument("-H", "--host", default=None,
                        help="RF host telnet address (env: RF_TELNET_HOST)")
    parser.add_argument("-p", "--port", type=int, default=None,
                        help="RF host telnet port (env: RF_TELNET_PORT)")
    parser.add_argument("--listen-host", default=None,
                        help="Web bind address (env: RF_LISTEN_HOST)")
    parser.add_argument("--listen-port", type=int, default=None,
                        help="Web port (env: RF_LISTEN_PORT)")
    parser.add_argument("--encoding", default=None,
                        help="Host charset (env: RF_ENCODING)")
    parser.add_argument("--cols", type=int, default=None,
                        help="Screen grid width (env: RF_SCREEN_COLS)")
    parser.add_argument("--rows", type=int, default=None,
                        help="Screen grid height (env: RF_SCREEN_ROWS)")
    parser.add_argument("--settle-ms", type=int, default=None,
                        help="Idle ms before pushing a snapshot (env: RF_SETTLE_MS)")
    parser.add_argument("--token", default=None,
                        help="Require ?token= on the WebSocket (env: RF_ACCESS_TOKEN)")
    parser.add_argument("--debug", action="store_true",
                        help="Log snapshots and raw host bytes (env: RF_DEBUG=1)")
    parser.add_argument("--debug-io", action="store_true",
                        help="Log only host and telnet data (env: RF_DEBUG_IO=1)")
    parser.add_argument("--telnet-user", default=None,
                        help="Telnet login username (env: RF_TELNET_USER)")
    parser.add_argument("--telnet-pass", default=None,
                        help="Telnet login password (env: RF_TELNET_PASS)")
    parser.add_argument("--reconnect-grace", type=int, default=None,
                        help="Seconds to retain a disconnected session (env: RF_RECONNECT_GRACE, default: 60)")
    parser.add_argument("--arrow-mode", choices=("auto", "ss3", "csi"), default=None,
                        help="Arrow encoding: auto follows host DECCKM, ss3 = ESC O x, "
                             "csi = ESC [ x (env: RF_ARROW_MODE, default auto)")
    parser.add_argument("--term", default=None,
                        help="Terminal type to report to the host (env: RF_TERM)")
    return parser.parse_args()


if __name__ == "__main__":
    args = _parse_args()
    if args.host is not None:
        TELNET_HOST = args.host
    if args.port is not None:
        TELNET_PORT = args.port
    if args.listen_host is not None:
        LISTEN_HOST = args.listen_host
    if args.listen_port is not None:
        LISTEN_PORT = args.listen_port
    if args.encoding is not None:
        ENCODING = args.encoding
    if args.term is not None:
        TERMINAL_TYPE = args.term
    if args.arrow_mode is not None:
        ARROW_MODE = args.arrow_mode
    if args.cols is not None:
        SCREEN_COLS = args.cols
    if args.rows is not None:
        SCREEN_ROWS = args.rows
    if args.settle_ms is not None:
        SETTLE_MS = args.settle_ms
    if args.token is not None:
        ACCESS_TOKEN = args.token
    if args.debug:
        DEBUG = True
    if args.debug_io:
        DEBUG_IO = True
    if args.telnet_user is not None:
        TELNET_USER = args.telnet_user
    if args.telnet_pass is not None:
        TELNET_PASS = args.telnet_pass
    if args.reconnect_grace is not None:
        RECONNECT_GRACE = max(0, args.reconnect_grace)
    uvicorn.run(app, host=LISTEN_HOST, port=LISTEN_PORT, log_level="info")