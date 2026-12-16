import { useEffect, useState } from "react";
import {
  Star,
  ChevronDown,
  ChartCandlestick,
  Maximize,
  Minimize,
  SlidersHorizontal,
  PenLine,
  Trash2,
  ArrowUpRight,
  BellPlus,
  Check,
} from "lucide-react";
import { Desk, ChartData } from "./types";
import { useResource } from "./feed";
import { Mark, num, date, price, pct, tone, Modal } from "./atoms";
import { Plot } from "./plot";
export function Chart({ d, contrast }: { d: Desk; contrast: boolean }) {
  const [interval, time] = useState(d.daily ? "1D" : "5m"),
    [style, choose] = useState("Candles"),
    [menu, set] = useState(""),
    [full, expand] = useState(false),
    [draw, pen] = useState(false),
    [reset, clear] = useState(0);
  const [period, periodSet] = useState(20),
    [active, toggle] = useState(["EMA", "EMA 50"]),
    [history, external] = useState(!!d.daily);
  useEffect(() => {
    function dismiss(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (menu) set("");
        else expand(false);
      }
    }
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [menu]);
  const { q } = d;
  const { data, error } = useResource<ChartData>(
    "chart/" +
      q.symbol +
      "?interval=" +
      interval +
      "&period=" +
      period +
      "&historical=" +
      history +
      (d.daily ? "&snapshot=" + d.daily.quotes[q.symbol].fetched : ""),
    history ? 0 : 60000,
  );
  const last = data?.bars.at(-1),
    before = data?.bars.at(-2);
  const current = history ? last?.close || 0 : q.price,
    prior = history ? before?.close || 0 : q.previous;
  const change = prior ? (current / prior - 1) * 100 : 0;
  const fav = d.watch.includes(q.symbol);
  return (
    <section className={"panel chart " + (full ? "full" : "")}>
      <div className="instrument">
        <div>
          <button className="asset" onClick={() => d.show("Search")}>
            <Mark s={q.symbol} size={32} />
            <b>{q.symbol.replace(".BSE", "")}</b>
            <ChevronDown />
            <span>{q.name}</span>
          </button>
          <div className="last">
            <strong>
              {current
                ? (d.daily?.currency === "INR" ? "₹" : d.daily ? "$" : "") +
                  price(current)
                : "—"}
            </strong>
            <span className={tone(change)}>
              {change > 0 ? "+" : ""}
              {price(current - prior)} ({pct(change)})
            </span>
            <small>
              {d.daily ? d.daily.currency : history ? "Historical" : "Today"}
            </small>
          </div>
        </div>
        <div className="actions push">
          <button
            className="icon"
            title="Toggle watchlist"
            onClick={() => d.star(q.symbol)}
          >
            <Star
              fill={fav ? "#f5be53" : "none"}
              color={fav ? "#f5be53" : undefined}
            />
          </button>
          <button
            className="icon"
            title="Set alert"
            onClick={() => d.show("Alerts")}
          >
            <BellPlus />
          </button>
          {!history && q.sector !== "Index" && (
            <button className="primary" onClick={() => d.trade()}>
              Trade <ArrowUpRight />
            </button>
          )}
        </div>
      </div>
      <div className="tools">
        {d.daily ? (
          <span className="asof">
            1D · {date(d.daily.quotes[q.symbol].asOf)} close
          </span>
        ) : history ? (
          <button className="up" onClick={() => external(false)}>
            Daily history · Exit
          </button>
        ) : (
          ["1m", "5m", "15m", "1h", "4h", "1D", "1W"].map((t) => (
            <button
              key={t}
              className={interval === t ? "chosen" : ""}
              onClick={() => time(t)}
            >
              {t}
            </button>
          ))
        )}
        <i />
        <button title="Chart style" onClick={() => set("Chart style")}>
          <ChartCandlestick />
          <ChevronDown size={12} />
        </button>
        <i />
        <button onClick={() => set("Indicators")} title="Indicators">
          <SlidersHorizontal />
          <span>Indicators</span>
        </button>
        <button
          className={"push " + (draw ? "chosen" : "")}
          title="Draw horizontal level"
          onClick={() => {
            pen(!draw);
            if (!draw) d.notify("Click the chart to mark a price level.");
          }}
        >
          <PenLine />
        </button>
        {draw && (
          <button title="Clear annotations" onClick={() => clear(reset + 1)}>
            <Trash2 />
          </button>
        )}
        <button title="Expand chart" onClick={() => expand(!full)}>
          {full ? <Minimize /> : <Maximize />}
        </button>
      </div>
      {data ? (
        <Plot
          key={q.symbol + interval + history}
          data={data}
          style={style}
          interval={history ? "1D" : interval}
          active={active}
          period={period}
          quote={current}
          draw={draw}
          reset={reset}
          contrast={contrast}
        />
      ) : (
        <p className="empty">{error || "Loading candles…"}</p>
      )}
      {menu && (
        <Modal title={menu} close={() => set("")}>
          {menu === "Chart style" ? (
            <>
              {["Candles", "OHLC", "Line", "Area"].map((x) => (
                <button
                  key={x}
                  className="result"
                  onClick={() => {
                    choose(x);
                    set("");
                  }}
                >
                  {x}
                  {style === x && <Check className="push up" />}
                </button>
              ))}
              {!d.daily && (
                <button
                  className="result"
                  disabled={!d.boot.provider}
                  onClick={() => {
                    external(true);
                    set("");
                  }}
                >
                  Alpha Vantage · daily history{" "}
                  {d.boot.provider ? "" : "(key required)"}
                </button>
              )}
            </>
          ) : (
            <>
              <label>
                Lookback · {period} bars
                <input
                  type="range"
                  min={2}
                  max={80}
                  value={period}
                  onChange={(e) => periodSet(+e.target.value)}
                />
              </label>
              <p>
                Choose up to four studies. EMA 50 and MACD use fixed periods.
              </p>
              <div className="fields">
                {[...Object.keys(data?.series || {}), "EMA 50"].map((x) => (
                  <button
                    key={x}
                    className={"result " + (active.includes(x) ? "up" : "")}
                    onClick={() =>
                      toggle(
                        active.includes(x)
                          ? active.filter((a) => a !== x)
                          : [...active.slice(-3), x],
                      )
                    }
                  >
                    {x}
                    {active.includes(x) && <Check className="push" />}
                  </button>
                ))}
              </div>
            </>
          )}
        </Modal>
      )}
    </section>
  );
}
