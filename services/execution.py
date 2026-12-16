import time

from fastapi import HTTPException

from engines.risk import authorize, mark
from packages.contracts import Ticket
from packages.events import emit
from services import monitor
from services.fills import match
from services.portfolio import settle
from services.store import rows, transaction


def execute(db, uid, t, frame, resting=False):
    error = authorize(db, uid, t, frame, resting)
    left = t.qty
    if error:
        status = "Rejected" if not resting else "Cancelled"
        emit(db, uid, "RiskLimitBreached", dict(reason=error, symbol=t.symbol), t.id)
    else:
        start = time.perf_counter()
        fills = match(t, frame)
        monitor.record("matching", start)
        if resting and not fills:
            return
        if not resting:
            emit(db, uid, "OrderAccepted", dict(symbol=t.symbol), t.id)
        for price, qty in fills:
            if qty <= 0 or qty > left or price <= 0:
                raise RuntimeError("Invalid fill")
            settle(db, uid, t, price, qty)
            left -= qty
        status = "Filled" if not left else "Open" if t.policy == "GTC" else "Cancelled"
        if fills:
            h, _ = mark(db, uid, frame)
            emit(
                db,
                uid,
                "PortfolioUpdated",
                dict(equity=h["equity"], cash=h["cash"]),
                t.id,
            )
    db.execute(
        "UPDATE orders SET remaining=?,status=?,reason=? WHERE account=? AND id=?",
        (left, status, error or "", uid, t.id),
    )
    emit(db, uid, "Order" + status, dict(remaining=left, reason=error), t.id)


def submit(uid, t, frame):
    with transaction(True) as db:

        def get():
            return db.execute(
                "SELECT * FROM orders WHERE account=? AND id=?", (uid, t.id)
            ).fetchone()

        old = get()
        if old:
            if any(old[k] != v for k, v in t.model_dump().items()):
                raise HTTPException(409, "Order ID conflict")
            return dict(old)
        db.execute(
            "INSERT INTO orders VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                uid,
                t.id,
                int(time.time()),
                t.symbol,
                t.side,
                t.qty,
                t.qty,
                t.price,
                t.policy,
                t.mode,
                "Submitted",
                "",
                t.note,
            ),
        )
        emit(db, uid, "OrderSubmitted", t.model_dump(), t.id)
        execute(db, uid, t, frame)
        return dict(get())


def cancel(db, uid, ref=None):
    for row in db.execute(
        "SELECT id FROM orders WHERE account=? AND status='Open' AND (? IS NULL OR id=?)",
        (uid, ref, ref),
    ).fetchall():
        db.execute(
            "UPDATE orders SET status='Cancelled' WHERE account=? AND id=?",
            (uid, row["id"]),
        )
        emit(db, uid, "OrderCancelled", dict(reason="Manual"), row["id"])


def process(frame):
    with transaction(True) as db:
        for row in rows(db, "SELECT * FROM orders WHERE status='Open' ORDER BY rowid"):
            t = Ticket(**{k: row[k] for k in Ticket.model_fields})
            execute(
                db,
                row["account"],
                t.model_copy(update={"qty": row["remaining"]}),
                frame,
                True,
            )
        for (uid,) in db.execute("SELECT DISTINCT account FROM positions").fetchall():
            h, _ = mark(db, uid, frame)
            if h["halted"]:
                cancel(db, uid)
