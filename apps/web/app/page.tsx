"use client";
import {
  useState,
  useEffect,
  useRef,
  Fragment,
  CSSProperties,
  PointerEvent,
} from "react";
import {
  Activity as Pulse,
  LayoutGrid,
  ChartCandlestick,
  ScanLine,
  FlaskConical,
  BriefcaseBusiness,
  ChevronDown,
  Settings2,
  Settings as Gear,
  Bell,
  Search,
  MessagesSquare,
  Radio,
  Clock3,
} from "lucide-react";
import { Desk } from "./types";
import { useFeed } from "./feed";
import { clock, price, num, tone } from "./atoms";
import { Watch, Finder } from "./watch";
import { Heat, Movers } from "./overview";
import { Book } from "./book";
import { Chart } from "./chart";
import { Ticket, Activity, Draft } from "./trade";
import { Screen } from "./screener";
import { Settings, Alerts } from "./settings";
import { Lab } from "./lab";
import { Portfolio } from "./portfolio";
import { Research, News } from "./research";
import { Daily, Regions, Region } from "./daily";
import { Monitor } from "./monitor";

const defaults = [
  "NVDA",
  "AAPL",
  "MSFT",
  "TSLA",
  "AMZN",
  "GOOGL",
  "META",
  "AMD",
  "NFLX",
  "JPM",
  "AVGO",
];
const pages = ["Markets", "Trade", "Screener", "Strategies", "Portfolio"];
const icons = [
  LayoutGrid,
  ChartCandlestick,
  ScanLine,
  FlaskConical,
  BriefcaseBusiness,
];
const tape = ["SPX", "NDX", "DJI", "VIX", "BTC", "ETH"];
const labels = [
  "S&P 500",
  "Nasdaq 100",
  "Dow Jones",
  "VIX",
  "BTC/USD",
  "ETH/USD",
];

