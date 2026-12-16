# Operations and model boundaries

## Order lifecycle

```mermaid
flowchart TD
  Ticket --> Session --> Transaction
  Transaction --> Idempotency
  Idempotency -->|prior terms| Existing
  Idempotency -->|changed terms| Conflict
  Idempotency -->|new| Risk
  Risk -->|violation| Rejection
  Risk -->|approved| Adapter
  Adapter -->|fills| CashAndPositions
  Adapter -->|GTC remainder| Pending
  Pending -->|new snapshot| Risk
  CashAndPositions --> Audit
  Rejection --> Audit
  Audit --> Commit
  Transaction -->|exception| Rollback
```

Each API write needs the same-origin session cookie and the header `X-Terminal: 1`. Start with POST /api/start. Amounts are integer cents unless a field explicitly denotes a percentage, basis points, an indicator value or a price in the screener. Times are Unix seconds. Use GET /docs for parameter constraints.

| Endpoint | Operation |
| --- | --- |
| POST /api/login, /api/logout | Register or authenticate using a salted scrypt verifier, or end the session |
| WebSocket /stream | Complete sequenced quote frames every two seconds. The client drops duplicate and regressing sequences and reconnects with backoff. |
| GET /api/chart/{symbol}, /api/depth/{symbol}, /api/screen | Bars and studies, deterministic depth, screener measurements |
| POST /api/orders, DELETE /api/orders/{ref} | Submit a paper order or cancel a working remainder |
| GET /api/account, /api/analytics, /api/audit | Account state, sampled portfolio analytics and audit verification |
| PUT /api/limits, POST /api/halt/{value} | Set account limits or suspend and cancel |
| POST /api/alerts, DELETE /api/alerts/{key} | One-shot alerts evaluated while the server runs |
| POST /api/backtest, GET /api/replay/{study} | Save a study or replay archived inputs |
| GET /api/daily/{region} | Saved daily listings and screen values for US or IN. No upstream request. |
| POST /api/daily/{region}/{symbol} | Check one supported daily series and return the regional snapshot. Older or invalid responses preserve the saved file. |
| POST /api/research, GET /api/provider/{symbol}/{kind} | Read-only deterministic research and opt-in provider data |
| GET /api/ready, /api/system, /metrics | Readiness, process observations and Prometheus exposition |

A minimal example ticket uses this JSON.

```json
{"id":"ticket-0001","symbol":"NVDA","side":"Buy","qty":1,"policy":"Market","price":0,"mode":"Exchange","note":"Demo"}
```

## Exchange and accounting

The standalone exchange reads whitespace-delimited commands from standard input. For example, the first line below rests 20 shares and the next line takes 12 at the resting price.

```
sell 1 15000 20 gtc
buy 2 0 12 market
amend 1 15001 7
cancel 1
```

Prices are cents. Accepted policies are gtc, ioc, fok and market. Ordered maps hold levels. Lists at each level preserve FIFO. A hash index points to live nodes. Reducing quantity in place preserves priority. Increasing size or changing price moves the order to the back. FOK checks all eligible levels before changing state. Active identifiers must be unique. The API additionally enforces uniqueness over the account history.

Exchange mode constructs a fresh 12-level synthetic ladder per request. The matching library handles the sweep. Unfilled GTC quantity lives in SQLite and is revalidated against later snapshots. The ladder replenishes on each attempt. It does not maintain shared liquidity or queue priority across different clients. Quote mode takes the simulated bid or ask with one cent of adverse slippage. Each filled share costs one cent in fees. No short selling, leverage or cash interest. Open orders reserve no funds. A later attempt can be rejected if cash, position or risk limits change.

The risk engine checks the continuous session, six-second freshness, quantity, value, position, cash, inventory, exposure, concentration, order rate, price deviation and daily loss. Limits use conservative worst-case sweep prices. Day boundaries are UTC and daily loss uses the first observed equity that day. Alert delivery and daily monitoring require the process to be running. The ledger schema is in [schema.sql](../services/schema.sql). Copy it with the SQLite backup API or shut down the process before taking a filesystem backup. Protect the state directory and .env with user-only filesystem permissions.

The account sequence and SHA-256 hash chain cover event version, UUID, account, kind, correlation, body, time and prior digest. Verification detects changed entries. A database administrator could replace the chain or remove its tail. Independently anchored signatures and an external append-only archive are future controls.

## Quantitative assumptions

The simulated feed seeds a separate scenario for each timeframe. Subsequent ticks update bounded bar tails. Initial scenarios are illustrative, so intraday bars need not aggregate to the seeded daily history. The process restarts its market seed after shutdown. Account state and study inputs persist. Volume-weighted chart price accumulates over the loaded sample. Volatility uses a 252-period scale even for intraday views. The screener uses daily history.

Backtests are single-instrument, long-only runs. The optional second strategy must agree on the signal. Pairs and spread strategies use SPY as a reference and only trade the selected leg. The market making rule is an inventory proxy. It cannot model queue position. Sizing uses available cash with a 1% prior-bar volume cap. A close crossing a stop or profit target generates a next-open exit. Gaps, unfilled residuals and transaction costs can change realized returns.

Sharpe and Sortino use zero risk-free return and zero minimum acceptable return. Volatility and beta use sample statistics. Profit factor and expectancy use closed sale lots. Undefined ratios are null. The benchmark buys SPY at the first open without costs for US and synthetic studies. Indian historical studies use a cost-free purchase of the selected BSE stock at the first open. The historical registry is independent of paper order eligibility. Forward windows begin after 60% and 80% of the sample. Each selects among nearby fast periods on preceding data and restarts capital. These windows do not remove selection or survivorship bias. Unadjusted daily histories may include splits and omit distributions.

Portfolio risk reconstructs constant current weights on synchronized synthetic daily returns with residual cash earning zero. Historical 95% VaR uses the worst 5% of observations and CVaR averages that tail. Risk contributions use covariance with the portfolio. The allocation cloud samples 80 long-only, fully invested portfolios. Its minimum is approximate. The 21-period bootstrap draws independent daily returns for 350 paths. Regime shifts and liquidity shocks can exceed these scenarios.

## Deployment boundaries

Run one worker. SQLite serializes writes with BEGIN IMMEDIATE. A second worker would produce an independent feed and duplicate background work. There is no production message broker, durable tick archive, multi-leg rebalancer or public identity service. WebSocket consumers resynchronize from full frames. Alerts are local. Provider inputs are displayed as text and never interpreted as commands. Only a fixed list of read-only tools can be selected. Unsupported questions may fall back to a symbol trend. For wider deployment, add provider entitlements and exchange calendars, independently audited credentials and risk controls, retention policies, reconciled corporate actions, and a recovery-tested durable sequencer.
