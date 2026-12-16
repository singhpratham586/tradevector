import ctypes as c
import sys
from pathlib import Path

from services.market import depth

name = {"win32": "sweep.dll", "darwin": "sweep.dylib"}.get(sys.platform, "sweep.so")
root = Path(__file__).resolve().parents[1] / "build"
library = None
for path in (root / name, root / "Release" / name):
    if path.is_file():
        library = c.CDLL(str(path))
        value = c.c_int64
        library.sweep.argtypes = [
            c.POINTER(value),
            c.c_int,
            c.c_int,
            value,
            value,
            c.c_int,
            c.POINTER(value),
        ]
        library.sweep.restype = c.c_int
        break


def match(t, frame):
    q = frame["quotes"][t.symbol]
    buy = t.side == "Buy"
    price, step = q["price"], q["step"]
    limit = t.price or price + (12 if buy else -12) * step
    if t.mode == "Quote":
        fill = price + (step + 1) * (1 if buy else -1)
        if fill <= limit if buy else fill >= limit:
            return [(fill, t.qty)]
        return []
    if not library:
        raise RuntimeError("Exchange library unavailable")
    levels = depth(t.symbol, price, frame["seq"])["asks" if buy else "bids"]
    buf = value * (len(levels) * 2)
    src = buf(*(x for level in levels for x in level))
    out = buf()
    n = library.sweep(src, len(levels), buy, t.qty, limit, t.policy == "FOK", out)
    if not 0 <= n <= len(levels):
        raise RuntimeError("Exchange rejected snapshot")
    return [(out[2 * i], out[2 * i + 1]) for i in range(n)]
