from math import sqrt
from random import Random
from statistics import correlation, covariance, fmean, stdev, variance

from engines.statistics import drawdown, returns
from services.history import candles


def analyze(h, frame):
    if not h["positions"]:
        return {}
    names = [p["symbol"] for p in h["positions"]]
    weights = [p["value"] / h["equity"] for p in h["positions"]]
    histories = [
        returns([bar["close"] for bar in candles(s, "1D", frame)]) for s in names
    ]
    matrix = [
        [correlation(a, b) if stdev(a) and stdev(b) else None for a in histories]
        for b in histories
    ]

    def blend(w):
        return [sum(x * y for x, y in zip(w, row)) for row in zip(*histories)]

    daily = blend(weights)
    tail = sorted(daily)[: max(1, len(daily) // 20)]
    rng = Random(123)
    paths = []
    for _ in range(350):
        equity = h["equity"]
        for _ in range(21):
            equity *= 1 + rng.choice(daily)
        paths.append(round(equity))
    points = []
    for _ in range(80):
        w = [rng.random() for s in names]
        w = [x / sum(w) for x in w]
        r = blend(w)
        points.append(
            dict(vol=stdev(r) * sqrt(252) * 100, annual=fmean(r) * 25200, weights=w)
        )
    history = [1]
    for r in daily:
        history.append(history[-1] * (1 + r))
    return dict(
        names=names,
        correlations=matrix,
        contribution=[
            w * covariance(a, daily) / variance(daily) if variance(daily) else None
            for w, a in zip(weights, histories)
        ],
        volatility=stdev(daily) * sqrt(252) * 100,
        var=-tail[-1] * 100,
        cvar=-fmean(tail) * 100,
        worst=min(daily) * 100,
        drawdown=min(drawdown(history)),
        percentiles=[sorted(paths)[i] for i in (17, 175, 332)],
        allocations=points,
        minimum=min(points, key=lambda p: p["vol"]),
    )
