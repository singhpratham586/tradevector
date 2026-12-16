import json

import pytest
from fastapi.testclient import TestClient

from apps.api.main import app
from services import markets
from services.provider import AlphaVantage, DataUnavailable


def bars(offset=0):
    return [
        {
            "time": (19000 + i + offset) * 86400,
            "open": 10000 + i,
            "high": 10100 + i,
            "low": 9900 + i,
            "close": 10010 + i,
            "volume": 25000,
        }
        for i in range(100)
    ]


@pytest.mark.parametrize(
    ("country", "symbol", "unit"),
    [("US", "NVDA", "USD"), ("IN", "RELIANCE.BSE", "INR")],
)
def test_daily_workflow(frame, monkeypatch, country, symbol, unit):
    calls = []

    def fetch(s, kind):
        calls.append(s)
        assert kind == "TIME_SERIES_DAILY"
        return bars()

    monkeypatch.setattr(markets.provider, "fetch", fetch)
    endpoint = "/api/daily/" + country
    with TestClient(app, headers={"X-Terminal": "1"}) as c:
        assert c.get(endpoint).status_code == 401
        c.post("/api/start")
        assert c.get(endpoint).json()["quotes"] == {}
        assert not calls
        assert c.post(endpoint + "/" + symbol).is_success
        data = c.get(endpoint).json()
        assert data["currency"] == unit
        assert data["quotes"][symbol]["price"] == 10109
        assert data["signals"][symbol]["Price"] == 101.09
        assert data["signals"][symbol]["Relative volume"] == 1
        assert data["signals"][symbol]["SMA 20"] == pytest.approx(100.995)
        assert (
            c.get("/api/chart/" + symbol + "?historical=true").json()["bars"] == bars()
        )
        config = {"symbol": symbol, "source": "Historical"}
        report = c.post("/api/backtest", json=config).json()
        assert len(report["benchmark"]) == len(report["times"]) == 100
        assert ("Expectancy INR" in report["metrics"]) == (country == "IN")
        account = c.get("/api/account").json()
        run_id = account["runs"][0]["id"]
        assert c.get(f"/api/replay/{run_id}").json() == report
        assert not account["orders"]
        assert calls == ([symbol, "SPY"] if country == "US" else [symbol])
        if country == "IN":
            assert c.get("/api/chart/" + symbol).status_code == 404
            assert c.post("/api/backtest", json={"symbol": symbol}).status_code == 422
            assert (
                c.post(
                    "/api/backtest", json={**config, "name": "Pairs ratio"}
                ).status_code
                == 422
            )
            assert (
                c.post(
                    "/api/orders",
                    json={"symbol": symbol, "id": "paper1234", "qty": 1, "side": "Buy"},
                ).status_code
                == 422
            )
            assert c.post("/api/daily/US/" + symbol).status_code == 404


def test_preserve_latest_valid_history(frame, monkeypatch):
    monkeypatch.setattr(markets.provider, "fetch", lambda *_: bars())
    markets.history("NVDA")
    for invalid in [bars(-1), bars(100000), bars()[:25], bars()[::-1]]:
        monkeypatch.setattr(markets.provider, "fetch", lambda *_, x=invalid: x)
        with pytest.raises(DataUnavailable):
            markets.history("NVDA", refresh=True)
        assert markets.history("NVDA") == bars()
    path = markets.location("NVDA")
    path.write_text(json.dumps({"symbol": "AAPL", "bars": bars(), "fetched": 1}))
    assert not markets.cached("NVDA")
    path.write_text("invalid")
    assert not markets.cached("NVDA")
    with pytest.raises(DataUnavailable):
        markets.cached("../invalid")


def test_series_metadata_must_match(monkeypatch):
    class Response:
        def raise_for_status(self):
            pass

        def json(self):
            return {
                "Meta Data": {"2. Symbol": "AAPL"},
                "Time Series (Daily)": {
                    "2024-01-10": {
                        "1. open": "10",
                        "2. high": "11",
                        "3. low": "9",
                        "4. close": "10",
                        "5. volume": "100",
                    }
                },
            }

    monkeypatch.setenv("MARKET_KEY", "sample")
    monkeypatch.setattr("services.provider.httpx.get", lambda *a, **kw: Response())
    with pytest.raises(DataUnavailable):
        AlphaVantage().fetch("NVDA", "TIME_SERIES_DAILY")


def test_reject_unaligned_dates(frame, monkeypatch):
    monkeypatch.setattr(markets.provider, "fetch", lambda s, _: bars(int(s == "SPY")))
    with TestClient(app, headers={"X-Terminal": "1"}) as c:
        c.post("/api/start")
        result = c.post(
            "/api/backtest", json={"symbol": "NVDA", "source": "Historical"}
        )
        assert result.status_code == 422
        assert not c.get("/api/account").json()["runs"]
