import { useState } from "react";
import { ArrowUpRight, ChevronDown, LayoutGrid } from "lucide-react";
import { Desk } from "./types";
import { Mark, Tabs, price, pct, tone, compact } from "./atoms";

export function Heat({ d }: { d: Desk }) {
  const [mode, set] = useState(d.daily ? "All" : "Stocks");
  const list =
    mode === "All"
      ? Object.keys(d.frame.quotes).slice(0, 12)
      : mode === "Stocks"
        ? [
            "NVDA",
            "AAPL",
            "MSFT",
            "GOOGL",
            "AMZN",
            "TSLA",
            "META",
            "AMD",
            "NFLX",
            "AVGO",
            "JPM",
            "PLTR",
          ]
        : mode === "Watchlist"
          ? d.watch.filter((s) => d.frame.quotes[s]).slice(0, 12)
          : Object.values(d.frame.quotes)
              .filter((q) => !["Index", "ETF", "Crypto"].includes(q.sector))
              .sort((a, b) => b.volume - a.volume)
              .slice(0, 12)
              .map((q) => q.symbol);
  return (
    <section className="panel heat">
      <h2>
        Market heatmap
        <div className="legend push">
          <small>−3%</small>
          {[-3, -2, -1, 0, 1, 2, 3].map((x) => (
            <i key={x} style={{ background: color(x) }} />
          ))}
          <small>+3%</small>
        </div>
        <select
          aria-label="Heatmap universe"
          value={mode}
          onChange={(e) => set(e.target.value)}
        >
          {d.daily ? <option>All</option> : <option>Stocks</option>}
          <option>Watchlist</option>
          <option>By volume</option>
        </select>
      </h2>
      <div className={"tiles " + (list.length === 12 ? "mosaic" : "")}>
        {list.map((s) => {
          const q = d.frame.quotes[s];
          return (
            q && (
              <button
                title={q.name + " · " + price(q.price)}
                style={{ background: color(q.change) }}
                key={s}
                onClick={() => d.pick(s)}
              >
                <b>{s.replace(".BSE", "")}</b>
                <span>{pct(q.change)}</span>
              </button>
            )
          );
        })}
        {!list.length && <small>Watchlist is empty.</small>}
      </div>
    </section>
  );
}
function color(n: number) {
  return n === 0
    ? "#343943"
    : "color-mix(in srgb, var(" +
        (n < 0 ? "--red" : "--green") +
        ") " +
        Math.min(66, 19 + Math.abs(n) * 15) +
        "%, #09131c)";
}
export function Movers({ d }: { d: Desk }) {
  const [tab, set] = useState("Gainers");
  const rows = Object.values(d.frame.quotes)
    .filter((q) => !["ETF", "Crypto", "Index"].includes(q.sector))
    .filter(
      (q) =>
        !d.daily ||
        tab === "Volume" ||
        (tab === "Losers" ? q.change < 0 : q.change > 0),
    )
    .sort((a, b) =>
      tab === "Volume"
        ? b.volume - a.volume
        : tab === "Losers"
          ? a.change - b.change
          : b.change - a.change,
    );
  return (
    <section className="panel movers">
      <h2>
        Market movers
        <button
          title="Open screener"
          className="icon push"
          onClick={() => d.go("Screener")}
        >
          <ArrowUpRight />
        </button>
      </h2>
      <Tabs items={["Gainers", "Losers", "Volume"]} value={tab} change={set} />
      <div className="rank">
        {!rows.length && <p className="empty">No matching stocks</p>}
        {rows.slice(0, 5).map((q) => (
          <button key={q.symbol} onClick={() => d.pick(q.symbol)}>
            <Mark s={q.symbol} size={21} />
            <b>{q.symbol.replace(".BSE", "")}</b>
            <span className="push">
              {tab === "Volume" ? compact(q.volume) : price(q.price)}
            </span>
            <span className={tone(q.change)}>{pct(q.change)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
