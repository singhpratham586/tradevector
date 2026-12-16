"""Daily research data. Paper quotes and positions never use this registry."""

import json
import os
import time
from pathlib import Path
from statistics import fmean
from threading import Lock

from services.history import validate
from services.listings import CATALOG, INDIA, US
from services.notifications import measures
from services.provider import DataUnavailable, provider

write_lock = Lock()


def location(symbol):
    if symbol not in US and symbol not in INDIA:
        raise DataUnavailable("Choose a supported daily listing.")
    return (
        Path(os.getenv("TRADEVECTOR_DB", "state/terminal.db")).parent
        / "markets"
        / (symbol + ".json")
    )


def checked(rows):
    validate(rows)
    if (
        len(rows) < 51
        or rows[-1]["time"] > time.time()
        or any(b["time"] % 86400 for b in rows)
    ):
        raise ValueError("Invalid daily series")
    return rows


def cached(symbol):
    path = location(symbol)
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if data["symbol"] == symbol and type(data["fetched"]) is int:
            return checked(data["bars"]), data["fetched"]
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return None


def history(symbol, refresh=False):
    snapshot = cached(symbol)
    if snapshot and not refresh:
        return snapshot[0]
    path = location(symbol)
    try:
        bars = checked(provider.fetch(symbol, "TIME_SERIES_DAILY"))
    except (ValueError, KeyError, TypeError):
        raise DataUnavailable(
            "Incomplete daily data. Saved prices were preserved."
        ) from None
    with write_lock:
        previous = cached(symbol)
        if previous and previous[0][-1]["time"] > bars[-1]["time"]:
            raise DataUnavailable(
                "The provider returned an older close. Saved prices were preserved."
            )
        path.parent.mkdir(parents=True, exist_ok=True)
        temp = path.with_suffix(".tmp")
        temp.write_text(
            json.dumps(
                {"symbol": symbol, "fetched": int(time.time()), "bars": bars},
                separators=(",", ":"),
            ),
            encoding="utf-8",
        )
        temp.replace(path)
    return bars


def snapshot(region):
    quotes, signals = {}, {}
    for symbol, (name, sector) in CATALOG[region].items():
        saved = cached(symbol)
        if not saved:
            continue
        bars, fetched = saved
        x = [b["close"] for b in bars]
        last = bars[-1]
        change = 100 * (x[-1] / x[-2] - 1)
        quotes[symbol] = {
            "symbol": symbol,
            "name": name,
            "sector": sector,
            "price": x[-1],
            "previous": x[-2],
            "step": x[-1] - x[-2],
            "volume": last["volume"],
            "change": change,
            "line": x[-30:],
            "asOf": last["time"],
            "fetched": fetched,
            "sessions": len(x),
        }
        signals[symbol] = {
            **measures(bars, x[-1], change, last["volume"]),
            "SMA 20": fmean(x[-20:]) / 100,
            "SMA 50": fmean(x[-50:]) / 100,
            "Low": min(b["low"] for b in bars[-20:]) / 100,
            "High": max(b["high"] for b in bars[-20:]) / 100,
            "5 days": 100 * (x[-1] / x[-6] - 1),
        }
    return {
        "catalog": CATALOG[region],
        "quotes": quotes,
        "signals": signals,
        "currency": "INR" if region == "IN" else "USD",
        "source": "Alpha Vantage",
    }
