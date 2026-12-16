import os
import threading
import time

import httpx

from services.history import daily


class DataUnavailable(Exception):
    pass


class AlphaVantage:
    def __init__(self):
        self.cache = {}
        self.next_call = 0
        self.lock = threading.Lock()

    def fetch(self, symbol, kind):
        key = os.getenv("MARKET_KEY")
        if not key:
            raise DataUnavailable("Add MARKET_KEY to enable Alpha Vantage research.")
        with self.lock:
            value, expiry = self.cache.get((symbol, kind), (None, 0))
            if expiry > time.time():
                return value
            if time.time() < self.next_call:
                raise DataUnavailable("Provider cooling down. Try again shortly.")
            self.next_call = time.time() + 13
        field = "tickers" if kind == "NEWS_SENTIMENT" else "symbol"
        try:
            r = httpx.get(
                "https://www.alphavantage.co/query",
                params={"function": kind, field: symbol, "apikey": key},
                timeout=7,
            )
            r.raise_for_status()
            d = r.json()
            if kind == "TIME_SERIES_DAILY":
                if d["Meta Data"]["2. Symbol"].upper() != symbol:
                    raise ValueError()
                value = daily(d["Time Series (Daily)"])
            elif kind == "NEWS_SENTIMENT":
                value = [
                    dict(
                        title=x["title"],
                        source=x["source"],
                        published=x["time_published"],
                        sentiment=x["overall_sentiment_label"],
                    )
                    for x in d["feed"][:15]
                ]
            elif kind == "OVERVIEW":
                if d["Symbol"] != symbol:
                    raise ValueError()
                value = {
                    k: d.get(k)
                    for k in [
                        "Name",
                        "LatestQuarter",
                        "EPS",
                        "RevenueTTM",
                        "ProfitMargin",
                        "PERatio",
                        "Sector",
                        "QuarterlyEarningsGrowthYOY",
                    ]
                }
            elif kind == "GLOBAL_QUOTE":
                value = d["Global Quote"]["05. price"]
            else:
                value = d[
                    {
                        "INCOME_STATEMENT": "quarterlyReports",
                        "EARNINGS": "quarterlyEarnings",
                        "SPLITS": "data",
                        "DIVIDENDS": "data",
                    }[kind]
                ][:8]
            if not value:
                raise ValueError()
        except Exception:
            self.next_call = time.time() + 60
            raise DataUnavailable(
                "Provider unavailable, rate limited or missing data."
            ) from None
        self.cache[symbol, kind] = (value, time.time() + 900)
        return value


provider = AlphaVantage()
