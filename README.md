# TradeVector

TradeVector combines US and Indian end-of-day market research with a separate paper trading terminal.

![Markets workspace on a synthetic feed](docs/terminal.png)

## Open this workspace

On the prepared Windows machine, double-click **TradeVector.cmd**. The launcher opens [the terminal](http://127.0.0.1:8090/) and runs one local API worker. Keep the console open during use. If a server is already listening, the launcher opens the existing instance.

### Daily research

With MARKET_KEY configured, choose **US** for USD or **India** for BSE listings in INR. The ribbon shows a subset of saved listings. Press **/** to open another symbol. **Load daily** requests a history from Alpha Vantage. Dates on the chart identify the trading session. The price is an unadjusted daily close and can be delayed.

- **Daily brief** or **R** compares the most recent saved session. Heatmap, movers and breadth exclude older listings. The screener shows each listing's own date.
- **Technical overview** shows a rising trend when the close exceeds the 20-day average and that average exceeds the 50-day average. The reverse order gives a falling trend. Relative volume compares the latest volume with the previous 20 sessions.
- **Alerts** saves conditions per market and local profile in this browser. Open the market and refresh the daily prices to evaluate changes. There are no background or email notifications.
- **Backtest** runs a simulation over at least 100 saved daily bars. US studies need matching SPY dates. Indian studies compare the stock against a buy-and-hold allocation in the same stock and exclude pair strategies. Returns omit dividends and can reflect splits.
- **Daily close** opens the refresh controls. Refresh one symbol or the current market. A bulk refresh spaces requests by 14 seconds. Switching markets or leaving the research workspace stops pending requests. New listings, provider reports and updates share the [provider quota](https://www.alphavantage.co/support/).

### Paper workspace

Choose **Paper** to use a simulated market. Trade, Portfolio and Risk management always use this workspace. The daily dashboard cannot send orders to a broker.

A guest gets $100,000 of virtual cash. Open **Settings → Register** before placing trades you want to retain across logins. Registration creates a separate account. Switching users ends access to the guest account. Sessions expire after seven days.

1. Press **/** to search. Click a watchlist row or heatmap tile to load a symbol. Change the interval, zoom with the mouse wheel and drag the plot to inspect history. Use the pen to add a horizontal level.
2. Click a depth row for a limit ticket or press **T** for a market ticket. Review the mode and journal note before submitting. Orders, fills and audit events appear under **Trade**.
3. Open **Strategies**, choose an instrument and run a backtest. The comparison table can replay an earlier configuration on its archived bars. A synthetic strategy signal can open a review ticket. Submission always requires a separate action.
4. Use **More → Risk management** to set limits or suspend trading and cancel pending orders. **More → System monitor** shows measurements from this process and can check the event digest chain.
5. Press **R** for read-only research. Local rules recognize trend, comparisons, momentum, portfolio and strategy questions. Fundamentals, earnings and news need a provider key.

## Design priorities

The most important failure mode is a retry that debits the same account twice. TradeVector claims each client order ID inside a SQLite write transaction. Risk decisions, fills, weighted cost, fees, account mutations and event digests commit together. A repeated request with identical terms returns its stored order. Changing the terms while reusing the ID returns a conflict.

A second challenge is making a study reproducible while prices move. Every saved run archives the exact input bars and benchmark alongside the strategy version. On replay the server recomputes the result. The signal uses the preceding close, and the execution uses the next open. Each forward test selects a parameter using an earlier window.

The C++20 exchange uses a single writer per book. Matching works in integer ticks and quantities and has no database or network dependency. The web terminal uses that library for snapshot sweeps. A separate quote mode applies a deterministic spread and slippage rule. Both modes use virtual funds only.

## Build from a clean checkout

Use Python 3.13, Node 22, CMake 3.20+ and a C++20 compiler. On Windows use a Visual Studio developer shell with the C++ workload or a working LLVM toolchain. The prepared Windows build used LLVM-MinGW. Run from the repository root.

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release
ctest --test-dir build -C Release --output-on-failure
npm --prefix apps/web ci
npm --prefix apps/web run build
.venv\Scripts\python -m pytest -q
.\TradeVector.cmd
```

On Linux, activate the virtual environment with `source .venv/bin/activate`, use `python` for the Python commands, and start with `python scripts/serve.py --no-browser`. Build the static terminal before starting the server. Rebuild after frontend changes. Restart the API after native builds. Without the library, Exchange mode is disabled and Quote mode remains available.

An alternative is `docker compose up --build`. The optional command `docker compose --profile monitoring up --build` also runs Prometheus on loopback port 9090. A named volume holds the ledger. Keep the service on loopback and run a single worker.

## Optional data and research

Copy .env.example to .env and restart. Keep credentials off the client and out of Git.

| Setting | Purpose |
| --- | --- |
| MARKET_KEY | [Alpha Vantage](https://www.alphavantage.co/documentation/) for daily bars, company data, statements, earnings, distributions, splits, quotes and headlines |
| RESEARCH_URL, RESEARCH_MODEL, RESEARCH_TOKEN | Optional HTTPS or loopback chat-completions endpoint for selecting a read-only tool. Enabling it sends the text of each submitted question to that endpoint. |
| TRADEVECTOR_DB | SQLite path, defaulting to state/terminal.db |
| COOKIE_SECURE | Set to 1 when the client connection uses HTTPS |

Alpha Vantage daily bars are saved under the markets folder beside the configured database. Reopening charts and running the screener reuse saved files. The provider client also caches responses for 15 minutes with a 13-second request interval and a one-minute failure cooldown. If SPY is missing, load or refresh it before running US backtests. Coverage depends on the provider. A failed refresh keeps the previous saved history. Keep the local environment file and state folder private.

## Private cloud deployment

The Railway deployment uses a single container with HTTPS at the platform edge. Anyone who knows the address can reach the sign-in page and readiness check. The workspace, provider requests, WebSocket, API docs and metrics require an access cookie. **Settings → Lock this device** clears that browser's access. Use a registered paper profile to see the same account on both devices. Browser favorites and daily alerts are local to each device.

The service uses the production Dockerfile. Set the Railway health check to `/api/ready` with a 120-second timeout and enable sleep when idle. Attach one persistent volume at `/srv/state` before first use. Set `RAILWAY_RUN_UID=0` for a root-owned mount. The startup script assigns the state directory to the terminal user, drops root privileges and starts one worker on the assigned port. Keep one replica to avoid duplicate simulation loops.

Set `TV_PRIVATE=1` and provide `TV_ACCESS_HASH` as a private service variable. Generate an access code with at least 24 cryptographically random bytes, encode it as URL-safe text, and store the lowercase SHA-256 hex digest of that exact text on the service. This mechanism requires a random secret and is unsuitable for a human-chosen password. Keep the code in a password manager. Replacing the digest and restarting the service revokes previous access. The automatically assigned domain must match `RAILWAY_PUBLIC_DOMAIN`. Use `TERMINAL_HOST` for a standalone private deployment behind a trusted HTTPS proxy.

Provide `MARKET_KEY` through the host's private environment, never as a build argument. Files under `infrastructure/initial-prices/` are optional first-run daily price snapshots. Exclude the local account database, credentials and session files from the build context. Check the host's current spending limits and storage retention before enabling the service. A sleeping service may take a moment to wake.

## Verification and scope

- [Architecture and implementation gates](docs/architecture.md)
- [API, accounting, strategy assumptions and limitations](docs/operations.md)
- [Native benchmarks and test record](docs/verification.md)
- [Interactive API schema](http://127.0.0.1:8090/docs)

This release targets local research. It uses a static Next.js build, FastAPI, SQLite, a bounded in-memory quote history and a native exchange library. A public multi-user deployment, real-time licensed feeds, distributed recovery and institutional execution are outside the verified scope.

The source is MIT licensed. Third-party packages and marks retain their own terms. Lightweight Charts™ is provided by [TradingView](https://www.tradingview.com/).
