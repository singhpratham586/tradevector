import asyncio
import json
import logging
import os
import time
import zlib
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import (
    Depends,
    FastAPI,
    HTTPException,
    Query,
    Request,
    Response,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from engines.analytics import analyze
from engines.indicators import studies
from engines.replay import run, walk
from engines.risk import mark
from engines.strategies import Study, registry
from packages.contracts import Alert, Field, Instrument, Limits, Login, Ticket
from packages.events import emit, verify
from services import markets, monitor
from services.execution import cancel, process, submit
from services.history import FRAMES, candles
from services.identity import current, identify, session, trader
from services.instruments import SYMBOLS
from services.market import depth, market
from services.notifications import check_alerts, observe
from services.private_access import PrivateAccess, is_cloud, public_host
from services.provider import DataUnavailable, provider
from services.research import answer
from services.store import initialize, rows, transaction


def pump():
    start = time.perf_counter()
    frame = market.tick()
    process(frame)
    check_alerts(frame)
    monitor.record("feed", start)


async def loop():
    while True:
        try:
            await asyncio.to_thread(pump)
        except Exception:
            logging.exception("Feed processing failed")
            monitor.faults += 1
        await asyncio.sleep(2)


@asynccontextmanager
async def lifespan(app):
    initialize()
    task = asyncio.create_task(loop())
    yield
    task.cancel()
    await asyncio.gather(task, return_exceptions=True)


app = FastAPI(title="TradeVector", lifespan=lifespan)
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=[
        "localhost",
        "127.0.0.1",
        "testserver",
        public_host() or "localhost",
        *(["healthcheck.railway.app"] if is_cloud() else []),
    ],
)
buckets = defaultdict(deque)


def allowed(r):
    origin = r.headers.get("origin")
    return not origin or urlsplit(origin).netloc == r.headers.get("host")


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.url.path.startswith("/api/"):
        now = time.perf_counter()
        login = request.url.path == "/api/login"
        bucket = buckets[request.client.host, login]
        while bucket and now - bucket[0] > 60:
            bucket.popleft()
        if len(bucket) >= (10 if login else 360):
            return JSONResponse({"detail": "Slow down"}, 429)
        bucket.append(now)
        if request.method != "GET" and (
            not allowed(request) or request.headers.get("x-terminal") != "1"
        ):
            return JSONResponse({"detail": "Origin rejected"}, 403)
        if int(request.headers.get("content-length", "0")) > 32000:
            return JSONResponse({"detail": "Request too large"}, 413)
        response = await call_next(request)
        monitor.record("request", now)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response
    return await call_next(request)


@app.exception_handler(RequestValidationError)
async def validation(request, exc):
    return JSONResponse(
        {
            "detail": "Check "
            + ", ".join(str(e["loc"][-1]) for e in exc.errors() if e["loc"])
            + " and input limits."
        },
        422,
    )


@app.exception_handler(DataUnavailable)
async def unavailable(request, exc):
    return JSONResponse({"detail": str(exc)}, 503)


@app.get("/api/ready")
def ready():
    with transaction() as db:
        db.execute("SELECT 1").fetchone()
    if time.time() - market.frame["time"] > 6:
        raise HTTPException(503, "Feed stalled")
    return {"source": "Synthetic", "ready": True}


@app.post("/api/start")
def start(request: Request, response: Response):
    token = request.cookies.get("session", "")
    user = identify(token)
    if not user:
        session(response)
    return dict(
        frame=market.frame,
        native=bool(monitor.library),
        private=is_cloud(),
        strategies=list(registry),
        provider=bool(os.getenv("MARKET_KEY")),
        model=bool(os.getenv("RESEARCH_MODEL") and os.getenv("RESEARCH_URL")),
    )


@app.post("/api/login")
def login(body: Login, request: Request, response: Response):
    session(response, request.cookies.get("session", ""), **body.model_dump())
    return True


@app.post("/api/logout")
def logout(request: Request, response: Response):
    session(response, request.cookies.get("session", ""))
    return True


@app.websocket("/stream")
async def stream(ws: WebSocket):
    if not allowed(ws) or not identify(ws.cookies.get("session", "")):
        await ws.close(code=1008)
        return
    await ws.accept()
    monitor.connections += 1
    try:
        while True:
            await asyncio.wait_for(ws.send_json(market.frame), 4)
            await asyncio.sleep(2)
    except (TimeoutError, WebSocketDisconnect, RuntimeError, OSError):
        pass
    finally:
        monitor.connections -= 1


