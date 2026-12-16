import { useState } from "react";
import { Desk } from "./types";
import { api, useResource } from "./feed";
import { money, num, pct, Spark, Table, tone } from "./atoms";
import { Activity } from "./trade";

type Analysis = {
  names: string[];
  correlations: (number | null)[][];
  volatility: number;
  var: number;
  cvar: number;
  drawdown: number;
  worst: number;
  percentiles: number[];
  contribution: number[];
  allocations: { annual: number; vol: number }[];
  minimum: { weights: number[] };
};
export function Portfolio({ d, risk }: { d: Desk; risk: boolean }) {
  const { a } = d;
  const [shock, set] = useState(-10);
  const { data: v, error } = useResource<Analysis>(
    a.positions.length ? "analytics" : "",
    15000,
  );
  const sectors: Record<string, number> = {};
  a.positions.forEach(
    (p) => (sectors[p.sector] = (sectors[p.sector] || 0) + p.value),
  );
  return (
    <div className="column">
      <section className="panel padded form">
        <div className="row wrap">
          <h1>{risk ? "Risk management" : "Paper portfolio"}</h1>
          <span className="push amber">
            {a.halted ? "Trading suspended" : "Paper account"}
          </span>
        </div>
        <div className="numbers">
          {Object.entries({
            "Account equity": a.equity,
            Cash: a.cash,
            Invested: a.invested,
            "Daily P&L": a.daily,
            Realized: a.realized,
            Unrealized: a.equity - a.initial - a.realized,
          }).map(([k, n]) => (
            <div key={k}>
              <small>{k}</small>
              <b className={n < 0 ? "down" : ""}>{money(n)}</b>
            </div>
          ))}
        </div>
        {a.marks.length > 1 && (
          <>
            <small>Account equity · minute observations</small>
            <Spark values={a.marks.map((x) => x.equity)} />
          </>
        )}
        <div className="row wrap">
          <b>Exposure · {num((100 * a.invested) / a.equity)}%</b>
          {Object.entries(sectors).map(([k, n]) => (
            <small key={k}>
              {k} · {num((n * 100) / a.equity)}%
            </small>
          ))}
        </div>
      </section>
      {risk && <Limits d={d} />}
      <Activity d={d} />
      {error && <p>{error}</p>}
      {v?.names && (
        <div className="split equal">
          <section className="panel padded form">
            <h3>Risk estimates · constant weights</h3>
            <div className="numbers">
              {Object.entries({
                "Daily VaR 95%": v.var,
                "Daily CVaR 95%": v.cvar,
                Volatility: v.volatility,
                "Worst day": v.worst,
                Drawdown: v.drawdown,
              }).map(([k, n]) => (
                <div key={k}>
                  <small>{k}</small>
                  <b>{num(n)}%</b>
                </div>
              ))}
            </div>
            <label>
              Uniform price shock · {shock}%
              <input
                type="range"
                min={-60}
                max={60}
                value={shock}
                onChange={(e) => set(+e.target.value)}
              />
            </label>
            <p>
              Stressed equity · {money(a.equity + (a.invested * shock) / 100)}
            </p>
            <h3>21-day Monte Carlo</h3>
            <div className="row wrap">
              {v.percentiles.map((n, i) => (
                <b key={i}>
                  {[5, 50, 95][i]}% · {money(n)}
                </b>
              ))}
            </div>
            <p>
              Percentiles from 350 seeded bootstrap paths using simulated daily
              returns. Historical losses may underestimate future shocks.
            </p>
          </section>
          <section className="panel padded form">
            <h3>Correlation matrix</h3>
            <Table headers={["Asset", ...v.names, "Risk share"]}>
              {v.names.map((s, i) => (
                <tr key={s}>
                  <td>{s}</td>
                  {v.correlations[i].map((n, j) => (
                    <td
                      key={j}
                      style={{
                        background:
                          n === null ? "" : n < 0 ? "#5e2632" : "#124b40",
                      }}
                    >
                      {n === null ? "—" : num(n)}
                    </td>
                  ))}
                  <td>{num(v.contribution[i] * 100)}%</td>
                </tr>
              ))}
            </Table>
            <h3>Sampled portfolios · return vs. volatility</h3>
            <svg viewBox="0 0 320 120">
              {v.allocations.map((x, i) => {
                function position(k: "annual" | "vol") {
                  const values = v!.allocations.map((y) => y[k]),
                    lo = Math.min(...values);
                  return (x[k] - lo) / (Math.max(...values) - lo || 1);
                }
                return (
                  <circle
                    key={i}
                    cx={5 + position("vol") * 310}
                    cy={115 - position("annual") * 110}
                    r="2.8"
                    fill="var(--green)"
                    opacity=".65"
                  >
                    <title>
                      {num(x.vol)}% volatility · {pct(x.annual)} return
                    </title>
                  </circle>
                );
              })}
            </svg>
            <p>
              Lowest volatility among 80 fully invested long-only samples ·{" "}
              {v.names
                .map(
                  (s, i) => s + " " + num(v.minimum.weights[i] * 100, 1) + "%",
                )
                .join(" · ")}
            </p>
          </section>
        </div>
      )}
    </div>
  );
}

function Limits({ d }: { d: Desk }) {
  const [limits, set] = useState(d.a.limits);
  const labels: Record<string, string> = {
    quantity: "Max shares per order",
    value: "Max order · USD",
    loss: "Daily loss · USD",
    position: "Max shares held",
    concentration: "Concentration %",
    exposure: "Exposure %",
    rate: "Orders per minute",
    deviation: "Price deviation %",
  };
  return (
    <section className="panel padded form">
      <div className="row wrap">
        <h3>Pre-trade limits</h3>
        <button
          className={d.a.halted ? "primary push" : "danger push"}
          onClick={async () => {
            await api("halt/" + !d.a.halted, {});
            await d.refresh();
          }}
        >
          {d.a.halted ? "Resume trading" : "Suspend and cancel all"}
        </button>
      </div>
      <div className="numbers">
        {Object.entries(limits).map(([k, v]) => {
          const scale = ["loss", "value"].includes(k) ? 100 : 1;
          return (
            <label key={k}>
              {labels[k]}
              <input
                type="number"
                value={v / scale}
                onChange={(e) =>
                  set({ ...limits, [k]: Math.round(+e.target.value * scale) })
                }
              />
            </label>
          );
        })}
      </div>
      <button
        className="btn"
        onClick={async () => {
          await api("limits", limits, "PUT");
          await d.refresh();
          d.notify("Risk limits saved");
        }}
      >
        Save limits
      </button>
      <p>
        Suspension cancels working orders. Trading stays blocked while the daily
        loss threshold is breached.
      </p>
    </section>
  );
}
