# Configuration and deployment

[Return to the installation guide](../README.md#install-and-run)

## Local configuration

The root `.env` file is optional. The native launcher reads it at startup. Compose passes `MARKET_KEY` and the three `RESEARCH_*` settings to the container and keeps its database on the `data` volume. Only run one API worker. Two workers would produce independent simulated feeds and both would process pending orders.

To configure a new install, copy [`.env.example`](../.env.example) to `.env`, fill in the values you need and restart. Keep credentials on the server and out of Git.

| Setting | Purpose |
| --- | --- |
| MARKET_KEY | [Alpha Vantage](https://www.alphavantage.co/documentation/) for daily bars, company data, statements, earnings, distributions, splits, quotes and headlines |
| RESEARCH_URL, RESEARCH_MODEL, RESEARCH_TOKEN | Optional HTTPS or loopback chat-completions endpoint for selecting a read-only tool. Enabling it sends the text of each submitted question to that endpoint. |
| TRADEVECTOR_DB | SQLite path, defaulting to state/terminal.db |
| COOKIE_SECURE | Use 1 for HTTPS and 0 for local HTTP. Cloud sessions always use secure cookies. |

Alpha Vantage daily bars are saved under the markets folder beside the configured database. Reopening charts and running the screener reuse saved files. The provider client also caches responses for 15 minutes with a 13-second request interval and a one-minute failure cooldown. If SPY is missing, load or refresh it before running US backtests. Coverage depends on the provider. A failed refresh keeps the previous saved history. Keep the local environment file and state folder private.

## Private cloud deployment

The Railway service tracks the private repository’s `main` branch. **Wait for CI** is enabled. A push triggers the [terminal checks](../.github/workflows/checks.yml) before deployment. Keep the GitHub App scoped to this repository.

The Railway deployment uses a single container with HTTPS at the platform edge. Anyone who knows the address can reach the sign-in page and readiness check. The workspace, provider requests, WebSocket, API docs and metrics require an access cookie. **Settings → Lock this device** clears that browser's access. Use a registered paper profile to see the same account on both devices. Browser favorites and daily alerts are local to each device.

The service uses the production Dockerfile. Set the Railway health check to `/api/ready` with a 120-second timeout and enable sleep when idle. Attach one persistent volume at `/srv/state` before first use. Set `RAILWAY_RUN_UID=0` for a root-owned mount. The startup script assigns the state directory to the terminal user, drops root privileges and starts one worker on the assigned port. Keep one replica to avoid duplicate simulation loops.

Set `TV_PRIVATE=1` and provide `TV_ACCESS_HASH` as a private service variable. Generate an access code with at least 24 cryptographically random bytes, encode it as URL-safe text, and store the lowercase SHA-256 hex digest of that exact text on the service. This mechanism requires a random secret and is unsuitable for a human-chosen password. Keep the code in a password manager. Replacing the digest and restarting the service revokes previous access. The automatically assigned domain must match `RAILWAY_PUBLIC_DOMAIN`. Use `TERMINAL_HOST` for a standalone private deployment behind a trusted HTTPS proxy.

Provide `MARKET_KEY` through the host's private environment, never as a build argument. Files under `infrastructure/initial-prices/` are optional first-run daily price snapshots. Exclude the local account database, credentials and session files from the build context. Check the host's current spending limits and storage retention before enabling the service. A sleeping service may take a moment to wake.

## Verify a release

1. Match the commit on `main` with the [GitHub Actions run](https://github.com/singhpratham586/tradevector/actions/workflows/checks.yml). Check that the terminal tests passed.
2. In Railway, open the existing **terminal** service and check **Deployments**. The new release should be **Active** and identify GitHub as the source.
3. Open `/api/ready` on the deployed domain. The response should include `"ready": true`. This checks the database and simulated feed. It does not contact Alpha Vantage.
4. In a private browser window, confirm that `/` shows the access-code form and that `/api/system` returns HTTP 401 before sign-in. After unlocking, check the saved US and India sessions. Use **Settings → Lock this device** when finished.

## Data and account boundaries

- Browser sessions expire after seven days. The deployment access code unlocks a device. A registered paper profile selects a ledger. They are separate steps.
- Watchlists and daily alert rules live in browser storage. A daily alert runs when prices are refreshed in the workspace. There is no background email delivery.
- The simulated feed starts a new scenario after restart. The persistent volume keeps orders, positions, audit events, studies and saved daily prices. For backup and recovery, see [operations](operations.md#exchange-and-accounting).
- The native C++ exchange models one snapshot per request. For execution assumptions, benchmarking limits and the scope of the audit chain, see [operations](operations.md) and the [verification record](verification.md).
