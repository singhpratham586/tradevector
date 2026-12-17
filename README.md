# TradeVector

[![Terminal checks on main](https://github.com/singhpratham586/tradevector/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/singhpratham586/tradevector/actions/workflows/checks.yml)

Research US and Indian stocks, test a strategy against a benchmark, and practice order execution with **$100,000 in virtual cash**. The paper terminal runs without an API key. Add an Alpha Vantage key to explore historical daily prices.

[Install and run](#install-and-run) · [First paper trade](#first-paper-trade) · [Daily prices](#daily-prices) · [Features](#features) · [Troubleshooting](#troubleshooting)

## How it works

![Three animated flows. Daily prices go from Alpha Vantage through FastAPI to saved history and research. Simulated quotes feed manual paper orders, risk checks and the SQLite ledger. GitHub Actions checks main before Railway deploys the private terminal.](docs/pipeline.svg)

The animation illustrates the three flows. For live build status, select the **Terminal checks** badge or [open the latest workflow run](https://github.com/singhpratham586/tradevector/actions/workflows/checks.yml) to follow each step.

| Workspace | Prices | What you can do |
| --- | --- | --- |
| **Paper** | Simulated quotes stream over WebSocket about every 2 seconds. | Inspect market depth, place virtual orders and review fills, risk and P&L. |
| **US / India** | Alpha Vantage daily bars in USD or BSE prices in INR. Updates happen on request. | Compare saved sessions, screen stocks and run historical backtests. |

**All orders are simulated.** Daily prices can be delayed. TradeVector has no broker connection and cannot send real orders.

## Install and run

You need Git and access to this private repository. Sign in to GitHub when prompted. After cloning, run the commands for **one** setup method from the `tradevector` folder.

```sh
git clone https://github.com/singhpratham586/tradevector.git
cd tradevector
```

If you use GitHub SSH keys, replace the first command with `git clone git@github.com:singhpratham586/tradevector.git`.

### Docker

Start Docker Desktop or Docker Engine with Compose v2 or later. Docker builds the web app, API and C++ exchange. No local Python or Node installation is required.

```sh
docker compose up --build -d
docker compose ps
```

When `terminal` is healthy, open **[http://127.0.0.1:8090](http://127.0.0.1:8090/)**. The [readiness check](http://127.0.0.1:8090/api/ready) should return `"ready": true`. Its `Synthetic` label refers to the paper feed, even when daily research is enabled.

| Task | Command |
| --- | --- |
| Follow startup logs | `docker compose logs -f terminal` |
| Stop the stack and keep the ledger | `docker compose down` |
| Start again | `docker compose up -d` |
| Include [Prometheus](http://127.0.0.1:9090/) | `docker compose --profile monitoring up --build -d` |
| Stop both services | `docker compose --profile monitoring down` |

Compose stores the database and daily prices in the `data` volume at `/srv/state`. Adding `-v` to `down` removes that volume.

### Native

Install **Python 3.13**, **Node.js 22 with npm**, **CMake 3.20+** and a **C++20 compiler**. Use the same architecture for Python and the compiler. No virtual environment activation is needed.

<details>
<summary><strong>Windows · PowerShell</strong></summary>

Install the **Desktop development with C++** workload from Visual Studio Build Tools, then open Developer PowerShell in the repository. Check that `python --version` reports 3.13.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release
ctest --test-dir build -C Release --output-on-failure
npm.cmd --prefix apps/web ci
npm.cmd --prefix apps/web run build
.\TradeVector.cmd
```

The launcher opens the browser when the API is ready. On later visits, double-click **TradeVector.cmd** and keep its console open. If a healthy instance is already running, the launcher opens that instance.

</details>

<details>
<summary><strong>Linux or macOS · Bash or Zsh</strong></summary>

Use a C++20 toolchain such as GCC or Clang. On Linux, install the `venv` package for your Python version if your distribution ships it separately.

```sh
python3.13 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release
ctest --test-dir build -C Release --output-on-failure
npm --prefix apps/web ci
npm --prefix apps/web run build
.venv/bin/python scripts/serve.py --no-browser
```

Open **[http://127.0.0.1:8090](http://127.0.0.1:8090/)**. Reuse the final command to start it again.

</details>

Press **Ctrl+C** in the server console to stop a native instance. Native installs save the ledger in `state/terminal.db` and daily histories in `state/markets/`.

## First paper trade

![Paper terminal with an NVDA candlestick chart, watchlist, order book, sector heatmap and market movers](docs/terminal.png)

1. Open **Markets**. Without a provider key the app starts in Paper automatically. If you see market tabs, select **Paper**.
2. To keep trades across sign-ins, open **Settings → Register** before trading. Registration creates a new profile. Guest positions stay with the guest session.
3. Press `/`, search for `NVDA` and select it. Press `T` to open a paper ticket. Set **Buy**, **Market** and **1** share. Add a journal note and select **Buy 1 NVDA · Paper**.
4. Open **Trade → Orders** to check the result. Review the fill under **Trades**, the holding under **Positions** and your note under **Journal**.
5. Open **Strategies**, choose **Moving average** and select **Run backtest**. Compare the equity curve with SPY. In **Run comparison**, select **Replay** to repeat the run with the original bars.

## Daily prices

1. Get an [Alpha Vantage API key](https://www.alphavantage.co/support/#api-key). If the repository root already contains `.env`, edit it in place. Otherwise, copy [`.env.example`](.env.example) with `Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` in Bash or Zsh.
2. Set `MARKET_KEY=your_key_here` in `.env`. Keep it out of Git, screenshots and browser code. The hosted terminal's access code is a separate credential.
3. Restart the native server. With Docker, run `docker compose up -d --force-recreate terminal` to load the new environment.
4. Select **US**, search for `NVDA` and choose **Load daily**. Load `SPY` too for US backtests. Switch to **India** and load `RELIANCE` to see BSE prices in rupees.
5. Open **Daily brief** with `R` to compare the latest saved session. Select **Daily close** to refresh one symbol or a market.

A fresh checkout has no saved prices. Opening saved charts reuses the local history. Bulk refresh spaces calls 14 seconds apart and shares the provider quota with reports and news. A failed refresh preserves the previous history. Check the session date before comparing stocks.

Historical backtests need at least 100 sessions. US runs require matching SPY dates. Indian studies use buy-and-hold in the selected stock and omit the two spread strategies. Prices are unadjusted, so splits can affect results and dividends are excluded.

## Features

| Area | What to try |
| --- | --- |
| **Markets and Screener** | Compare movers and heatmaps, filter listings, inspect candlesticks and moving averages, or draw a horizontal price level. |
| **Research and alerts** | Press `R` for a daily brief or paper research. Check relative volume and trend. Daily alerts stay in the current browser and update when prices refresh. |
| **Strategy lab** | Test 11 strategies in Paper or US mode and 9 in India. Compare drawdown, Sharpe ratio, trade history and walk-forward results. Signals use the previous close and executions use the next open. |
| **Paper exchange** | Choose the C++20 depth simulator or the Quote model. Try market orders and GTC, IOC or FOK limits. Repeated submissions with the same order ID and terms settle once. |
| **Portfolio and risk** | Inspect exposure, correlations, historical VaR and CVaR, and 21-day simulations. Use **More → Risk management** to change limits or suspend paper trading. |
| **Audit and monitoring** | Inspect fills and the event log. Open **More → System monitor** to verify the event digest chain and check process metrics. |

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Docker cannot connect to its engine | Start Docker Desktop or the Docker daemon. Run `docker compose ps` again. |
| Port 8090 is busy | Run one copy at a time. Stop the existing native server or Compose stack before switching methods. |
| “Build the web terminal first” | Run the npm install and build commands above. The server expects `apps/web/out/index.html`. Rebuild after frontend edits. |
| Exchange is disabled | Build the C++ targets and restart the API. The loader looks in `build/` and `build/Release/`. Quote mode works without the library. |
| US and India are missing | Check `MARKET_KEY` in the root `.env` and restart or recreate the service. A new listing still needs **Load daily**. |
| A daily refresh fails | Check the provider quota and the last saved date. Allow time between requests. Successful responses are cached for 15 minutes. |

## Tests and deployment

After a native build, run these checks from the repository root.

| Check | Command |
| --- | --- |
| Exchange | `ctest --test-dir build -C Release --output-on-failure` |
| API and strategies on Windows | `.\.venv\Scripts\python.exe -m pytest -q` |
| API and strategies on Linux or macOS | `.venv/bin/python -m pytest -q` |

[GitHub Actions](.github/workflows/checks.yml) runs native tests and sanitizers, Python checks, the web build, a browser workflow and Compose validation. The private Railway service tracks `main` and waits for those checks to pass before deploying. It runs one API worker with a persistent volume. The access code protects the hosted workspace. Local installs listen on loopback.

[Architecture](docs/architecture.md) · [API and model assumptions](docs/operations.md) · [Configuration and Railway setup](docs/deployment.md) · [Benchmarks and test notes](docs/verification.md) · [Local API explorer](http://127.0.0.1:8090/docs)

[MIT license](LICENSE). Lightweight Charts™ is provided by [TradingView](https://www.tradingview.com/). Third-party packages and marks retain their own terms.
