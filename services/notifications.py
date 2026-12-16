import time
from statistics import fmean, stdev

from engines.indicators import rsi
from packages.events import emit
from services.history import candles
from services.store import rows, transaction


def observe(symbol, frame):
    q = frame["quotes"][symbol]
    bars = candles(symbol, "1D", frame)[-51:]
    return measures(bars, q["price"], q["change"], q["volume"])


def measures(bars, price, change, volume):
    prior_volume = fmean(b["volume"] for b in bars[-21:-1])
    x = [b["close"] for b in bars]
    returns = [b / a - 1 for a, b in zip(x, x[1:])]
    return {
        "Price": price / 100,
        "Change %": change,
        "Volume": volume,
        "RSI": rsi(x, 14)[-1],
        "Volatility": 100 * stdev(returns[-20:]) * 252**0.5,
        "Relative volume": volume / prior_volume if prior_volume else 0,
        "Breakout": 100 * (x[-1] / max(x[-21:-1]) - 1),
    }


def check_alerts(frame):
    with transaction(True) as db:
        cache = {}
        for a in rows(db, "SELECT * FROM alerts WHERE fired IS NULL"):
            s = a["symbol"]
            if s not in cache:
                cache[s] = observe(s, frame)
            val = cache[s][a["metric"]]
            if (
                val > a["threshold"]
                if a["direction"] == "Above"
                else val < a["threshold"]
            ):
                db.execute(
                    "UPDATE alerts SET fired=? WHERE id=?", (int(time.time()), a["id"])
                )
                emit(
                    db,
                    a["account"],
                    "AlertTriggered",
                    dict(symbol=s, metric=a["metric"], value=val),
                )
