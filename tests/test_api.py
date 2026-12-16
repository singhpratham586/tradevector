from fastapi.testclient import TestClient

from apps.api.main import app


def test_api(frame):
    with TestClient(app, headers={"X-Terminal": "1"}) as c:
        assert c.get("/api/account").status_code == 401
        assert c.post("/api/start").json()["frame"]["source"] == "Synthetic"
        with c.websocket_connect("/stream") as ws:
            assert ws.receive_json()["seq"] >= 1
        assert len(c.get("/api/chart/NVDA").json()["bars"]) == 420
        assert c.get("/api/screen").json()["NVDA"]["Price"] > 0
        study = c.post("/api/backtest", json={"symbol": "NVDA"}).json()
        assert study["folds"]
        key = c.get("/api/account").json()["runs"][0]["id"]
        assert c.get(f"/api/replay/{key}").json() == study
        assert c.post(
            "/api/research", json={"symbol": "NVDA", "text": "buy 10 shares"}
        ).json()["facts"]
        assert not c.get("/api/account").json()["orders"]
        c.post("/api/halt/true")
        assert (
            c.post(
                "/api/orders",
                json=dict(symbol="NVDA", qty=1, id="paper123", side="Buy"),
            ).json()["status"]
            == "Rejected"
        )
        assert c.get("/api/audit").json()["valid"]
        login = dict(name="sample", password="paper-account-test", create=True)
        assert c.post("/api/login", json=login).is_success
        assert not c.get("/api/account").json()["orders"]
        assert c.get(f"/api/replay/{key}").status_code == 404
        c.post("/api/logout")
        assert c.post("/api/login", json=login | {"create": False}).is_success
        assert c.get("/api/account").json()["name"] == "sample"
