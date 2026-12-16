import time
from collections import deque
from threading import Lock

import psutil

from services.fills import library
from services.store import transaction

process = psutil.Process()
begin = time.monotonic()
events = deque(maxlen=10000)
mutex = Lock()
connections = 0
faults = 0


def record(key, start):
    with mutex:
        events.append((time.monotonic(), key, (time.perf_counter() - start) * 1000))


def stats():
    now = time.monotonic()
    start = time.perf_counter()
    with transaction() as db:
        db.execute("SELECT 1 FROM accounts LIMIT 1").fetchone()
    db_ms = (time.perf_counter() - start) * 1000
    with mutex:
        recent = [r for r in events if now - r[0] < 60]

    def measure(k):
        data = sorted(d for t, key, d in recent if key == k)
        return dict(
            count=len(data),
            rate=len(data) / max(1, min(60, now - begin)),
            p95=data[int(0.95 * len(data))] if data else None,
        )

    return dict(
        uptime=int(now - begin),
        cpu=process.cpu_percent(),
        memory=process.memory_info().rss / 1048576,
        connections=connections,
        errors=faults,
        db=db_ms,
        native=bool(library),
        timings={
            k: measure(k) for k in ["request", "order", "feed", "matching", "violation"]
        },
    )
