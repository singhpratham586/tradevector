import { useState } from "react";
import { ArrowUp, ArrowDown, ChartArea, Rows3 } from "lucide-react";
import { Desk, Depth } from "./types";
import { useResource } from "./feed";
import { num, price, tone } from "./atoms";
export function Book({ d }: { d: Desk }) {
  const [chart, set] = useState(false),
    [count, levels] = useState(7);
  const { data, error } = useResource<Depth>("depth/" + d.q.symbol, 2000);
  const sum = (arr: number[][]) => arr.reduce((a, x) => a + x[1], 0);
  const asks = data?.asks.slice(0, count) || [],
    bids = data?.bids.slice(0, count) || [];
  const total = sum(asks) + sum(bids),
    power = total ? (100 * sum(bids)) / total : 0;
  function side(list: number[][], ask: boolean) {
    let running = 0;
    const items = list.map(([p, v]) => {
      running += v;
      return (
        <button
          className="bookline"
          key={p}
          onClick={() => d.trade(p, ask ? "Buy" : "Sell")}
          title="Create limit ticket"
        >
          <i style={{ width: Math.min(100, v / 10) + "%" }} />
          <span>{price(p)}</span>
          <span>{num(v, 0)}</span>
          <span>{num(running, 0)}</span>
        </button>
      );
    });
    return (
      <div className={ask ? "asks" : "bids"}>
        {ask ? items.reverse() : items}
      </div>
    );
  }
  const line = (list: number[][], dir: number) =>
    "M100 100 " +
    list
      .map(
        (r, i) =>
          "H" +
          (100 + (dir * (i + 1) * 100) / count) +
          " V" +
          (100 -
            (sum(list.slice(0, i + 1)) / Math.max(sum(asks), sum(bids))) * 90),
      )
      .join(" ") +
    " V100Z";
  return (
    <section className="panel book">
      <h2>
        Order book
        <select
          className="push"
          aria-label="Depth levels"
          value={count}
          onChange={(e) => levels(+e.target.value)}
        >
          {[5, 7, 10, 12].map((v) => (
            <option key={v} value={v}>
              {v} levels
            </option>
          ))}
        </select>
        <button
          className="icon"
          title="Toggle depth chart"
          onClick={() => set(!chart)}
        >
          {chart ? <Rows3 /> : <ChartArea />}
        </button>
      </h2>
      {data ? (
        <>
          {chart ? (
            <div className="depth">
              <small>Cumulative quantity · {count} levels</small>
              <svg viewBox="0 0 200 106">
                <path d={line(bids, -1)} className="up" />
                <path d={line(asks, 1)} className="down" />
              </svg>
              <div className="row">
                {price(bids.at(-1)![0])}
                <span className="push">{price(asks.at(-1)![0])}</span>
              </div>
            </div>
          ) : (
            <>
              <div className="bookline labels">
                <span>Price (USD)</span>
                <span>Size</span>
                <span>Total</span>
              </div>
              {side(asks, true)}
            </>
          )}
          <div className="spread">
            <b className={tone(d.q.change)}>
              {price(d.q.price)}
              {d.q.change >= 0 ? <ArrowUp /> : <ArrowDown />}
            </b>
            <small>Spread {price(asks[0][0] - bids[0][0])}</small>
          </div>
          {!chart && side(bids, false)}
          <div className="power">
            <div className="row">
              <span className="up">B {num(power, 1)}%</span>
              <span className="down push">{num(100 - power, 1)}% S</span>
            </div>
            <div>
              <i style={{ width: power + "%" }} />
            </div>
          </div>
        </>
      ) : (
        <p>{error || "Loading depth…"}</p>
      )}
    </section>
  );
}
