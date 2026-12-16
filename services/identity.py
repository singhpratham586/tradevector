import hashlib
import hmac
import os
import secrets
import time

from fastapi import HTTPException, Request

from packages.events import emit
from services.private_access import is_cloud
from services.store import transaction


def fingerprint(s):
    return hashlib.sha256(s.encode()).hexdigest()


def derive(password, salt):
    return hashlib.scrypt(
        password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1
    ).hex()


def identify(token):
    with transaction() as db:
        return db.execute(
            "SELECT a.* FROM accounts a JOIN sessions s ON s.account=a.id WHERE token=? AND expires>?",
            (fingerprint(token), int(time.time())),
        ).fetchone()


def current(request: Request):
    account = identify(request.cookies.get("session", ""))
    if not account:
        raise HTTPException(401, "Session expired. Reload to reconnect.")
    return account["id"]


def trader(request: Request):
    account = identify(request.cookies.get("session", ""))
    if not account or account["role"] != "trader":
        raise HTTPException(403, "Trading access required")
    return account["id"]


def session(
    response, previous="", name=None, password=None, create=True, initial=10000000
):
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    with transaction(True) as db:
        db.execute(
            "DELETE FROM sessions WHERE expires<=? OR token=?",
            (now, fingerprint(previous)),
        )
        if create:
            secret = None
            if name:
                salt = secrets.token_hex(16)
                secret = salt + ":" + derive(password, salt)
                if db.execute(
                    "SELECT 1 FROM accounts WHERE name=?", (name,)
                ).fetchone():
                    raise HTTPException(409, "Name unavailable")
            account = db.execute(
                "INSERT INTO accounts(name,secret,initial,cash) VALUES(?,?,?,?)",
                (name, secret, initial, initial),
            ).lastrowid
            emit(db, account, "AccountOpened", dict(initial=initial))
        else:
            row = db.execute("SELECT * FROM accounts WHERE name=?", (name,)).fetchone()
            salt, key = row["secret"].split(":") if row else ("00" * 16, "")
            if not hmac.compare_digest(derive(password, salt), key) or not row:
                raise HTTPException(401, "Invalid credentials")
            account = row["id"]
        db.execute(
            "INSERT INTO sessions VALUES(?,?,?)",
            (fingerprint(token), account, now + 604800),
        )
    response.set_cookie(
        "session",
        token,
        max_age=604800,
        httponly=True,
        samesite="strict",
        secure=is_cloud() or os.getenv("COOKIE_SECURE") == "1",
    )
    return account
