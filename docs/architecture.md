# Architecture

The local release is a single process for the API and a separately compiled matching core. A static web build shares the API origin. The minimum usable path is a streamed, labeled market, one auditable simulated trade and a reproducible study.

```mermaid
flowchart LR
  Simulator --> Quotes
  Provider --> History
  History --> Studies --> Signals --> Replay --> Statistics
  Quotes --> Stream --> Browser
  Browser --> Session --> Risk
  Risk -->|approved| SimulatorFill
  Risk -->|approved| Exchange
  Exchange --> Ledger
  SimulatorFill --> Ledger
  Ledger --> Journal
  Ledger --> Analytics
  Analytics --> Research
  Quotes --> Research
```

## Contracts and failure boundaries

The browser submits a client ID, instrument, side, order policy, integer quantity and optional limit in cents. The server resolves identity and the latest reference quote. Only server risk decisions can authorize writes. An account transaction owns the cash balance, lots, orders, fills and ordered event log. The event envelope carries a version, UUID, account sequence, timestamp, correlation ID, type and payload. Account events form a digest chain. Snapshots replace missed socket frames. Tick sequence numbers belong to one process lifetime.

The exchange consumes limit levels and incoming orders and returns executions at resting prices. Matching must be isolated from disk and networking. A failed native call must roll back the enclosing trade. Historical research stays distinct from executable synthetic quotes. Research has no write tools.

## Implementation gates

|Stage|Acceptance evidence|
|---|---|
|Foundation|Restart the database and reject cross-account reads|
|Feed|Replay a seed and reject malformed candles|
|Exchange|Compile C++20 and test FIFO, partial fills, cancellation and atomic FOK|
|Execution|Reject excessive risk and settle a duplicate request once|
|Studies|Check analytic fixtures and ensure strategies only read prefixes|
|Replay|Execute after the decision bar and reconcile costs|
|Terminal|Exercise symbol selection, chart controls and a paper ticket|
|Research|Check provenance, missing evidence and read-only tools|
|Performance|Record workload, build flags and measured percentiles|
|Operations|Run automated checks, inspect rendered views and document deployment gaps|

Primary risks are stale or unlicensed inputs, concurrent debits, integer bounds, session theft, backtest leakage and presenting synthetic prices as live. The deployment target is one host and one API worker. Scaling the matching writer or fan-out requires persistent partition ownership and a shared sequencer.
