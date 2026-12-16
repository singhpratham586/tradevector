import { useState } from "react";
import { Send, X } from "lucide-react";
import { Desk } from "./types";
import { clock, pct } from "./atoms";
import { api, useResource } from "./feed";

type Answer = {
  source: string;
  tool: string;
  router: string;
  facts: string[];
  notes: string[];
  time: number;
  query: string;
};
export function Research({ d }: { d: Desk }) {
  const [thread, set] = useState<Answer[]>([]),
    [text, write] = useState(""),
    [busy, wait] = useState(false);
  async function ask(query: string) {
    if (!query.trim() || busy) return;
    wait(true);
    try {
      const result = await api("research", { text: query, symbol: d.q.symbol });
      set([{ ...result, query }, ...thread]);
      write("");
    } finally {
      wait(false);
    }
  }
  return (
    <aside className="panel research">
      <h2>
        Research desk
        <button className="icon push" title="Close" onClick={() => d.show("")}>
          <X />
        </button>
      </h2>
      <div className="inside form">
        <p>
          Read-only analysis ·{" "}
          {d.boot.model
            ? "Questions may be sent to your configured provider."
            : "Local rules · synthetic quotes"}
        </p>
        {[
          "Analyze " + d.q.symbol,
          "Compare Apple and Microsoft",
          "Screen for momentum",
          "Assess portfolio risk",
          "Review my latest strategy",
        ].map((q) => (
          <button
            className="btn"
            disabled={busy}
            key={q}
            onClick={() => ask(q)}
          >
            {q}
          </button>
        ))}
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            ask(text);
          }}
        >
          <input
            autoFocus
            value={text}
            maxLength={400}
            onChange={(e) => write(e.target.value)}
            placeholder="Ask about a symbol…"
          />
          <button title="Ask" className="primary" disabled={busy}>
            <Send />
          </button>
        </form>
        {busy && <small>Analyzing…</small>}
        {thread.map((m, i) => (
          <article className="stack" key={i}>
            <h3>{m.query}</h3>
            <small>
              {m.source} · {clock(m.time)} · {m.router}
            </small>
            {m.facts.map((s, j) => (
              <div key={j}>{s}</div>
            ))}
            <b className="up">Interpretation</b>
            {m.notes.map((n, j) => (
              <p key={j}>{n}</p>
            ))}
          </article>
        ))}
      </div>
    </aside>
  );
}
export function News({ d }: { d: Desk }) {
  const [s, pick] = useState(d.q.symbol);
  const { data, error } = useResource<
    { title: string; source: string; published: string; sentiment: string }[]
  >(d.boot.provider ? "provider/" + s + "/NEWS_SENTIMENT" : "");
  return (
    <section className="panel padded form">
      <div className="row">
        <h1>Market news</h1>
        <select
          className="push"
          value={s}
          onChange={(e) => pick(e.target.value)}
        >
          {Object.keys(d.frame.quotes).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {d.boot.provider ? (
        error ||
        data?.map((a, i) => (
          <article className="stack" key={i}>
            <small>
              {a.source} · {a.published} · {a.sentiment}
            </small>
            <b>{a.title}</b>
          </article>
        )) ||
        "Retrieving headlines…"
      ) : (
        <p>
          External headlines are off. Configure MARKET_KEY for Alpha Vantage
          news and sentiment.
        </p>
      )}
      <h3>
        {d.daily ? "Moves over 1.5% at close" : "Simulated market activity"}
      </h3>
      {Object.values(d.frame.quotes)
        .filter((q) => Math.abs(q.change) > 1.5)
        .map((q) => (
          <button
            className="result"
            key={q.symbol}
            onClick={() => d.pick(q.symbol)}
          >
            {d.daily
              ? new Date(d.daily.quotes[q.symbol].asOf * 1000)
                  .toISOString()
                  .slice(0, 10)
              : clock(d.frame.time)}{" "}
            · {q.name} · {pct(q.change)}
          </button>
        ))}
    </section>
  );
}
