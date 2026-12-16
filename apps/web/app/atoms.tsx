import {
  siNvidia,
  siApple,
  siAmazon,
  siMeta,
  siTesla,
  siAmd,
  siNetflix,
  siBitcoin,
  siEthereum,
  siIntel,
  siPalantir,
  siVisa,
  siWalmart,
} from "simple-icons";
import { X } from "lucide-react";
import { useId, ReactNode } from "react";
import { RecordRow } from "./types";
const marks: Record<string, [string, string, { path: string }?]> = {
  "RELIANCE.BSE": ["#bf9856", "#17100a"],
  "TCS.BSE": ["#4052ad", "#fff"],
  "HDFCBANK.BSE": ["#104d8a", "#fff"],
  "INFY.BSE": ["#077fc7", "#fff"],
  "ICICIBANK.BSE": ["#aa4725", "#fff"],
  "ITC.BSE": ["#e5eef6", "#184076"],
  NVDA: ["#77b900", "#fff", siNvidia],
  AAPL: ["#eceff4", "#0d0e10", siApple],
  MSFT: ["#fff", "#222"],
  TSLA: ["#d9273b", "white", siTesla],
  AMZN: ["#232f40", "#ffaf39", siAmazon],
  GOOGL: ["white", "#4285f4"],
  META: ["#eef5ff", "#0866ff", siMeta],
  AMD: ["#db3540", "white", siAmd],
  NFLX: ["#231318", "#ff162b", siNetflix],
  JPM: ["#285aa6", "white"],
  BTC: ["#f69925", "white", siBitcoin],
  ETH: ["#677eda", "white", siEthereum],
  INTC: ["#0071c5", "white", siIntel],
  PLTR: ["#eff2f6", "#111", siPalantir],
  V: ["#29348c", "white", siVisa],
  WMT: ["#086ac4", "#ffce49", siWalmart],
  AVGO: ["#c52d45", "white"],
  XOM: ["#faefef", "#d3202e"],
  BAC: ["#134a9b", "white"],
};
export function Mark({ s, size = 28 }: { s: string; size?: number }) {
  const [background, color, icon] = marks[s] || ["#243349", "#9fb9e6"];
  return (
    <i
      className="mark"
      style={{
        background,
        color,
        width: size,
        height: size,
        fontSize: size * 0.36,
      }}
    >
      {s === "MSFT" ? (
        <svg viewBox="0 0 21 21">
          {["#f35325", "#81bc06", "#05a6f0", "#ffba08"].map((v, i) => (
            <rect
              key={v}
              x={(i % 2) * 11}
              y={i > 1 ? 11 : 0}
              width="10"
              height="10"
              fill={v}
            />
          ))}
        </svg>
      ) : s === "GOOGL" ? (
        <svg viewBox="0 0 24 24" fill="none" strokeWidth="4.7">
          <path stroke="#4285f4" d="M12 12h9.6q0 5-3.4 7.5" />
          <path stroke="#34a853" d="M18.6 19.2A9.6 9.6 0 0 1 3.4 16" />
          <path stroke="#fbbc05" d="M3.4 16a9.6 9.6 0 0 1 .1-8" />
          <path stroke="#ea4335" d="M3.4 8A9.6 9.6 0 0 1 18.6 5" />
        </svg>
      ) : icon ? (
        <svg viewBox="0 0 24 24" fill="currentColor">
          <path d={icon.path} />
        </svg>
      ) : (
        s.slice(0, 2)
      )}
    </i>
  );
}
export const num = (x: number, n = 2) =>
  x.toLocaleString("en-US", {
    minimumFractionDigits: n,
    maximumFractionDigits: n,
  });
export const price = (x: number) => num(x / 100);
export const money = (x: number, inr = false) =>
  (x < 0 ? "−" : "") + (inr ? "₹" : "$") + price(Math.abs(x));
export const pct = (x: number) => (x > 0 ? "+" : "") + num(x) + "%";
export const tone = (x: number) => (x >= 0 ? "up" : "down");
export const clock = (ts: number) =>
  new Date(ts * 1000).toISOString().slice(11, 19);
export const date = (ts: number) =>
  new Date(ts * 1000).toISOString().slice(0, 10);
export const compact = (n: number) =>
  Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);

export function Spark({
  values,
  colour,
}: {
  values: number[];
  colour?: string;
}) {
  const id = useId().replace(/:/g, ""),
    min = Math.min(...values),
    delta = Math.max(...values) - min || 1;
  const path = values
    .map(
      (v, i) =>
        (i ? "L" : "M") +
        (i * 90) / (values.length - 1 || 1) +
        "," +
        (29 - ((v - min) / delta) * 25),
    )
    .join(" ");
  return (
    <svg
      className={"spark " + tone(values.at(-1)! - values[0])}
      style={{ color: colour }}
      viewBox="0 0 90 34"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".26" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + "L90 34H0Z"} fill={"url(#" + id + ")"} />
      <path
        d={path}
        stroke="currentColor"
        fill="none"
        strokeWidth="1.35"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="shade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        className="panel modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <h2>
          {title}
          <button className="icon push" aria-label="Close" onClick={close}>
            <X />
          </button>
        </h2>
        <div className="inside">{children}</div>
      </section>
    </div>
  );
}
export function Tabs({
  items,
  value,
  change,
}: {
  items: string[];
  value: string;
  change: (s: string) => void;
}) {
  return (
    <div className="tabs">
      {items.map((x) => (
        <button
          type="button"
          key={x}
          className={x === value ? "active" : ""}
          onClick={() => change(x)}
        >
          {x}
        </button>
      ))}
    </div>
  );
}
export function Table({
  headers,
  children,
}: {
  headers: string[];
  children: ReactNode;
}) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function Log({
  rows,
  keys,
  inr = false,
}: {
  rows: RecordRow[];
  keys: string[];
  inr?: boolean;
}) {
  return rows.length ? (
    <Table headers={keys}>
      {rows.map((row, i) => (
        <tr key={i}>
          {keys.map((k) => (
            <td key={k}>
              {row[k] == null
                ? "—"
                : k === "ts"
                  ? clock(+row[k]!)
                  : k === "time"
                    ? date(+row[k]!)
                    : ["fee", "pnl", "price"].includes(k)
                      ? money(+row[k]!, inr)
                      : typeof row[k] === "number" && !Number.isInteger(row[k])
                        ? num(+row[k]!)
                        : row[k]}
            </td>
          ))}
        </tr>
      ))}
    </Table>
  ) : (
    <p className="empty">No activity yet.</p>
  );
}
