from datetime import UTC, datetime
from decimal import Decimal
from random import Random

from services.instruments import SYMBOLS
from services.market import path


def validate(rows):
    last = 0
    for row in rows:
        t, o, h, l, c, v = [
            row[k] for k in ("time", "open", "high", "low", "close", "volume")
        ]
        if not all(type(x) is int for x in (t, o, h, l, c, v)) or not (
            last < t
            and 0 < l <= min(o, c) <= max(o, c) <= h <= 100_000_000
            and 0 <= v < 10**13
        ):
            raise ValueError("Invalid or unordered candle")
        last = t
    if not rows:
        raise ValueError("History unavailable")
    return rows


FRAMES = {
    "1m": 60,
    "5m": 300,
    "15m": 900,
    "1h": 3600,
    "4h": 14400,
    "1D": 86400,
    "1W": 604800,
}


def candles(symbol, interval, frame):
    step = FRAMES[interval]
    tail_bars = getattr(frame, "tails", {}).get((symbol, step), ())
    end = tail_bars[0]["time"] if tail_bars else frame["time"] // step * step
    quote = frame["quotes"][symbol]
    rng = Random(symbol + interval)
    scale = min(0.023, 0.0013 * (step / 300) ** 0.44)
    tail = (
        path(symbol, 122, interval)
        if step <= 900
        else [quote["previous"], SYMBOLS[symbol][2]]
    )
    prefix = []
    prior = tail[0]
    for i in range(420 - len(tail)):
        prior = max(10, round(prior * (1 + rng.gauss(-0.00048, scale))))
        prefix.append(prior)
    series = prefix[::-1] + tail
    series[-1] = tail_bars[0]["open"] if tail_bars else quote["price"]
    rows = []
    for i, c in enumerate(series):
        o = series[max(0, i - 1)]
        wick = max(1, round(c * scale * 0.91))
        high = max(o, c) + rng.randint(1, wick)
        low = max(1, min(o, c) - rng.randint(1, wick))
        volume = int(
            (0.24 + rng.expovariate(2) + abs(o - c) / wick * 0.4)
            * 250000
            * min(300, step / 300)
        )
        rows.append(
            dict(
                time=end - (len(series) - 1 - i) * step,
                open=o,
                high=high,
                low=low,
                close=c,
                volume=volume,
            )
        )
    if tail_bars:
        first = tail_bars[0]
        rows[-1].update(
            close=first["close"],
            high=max(rows[-1]["high"], first["high"]),
            low=min(rows[-1]["low"], first["low"]),
            volume=rows[-1]["volume"] + first["volume"],
        )
        rows.extend(tail_bars[1:])
    return validate(rows[-420:])


def daily(data):
    rows = []
    for day, row in sorted(data.items()):
        prices = [
            int(Decimal(row[f"{i}. {key}"]) * 100)
            for i, key in enumerate(["open", "high", "low", "close"], 1)
        ]
        rows.append(
            dict(
                time=int(
                    datetime.strptime(day, "%Y-%m-%d").replace(tzinfo=UTC).timestamp()
                ),
                **dict(zip(["open", "high", "low", "close"], prices)),
                volume=int(row["5. volume"]),
            )
        )
    return validate(rows)
