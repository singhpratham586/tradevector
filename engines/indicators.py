from math import log, sqrt
from statistics import fmean, pstdev, stdev


def rolling(x, n, fn=fmean):
    return [fn(x[i - n + 1 : i + 1]) if i >= n - 1 else None for i in range(len(x))]


def smooth(x, n, wilder=False):
    alpha = 1 / n if wilder else 2 / (n + 1)
    out = [None] * len(x)
    start = next((i for i, v in enumerate(x) if v is not None), len(x))
    if start + n <= len(x):
        out[start + n - 1] = fmean(x[start : start + n])
        for i in range(start + n, len(x)):
            out[i] = alpha * x[i] + (1 - alpha) * out[i - 1]
    return out


def relative(up, down):
    if up is None or down is None:
        return None
    return 100 * (up / (up + down)) if up + down else 50


def rsi(x, n):
    diff = [b - a for a, b in zip(x, x[1:])]
    up = smooth([max(d, 0) for d in diff], n, True)
    down = smooth([max(-d, 0) for d in diff], n, True)
    return [None] + [relative(a, b) for a, b in zip(up, down)]


def studies(bars, n=14):
    x, h, l, v = (
        [b[key] / (1 if key == "volume" else 100) for b in bars]
        for key in ("close", "high", "low", "volume")
    )
    typical = [(a + b + c) / 3 for a, b, c in zip(x, h, l)]
    sma = rolling(x, n)
    dev = rolling(x, n, pstdev)
    hi, lo = rolling(h, n, max), rolling(l, n, min)
    tr = [
        max(a - b, abs(a - x[max(0, i - 1)]), abs(b - x[max(0, i - 1)]))
        for i, (a, b) in enumerate(zip(h, l))
    ]
    atr = smooth(tr, n, True)
    fast, slow = smooth(x, 12), smooth(x, 26)
    macd = [a - b if b is not None else None for a, b in zip(fast, slow)]
    plus, minus = [], []
    for i in range(1, len(x)):
        u, d = h[i] - h[i - 1], l[i - 1] - l[i]
        plus.append(u if u > d and u > 0 else 0)
        minus.append(d if d > u and d > 0 else 0)
    dx = [None] + [
        100 * (abs(a - b) / (a + b)) if a + b else 0
        for a, b in zip(smooth(plus, n, True)[n - 1 :], smooth(minus, n, True)[n - 1 :])
    ]
    adx = smooth([None] * (len(x) - len(dx)) + dx, n, True)
    trend = [None] * len(x)
    upper = lower = 0.0
    rising = True
    for i in range(n - 1, len(x)):
        mid = (h[i] + l[i]) / 2
        top, bottom = mid + 3 * atr[i], mid - 3 * atr[i]
        if i > n - 1:
            if x[i - 1] <= upper:
                top = min(top, upper)
            if x[i - 1] >= lower:
                bottom = max(bottom, lower)
            rising = x[i] >= bottom if rising else x[i] > top
        upper, lower = top, bottom
        trend[i] = bottom if rising else top

    def commodity(z):
        avg = fmean(z)
        mad = fmean(abs(k - avg) for k in z)
        return (z[-1] - avg) / (0.015 * mad) if mad else 0

    return {
        "SMA": sma,
        "EMA": smooth(x, n),
        "MACD": macd,
        "Signal": smooth(macd, 9),
        "ADX": adx,
        "Supertrend": trend,
        "RSI": rsi(x, n),
        "Stochastic": [
            None if a is None else 100 * (c - b) / (a - b) if a > b else 50
            for a, b, c in zip(hi, lo, x)
        ],
        "ROC": [None if i < n else 100 * (c / x[i - n] - 1) for i, c in enumerate(x)],
        "CCI": rolling(typical, n, commodity),
        "ATR": atr,
        "Upper band": [a + 2 * b if a else None for a, b in zip(sma, dev)],
        "Lower band": [a - 2 * b if a else None for a, b in zip(sma, dev)],
        "Volatility": [None]
        + rolling(
            [log(b / a) for a, b in zip(x, x[1:])],
            n,
            lambda z: stdev(z) * sqrt(252) * 100,
        ),
        **volume_studies(typical, x, v, n),
    }


def volume_studies(typical, close, volume, n):
    vwap, obv, up, down = [], [], [], []
    total = weight = balance = 0
    for i, (p, c, v) in enumerate(zip(typical, close, volume)):
        total += p * v
        weight += v
        vwap.append(total / weight if weight else None)
        if i:
            balance += v * ((c > close[i - 1]) - (c < close[i - 1]))
            up.append(p * v if p > typical[i - 1] else 0)
            down.append(p * v if p < typical[i - 1] else 0)
        obv.append(balance)
    return {
        "VWAP": vwap,
        "OBV": obv,
        "MFI": [None]
        + [relative(a, b) for a, b in zip(rolling(up, n, sum), rolling(down, n, sum))],
    }
