import json
import os
import re

import httpx

from services.instruments import SYMBOLS
from services.notifications import observe
from services.portfolio import holdings
from services.provider import DataUnavailable, provider
from services.store import transaction

tools = [
    "trend",
    "compare",
    "screen",
    "portfolio",
    "strategy",
    "fundamentals",
    "news",
    "earnings",
    "statements",
]


def classify(text):
    for intent, pattern in [
        ("portfolio", "portfolio|holding|exposure"),
        ("strategy", "strateg|backtest"),
        ("news", "news|sentiment"),
        ("earnings", "earning|eps"),
        ("statements", "statement|income|margin"),
        ("fundamentals", "fundamental|revenue|financial|p/e"),
        ("screen", "screen|momentum|strongest|gainers|sector"),
        ("compare", "compare|versus| vs "),
    ]:
        if re.search(pattern, text.lower()):
            return intent
    return "trend"


def answer(uid, symbol, text, frame):
    intent, via = route(text)
    names = [
        s
        for s, (name, *_) in SYMBOLS.items()
        if re.search(r"\b" + s + r"\b", text.upper())
        or (len(name.split()[0]) >= 4 and name.split()[0].lower() in text.lower())
    ]
    if not names:
        names = [symbol]
    source = "Synthetic feed · UTC"
    facts = []
    notes = []
    if intent in ("portfolio", "strategy"):
        with transaction() as db:
            if intent == "portfolio":
                h = holdings(db, uid, frame["quotes"])
                facts = [
                    f"Equity ${h['equity'] / 100:,.2f} · Cash ${h['cash'] / 100:,.2f}"
                ]
                for p in h["positions"]:
                    facts.append(
                        f"{p['symbol']} · {100 * p['value'] / h['equity']:.1f}% of equity · P&L ${p['pnl'] / 100:.2f}"
                    )
                notes.append("Large allocations increase single-name risk.")
            else:
                row = db.execute(
                    "SELECT config,result FROM studies WHERE account=? ORDER BY id DESC LIMIT 1",
                    (uid,),
                ).fetchone()
                if row:
                    c, m = map(json.loads, row)
                    facts = [
                        c["symbol"] + " · " + c["name"] + " · " + c["source"],
                        f"Return {m['Return %']:.2f}% · Drawdown {m['Drawdown %']:.2f}%",
                    ]
                    notes.append(
                        "Compare out-of-sample results before interpreting an optimized run."
                    )
                else:
                    facts = ["Run a study in Strategy Lab first."]
            source = "Paper account · latest snapshot"
    elif intent == "screen":
        leaders = sorted(
            frame["quotes"].values(), key=lambda q: q["change"], reverse=True
        )
        facts = [
            f"{q['symbol']} · {q['sector']} · {q['change']:+.2f}%" for q in leaders[:6]
        ]
        notes = ["Ranked by simulated session change. Momentum can reverse."]
    elif intent in ("news", "fundamentals", "earnings", "statements"):
        source = "Alpha Vantage · retrieved on request"
        kind = {
            "news": "NEWS_SENTIMENT",
            "fundamentals": "OVERVIEW",
            "earnings": "EARNINGS",
            "statements": "INCOME_STATEMENT",
        }[intent]
        for s in names[:2]:
            try:
                d = provider.fetch(s, kind)
                if intent == "news":
                    facts.extend(
                        [
                            f"{r['published']} · {r['source']} · {r['title']} ({r['sentiment']})"
                            for r in d[:4]
                        ]
                    )
                elif intent == "fundamentals":
                    facts.extend(
                        [f"{s} · {k} · {v}" for k, v in d.items() if v is not None]
                    )
                else:
                    for r in d[:3]:
                        fields = (
                            ["reportedEPS", "estimatedEPS", "surprisePercentage"]
                            if intent == "earnings"
                            else [
                                "totalRevenue",
                                "grossProfit",
                                "netIncome",
                                "reportedCurrency",
                            ]
                        )
                        facts.append(
                            f"{s} · {r.get('fiscalDateEnding')} · "
                            + " / ".join(k + " " + str(r.get(k, "—")) for k in fields)
                        )
            except DataUnavailable as e:
                facts.append(str(e))
        notes = [
            "Check publication dates and reporting units. Provider sentiment is an estimate."
        ]
    else:
        for s in names[:4]:
            o = observe(s, frame)
            label = (
                "Bullish"
                if o["Change %"] > 0 and o["RSI"] > 50
                else "Bearish"
                if o["Change %"] < 0 and o["RSI"] < 50
                else "Neutral"
            )
            facts.append(
                f"{s} · ${o['Price']:,.2f} · {o['Change %']:+.2f}% · RSI {o['RSI']:.1f} · Volatility {o['Volatility']:.1f}%"
            )
            notes.append(
                f"{s} · {label} by session direction and 14-bar RSI. Mixed signals are neutral."
            )
        notes.append("Price data alone cannot establish a cause or predict a reversal.")
    return dict(
        source=source,
        time=frame["time"],
        facts=facts,
        notes=notes,
        tool=intent,
        router=via,
    )


def route(text):
    url = os.getenv("RESEARCH_URL", "")
    if url.startswith(
        ("https://", "http://127.0.0.1:", "http://localhost:")
    ) and os.getenv("RESEARCH_MODEL"):
        try:
            payload = {
                "model": os.environ["RESEARCH_MODEL"],
                "messages": [{"role": "user", "content": text}],
                "tool_choice": "required",
                "tools": [
                    {
                        "type": "function",
                        "function": {
                            "name": name,
                            "description": "Read " + name,
                            "parameters": {
                                "type": "object",
                                "properties": {},
                                "additionalProperties": False,
                            },
                        },
                    }
                    for name in tools
                ],
            }
            resp = httpx.post(
                url,
                headers={"Authorization": "Bearer " + os.getenv("RESEARCH_TOKEN", "")},
                json=payload,
                timeout=5,
            )
            name = resp.json()["choices"][0]["message"]["tool_calls"][0]["function"][
                "name"
            ]
            if name in tools:
                return name, "Model routing"
        except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError):
            pass
    return classify(text), "Local rules"
