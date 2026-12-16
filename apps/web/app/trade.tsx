import { useRef, useState } from "react";
import { Check, ShieldCheck, Trash2 } from "lucide-react";
import { Desk } from "./types";
import { Mark, money, Modal, Tabs, Table, Log, tone, clock } from "./atoms";
import { api } from "./feed";
export type Draft = { price?: number; side?: string; note?: string };
export function Ticket({ d, draft }: { d: Desk; draft: Draft }) {
  const { q, a } = d;
  const [side, change] = useState(draft.side || "Buy"),
    [mode, method] = useState(d.boot.native ? "Exchange" : "Quote"),
    [qty, size] = useState(1),
    [policy, type] = useState(draft.price ? "GTC" : "Market"),
    [limit, set] = useState((draft.price || q.price) / 100),
    [note, write] = useState(draft.note || ""),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const id = useRef(crypto.randomUUID());
  const value = policy === "Market" ? q.price : Math.round(limit * 100);
  async function send() {
    wait(true);
    try {
      const result = await api("orders", {
        id: id.current,
        symbol: q.symbol,
        qty,
        side,
        mode,
        policy,
        price: policy === "Market" ? 0 : value,
        note,
      });
      await d.refresh();
      if (result.status === "Rejected") {
        fail(result.reason);
        id.current = crypto.randomUUID();
      } else {
        d.show("");
        d.notify(
          q.symbol +
            " · " +
            result.status +
            " · " +
            (qty - result.remaining) +
            " filled",
        );
        d.go("Trade");
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <Modal title="Paper order" close={() => d.show("")}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <div className="row">
          <Mark s={q.symbol} />
          <b>{q.symbol}</b>
          <small>{q.name}</small>
          <b className="push">{money(q.price)}</b>
        </div>
        <Tabs items={["Buy", "Sell"]} value={side} change={change} />
        <div className="fields">
          <label>
            Order type
            <select value={policy} onChange={(e) => type(e.target.value)}>
              <option>Market</option>
              <option value="GTC">Limit · GTC</option>
              <option value="IOC">Limit · IOC</option>
              <option value="FOK">Limit · FOK</option>
            </select>
          </label>
          <label>
            Execution
            <select value={mode} onChange={(e) => method(e.target.value)}>
              <option>Quote</option>
              <option disabled={!d.boot.native}>Exchange</option>
            </select>
          </label>
          <label>
            Quantity
            <input
              type="number"
              required
              min="1"
              step="1"
              value={qty || ""}
              onChange={(e) => size(+e.target.value)}
            />
          </label>
          <label>
            Limit price · USD
            <input
              type="number"
              disabled={policy === "Market"}
              step=".01"
              required
              min=".01"
              value={policy === "Market" ? q.price / 100 : limit || ""}
              onChange={(e) => set(+e.target.value)}
            />
          </label>
        </div>
        <label>
          Journal entry
          <input
            placeholder="Reason for trade"
            maxLength={240}
            value={note}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        <div className="row">
          Cash <b className="push">{money(a.cash)}</b>
        </div>
        <div className="row">
          Estimated value <b className="push">{money(qty * value)}</b>
        </div>
        <p>
          {mode === "Exchange"
            ? "Simulated depth sweep. Partial fills are possible."
            : "Simulated bid or ask plus one cent of slippage."}{" "}
          Fee of $0.01 per share. No real funds.
        </p>
        {error && <p className="down">{error}</p>}
        <button
          type="submit"
          className={side === "Buy" ? "primary" : "danger"}
          disabled={busy || a.halted || q.sector === "Index"}
        >
          <ShieldCheck />
          {a.halted
            ? "Trading suspended"
            : q.sector === "Index"
              ? "View-only index"
              : busy
                ? "Submitting…"
                : side + " " + qty + " " + q.symbol + " · Paper"}
        </button>
      </form>
    </Modal>
  );
}

export function Activity({ d }: { d: Desk }) {
  const [tab, set] = useState("Positions");
  const { a } = d;
  return (
    <section className="panel activity">
      <Tabs
        items={[
          "Positions",
          "Orders",
          "Trades",
          "Journal",
          "Audit",
          "Strategies",
        ]}
        value={tab}
        change={set}
      />
      {tab === "Positions" ? (
        a.positions.length ? (
          <Table
            headers={[
              "Symbol",
              "Qty",
              "Avg. cost",
              "Last",
              "Value",
              "Unrealized",
              "",
            ]}
          >
            {a.positions.map((p) => (
              <tr key={p.symbol}>
                <td>
                  <button onClick={() => d.pick(p.symbol)}>
                    <Mark s={p.symbol} size={20} />
                    {p.symbol}
                  </button>
                </td>
                <td>{p.qty}</td>
                <td>{money(p.cost / p.qty)}</td>
                <td>{money(d.frame.quotes[p.symbol].price)}</td>
                <td>{money(p.value)}</td>
                <td className={tone(p.pnl)}>{money(p.pnl)}</td>
                <td>
                  <button
                    className="up"
                    onClick={() => {
                      d.pick(p.symbol);
                      d.trade(undefined, "Sell");
                    }}
                  >
                    Sell
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="empty">
            No open positions. Use Trade on a chart to place a paper order.
          </p>
        )
      ) : tab === "Orders" ? (
        <Table
          headers={[
            "Time",
            "Symbol",
            "Side",
            "Type",
            "Mode",
            "Qty",
            "Remaining",
            "Status",
            "Reason",
            "",
          ]}
        >
          {a.orders.map((r) => (
            <tr key={r.id}>
              <td>{clock(Number(r.ts))}</td>
              {[
                "symbol",
                "side",
                "policy",
                "mode",
                "qty",
                "remaining",
                "status",
                "reason",
              ].map((k) => (
                <td key={k}>{r[k]}</td>
              ))}
              <td>
                {r.status === "Open" && (
                  <button
                    className="down"
                    onClick={async () => {
                      await api("orders/" + r.id, undefined, "DELETE");
                      await d.refresh();
                    }}
                  >
                    Cancel
                  </button>
                )}
              </td>
            </tr>
          ))}
        </Table>
      ) : tab === "Trades" ? (
        <Log
          rows={a.fills}
          keys={["ts", "symbol", "side", "qty", "price", "fee", "pnl"]}
        />
      ) : tab === "Journal" ? (
        <Log
          rows={a.orders.filter((r) => r.note)}
          keys={["ts", "symbol", "side", "status", "note"]}
        />
      ) : tab === "Strategies" ? (
        <Log
          rows={a.runs.map((r) => ({
            ts: r.ts,
            name: r.config.name,
            symbol: r.config.symbol,
            ...r.metrics,
          }))}
          keys={["ts", "name", "symbol", "Return %", "Sharpe", "Drawdown %"]}
        />
      ) : (
        <Log rows={a.events} keys={["ts", "kind", "body", "digest"]} />
      )}
    </section>
  );
}
