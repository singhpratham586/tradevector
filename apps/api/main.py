import asyncio,logging,time,os,json
from collections import defaultdict,deque
from contextlib import asynccontextmanager
from urllib.parse import urlsplit
from pathlib import Path
from fastapi import FastAPI,Depends,Request,Response,WebSocket,WebSocketDisconnect,HTTPException,Query
from fastapi.responses import JSONResponse,PlainTextResponse
from fastapi.staticfiles import StaticFiles
from fastapi.exceptions import RequestValidationError
from starlette.middleware.trustedhost import TrustedHostMiddleware
from services.market import market,depth
from services.instruments import SYMBOLS
from services.history import candles,FRAMES
from services.store import transaction,initialize,rows
from services.identity import current,trader,session,identify
from services.execution import submit,cancel,process
from services.notifications import check_alerts,observe
from services.provider import provider,DataUnavailable
from services.research import answer
from services import monitor
from packages.events import emit,verify
from packages.contracts import Login,Ticket,Limits,Alert,Instrument,Field
from engines.strategies import Study,registry
from engines.indicators import studies
from engines.replay import run,walk
from engines.risk import mark
from engines.analytics import analyze

def pump():
    start=time.perf_counter()
    frame=market.tick()
    process(frame)
    check_alerts(frame)
    monitor.record("feed",start)

async def loop():
    while True:
        try: await asyncio.to_thread(pump)
        except Exception:
            logging.exception("Feed processing failed")
            monitor.faults+=1
        await asyncio.sleep(2)

@asynccontextmanager
async def lifespan(app):
    initialize()
    task=asyncio.create_task(loop())
    yield
    task.cancel()
    await asyncio.gather(task,return_exceptions=True)

app=FastAPI(title="TradeVector",lifespan=lifespan)
app.add_middleware(TrustedHostMiddleware,allowed_hosts=["localhost","127.0.0.1","testserver",os.getenv("TERMINAL_HOST","localhost")])
buckets=defaultdict(deque)

def allowed(r):
    origin=r.headers.get("origin")
    return not origin or urlsplit(origin).netloc==r.headers.get("host")

@app.middleware("http")
async def protect(request:Request,call_next):
    if request.url.path.startswith("/api/"):
        now=time.perf_counter()
        login=request.url.path=="/api/login"
        bucket=buckets[request.client.host,login]
        while bucket and now-bucket[0]>60: bucket.popleft()
        if len(bucket)>=(10 if login else 360): return JSONResponse({"detail":"Slow down"},429)
        bucket.append(now)
        if request.method!="GET" and (not allowed(request) or request.headers.get("x-terminal")!="1"):
            return JSONResponse({"detail":"Origin rejected"},403)
        if int(request.headers.get("content-length","0"))>32000: return JSONResponse({"detail":"Request too large"},413)
        response=await call_next(request)
        monitor.record("request",now)
        response.headers["Cache-Control"]="no-store"
        response.headers["X-Content-Type-Options"]="nosniff"
        return response
    return await call_next(request)

@app.exception_handler(RequestValidationError)
async def validation(request,exc):
    return JSONResponse({"detail":"Check "+", ".join(str(e["loc"][-1]) for e in exc.errors() if e["loc"])+" and input limits."},422)

@app.exception_handler(DataUnavailable)
async def unavailable(request,exc): return JSONResponse({"detail":str(exc)},503)

@app.get("/api/ready")
def ready():
    with transaction() as db: db.execute("SELECT 1").fetchone()
    if time.time()-market.frame["time"]>6: raise HTTPException(503,"Feed stalled")
    return {"source":"Synthetic","ready":True}

@app.post("/api/start")
def start(request:Request,response:Response):
    token=request.cookies.get("session","")
    user=identify(token)
    if not user: session(response)
    return dict(frame=market.frame,native=bool(monitor.library),strategies=list(registry),
       provider=bool(os.getenv("MARKET_KEY")),model=bool(os.getenv("RESEARCH_MODEL") and os.getenv("RESEARCH_URL")))

@app.post("/api/login")
def login(body:Login,request:Request,response:Response):
    session(response,request.cookies.get("session",""),**body.model_dump())
    return True

@app.post("/api/logout")
def logout(request:Request,response:Response):
    session(response,request.cookies.get("session",""))
    return True

@app.websocket("/stream")
async def stream(ws:WebSocket):
    if not allowed(ws) or not identify(ws.cookies.get("session","")):
        await ws.close(code=1008)
        return
    await ws.accept()
    monitor.connections+=1
    try:
        while True:
            await asyncio.wait_for(ws.send_json(market.frame),4)
            await asyncio.sleep(2)
    except (TimeoutError,WebSocketDisconnect,RuntimeError,OSError): pass
    finally: monitor.connections-=1

def check(symbol):
    if symbol not in SYMBOLS: raise HTTPException(404,"Unknown instrument")

@app.get("/api/chart/{symbol}")
def chart(symbol:str,interval:str="5m",period:int=Query(20,ge=2,le=80),historical:bool=False,uid=Depends(current)):
    check(symbol)
    if interval not in FRAMES: raise HTTPException(422,"Unknown timeframe")
    bars=provider.fetch(symbol,"TIME_SERIES_DAILY") if historical else candles(symbol,interval,market.frame)
    return dict(bars=bars,series=studies(bars,period),source="Alpha Vantage · daily" if historical else "Synthetic")

@app.get("/api/depth/{symbol}")
def book(symbol:str,uid=Depends(current)):
    check(symbol)
    f=market.frame
    return depth(symbol,f["quotes"][symbol]["price"],f["seq"])

@app.get("/api/screen")
def screen(uid=Depends(current)):
    frame=market.frame
    return {s:observe(s,frame) for s in SYMBOLS}