export default function Terminal() {
  const { frame, account, boot, refresh, online, error } = useFeed();
  const [region, setRegion] = useState<Region>("US");
  function switchMarket(next: Region) {
    setRegion(next);
    go("Markets");
  }
  const [symbol, select] = useState("NVDA"),
    [page, view] = useState("Markets"),
    [modal, show] = useState(""),
    [message, toaster] = useState("");
  const [list, edit] = useState(defaults),
    [contrast, theme] = useState(false),
    [sizes, resize] = useState([22, 22]),
    [draft, prepare] = useState<Draft>({}),
    [utc, update] = useState(0);
  const dailyMode =
    !!boot?.provider &&
    region !== "Paper" &&
    ["Markets", "Screener", "Strategies", "Market news"].includes(page);
  const dismiss = useRef(0);
  function notify(s: string) {
    toaster(s);
    clearTimeout(dismiss.current);
    dismiss.current = window.setTimeout(() => toaster(""), 3800);
  }
  const key = "tradevector:" + (account?.name || "guest");
  useEffect(() => {
    const stored = localStorage.getItem(key);
    if (stored) {
      try {
        const p = JSON.parse(stored);
        edit(p.list);
        theme(p.contrast);
        resize(p.sizes);
      } catch {
        localStorage.removeItem(key);
      }
    } else {
      edit(defaults);
      theme(false);
      resize([22, 22]);
    }
  }, [key]);
  function save(
    patch: Partial<{ sizes: number[]; list: string[]; contrast: boolean }>,
  ) {
    const p = { sizes, list, contrast, ...patch };
    edit(p.list);
    theme(p.contrast);
    resize(p.sizes);
    localStorage.setItem(key, JSON.stringify(p));
  }
  function go(p: string) {
    view(p);
    show("");
    window.scrollTo(0, 0);
  }
  function trade(price?: number, side?: string, note?: string) {
    prepare({ price, side, note });
    show("Ticket");
  }
  function pick(s: string) {
    select(s);
    if (!["Trade", "Markets"].includes(page)) go("Markets");
  }
  useEffect(() => {
    const tick = () => update(Math.floor(Date.now() / 1000));
    tick();
    const timer = setInterval(tick, 1000);
    const fail = (e: PromiseRejectionEvent) =>
      notify(e.reason?.message || "Request failed");
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        show("");
        return;
      }
      if (
        (e.target as Element)?.closest("input,select,textarea") ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      )
        return;
      if (e.key === "/") {
        e.preventDefault();
        show("Search");
      }
      if (e.key === "t") dailyMode ? go("Trade") : trade();
      if (e.key === "r") show("Research");
    };
    window.addEventListener("keydown", keys);
    window.addEventListener("unhandledrejection", fail);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", keys);
      window.removeEventListener("unhandledrejection", fail);
    };
  }, [dailyMode]);
  useEffect(() => {
    document.title = "TradeVector · " + page;
  }, [page]);
  function begin(e: PointerEvent, i: number) {
    e.preventDefault();
    let current = sizes.slice();
    const move = (e: globalThis.PointerEvent) => {
      current = [...current];
      current[i] = Math.max(
        18,
        Math.min(
          29,
          100 * (i ? 1 - e.clientX / innerWidth : e.clientX / innerWidth),
        ),
      );
      resize(current);
    };
    const end = () => {
      save({ sizes: current });
      window.removeEventListener("pointermove", move);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end, { once: true });
  }
  if (!frame || !account || !boot)
    return (
      <main className="loading">
        <img src="/icon.svg" width={42} alt="" />
        TradeVector<p>{error || "Connecting to paper market…"}</p>
        {error && (
          <button className="btn" onClick={() => location.reload()}>
            Reconnect
          </button>
        )}
      </main>
    );
  const d: Desk = {
    boot,
    frame,
    q: frame.quotes[symbol],
    a: account,
    pick,
    go,
    show,
    watch: list,
    star: (s) =>
      save({
        list: list.includes(s) ? list.filter((x) => x !== s) : [...list, s],
      }),
    notify,
    refresh,
    trade,
  };
  const fired = account.alerts.filter((a) => a.fired).length;
  const desk = page === "Trade" || page === "Markets";
  return (
    <div className={contrast ? "contrast" : ""}>
      <header className="top">
        <button className="brand" onClick={() => go("Markets")}>
          <img src="/icon.svg" alt="" />
          TradeVector
        </button>
        <nav>
          {pages.map((p, i) => {
            const Icon = icons[i];
            return (
              <button
                className={page === p ? "active" : ""}
                onClick={() => go(p)}
                key={p}
              >
                <Icon />
                {p}
              </button>
            );
          })}
          <button
            className={!pages.includes(page) ? "active" : ""}
            onClick={() => show(modal === "More" ? "" : "More")}
          >
            More
            <ChevronDown />
          </button>
          {modal === "More" && (
            <div className="popup">
              {[
                "Research",
                "Risk management",
                "Market news",
                "System monitor",
                "Alerts",
                "Settings",
              ].map((m) => (
                <button
                  key={m}
                  onClick={() =>
                    ["Research", "Alerts", "Settings"].includes(m)
                      ? show(m)
                      : go(m)
                  }
                >
                  {m}
                </button>
              ))}
            </div>
          )}
        </nav>
        <button
          className="push search"
          title="Search markets"
          onClick={() => show("Search")}
        >
          <Search />
          <span>Search markets</span>
          <kbd className="push">/</kbd>
        </button>
        <button
          className="icon bell"
          title="Alerts"
          onClick={() => show("Alerts")}
        >
          <Bell />
          {!dailyMode && fired > 0 && <sup>{fired}</sup>}
        </button>
        <button
          className="icon gear"
          title="Settings"
          onClick={() => show("Settings")}
        >
          <Gear />
        </button>
        <button
          className="avatar"
          title="Account"
          onClick={() => show("Settings")}
        >
          {(account.name || "TV").slice(0, 2).toUpperCase()}
        </button>
      </header>
      {dailyMode ? (
        <Daily
          key={region + key}
          region={region}
          switchMarket={switchMarket}
          page={page}
          d={d}
          contrast={contrast}
          modal={modal}
        />
      ) : (
        <>
          <div className="ribbon">
            {boot.provider && <Regions value="Paper" change={switchMarket} />}

            {(boot.provider ? tape.slice(0, 4) : tape).map((s, i) => {
              const q = frame.quotes[s];
              return (
                <Fragment key={s}>
                  {i > 0 && <i />}
                  <button onClick={() => pick(s)}>
                    <b>{labels[i]}</b>
                    <span>{price(q.price)}</span>
                    <span className={tone(q.change)}>
                      {q.change >= 0 ? "▲" : "▼"} {num(Math.abs(q.change))}%
                    </span>
                  </button>
                </Fragment>
              );
            })}
          </div>
          {desk ? (
            <main
              className={"desk " + (page === "Trade" ? "trading" : "")}
              style={
                {
                  "--left": sizes[0] + "%",
                  "--right": sizes[1] + "%",
                } as CSSProperties
              }
            >
              <Watch d={d} />
              <Chart d={d} contrast={contrast} />
              <Book d={d} />
              {page === "Markets" ? (
                <>
                  <Heat d={d} />
                  <Movers d={d} />
                </>
              ) : (
                <Activity d={d} />
              )}
              <div className="handle left" onPointerDown={(e) => begin(e, 0)} />
              <div
                className="handle right"
                onPointerDown={(e) => begin(e, 1)}
              />
            </main>
          ) : (
            <main className="workspace">
              {page === "Screener" ? (
                <Screen d={d} />
              ) : page === "Strategies" ? (
                <Lab d={d} />
              ) : page === "System monitor" ? (
                <Monitor d={d} />
              ) : page === "Market news" ? (
                <News d={d} />
              ) : (
                <Portfolio d={d} risk={page === "Risk management"} />
              )}
            </main>
          )}
          <footer>
            <button
              className={online ? "up" : "down"}
              onClick={() => go("System monitor")}
            >
              <span className="dot" />
              {online ? "Connected" : "Reconnecting"}
            </button>
            <i />
            <span>Synthetic feed</span>
            <i />
            <button className="amber" onClick={() => go("Risk management")}>
              {account.halted ? "Trading suspended" : "Paper trading"}
            </button>
            <button className="push" onClick={() => show("Research")}>
              <MessagesSquare />
              Research
            </button>
            <i />
            <button onClick={() => go("System monitor")}>
              <Pulse />
              System
            </button>
            <i />
            <span>{clock(utc)} UTC</span>
          </footer>
          {["Search", "Manage watchlist"].includes(modal) && (
            <Finder manage={modal !== "Search"} d={d} />
          )}
          {modal === "Alerts" && <Alerts d={d} />}
          {modal === "Ticket" && <Ticket d={d} draft={draft} />}
          {modal === "Research" && <Research d={d} />}
        </>
      )}
      {modal === "Settings" && (
        <Settings
          d={d}
          contrast={contrast}
          toggle={() => save({ contrast: !contrast })}
          reset={() => save({ list: defaults, sizes: [22, 22] })}
        />
      )}
      {(message || error) && (
        <div className="toast" role="status">
          {message || error}
        </div>
      )}
    </div>
  );
}
