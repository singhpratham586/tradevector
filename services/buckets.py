"""Bounded, copy-on-write candle updates outside the socket payload."""

INTERVALS = (60, 300, 900, 3600, 14400, 86400, 604800)


def advance(previous, frame):
    if previous and (
        frame["seq"] <= previous["seq"] or frame["time"] < previous["time"]
    ):
        raise ValueError("Regressing market sequence or time")
    result = {}
    for symbol, quote in frame["quotes"].items():
        price = quote["price"]
        delta = (
            quote["volume"] - previous["quotes"][symbol]["volume"] if previous else 0
        )
        if delta < 0 or price <= 0:
            raise ValueError("Invalid tick")
        for seconds in INTERVALS:
            key = (symbol, seconds)
            prior = previous.tails[key] if previous else ()
            ts = frame["time"] // seconds * seconds
            if prior and prior[-1]["time"] == ts:
                old = prior[-1]
                item = old | {
                    "high": max(old["high"], price),
                    "low": min(old["low"], price),
                    "close": price,
                    "volume": old["volume"] + delta,
                }
                result[key] = prior[:-1] + (item,)
            else:
                item = dict(
                    time=ts,
                    open=price,
                    high=price,
                    low=price,
                    close=price,
                    volume=delta,
                )
                result[key] = prior[-420:] + (item,)
    return result
