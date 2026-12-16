"""Single-owner HTTPS access boundary for remote deployments."""

import hashlib
import hmac
import os
import re
import secrets
import time
from collections import deque
from pathlib import Path
from urllib.parse import parse_qs

from starlette.requests import HTTPConnection, Request
from starlette.responses import HTMLResponse, JSONResponse, RedirectResponse
from starlette.websockets import WebSocket

from services.store import transaction

COOKIE = "__Host-tv-access"
TTL = 7 * 24 * 3600
PAGE = Path(__file__).with_name("unlock.html").read_text(encoding="utf-8")
HEADERS = {
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    "X-Content-Type-Options": "nosniff",
}


def is_cloud():
    return bool(
        os.getenv("RAILWAY_ENVIRONMENT_ID")
        or os.getenv("RAILWAY_PROJECT_ID")
        or os.getenv("TV_PRIVATE") == "1"
    )


def public_host():
    return (
        os.getenv("RAILWAY_PUBLIC_DOMAIN") or os.getenv("TERMINAL_HOST") or ""
    ).lower()


def form(message="", code=200):
    return HTMLResponse(
        PAGE.replace("{{notice}}", message), status_code=code, headers=HEADERS
    )


class PrivateAccess:
    """Applied to every route, including the static export, docs and WebSockets."""

    def __init__(self, app, *, host, verifier):
        self.app = app
        self.host = host
        self.verifier = verifier
        self.enabled = bool(re.fullmatch("[0-9a-f]{64}", verifier) and host)
        self.attempts = deque()

    def sign(self, data):
        return hmac.new(
            bytes.fromhex(self.verifier), data.encode("ascii"), hashlib.sha256
        ).hexdigest()

    def valid(self, token):
        if not re.fullmatch(r"[0-9]{10}\.[0-9a-f]{32}\.[0-9a-f]{64}", token):
            return False
        data, mac = token.rsplit(".", 1)
        if int(data[:10]) <= time.time() or not hmac.compare_digest(
            self.sign(data), mac
        ):
            return False
        with transaction() as db:
            return (
                db.execute(
                    "SELECT 1 FROM private_devices WHERE digest=? AND expires>?",
                    (hashlib.sha256(token.encode()).hexdigest(), int(time.time())),
                ).fetchone()
                is not None
            )

    async def unlock(self, request):
        now = time.monotonic()
        while self.attempts and self.attempts[0] < now - 60:
            self.attempts.popleft()
        if len(self.attempts) >= 20:
            return form("Too many attempts. Try again in a minute.", 429)
        self.attempts.append(now)
        if (
            request.headers.get("content-type", "").split(";")[0]
            != "application/x-www-form-urlencoded"
        ):
            return form("Use the sign-in form.", 400)
        body = bytearray()
        async for chunk in request.stream():
            if len(body) + len(chunk) > 512:
                return form("Invalid request.", 413)
            body.extend(chunk)
        try:
            fields = parse_qs(body.decode("ascii"), max_num_fields=2)
        except (ValueError, UnicodeError):
            return form("Invalid request.", 400)
        password = fields.get("password", [""])[0]
        digest = hashlib.sha256(password.encode("utf-8")).hexdigest()
        if not hmac.compare_digest(self.verifier, digest):
            return form("Access code did not match.", 401)
        expiry = int(time.time()) + TTL
        data = str(expiry) + "." + secrets.token_hex(16)
        token = data + "." + self.sign(data)
        with transaction(True) as db:
            db.execute(
                "DELETE FROM private_devices WHERE expires<=?", (int(time.time()),)
            )
            db.execute(
                "INSERT INTO private_devices(digest,expires) VALUES(?,?)",
                (hashlib.sha256(token.encode()).hexdigest(), expiry),
            )
        response = RedirectResponse("/", 303, headers=HEADERS)
        response.set_cookie(
            COOKIE,
            token,
            max_age=TTL,
            secure=True,
            httponly=True,
            samesite="strict",
            path="/",
        )
        return response

    async def __call__(self, scope, receive, send):
        if scope["type"] not in ("http", "websocket"):
            return await self.app(scope, receive, send)
        req = HTTPConnection(scope)
        path = scope["path"]
        host = req.headers.get("host", "").lower()
        origin = req.headers.get("origin")
        secure = (
            scope["scheme"] in {"https", "wss"}
            or req.headers.get("x-forwarded-proto") == "https"
        )
        token = req.cookies.get(COOKIE, "")
        verified = self.enabled and secure and host == self.host
        is_owner = verified and self.valid(token)
        if scope["type"] == "websocket":
            if not is_owner or origin != "https://" + self.host:
                return await WebSocket(scope, receive, send).close(code=1008)

            async def private_send(message):
                if message["type"] == "websocket.send" and not self.valid(token):
                    await send({"type": "websocket.close", "code": 1008})
                    raise OSError("Device access expired")
                await send(message)

            return await self.app(scope, receive, private_send)

        method = scope["method"]
        if (
            path == "/api/ready"
            and method == "GET"
            and host
            in {
                "healthcheck.railway.app",
                "localhost",
                "localhost:8090",
                "127.0.0.1:8090",
                self.host,
            }
        ):
            return await self.app(scope, receive, send)
        if not verified:
            response = JSONResponse(
                {"detail": "Private access unavailable"}, 403, headers=HEADERS
            )
        elif method not in {"HEAD", "GET"} and origin != "https://" + self.host:
            response = JSONResponse({"detail": "Origin rejected"}, 403, headers=HEADERS)
        elif path == "/unlock" and method == "POST":
            response = await self.unlock(Request(scope, receive))
        elif path == "/lock" and method == "POST" and is_owner:
            with transaction(True) as db:
                db.execute(
                    "DELETE FROM private_devices WHERE digest=?",
                    (hashlib.sha256(token.encode()).hexdigest(),),
                )
            response = RedirectResponse("/", 303, headers=HEADERS)
            response.delete_cookie(
                COOKIE, secure=True, httponly=True, samesite="strict", path="/"
            )
            response.delete_cookie(
                "session", secure=True, httponly=True, samesite="strict", path="/"
            )
        elif is_owner:
            return await self.app(scope, receive, send)
        elif method == "GET" and path in {"/", "/unlock"}:
            response = form()
        else:
            response = JSONResponse(
                {"detail": "Sign in to this private terminal."}, 401, headers=HEADERS
            )
        await response(scope, receive, send)
