import { Plus, ChevronDown, ArrowDownUp, Check, Search, X } from "lucide-react";
import { useState } from "react";
import { Desk } from "./types";
import { Mark, Spark, price, pct, tone, Modal } from "./atoms";

export function Watch({ d }: { d: Desk }) {
  const [group, filter] = useState("Watchlist"),
    [menu, toggle] = useState(false),
    [sort, order] = useState(0);
  const quotes = Object.values(d.frame.quotes);
  const symbols =
    group === "Watchlist"
      ? d.watch.map((s) => d.frame.quotes[s]).filter(Boolean)
      : quotes.filter((q) => group === "All markets" || q.sector === group);
  if (sort)
    symbols.sort((a, b) =>
      sort === 1 ? b.change - a.change : a.symbol.localeCompare(b.symbol),
    );
  return (
    <section className="panel watch">
      <h2>
        <button onClick={() => toggle(!menu)}>
          {group}
          <ChevronDown />
        </button>
        <button
          title="Add symbol"
          className="icon push"
          onClick={() => d.show("Manage watchlist")}
        >
          <Plus />
        </button>
        <button
          title="Sort by change, name or default"
          className={"icon " + (sort ? "up" : "")}
          onClick={() => order((sort + 1) % 3)}
        >
          <ArrowDownUp />
        </button>
        {menu && (
          <div className="popup">
            {[
              "Watchlist",
              "All markets",
              "Technology",
              "ETF",
              "Crypto",
              "Index",
            ].map((g) => (
              <button
                key={g}
                onClick={() => {
                  filter(g);
                  toggle(false);
                }}
              >
                {g} {group === g && <Check />}
              </button>
            ))}
          </div>
        )}
      </h2>
      <div className="labels watchline">
        <span>Symbol</span>
        <span></span>
        <span>Last / Chg%</span>
      </div>
      <div className="watchrows">
        {symbols.map((q) => (
          <button
            key={q.symbol}
            onClick={() => d.pick(q.symbol)}
            className={
              "watchline " + (q.symbol === d.q.symbol ? "selected" : "")
            }
          >
            <div className="row">
              <Mark s={q.symbol} />
              <div className="stack">
                <b>{q.symbol}</b>
                <small>
                  {q.name
                    .replace(" Corporation", "")
                    .replace(" Inc.", "")
                    .replace(" Corp.", "")
                    .replace(" Platforms", "")
                    .replace("Advanced Micro Devices", "AMD")
                    .replace(" Chase", "")}
                </small>
              </div>
            </div>
            <Spark values={q.line} />
            <div className="stack right">
              <b>{price(q.price)}</b>
              <small className={tone(q.change)}>{pct(q.change)}</small>
            </div>
          </button>
        ))}
        {!symbols.length && (
          <p className="empty">Add a symbol to get started.</p>
        )}
      </div>
      <button className="add" onClick={() => d.show("Manage watchlist")}>
        <Plus /> Add symbol
      </button>
    </section>
  );
}
export function Finder({ d, manage }: { d: Desk; manage: boolean }) {
  const [text, set] = useState("");
  const items = Object.values(d.frame.quotes).filter((q) =>
    (q.name + " " + q.symbol).toLowerCase().includes(text.toLowerCase()),
  );
  function select(s: string) {
    if (manage) d.star(s);
    else {
      d.pick(s);
      d.show("");
    }
  }
  return (
    <Modal
      title={manage ? "Manage watchlist" : "Search markets"}
      close={() => d.show("")}
    >
      <div className="row">
        <Search />
        <input
          autoFocus
          value={text}
          placeholder="Symbol or company"
          onKeyDown={(e) => {
            if (e.key === "Enter" && items[0]) select(items[0].symbol);
          }}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      {items.map((q) => (
        <button
          className="result"
          key={q.symbol}
          onClick={() => select(q.symbol)}
        >
          <Mark s={q.symbol} />
          <b>{q.symbol}</b>
          <small>{q.name}</small>
          <span className="push">{price(q.price)}</span>
          {manage && (d.watch.includes(q.symbol) ? <X /> : <Plus />)}
        </button>
      ))}
      {!items.length && <p>No matches in this market.</p>}
    </Modal>
  );
}
