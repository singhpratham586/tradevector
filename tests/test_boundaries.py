import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from engines.analytics import analyze
from packages.contracts import Ticket
from packages.events import verify
from services.execution import process, submit
from services.identity import identify
from services.portfolio import holdings
from services.provider import AlphaVantage, DataUnavailable
from services.research import answer, route
from services.store import initialize, transaction


def buy(ref="paper001", **kwargs):
    fields = dict(symbol="NVDA", qty=10, side="Buy", id=ref)
    return Ticket(**(fields | kwargs))


def test_reopen_and_verify(frame):
    first = submit(1, buy(), frame)
    initialize()
    assert submit(1, buy(), frame) == first
    with pytest.raises(HTTPException) as exc:
        submit(1, buy(qty=11), frame)
    assert exc.value.status_code == 409
    with transaction(True) as db:
        assert verify(db, 1)
        db.execute("UPDATE events SET body='{}' WHERE seq=1")
        assert not verify(db, 1)


def test_loss_halts_and_cancels(frame):
    with transaction(True) as db:
        db.execute("""UPDATE accounts SET limits='{"loss":1000}' WHERE id=1""")
    submit(1, buy(), frame)
    p = frame["quotes"]["NVDA"]["price"]
    submit(1, buy("paper002", policy="GTC", price=p-250), frame)
    frame["quotes"]["NVDA"]["price"] -= 150
    process(frame)
    with transaction() as db:
        assert holdings(db, 1, frame["quotes"])["halted"]
        assert not db.execute("SELECT id FROM orders WHERE status='Open'").fetchall()
    assert submit(1, buy("paper003"), frame)["status"] == "Rejected"


def test_portfolio_contributions(frame):
    submit(1, buy(), frame)
    submit(1, buy("paper002", symbol="AAPL"), frame)
    with transaction() as db:
        h = holdings(db, 1, frame["quotes"])
    metrics = analyze(h, frame)
    assert metrics["cvar"] >= metrics["var"]
    assert sum(metrics["contribution"]) == pytest.approx(1)
    assert sum(metrics["minimum"]["weights"]) == pytest.approx(1)
    assert metrics["percentiles"] == sorted(metrics["percentiles"])


@pytest.mark.parametrize("qty", [0, -1, 1.2, True, 2**64])
def test_invalid_quantity(qty):
    with pytest.raises(ValidationError):
        buy(qty=qty)


def test_provider_denies_unavailable_data(frame, monkeypatch):
    monkeypatch.delenv("MARKET_KEY", raising=False)
    monkeypatch.delenv("RESEARCH_URL", raising=False)
    with pytest.raises(DataUnavailable):
        AlphaVantage().fetch("NVDA", "OVERVIEW")
    response = answer(1, "NVDA", "Show earnings", frame)
    assert "MARKET_KEY" in response["facts"][0]


def test_unrecognized_tool_falls_back_to_reads(frame, monkeypatch):
    monkeypatch.setenv("RESEARCH_URL", "https://example.invalid/research")
    monkeypatch.setenv("RESEARCH_MODEL", "test")

    class BadResponse:
        def json(self):
            call = {"function": {"name": "execute_order"}}
            return {"choices": [{"message": {"tool_calls": [call]}}]}

    monkeypatch.setattr("services.research.httpx.post", lambda *a, **k: BadResponse())
    assert route("Compare Apple and Microsoft") == ("compare", "Local rules")
    assert not identify("missing")
    with transaction() as db:
        assert not db.execute("SELECT 1 FROM orders").fetchall()
