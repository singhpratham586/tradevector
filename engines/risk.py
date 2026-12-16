import time

from packages.contracts import Limits
from packages.events import emit
from services.portfolio import holdings


def mark(db, uid, frame):
    a = db.execute("SELECT * FROM accounts WHERE id=?", (uid,)).fetchone()
    h = holdings(db, uid, frame["quotes"])
    limits = Limits.model_validate_json(a["limits"])
    day = int(time.time()) // 86400
    if day != a["day"]:
        db.execute(
            "UPDATE accounts SET day=?,opening=? WHERE id=?", (day, h["equity"], uid)
        )
    h["daily"] = h["equity"] - (a["opening"] if a["day"] == day else h["equity"])
    if h["daily"] <= -limits.loss and not h["halted"]:
        db.execute("UPDATE accounts SET halted=1 WHERE id=?", (uid,))
        emit(db, uid, "RiskLimitBreached", dict(reason="Daily loss"))
        h["halted"] = True
    h["limits"] = limits.model_dump()
    db.execute(
        "INSERT OR REPLACE INTO marks VALUES(?,?,?)",
        (uid, int(time.time()) // 60 * 60, h["equity"]),
    )
    return h, limits


def authorize(db, uid, t, frame, resting=False):
    now = int(time.time())
    if frame["session"] != "Continuous" or not 0 <= now - frame["time"] <= 6:
        return "Stale or closed market"
    q = frame["quotes"][t.symbol]
    if q["sector"] == "Index":
        return "Index is for observation only"
    reference = q["price"]
    if reference <= 0:
        return "Invalid quote"
    h, l = mark(db, uid, frame)
    if h["halted"]:
        return "Trading suspended"
    if (
        not resting
        and db.execute(
            "SELECT count(*) FROM orders WHERE account=? AND ts>?", (uid, now - 60)
        ).fetchone()[0]
        >= l.rate
    ):
        return "Order rate limit"
    if t.qty > l.quantity:
        return "Order quantity limit"
    price = t.price or reference + 12 * q["step"]
    if abs(price - reference) * 100 > l.deviation * reference:
        return "Price outside allowed range"
    value = max(price, reference + 12 * q["step"]) * t.qty
    if value > l.value:
        return "Order value limit"
    held = next((x["qty"] for x in h["positions"] if x["symbol"] == t.symbol), 0)
    if t.side == "Sell":
        if t.qty > held:
            return "Insufficient shares"
        return None
    if held + t.qty > l.position:
        return "Position limit"
    if value + t.qty > h["cash"]:
        return "Insufficient cash"
    if (held * reference + value) * 100 > l.concentration * h["equity"]:
        return "Concentration limit"
    if (h["invested"] + value) * 100 > l.exposure * h["equity"]:
        return "Exposure limit"
    return None