def check(symbol):
    if symbol not in SYMBOLS:
        raise HTTPException(404, "Unknown instrument")


@app.get("/api/daily/{region}")
def daily_market(region: str, uid=Depends(current)):
    if region not in markets.CATALOG:
        raise HTTPException(404, "Unknown market")
    return markets.snapshot(region)


@app.post("/api/daily/{region}/{symbol}")
def update_daily(region: str, symbol: str, uid=Depends(current)):
    if symbol not in markets.CATALOG.get(region, {}):
        raise HTTPException(404, "Unknown listing")
    markets.history(symbol, refresh=True)
    return markets.snapshot(region)


@app.get("/api/chart/{symbol}")
def chart(
    symbol: str,
    interval: str = "5m",
    period: int = Query(20, ge=2, le=80),
    historical: bool = False,
    uid=Depends(current),
):
    if not historical:
        check(symbol)
    if interval not in FRAMES:
        raise HTTPException(422, "Unknown timeframe")
    bars = (
        markets.history(symbol)
        if historical
        else candles(symbol, interval, market.frame)
    )
    return dict(
        bars=bars,
        series=studies(bars, period),
        source="Alpha Vantage · daily" if historical else "Synthetic",
    )


@app.get("/api/depth/{symbol}")
def book(symbol: str, uid=Depends(current)):
    check(symbol)
    f = market.frame
    return depth(symbol, f["quotes"][symbol]["price"], f["seq"])


@app.get("/api/screen")
def screen(uid=Depends(current)):
    frame = market.frame
    return {s: observe(s, frame) for s in SYMBOLS}


@app.get("/api/account")
def account(uid=Depends(current)):
    with transaction(True) as db:
        h, _ = mark(db, uid, market.frame)
        h["orders"] = rows(
            db,
            "SELECT * FROM orders WHERE account=? ORDER BY rowid DESC LIMIT 100",
            uid,
        )
        h["fills"] = rows(
            db, "SELECT * FROM fills WHERE account=? ORDER BY id DESC LIMIT 100", uid
        )
        h["events"] = rows(
            db,
            "SELECT seq,ts,kind,body,digest FROM events WHERE account=? ORDER BY seq DESC LIMIT 100",
            uid,
        )
        h["alerts"] = rows(
            db, "SELECT * FROM alerts WHERE account=? ORDER BY id DESC", uid
        )
        h["marks"] = rows(
            db,
            "SELECT ts,equity FROM marks WHERE account=? ORDER BY ts DESC LIMIT 500",
            uid,
        )[::-1]
        h["runs"] = [
            dict(id=i, ts=t, config=json.loads(c), metrics=json.loads(m))
            for i, t, c, m in db.execute(
                "SELECT id,ts,config,result FROM studies WHERE account=? ORDER BY id DESC LIMIT 20",
                (uid,),
            )
        ]
        return h


@app.post("/api/orders")
def order(t: Ticket, uid=Depends(trader)):
    start = time.perf_counter()
    try:
        result = submit(uid, t, market.frame)
    except RuntimeError:
        raise HTTPException(503, "Execution unavailable. No changes saved.")
    monitor.record("order", start)
    if result["status"] == "Rejected":
        monitor.record("violation", start)
    return result


@app.delete("/api/orders/{ref}")
def remove(ref: str, uid=Depends(trader)):
    with transaction(True) as db:
        cancel(db, uid, ref)
    return True


@app.put("/api/limits")
def limits(body: Limits, uid=Depends(trader)):
    with transaction(True) as db:
        db.execute(
            "UPDATE accounts SET limits=? WHERE id=?", (body.model_dump_json(), uid)
        )
        emit(db, uid, "LimitsChanged", body.model_dump())
    return True


@app.post("/api/halt/{value}")
def halt(value: bool, uid=Depends(trader)):
    with transaction(True) as db:
        db.execute("UPDATE accounts SET halted=? WHERE id=?", (int(value), uid))
        if value:
            cancel(db, uid)
        emit(db, uid, "HaltChanged", dict(halted=value))
    return True


