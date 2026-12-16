import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Desk } from "./types";
import { Modal, Tabs, clock } from "./atoms";
import { api } from "./feed";
export function Alerts({ d }: { d: Desk }) {
  const [metric, set] = useState("Price"),
    [direction, dir] = useState("Above"),
    [threshold, value] = useState(d.q.price / 100);
  return (
    <Modal title="Alerts" close={() => d.show("")}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          await api("alerts", {
            symbol: d.q.symbol,
            metric,
            direction,
            threshold,
          });
          await d.refresh();
          d.notify("Alert armed");
        }}
      >
        <h3>{d.q.symbol} · Synthetic market</h3>
        <select
          aria-label="Alert metric"
          value={metric}
          onChange={(e) => set(e.target.value)}
        >
          {[
            "Price",
            "Change %",
            "Volume",
            "RSI",
            "Volatility",
            "Relative volume",
            "Breakout",
          ].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <div className="row">
          <select value={direction} onChange={(e) => dir(e.target.value)}>
            <option>Above</option>
            <option>Below</option>
          </select>
          <input
            type="number"
            required
            step="any"
            value={threshold}
            onChange={(e) => value(+e.target.value)}
          />
        </div>
        <button className="primary">Create alert</button>
      </form>
      {d.a.alerts.map((a) => (
        <div key={a.id} className="result">
          <b>{a.symbol}</b> {a.metric} {a.direction} {a.threshold}
          <small className="push">
            {a.fired ? "Fired " + clock(+a.fired) : "Armed"}
          </small>
          <button
            title="Delete alert"
            onClick={async () => {
              await api("alerts/" + a.id, undefined, "DELETE");
              await d.refresh();
            }}
          >
            <Trash2 />
          </button>
        </div>
      ))}
    </Modal>
  );
}

export function Settings({
  d,
  contrast,
  toggle,
  reset,
}: {
  d: Desk;
  contrast: boolean;
  toggle: () => void;
  reset: () => void;
}) {
  const [tab, set] = useState("Workspace"),
    [error, fail] = useState("");
  return (
    <Modal title="Settings" close={() => d.show("")}>
      <Tabs
        items={["Workspace", "Sign in", "Register"]}
        value={tab}
        change={set}
      />
      {tab === "Workspace" ? (
        <div className="form">
          {d.boot.private && (
            <form method="post" action="/lock">
              <button className="btn" type="submit">
                Lock this device
              </button>
            </form>
          )}
          <h3>{d.a.name || "Guest"} · Paper account</h3>
          <button className="btn" onClick={toggle}>
            {contrast ? "Use emerald and red" : "Use blue and amber"}
          </button>
          <button className="btn" onClick={reset}>
            Restore default panels and watchlist
          </button>
          <p>
            Press / to find symbols, T to trade, R for research or Esc to
            dismiss panels. Drag the gaps on either side of the chart to resize.
          </p>
          <p>
            Market provider ·{" "}
            {d.boot.provider ? "Alpha Vantage configured" : "Synthetic only"}
            <br />
            Research ·{" "}
            {d.boot.model ? "External question routing enabled" : "Local rules"}
            <br />
            Matching ·{" "}
            {d.boot.native ? "C++20 available" : "Quote simulator only"}
          </p>
          {d.a.name && (
            <button
              className="btn"
              onClick={async () => {
                await api("logout", {});
                location.reload();
              }}
            >
              Sign out
            </button>
          )}
          <small>
            Lightweight Charts™ by{" "}
            <a
              href="https://www.tradingview.com/"
              rel="noreferrer"
              target="_blank"
            >
              TradingView
            </a>{" "}
            · Copyright © TradingView, Inc.
          </small>
        </div>
      ) : (
        <form
          className="form"
          key={tab}
          onSubmit={async (e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            try {
              await api("login", {
                name: form.get("name"),
                password: form.get("password"),
                initial: Math.round(
                  Number(form.get("capital") || 100000) * 100,
                ),
                create: tab === "Register",
              });
              location.reload();
            } catch (e) {
              fail((e as Error).message);
            }
          }}
        >
          <label>
            Username
            <input required name="name" pattern="[a-zA-Z0-9_\-]{3,30}" />
          </label>
          <label>
            Password · 10+ characters
            <input
              required
              name="password"
              type="password"
              minLength={10}
              maxLength={128}
            />
          </label>
          {tab === "Register" && (
            <label>
              Starting capital · USD
              <input
                name="capital"
                type="number"
                defaultValue="100000"
                min="100"
                max="10000000"
                required
              />
            </label>
          )}
          {!d.a.name && (
            <p className="amber">
              Switching accounts ends access to this guest session. Guest trades
              do not transfer.
            </p>
          )}
          {error && <p className="down">{error}</p>}
          <button className="primary">{tab}</button>
        </form>
      )}
    </Modal>
  );
}
