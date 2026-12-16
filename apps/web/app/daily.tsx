import { useEffect, useState, useRef } from "react";
import {
  ArrowUpRight,
  Bell,
  Plus,
  RefreshCw,
  Star,
  X,
  BookOpen,
  FlaskConical,
  Activity,
} from "lucide-react";
import { api } from "./feed";
import { DailyMarket, DailyQuote, Desk } from "./types";
import {
  Mark,
  Modal,
  Spark,
  price,
  num,
  pct,
  date,
  compact,
  tone,
} from "./atoms";
import { Chart } from "./chart";
import { Heat, Movers } from "./overview";
import { Screen } from "./screener";
import { Lab } from "./lab";
import { News } from "./research";

export type Region = "US" | "IN" | "Paper";
type Rule = { symbol: string; metric: string; above: boolean; value: number };
const ticker = (s: string) => s.replace(".BSE", "");
const asDate = (time: number) =>
  new Date(time * 1000).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
function storage<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function Regions({
  value,
  change,
}: {
  value: Region;
  change: (r: Region) => void;
}) {
  return (
    <div className="regions" aria-label="Data source">
      {(["US", "IN", "Paper"] as const).map((r) => (
        <button key={r} aria-pressed={r === value} onClick={() => change(r)}>
          {r === "IN" ? "India" : r}
        </button>
      ))}
    </div>
  );
}

