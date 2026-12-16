"""Run three trials and sample process memory and CPU."""

import os
import subprocess
import time
from pathlib import Path
import psutil

program = Path("build") / (
    "matching_bench.exe" if os.name == "nt" else "matching_bench"
)
if not program.exists():
    program = program.parent / "Release" / program.name
peak = 0
cpu = elapsed = 0
for run in range(3):
    start = time.perf_counter()
    p = psutil.Popen([str(program)], stdout=subprocess.PIPE, text=True)
    used = 0
    while p.poll() is None:
        try:
            peak = max(peak, p.memory_info().rss)
            times = p.cpu_times()
            used = times.user + times.system
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            break
        time.sleep(0.005)
    output, _ = p.communicate(timeout=20)
    if p.returncode:
        raise SystemExit(p.returncode)
    elapsed += time.perf_counter() - start
    cpu += used
    print(output, end="")
print(
    f"sampled peak RSS {peak / 1048576:.2f} MiB, sampled process CPU {cpu / elapsed * 100:.1f}% of one core"
)
