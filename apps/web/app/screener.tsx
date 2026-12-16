import { useState } from "react";
import { Star } from "lucide-react";
import { Desk } from "./types";
import {
  date,
  Mark,
  price,
  Spark,
  Table,
  num,
  compact,
  pct,
  tone,
} from "./atoms";
import { useResource } from "./feed";
export function Screen({ d }: { d: Desk }) {
  const [sector, group] = useState("All sectors"),
    [metric, field] = useState("Change %"),
    [min, limit] = useState(""),
    [op, dir] = useState("Above"),
    [desc, reverse] = useState(true);
  const { data: simulated, error } = useResource<
    Record<string, Record<string, number>>
  >(d.daily ? "" : "screen", 10000);
  const data = d.daily?.signals || simulated;
  const universe = Object.values(d.frame.quotes);
  const cols = [
    "Price",
    "Change %",
    "Volume",
    "RSI",
    "Volatility",
    "Relative volume",
    "Breakout",
  ];
  const list = universe
    .filter(
      (q) =>
        data &&
        (sector === "All sectors" || sector === q.sector) &&
        (!min ||
          (op === "Above"
            ? data[q.symbol][metric] > +min
            : data[q.symbol][metric] < +min)),
    )
    .sort(
      (a, b) =>
        (desc ? -1 : 1) * (data![a.symbol][metric] - data![b.symbol][metric]),
    );
  return (
    <section className="panel padded">
      <div className="row wrap">
        <h1>Stock screener</h1>
        <small>
          {list.length} results{" "}
          {d.daily && " · " + d.daily.currency + " · Alpha Vantage"}
        </small>
      </div>
      <div className="filters row wrap">
        <select
          aria-label="Sector"
          value={sector}
          onChange={(e) => group(e.target.value)}
        >
          {["All sectors", ...new Set(universe.map((q) => q.sector))].map(
            (s) => (
              <option key={s}>{s}</option>
            ),
          )}
        </select>
        <select
          aria-label="Metric"
          value={metric}
          onChange={(e) => field(e.target.value)}
        >
          {cols.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <select
          aria-label="Direction"
          value={op}
          onChange={(e) => dir(e.target.value)}
        >
          <option>Above</option>
          <option>Below</option>
        </select>
        <input
          type="number"
          value={min}
          onChange={(e) => limit(e.target.value)}
          placeholder="Any value"
        />
        <button className="btn" onClick={() => reverse(!desc)}>
          {desc ? "Highest first" : "Lowest first"}
        </button>
      </div>
      {error || !data ? (
        <p>{error || "Calculating…"}</p>
      ) : (
        <Table
          headers={[
            "Symbol",
            "Sector",
            d.daily ? "Close date" : "Session",
            ...cols,
            "Watch",
          ]}
        >
          {list.map((q) => (
            <tr key={q.symbol}>
              <td>
                <button onClick={() => d.pick(q.symbol)}>
                  <Mark s={q.symbol} size={24} />
                  {q.symbol}
                </button>
              </td>
              <td>{q.sector}</td>
              <td>
                {d.daily ? (
                  date(d.daily.quotes[q.symbol].asOf)
                ) : (
                  <Spark values={q.line} />
                )}
              </td>
              {cols.map((k) => (
                <td
                  key={k}
                  className={k === "Change %" ? tone(data[q.symbol][k]) : ""}
                >
                  {k === "Volume"
                    ? compact(data[q.symbol][k])
                    : k === "Change %"
                      ? pct(data[q.symbol][k])
                      : num(data[q.symbol][k])}
                </td>
              ))}
              <td>
                <button
                  title="Toggle watchlist"
                  onClick={() => d.star(q.symbol)}
                >
                  <Star
                    color={d.watch.includes(q.symbol) ? "#ecb052" : "#7a8392"}
                  />
                </button>
              </td>
            </tr>
          ))}
        </Table>
      )}
      <p>
        Daily studies · 14-bar RSI, 20-bar annualized volatility, relative
        volume and distance from the prior 20-bar closing high.{" "}
        {d.daily
          ? "Based on saved daily closes. Compare dates before ranking."
          : "Refreshes every 10 seconds."}
      </p>
    </section>
  );
}
