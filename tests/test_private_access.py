import hashlib
import secrets
import time

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from apps.api.main import app
from services.private_access import COOKIE, TTL, PrivateAccess

HOST = "testserver"
ORIGIN = "https://" + HOST
HEADERS = {"Origin": ORIGIN, "X-Terminal": "1"}


@pytest.fixture
def owner(frame, monkeypatch):
    password = secrets.token_urlsafe(24)
    monkeypatch.setenv("TV_PRIVATE", "1")
    gate = PrivateAccess(
        app, host=HOST, verifier=hashlib.sha256(password.encode()).hexdigest()
    )
    with TestClient(
        gate, base_url=ORIGIN, headers=HEADERS, follow_redirects=False
    ) as c:
        yield c, password, gate


def test_remote_boundary(owner):
    c, password, gate = owner
    assert "Private terminal" in c.get("/").text
    assert c.get("/api/ready").json()["ready"]
    for path in [
        "/metrics",
        "/api/account",
        "/api/daily/IN",
        "/docs",
        "/icon.svg",
        "/openapi.json",
    ]:
        assert c.get(path).status_code == 401
    assert c.post("/api/start").status_code == 401
    assert c.post("/api/daily/US/NVDA").status_code == 401
    with (
        pytest.raises(WebSocketDisconnect),
        c.websocket_connect("wss://testserver/stream", headers=HEADERS),
    ):
        pass
    assert c.post("/unlock", data={"password": "invalid"}).status_code == 401
    assert (
        c.post(
            "/unlock",
            headers={"origin": "https://other.example"},
            data={"password": password},
        ).status_code
        == 403
    )
    assert (
        c.post("http://testserver/unlock", data={"password": password}).status_code
        == 403
    )
    assert c.get("https://localhost/").status_code == 403
    assert c.post("/unlock", data={"password": "x" * 520}).status_code == 413
    assert not gate.valid("0.0.0")


def test_private_session_and_lock(owner):
    c, password, gate = owner
    unlock = c.post("/unlock", data={"password": password})
    assert unlock.status_code == 303
    cookie = unlock.headers["set-cookie"].lower()
    assert all(k in cookie for k in ["secure", "httponly", "samesite=strict", "path=/"])
    token = c.cookies[COOKIE]
    assert gate.valid(token)
    assert not gate.valid(token[:-1] + ("1" if token[-1] == "0" else "0"))
    start = c.post("/api/start")
    assert start.json()["private"]
    assert "Secure" in start.headers["set-cookie"]
    assert c.get("/api/daily/US").is_success
    with c.websocket_connect("wss://testserver/stream", headers=HEADERS) as ws:
        assert ws.receive_json()["quotes"]
    with (
        pytest.raises(WebSocketDisconnect),
        c.websocket_connect(
            "wss://testserver/stream", headers={"origin": "https://other.example"}
        ),
    ):
        pass
    assert c.post("/lock").status_code == 303
    assert not gate.valid(token)
    assert c.get("/api/account").status_code == 401
    assert c.post("/api/start").status_code == 401


def test_locked_devices_stay_locked_after_restart(owner):
    c, password, gate = owner
    c.post("/unlock", data={"password": password})
    token = c.cookies[COOKIE]
    assert PrivateAccess(app, host=HOST, verifier=gate.verifier).valid(token)
    assert c.post("/lock").status_code == 303
    assert not PrivateAccess(app, host=HOST, verifier=gate.verifier).valid(token)


def test_expiry_and_throttle(owner, monkeypatch):
    c, password, gate = owner
    assert c.post("/unlock", data={"password": password}).status_code == 303
    token = c.cookies[COOKIE]
    assert gate.valid(token)
    future = time.time() + TTL + 10
    with monkeypatch.context() as ctx:
        ctx.setattr(time, "time", lambda: future)
        assert not gate.valid(token)
    for _ in range(19):
        assert c.post("/unlock", data={"password": "wrong"}).status_code == 401
    assert c.post("/unlock", data={"password": password}).status_code == 429


def test_missing_credentials_deny_access(frame):
    for host, verifier in [(HOST, ""), (HOST, "broken"), ("", "a" * 64)]:
        with TestClient(
            PrivateAccess(app, host=host, verifier=verifier),
            base_url=ORIGIN,
            headers=HEADERS,
        ) as c:
            assert c.post("/api/start").status_code == 403
            assert c.post("/unlock", data={"password": ""}).status_code == 403
