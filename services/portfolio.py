import time

from packages.events import emit
from services.store import rows


def holdings(db, uid, quotes):
    account = db.execute("SELECT * FROM accounts WHERE id=?", (uid,)).fetchone()
    positions = rows(db, "SELECT symbol,qty,cost FROM positions WHERE account=?", uid)
    for p in positions:
        quote = quotes[p["symbol"]]
        value = p["qty"] * quote["price"]
        p.update(value=value, pnl=value - p["cost"], sector=quote["sector"])
    invested = sum(p["value"] for p in positions)
    return dict(
        name=account["name"],
        initial=account["initial"],
        cash=account["cash"],
        realized=account["realized"],
        equity=account["cash"] + invested,
        invested=invested,
        positions=positions,
        halted=bool(account["halted"]),
    )


def settle(db, uid, ticket, price, qty):
    buy = ticket.side == "Buy"
    fee = qty
    symbol = ticket.symbol
    held, cost = db.execute(
        "SELECT qty,cost FROM positions WHERE account=? AND symbol=?", (uid, symbol)
    ).fetchone() or (0, 0)
    gross = price * qty
    if buy:
        cash = -gross - fee
        pnl = 0
        held += qty
        cost -= cash
    else:
        if held < qty:
            raise ValueError("Oversell")
        basis = (cost * qty + held // 2) // held
        cash = gross - fee
        pnl = cash - basis
        held -= qty
        cost -= basis
    db.execute(
        "UPDATE accounts SET cash=cash+?,realized=realized+? WHERE id=?",
        (cash, pnl, uid),
    )
    if held:
        db.execute(
            "INSERT OR REPLACE INTO positions VALUES(?,?,?,?)",
            (uid, symbol, held, cost),
        )
    else:
        db.execute("DELETE FROM positions WHERE account=? AND symbol=?", (uid, symbol))
    db.execute(
        "INSERT INTO fills(account,ref,ts,symbol,side,qty,price,fee,pnl) VALUES(?,?,?,?,?,?,?,?,?)",
        (uid, ticket.id, int(time.time()), symbol, ticket.side, qty, price, fee, pnl),
    )
    emit(
        db,
        uid,
        "TradeExecuted",
        dict(symbol=symbol, price=price, qty=qty, side=ticket.side, fee=fee, pnl=pnl),
        ticket.id,
    )
    emit(
        db, uid, "PositionUpdated", dict(symbol=symbol, qty=held, cost=cost), ticket.id
    )
