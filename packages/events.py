import hashlib
import json
import time
import uuid


def digest(previous, fields):
    return hashlib.sha256(
        (previous + json.dumps(fields, separators=(",", ":"))).encode()
    ).hexdigest()


def emit(db, account, kind, body, ref=""):
    prior = db.execute(
        "SELECT seq,digest FROM events WHERE account=? ORDER BY seq DESC LIMIT 1",
        (account,),
    ).fetchone()
    seq, prev = prior or (0, "")
    uid = str(uuid.uuid4())
    fields = [
        account,
        seq + 1,
        uid,
        int(time.time()),
        kind,
        ref or uid,
        json.dumps(body, sort_keys=True, allow_nan=False),
        1,
    ]
    db.execute(
        "INSERT INTO events VALUES(?,?,?,?,?,?,?,?,?)", (*fields, digest(prev, fields))
    )


def verify(db, account):
    prev = ""
    for seq, row in enumerate(
        db.execute("SELECT * FROM events WHERE account=? ORDER BY seq", (account,)), 1
    ):
        prev = digest(prev, list(row)[:-1])
        if row["seq"] != seq or row["digest"] != prev:
            return False
    return True
