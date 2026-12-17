# Verification record

For the current build, see [Terminal checks on GitHub](https://github.com/singhpratham586/tradevector/actions/workflows/checks.yml). The [first private release run](https://github.com/singhpratham586/tradevector/actions/runs/50060248957) passed native tests and sanitizers, 32 Python tests, the production web build, the browser workflow and Compose configuration validation. The local measurements below describe the earlier benchmark build.

## Native exchange

The [raw output](../benchmarks/windows.txt) records three invocations on a Windows x64 host with an AMD Ryzen 5 5600H and LLVM-MinGW Clang 23.1.8. The executable was compiled with `-std=c++20 -static -O2`. Run `python benchmarks/measure.py` after compiling the matching_bench target.

Each trial submitted 409,600 orders of 25 shares at one price. In the alternating workload, every other order crossed. In the burst workload, 256 sell orders accumulated before 256 buys crossed. Each workload produced 204,800 fills. The table gives the median observed rate and percentile across the three trials and the largest observed maximum.

| Workload | Orders/s | Trades/s | p50 ns | p95 ns | p99 ns | Max ns |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Alternating | 4,942,108 | 2,471,054 | 200 | 200 | 300 | 33,400 |
| Bursts of 256 | 5,296,047 | 2,648,023 | 100 | 200 | 600 | 86,200 |

The harness sampled 7.45 MiB peak process RSS and approximately 82.1% of one CPU core across trials. Process sampling includes setup, sorting and reporting. It can miss peaks. The short runs use steady-clock deltas around one in-memory book submission and exhibit coarse timer quantization. They exclude network, risk, depth reconstruction, Python and database overhead. These are synthetic throughput measurements. No claim is made about exchange connectivity or production latency.

## Checks performed on the original benchmark build

| Area | Observed result |
| --- | --- |
| CMake and CTest | Four targets built with Ninja. Native priority test passed, including 30,000 generated orders. |
| Memory and undefined behavior | The exchange test executable completed under Clang AddressSanitizer and UndefinedBehaviorSanitizer. |
| Python | 22 tests passed with the native library present. One deprecation warning from the Starlette test client adapter. |
| Terminal | Next.js production export and type checks passed. Desktop and mobile layouts inspected in headless Chrome. |
| Browser workflow | Symbol search, chart studies, paper fill, journal, analytics, suspension, screening, backtest, replay, research and audit verification passed. |
| Dependencies | npm audit reported zero known vulnerabilities for the installed tree. pip check reported compatible dependencies. |
| Infrastructure | Docker Compose configuration validated. Container startup and hosted CI were not exercised. |

The browser test creates an isolated guest and sends paper orders. Use a separate test ledger when reproducing it. Set TRADEVECTOR_DB to a temporary path and run the server. In a second shell run `cd apps/web`, then `npx playwright install chromium` and `node tests/terminal.mjs`. TEST_BASE can target another local port. Set CHROME_CHANNEL to chrome to use installed Chrome.

External market and model credentials were unavailable. The tests cover missing provider credentials and unrecognized tool selections using isolated fixtures. Live provider response quality, rate budgets, soak tests, thread sanitization and production recovery remain unverified.
