from concurrent.futures import ThreadPoolExecutor

import pytest

from packages.contracts import Ticket
from packages.events import verify
from services.execution import process, submit
from services.fills import library
from services.portfolio import holdings
from services.store import transaction


def ticket(id="abcdefgh", **kwargs):
    return Ticket(**(dict(id=id, symbol="NVDA", side="Buy", qty=10) | kwargs))


def test_race(frame):
    with ThreadPoolExecutor(8) as pool:
        orders = list(pool.map(lambda _: submit(1, ticket(), frame), range(18)))
    assert {x["status"] for x in orders} == {"Filled"}
    submit(1, ticket("secondid", side="Sell", qty=4), frame)
    with transaction() as db:
        a = holdings(db, 1, frame["quotes"])
        assert a["realized"] == -24 and a["equity"] == 9999958
        assert a["positions"][0]["qty"] == 6 and verify(db, 1)
        assert not holdings(db, 2, frame["quotes"])["positions"]


def test_limits(frame):
    for n, change in enumerate(
        [
            dict(qty=501),
            dict(side="Sell"),
            dict(policy="GTC", price=1),
            dict(symbol="DJI"),
        ]
    ):
        assert (
            submit(1, ticket("rejected" + str(n), **change), frame)["status"]
            == "Rejected"
        )
    assert submit(1, ticket(), frame | {"time": 0})["status"] == "Rejected"


def test_gtc(frame):
    price = frame["quotes"]["NVDA"]["price"]
    assert submit(1, ticket(policy="GTC", price=price - 5), frame)["status"] == "Open"
    frame["quotes"]["NVDA"]["price"] -= 10
    process(frame)
    with transaction() as db:
        assert db.execute("SELECT status FROM orders").fetchone()[0] == "Filled"


def test_failure(frame, monkeypatch):
    def broken(*args):
        raise RuntimeError()

    monkeypatch.setattr("services.execution.settle", broken)
    with pytest.raises(RuntimeError):
        submit(1, ticket(), frame)
    with transaction() as db:
        assert not db.execute("SELECT * FROM orders").fetchall()


@pytest.mark.skipif(not library, reason="Build exchange to run native integration")
def test_sweep(frame):
    assert submit(1, ticket(mode="Exchange"), frame)["status"] == "Filled"


def test_rate_boundary(frame):
    with transaction(True) as db:
        db.execute("""UPDATE accounts SET limits='{"rate":1}' WHERE id=1""")
    assert submit(1, ticket(), frame)["status"] == "Filled"
    assert submit(1, ticket("nextorder"), frame)["reason"] == "Order rate limit"
