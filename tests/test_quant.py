import pytest
from hypothesis import given
from hypothesis import strategies as st

from engines.indicators import rsi, studies
from engines.replay import run, walk
from engines.strategies import Study, registry, signals
from services.history import candles, validate
from services.notifications import check_alerts
from services.store import transaction


@given(st.lists(st.integers(1, 10000), min_size=16, max_size=120))
def test_rsi(x):
    assert all(0 <= p <= 100 for p in rsi(x, 14)[14:])


def test_studies():
    x = [dict(time=i, open=i, close=i, high=i, low=i, volume=2) for i in range(1, 101)]
    d = studies(x, 10)
    assert d["RSI"][-1] == 100 and d["MFI"][-1] == 100
    assert d["SMA"][-1] == pytest.approx(0.955)
    assert d["VWAP"][-1] == pytest.approx(0.505)
    assert d["OBV"][-1] == 198 and d["ADX"][-1] == 100
    assert all(len(v) == len(x) for v in d.values())
    with pytest.raises(ValueError):
        validate(x[::-1])


def test_replay(frame):
    bars = candles("NVDA", "1D", frame)
    bench = candles("SPY", "1D", frame)
    for name in registry:
        study = Study(name=name, symbol="NVDA")
        assert signals(bars, bench, study)[:112] == signals(
            bars[:112], bench[:112], study
        )
    r = run(bars, bench, study)
    assert r == run(bars, bench, study)
    assert len(walk(bars, bench, study)) == 2
    assert all(t["time"] > bars[0]["time"] for t in r["trades"])


def test_notification(frame):
    with transaction(True) as db:
        db.execute("INSERT INTO alerts VALUES(1,1,'AAPL','Price','Above',1,NULL)")
    check_alerts(frame)
    check_alerts(frame)
    with transaction() as db:
        assert db.execute("SELECT count(*) FROM events").fetchone()[0] == 1


def test_candle_rollover(monkeypatch):
    from services.market import Market
    from services.buckets import advance

    monkeypatch.setattr("services.market.time.time", lambda: 1800000000)
    market = Market()
    old = market.frame
    first = candles("NVDA", "1m", old)
    monkeypatch.setattr("services.market.time.time", lambda: 1800000061)
    new = market.tick()
    assert candles("NVDA", "1m", new)[:-1] == first[1:]
    with pytest.raises(ValueError):
        advance(new, old)
    assert candles("NVDA", "1m", old) == first
