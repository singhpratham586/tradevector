import { useState } from "react";
import { Play } from "lucide-react";
import { Desk, Study, Result } from "./types";
import { Spark, num, money, Log, date, Table, pct, clock, tone } from "./atoms";
import { api } from "./feed";

const fields = {
  short: "Fast period",
  long: "Slow period",
  size: "Position %",
  fee: "Fee (bps)",
  spread: "Spread (bps)",
  slip: "Slippage (bps)",
  stop: "Stop %",
  target: "Target %",
  entry: "RSI entry",
  exit: "RSI exit",
};
export function Lab({ d }: { d: Desk }) {
  const inr = d.daily?.currency === "INR";
  const benchmark = inr ? "buy and hold" : "SPY";
  const strategies = d.boot.strategies.filter(
    (s) => !inr || !["Statistical spread", "Pairs ratio"].includes(s),
  );
  const [c, set] = useState<Study>({
    symbol: d.q.symbol,
    name: "Moving average",
    second: "",
    short: 10,
    long: 30,
    capital: 10000000,
    fee: 2,
    spread: 4,
    slip: 2,
    stop: 6,
    target: 12,
    size: 70,
    entry: 30,
    exit: 65,
    source: d.daily ? "Historical" : "Synthetic",
  });
  const [report, save] = useState<{ result: Result; config: Study }>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const r = report?.result;
  return (
    <div className="split">
      <form
        className="panel padded form"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          fail("");
          try {
            save({ result: await api("backtest", c), config: c });
            await d.refresh();
          } catch (e) {
            fail((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <h1>Strategy lab</h1>
        <div className="fields">
          <label>
            Instrument
            <select
              value={c.symbol}
              onChange={(e) => set({ ...c, symbol: e.target.value })}
            >
              {Object.keys(d.frame.quotes).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Daily data
            <select
              value={c.source}
              onChange={(e) => set({ ...c, source: e.target.value })}
            >
              {!d.daily && <option>Synthetic</option>}
              <option disabled={!d.boot.provider}>Historical</option>
            </select>
          </label>
        </div>
        <label>
          Strategy
          <select
            value={c.name}
            onChange={(e) => set({ ...c, name: e.target.value })}
          >
            {strategies.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Require agreement with
          <select
            value={c.second}
            onChange={(e) => set({ ...c, second: e.target.value })}
          >
            <option value="">None</option>
            {strategies.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Capital · {inr ? "INR" : "USD"}
          <input
            value={c.capital / 100}
            min={100}
            type="number"
            onChange={(e) =>
              set({ ...c, capital: Math.round(+e.target.value * 100) })
            }
          />
        </label>
        <div className="fields">
          {Object.entries(fields).map(([k, v]) => (
            <label key={k}>
              {v}
              <input
                type="number"
                required
                min={0}
                value={c[k as keyof Study]}
                onChange={(e) => set({ ...c, [k]: +e.target.value })}
              />
            </label>
          ))}
        </div>
        {error && <p className="down">{error}</p>}
        <button disabled={busy} className="primary">
          <Play />
          {busy ? "Evaluating…" : "Run backtest"}
        </button>
      </form>
      <div className="column">
        {r && report ? (
          <section className="panel padded form">
            <div className="row wrap">
              <h1>
                {report.config.symbol} · {report.config.name}
              </h1>
              <span className="push">
                {report.config.source} · {date(r.times[0])} –{" "}
                {date(r.times.at(-1)!)}
              </span>
            </div>
            <div className="numbers">
              {Object.entries(r.metrics).map(([key, v]) => (
                <div key={key}>
                  <small>{key}</small>
                  <b>{v == null ? "—" : num(v)}</b>
                </div>
              ))}
            </div>
            <Curves inr={inr} r={r} initial={report.config.capital} />
            <h3>Walk-forward results · independent tests</h3>
            <Log
              rows={r.folds}
              keys={["training", "short", "bars", "result"]}
            />
            <p>
              Each result is a percentage return on a fresh allocation. The
              preceding window selects the fast period. Strategies that ignore
              it have no tuning effect.
            </p>
            <div className="row">
              <b>
                Latest signal ·{" "}
                {r.signal === 0 ? "Hold" : r.signal > 0 ? "Buy" : "Sell"}
              </b>
              {report.config.source === "Synthetic" && !!r.signal && (
                <button
                  className="btn push"
                  onClick={() => {
                    d.pick(report.config.symbol);
                    d.trade(
                      undefined,
                      r.signal > 0 ? "Buy" : "Sell",
                      report.config.name +
                        " · " +
                        report.config.source +
                        " signal",
                    );
                  }}
                >
                  Review paper order
                </button>
              )}
            </div>
            <h3>Trade history</h3>
            <Log
              inr={inr}
              rows={[...r.trades].reverse()}
              keys={["time", "side", "price", "qty", "fee", "pnl"]}
            />
          </section>
        ) : (
          <section className="panel padded form">
            <h1>Backtesting studio</h1>
            <p>
              Choose an instrument and run a strategy to compare its equity,
              drawdowns and out-of-sample returns against {benchmark}. Previous
              configurations can be restored below.
            </p>
          </section>
        )}
        <section className="panel padded form">
          <h3>Run comparison</h3>
          <Table
            headers={[
              "UTC",
              "Instrument",
              "Strategy",
              "Return",
              "Sharpe",
              "Drawdown",
              "",
            ]}
          >
            {d.a.runs
              .filter(
                (v) =>
                  v.config.source === c.source &&
                  !!d.frame.quotes[v.config.symbol],
              )
              .map((v, i) => (
                <tr key={i}>
                  <td>{clock(v.ts)}</td>
                  <td>{v.config.symbol}</td>
                  <td>{v.config.name}</td>
                  <td>{pct(v.metrics["Return %"]!)}</td>
                  <td>
                    {v.metrics.Sharpe == null ? "—" : num(v.metrics.Sharpe)}
                  </td>
                  <td>{pct(v.metrics["Drawdown %"]!)}</td>
                  <td>
                    <button
                      className="up"
                      onClick={async () => {
                        set(v.config);
                        const result = await api("replay/" + v.id);
                        save({ result, config: v.config });
                        window.scrollTo(0, 0);
                      }}
                    >
                      Replay
                    </button>
                  </td>
                </tr>
              ))}
          </Table>
        </section>
        <section className="panel padded form">
          <h3>Simulation assumptions</h3>
          <p>
            Daily bars, 252 periods per year. Long only. Next-open fills use
            half-spread, adverse slippage, per-side fees and a 1% prior-volume
            cap. Stops and targets use closing prices. Unadjusted historical
            prices may include corporate actions. Synthetic histories include
            calendar days. The cost-free benchmark is {benchmark}. Relative
            strategies trade one leg. Market making approximates inventory
            reversion without queue simulation. Past performance cannot predict
            returns.
          </p>
        </section>
      </div>
    </div>
  );
}

function Curves({
  r,
  initial,
  inr,
}: {
  r: Result;
  initial: number;
  inr: boolean;
}) {
  const all = [...r.equity, ...r.benchmark],
    lo = Math.min(...all),
    hi = Math.max(...all);
  const path = (x: number[]) =>
    x
      .map(
        (n, i) =>
          (i / (x.length - 1)) * 800 +
          "," +
          (167 - (160 * (n - lo)) / (hi - lo || 1)),
      )
      .join(" ");
  const months: Record<string, number> = {};
  let prev = initial;
  r.equity.forEach((n, i) => {
    const month = date(r.times[i]).slice(0, 7);
    months[month] = ((months[month] || 1) * n) / prev;
    prev = n;
  });
  return (
    <>
      <h3 className="row">
        <span className="up">Equity · {money(r.equity.at(-1)!, inr)}</span>
        <span style={{ color: "#639df3" }}>
          {inr ? "Buy and hold" : "SPY"} · {money(r.benchmark.at(-1)!, inr)}
        </span>
      </h3>
      <svg viewBox="0 0 800 175" className="curves">
        {[r.benchmark, r.equity].map((x, i) => (
          <polyline
            key={i}
            fill="none"
            stroke={i ? "var(--green)" : "#639df3"}
            strokeWidth="2"
            points={path(x)}
          />
        ))}
      </svg>
      <small>Drawdown · {pct(Math.min(...r.drawdown))} worst</small>
      <Spark values={r.drawdown} colour="var(--red)" />
      <div className="months">
        {Object.entries(months).map(([k, n]) => (
          <div key={k} className={tone(n - 1)}>
            <small>{k}</small>
            {pct(100 * (n - 1))}
          </div>
        ))}
      </div>
    </>
  );
}