export function Daily({
  region,
  switchMarket,
  page,
  d,
  contrast,
  modal,
}: {
  region: "US" | "IN";
  switchMarket: (r: Region) => void;
  page: string;
  d: Desk;
  contrast: boolean;
  modal: string;
}) {
  const key = "tv:daily:" + (d.a.name || "guest") + ":" + region + ":";
  const [market, set] = useState<DailyMarket>(),
    [failed, fail] = useState(""),
    [selected, select] = useState(""),
    [query, find] = useState(""),
    [loading, load] = useState(""),
    [pinned, pin] = useState<string[]>(() => storage(key + "pins", [])),
    [rules, save] = useState<Rule[]>(() => storage(key + "alerts", [])),
    [only, toggle] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const endpoint = "daily/" + region;
  useEffect(() => {
    if (modal !== "Search") find("");
  }, [modal]);
  useEffect(() => {
    let live = true;
    api(endpoint)
      .then((data) => {
        if (live) set(data);
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
      controller.current?.abort();
    };
  }, [endpoint]);
  function pick(s: string) {
    select(s);
    d.go("Markets");
    find("");
  }
  function star(s: string) {
    const next = pinned.includes(s)
      ? pinned.filter((a) => a !== s)
      : [...pinned, s];
    pin(next);
    localStorage.setItem(key + "pins", JSON.stringify(next));
  }
  function store(next: Rule[]) {
    save(next);
    localStorage.setItem(key + "alerts", JSON.stringify(next));
  }
  async function refresh(symbols: string[], open = false) {
    if (loading || !symbols.length) return;
    const abort = new AbortController();
    controller.current = abort;
    fail("");
    try {
      for (const s of symbols) {
        if (abort.signal.aborted) return;
        load(s);
        const result: DailyMarket = await api(endpoint + "/" + s, {});
        if (abort.signal.aborted) return;
        set(result);
        if (open) pick(s);
        if (s !== symbols.at(-1))
          await new Promise((resolve) => setTimeout(resolve, 14000));
      }
      if (!abort.signal.aborted)
        d.notify("Daily prices checked. See Alerts for matching conditions.");
    } catch (e) {
      if (!abort.signal.aborted) fail((e as Error).message);
    } finally {
      if (!abort.signal.aborted) load("");
    }
  }
  function close() {
    find("");
    d.show("");
  }
  const items = Object.values(market?.quotes || {});
  const q = market?.quotes[selected] || items[0];
  const latest = Math.max(...items.map((a) => a.asOf));
  const ranked = items.filter((a) => a.asOf === latest);
  const sorted = items
    .slice()
    .sort(
      (a, b) =>
        Number(pinned.includes(b.symbol)) - Number(pinned.includes(a.symbol)),
    );
  const daily: Desk = {
    ...d,
    daily: market,
    q,
    pick,
    star,
    watch: pinned,
    frame: { seq: 0, time: latest, quotes: market?.quotes || {} },
    trade: () => d.notify("Daily prices are for research only."),
  };
  const snapshot = {
    ...daily,
    frame: {
      ...daily.frame,
      quotes: Object.fromEntries(ranked.map((a) => [a.symbol, a])),
    },
  };
  const matched = (r: Rule) => {
    const n = market?.signals[r.symbol]?.[r.metric];
    return n != null && (r.above ? n > r.value : n < r.value);
  };
  const count = rules.filter(matched).length;
  const country = region === "US" ? "US · USD" : "India · BSE · INR";
  const matches = Object.entries(market?.catalog || {}).filter(([s, [name]]) =>
    (s + " " + name).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const choices = market && (
    <div className="listing-search">
      <input
        autoFocus
        placeholder="Search by symbol or company"
        aria-label="Search daily listings"
        value={query}
        onKeyDown={(e) => {
          const first = matches[0]?.[0];
          if (e.key === "Enter" && first && market.quotes[first]) pick(first);
        }}
        onChange={(e) => find(e.target.value)}
      />
      <p>
        Opening a saved listing uses local data. Loading a new one uses one
        provider request.
      </p>
      {!matches.length && <p>No matching listings in {country}.</p>}
      {matches.map(([s, [name]]) => (
        <button
          key={s}
          className="result"
          disabled={!!loading && !market.quotes[s]}
          onClick={() => (market.quotes[s] ? pick(s) : refresh([s], true))}
        >
          <Mark s={s} />
          <span className="stack">
            <b>{ticker(s)}</b>
            <small>{name}</small>
          </span>
          <span className="push up">
            {loading === s
              ? "Loading…"
              : market.quotes[s]
                ? price(market.quotes[s].price)
                : "Load daily"}
          </span>
        </button>
      ))}
    </div>
  );
  return (
    <>
      <div className="ribbon provider-tape">
        <Regions value={region} change={switchMarket} />
        {ranked.slice(0, 4).map((a) => (
          <button key={a.symbol} onClick={() => pick(a.symbol)}>
            <b>{ticker(a.symbol)}</b>
            <span>{price(a.price)}</span>
            <span className={tone(a.change)}>{pct(a.change)}</span>
          </button>
        ))}
        <span className="provider-source">
          <span className="dot" />
          Alpha Vantage · Daily
        </span>
      </div>
      {!market || !q ? (
        <main className="workspace">
          <section className="panel padded form">
            <h1>{country}</h1>
            {market ? choices : failed || "Opening saved prices…"}
          </section>
        </main>
      ) : page !== "Markets" ? (
        <main className="workspace">
          {page === "Strategies" ? (
            <Lab d={daily} />
          ) : page === "Screener" ? (
            <Screen d={daily} />
          ) : (
            <News d={daily} />
          )}
        </main>
      ) : (
        <main className="desk daily">
          <section className="panel watch">
            <h2>
              {country}
              <button
                className={"icon push " + (only ? "amber" : "")}
                title="Show favorites"
                aria-pressed={only}
                onClick={() => toggle(!only)}
              >
                <Star fill={only ? "currentColor" : "none"} />
              </button>
              <button
                className="icon"
                title="Add listing"
                onClick={() => d.show("Search")}
              >
                <Plus />
              </button>
              <button
                className="icon"
                title="Refresh prices"
                onClick={() => d.show("Refresh")}
              >
                <RefreshCw className={loading ? "turning" : ""} />
              </button>
            </h2>
            <div className="watchline labels">
              <span>Symbol</span>
              <span>30 days</span>
              <span>Close / %</span>
            </div>
            <div className="watchrows">
              {sorted
                .filter((a) => !only || pinned.includes(a.symbol))
                .map((a) => (
                  <button
                    className={"watchline " + (a === q ? "selected" : "")}
                    key={a.symbol}
                    title={a.name + " · " + date(a.asOf)}
                    onClick={() => pick(a.symbol)}
                  >
                    <div className="row">
                      <Mark s={a.symbol} />
                      <div className="stack">
                        <b>{ticker(a.symbol)}</b>
                        <small className={a.asOf !== latest ? "amber" : ""}>
                          {a.asOf !== latest ? date(a.asOf) : a.name}
                        </small>
                      </div>
                    </div>
                    <Spark values={a.line} />
                    <div className="stack right">
                      <b>{price(a.price)}</b>
                      <small className={tone(a.change)}>{pct(a.change)}</small>
                    </div>
                  </button>
                ))}
              {only && !pinned.length && (
                <p className="empty">Star a chart to save a favorite.</p>
              )}
            </div>
            <Breadth items={ranked} open={() => d.show("Research")} />
            <button className="add" onClick={() => d.show("Search")}>
              <Plus /> Add listing
            </button>
          </section>
          <Chart d={daily} contrast={contrast} />
          <Insights
            q={q}
            m={market.signals[q.symbol]}
            d={daily}
            count={count}
          />
          <Heat d={snapshot} />
          <Movers d={snapshot} />
        </main>
      )}
      <footer className="daily-footer">
        <button className="up" onClick={() => d.show("Refresh")}>
          <RefreshCw />
          {loading ? "Checking " + ticker(loading) : "Daily close"}
        </button>
        {q && (
          <>
            <i />
            <span>
              {asDate(latest)}
              <span className="country"> · {country}</span>
            </span>
          </>
        )}
        <span className="amber">
          {items.length !== ranked.length
            ? "Mixed dates · rankings use latest"
            : "Research only"}
        </span>
        <button className="push" onClick={() => d.show("Research")}>
          <BookOpen /> Daily brief
        </button>
        <button onClick={() => d.show("Alerts")}>
          <Bell /> Alerts{count ? " · " + count : ""}
        </button>
      </footer>
      {market && q && modal === "Search" && (
        <Modal title={"Listings · " + country} close={close}>
          {choices}
        </Modal>
      )}
      {q && market && modal === "Alerts" && (
        <DailyAlerts
          q={q}
          data={market}
          close={close}
          rules={rules}
          save={store}
          matches={matched}
        />
      )}
      {q && market && modal === "Research" && (
        <Modal title={"Daily brief · " + country} close={close}>
          <p>
            {asDate(latest)} · {ranked.filter((a) => a.change > 0).length} of{" "}
            {ranked.length} listings advanced. Only listings with the latest
            saved date are included.
          </p>
          {[...ranked]
            .sort((a, b) => b.change - a.change)
            .map((a) => {
              const m = market.signals[a.symbol];
              return (
                <button
                  key={a.symbol}
                  className="result digest"
                  onClick={() => pick(a.symbol)}
                >
                  <Mark s={a.symbol} />
                  <div className="stack">
                    <b>
                      {ticker(a.symbol)}{" "}
                      <span className={tone(a.change)}>{pct(a.change)}</span>
                    </b>
                    <small>
                      {m.Breakout > 0
                        ? "New 20-session closing high"
                        : m.Price > m["SMA 50"]
                          ? "Above 50-day average"
                          : "At or below 50-day average"}{" "}
                      · RSI {num(m.RSI, 1)} · {num(m["Relative volume"])}×
                      volume
                    </small>
                  </div>
                </button>
              );
            })}
        </Modal>
      )}
      {modal === "Refresh" && q && (
        <Modal title="Refresh daily prices" close={close}>
          <div className="form">
            <p>
              {q.symbol} · {q.sessions} sessions through {asDate(q.asOf)}. Last
              checked {new Date(q.fetched * 1000).toLocaleString()}.
            </p>
            <p>
              Each listing can use one request. The free plan allows 25 per day.
              Bulk updates wait 14 seconds between listings and stop on error or
              when you leave this market.
            </p>
            {loading ? (
              <>
                <p>Checking {loading}…</p>
                <button
                  className="btn"
                  onClick={() => {
                    controller.current?.abort();
                    load("");
                  }}
                >
                  Stop refresh
                </button>
              </>
            ) : (
              <>
                <button className="primary" onClick={() => refresh([q.symbol])}>
                  Refresh {ticker(q.symbol)}
                </button>
                <button
                  className="btn"
                  onClick={() => refresh(items.map((a) => a.symbol))}
                >
                  Refresh {items.length} listings ·{" "}
                  {region === "US" ? "US" : "India"}
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
      {failed && (
        <button className="toast" role="alert" onClick={() => fail("")}>
          {failed}
          <X />
        </button>
      )}
    </>
  );
}

function Breadth({ items, open }: { items: DailyQuote[]; open: () => void }) {
  const up = items.filter((a) => a.change > 0).length,
    down = items.filter((a) => a.change < 0).length;
  return (
    <div className="breadth">
      <button onClick={open}>
        Daily brief <ArrowUpRight className="push" />
      </button>
      <div>
        <i style={{ flex: up }} />
        <i style={{ flex: items.length - up - down }} />
        <i style={{ flex: down }} />
      </div>
      <small className="row">
        <span className="up">{up} advancing</span>
        <span className="push down">{down} declining</span>
      </small>
    </div>
  );
}
function Insights({
  q,
  m,
  d,
  count,
}: {
  q: DailyQuote;
  m: Record<string, number>;
  d: Desk;
  count: number;
}) {
  const trend =
    m.Price > m["SMA 20"] && m["SMA 20"] > m["SMA 50"]
      ? 1
      : m.Price < m["SMA 20"] && m["SMA 20"] < m["SMA 50"]
        ? -1
        : 0;
  const fraction = (m.Price - m.Low) / (m.High - m.Low || 1);
  return (
    <section className="panel book signals">
      <h2>
        Technical overview{" "}
        <button
          className="icon push"
          title="Daily brief"
          onClick={() => d.show("Research")}
        >
          <BookOpen />
        </button>
      </h2>
      <div className="stats">
        <div
          className={"trend " + (trend ? tone(trend) : "amber")}
          title="Compares the close, 20-day average and 50-day average in order"
        >
          <Activity />
          {trend > 0 ? "Uptrend" : trend < 0 ? "Downtrend" : "Mixed trend"}
          <small className="push">{ticker(q.symbol)}</small>
        </div>
        {[
          ["5-day change", pct(m["5 days"]), tone(m["5 days"])],
          ["SMA · 20 days", num(m["SMA 20"])],
          ["SMA · 50 days", num(m["SMA 50"])],
          [
            "RSI · 14 days",
            num(m.RSI, 1),
            m.RSI >= 70 || m.RSI <= 30 ? "amber" : "",
          ],
          ["Daily volume", compact(q.volume)],
          ["Relative volume", num(m["Relative volume"]) + "×"],
          ["Volatility · annual", num(m.Volatility) + "%"],
        ].map(([label, value, color]) => (
          <div className="row" key={label}>
            <span>{label}</span>
            <b className={"push " + (color || "")}>{value}</b>
          </div>
        ))}
        <div className="range">
          <small>20-day range</small>
          <div>
            <i style={{ left: fraction * 100 + "%" }} />
          </div>
          <div className="row">
            <span>{num(m.Low)}</span>
            <span className="push">{num(m.High)}</span>
          </div>
        </div>
      </div>
      <div className="signal-actions">
        <button className="btn" onClick={() => d.show("Alerts")}>
          <Bell />
          {count ? count + " active" : "Alerts"}
        </button>
        <button className="primary" onClick={() => d.go("Strategies")}>
          <FlaskConical />
          Backtest
        </button>
      </div>
    </section>
  );
}

function DailyAlerts({
  q,
  data,
  close,
  rules,
  save,
  matches,
}: {
  q: DailyQuote;
  data: DailyMarket;
  close: () => void;
  rules: Rule[];
  save: (rules: Rule[]) => void;
  matches: (r: Rule) => boolean;
}) {
  const [metric, choose] = useState("Price"),
    [op, dir] = useState("Above"),
    [amount, input] = useState(String(q.price / 100));
  return (
    <Modal title={"Daily alerts · " + data.currency} close={close}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          save([
            ...rules,
            {
              symbol: q.symbol,
              metric,
              above: op === "Above",
              value: Number(amount),
            },
          ]);
        }}
      >
        <p>
          Conditions are checked against saved closes when this market is open.
          Alerts stay in this browser and update when you refresh prices.
        </p>
        <h3>
          {q.symbol} · {asDate(q.asOf)}
        </h3>
        <div className="fields">
          <label>
            Metric
            <select
              value={metric}
              onChange={(e) => {
                choose(e.target.value);
                input(
                  String(+data.signals[q.symbol][e.target.value].toFixed(2)),
                );
              }}
            >
              {[
                "Price",
                "Change %",
                "RSI",
                "Relative volume",
                "Breakout",
                "Volatility",
              ].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Condition
            <select value={op} onChange={(e) => dir(e.target.value)}>
              <option>Above</option>
              <option>Below</option>
            </select>
          </label>
        </div>
        <label>
          Threshold
          <input
            type="number"
            required
            step="any"
            value={amount}
            onChange={(e) => input(e.target.value)}
          />
        </label>
        <button className="primary">Add daily alert</button>
      </form>
      {rules.map((r, i) => (
        <div key={i} className="row result">
          <div className="stack">
            <b>
              {ticker(r.symbol)} · {r.metric} {r.above ? ">" : "<"} {r.value}
            </b>
            <small>
              {data.quotes[r.symbol]
                ? date(data.quotes[r.symbol].asOf) +
                  " · " +
                  num(data.signals[r.symbol][r.metric])
                : "No saved close"}
            </small>
          </div>
          <span className={"push " + (matches(r) ? "up" : "")}>
            {matches(r) ? "Triggered" : "Watching"}
          </span>
          <button
            className="icon"
            aria-label="Remove alert"
            onClick={() => save(rules.filter((_, j) => j !== i))}
          >
            <X />
          </button>
        </div>
      ))}
    </Modal>
  );
}
