import pytest

from services.market import Market
from services.store import initialize, transaction


@pytest.fixture
def frame(tmp_path, monkeypatch):
    monkeypatch.setenv("TRADEVECTOR_DB", str(tmp_path / "test.db"))
    initialize()
    with transaction(True) as db:
        for _ in range(2):
            db.execute("INSERT INTO accounts(initial,cash) VALUES(10000000,10000000)")
    return Market().frame