@app.post("/api/alerts")
def alert(body: Alert, uid=Depends(current)):
    with transaction(True) as db:
        if (
            db.execute(
                "SELECT count(*) FROM alerts WHERE account=?", (uid,)
            ).fetchone()[0]
            >= 100
        ):
            raise HTTPException(409, "Delete an alert first")
        db.execute(
            "INSERT INTO alerts(account,symbol,metric,direction,threshold) VALUES(?,?,?,?,?)",
            (uid, body.symbol, body.metric, body.direction, body.threshold),
        )
    return True


@app.delete("/api/alerts/{key}")
def delete_alert(key: int, uid=Depends(current)):
    with transaction(True) as db:
        db.execute("DELETE FROM alerts WHERE account=? AND id=?", (uid, key))
    return True


@app.get("/api/audit")
def audit(uid=Depends(current)):
    with transaction() as db:
        return {"valid": verify(db, uid)}


@app.get("/api/analytics")
def analysis(uid=Depends(current)):
    return analyze(account(uid), market.frame)


@app.post("/api/backtest")
def test_strategy(c: Study, uid=Depends(current)):
    frame = market.frame

    def history(s):
        return (
            candles(s, "1D", frame) if c.source == "Synthetic" else markets.history(s)
        )

    bars = history(c.symbol)
    bench = bars if c.symbol in markets.INDIA or c.symbol == "SPY" else history("SPY")
    if len(bars) < 100 or [x["time"] for x in bars] != [x["time"] for x in bench]:
        raise HTTPException(
            422, "Need 100 matching sessions. Refresh the selected listing and SPY."
        )
    result = run(bars, bench, c)
    result["folds"] = walk(bars, bench, c)
    with transaction(True) as db:
        saved = db.execute(
            "INSERT INTO studies(account,ts,config,result) VALUES(?,?,?,?)",
            (
                uid,
                int(time.time()),
                c.model_dump_json(),
                json.dumps(result["metrics"], allow_nan=False),
            ),
        )
        db.execute(
            "INSERT INTO replay_inputs VALUES(?,?)",
            (saved.lastrowid, zlib.compress(json.dumps([bars, bench]).encode())),
        )
        emit(db, uid, "StudyCompleted", c.model_dump() | {"id": saved.lastrowid})
    return result


@app.get("/api/replay/{study}")
def reproduce(study: int, uid=Depends(current)):
    with transaction() as db:
        saved = db.execute(
            "SELECT config,bars FROM studies JOIN replay_inputs ON study=id WHERE account=? AND id=?",
            (uid, study),
        ).fetchone()
    if not saved:
        raise HTTPException(404, "No saved inputs for this run")
    config = Study.model_validate_json(saved["config"])
    bars, bench = json.loads(zlib.decompress(saved["bars"]))
    result = run(bars, bench, config)
    result["folds"] = walk(bars, bench, config)
    return result


class Question(Instrument):
    text: str = Field(min_length=1, max_length=400)


@app.post("/api/research")
def research(q: Question, uid=Depends(current)):
    return answer(uid, q.symbol, q.text, market.frame)


@app.get("/api/provider/{symbol}/{kind}")
def data(symbol: str, kind: str, uid=Depends(current)):
    if symbol not in markets.INDIA:
        check(symbol)
    if kind not in [
        "NEWS_SENTIMENT",
        "OVERVIEW",
        "GLOBAL_QUOTE",
        "EARNINGS",
        "DIVIDENDS",
        "SPLITS",
        "INCOME_STATEMENT",
    ]:
        raise HTTPException(404, "Unknown data type")
    return provider.fetch(symbol, kind)


@app.get("/api/system")
def system(uid=Depends(current)):
    return monitor.stats()


@app.get("/metrics", response_class=PlainTextResponse)
def metrics():
    s = monitor.stats()
    lines = [f"tradevector_{k} {v}" for k, v in s.items() if type(v) in (int, float)]
    for k, row in s["timings"].items():
        lines.extend(
            f"tradevector_{k}_{m} {v}" for m, v in row.items() if v is not None
        )
    return "\n".join(lines) + "\n"


if is_cloud():
    app.add_middleware(
        PrivateAccess, host=public_host(), verifier=os.getenv("TV_ACCESS_HASH", "")
    )


static = Path(__file__).resolve().parents[1] / "web" / "out"
if static.is_dir():
    app.mount("/", StaticFiles(directory=static, html=True), name="terminal")
