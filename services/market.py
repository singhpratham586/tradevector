import random
import time

from services.instruments import SYMBOLS


def path(symbol, count, seed="day"):
    _, _, price, bps = SYMBOLS[symbol]
    rng = random.Random(symbol + seed)
    start = round(price * 10000 / (10000 + bps))
    nodes = [
        0,
        0.19,
        0.09,
        0.41,
        0.52,
        0.34,
        0.28,
        0.57,
        0.87,
        0.71,
        0.64,
        0.88,
        1.02,
        1,
    ]
    if symbol != "NVDA":
        nodes = [0] + [i / 13 + rng.uniform(-0.45, 0.45) for i in range(1, 13)] + [1]
    values = [start]
    for i in range(1, count):
        t = i * 13 / (count - 1)
        j = min(int(t), 12)
        target = start + (price - start) * (
            nodes[j] + (nodes[j + 1] - nodes[j]) * (t - j)
        )
        values.append(
            max(
                1,
                round(
                    values[-1] * 0.61
                    + target * 0.39
                    + rng.gauss(0, price * (0.00158 if seed != "day" else 0.00122))
                ),
            )
        )
    values[-1] = price
    return values


def depth(symbol, price, seq):
    rng = random.Random(symbol + str(seq // 2))
    step = max(1, price // 18000)

    def side(direction):
        return [
            [price + direction * step * i, rng.randrange(55, 980)] for i in range(1, 13)
        ]

    return {"bids": side(-1), "asks": side(1)}


class Snapshot(dict):
    """Only public fields go over the wire. Each frame owns immutable bar tails."""

    tails: dict


class Market:
    def __init__(self):
        self.seq = 0
        self.quotes = {}
        self.lines = {s: path(s, 55) for s in SYMBOLS}
        self.tick()

    def tick(self):
        now = int(time.time())
        quotes = {}
        for symbol, (name, sector, base, _) in SYMBOLS.items():
            rng = random.Random(f"{symbol}:{self.seq}")
            prev = self.quotes.get(symbol, {})
            price = prev.get("price", base)
            move = max(1, base // 11000)
            price += rng.randint(-move, move) + round((base - price) / 30)
            line = self.lines[symbol][:-1] + [price]
            volume = prev.get(
                "volume", rng.randrange(6_000_000, 152_000_000)
            ) + rng.randint(10, 5000)
            quotes[symbol] = dict(
                symbol=symbol,
                name=name,
                sector=sector,
                price=price,
                change=round((price / line[0] - 1) * 100, 2),
                previous=line[0],
                line=line,
                volume=volume,
                step=max(1, price // 18000),
            )
        self.seq += 1
        self.quotes = quotes
        frame = Snapshot(
            source="Synthetic",
            seq=self.seq,
            time=now,
            quotes=quotes,
            session="Continuous",
        )
        from services.buckets import advance

        frame.tails = advance(getattr(self, "frame", None), frame)
        self.frame = frame
        return frame


market = Market()
