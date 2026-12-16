"""Start one local terminal and open the browser once ready."""
import os
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

import uvicorn
from dotenv import load_dotenv

root = Path(__file__).resolve().parents[1]
os.chdir(root)
sys.path.insert(0, str(root))
load_dotenv(root / ".env")
url = "http://127.0.0.1:8090/"


def ready():
    try:
        with urllib.request.urlopen(url + "api/ready", timeout=1) as response:
            return response.status == 200 and b"Synthetic" in response.read()
    except OSError:
        return False


def open_when_ready():
    for _ in range(30):
        if ready():
            webbrowser.open(url)
            return
        time.sleep(0.3)


if __name__ == "__main__":
    if not (root / "apps/web/out/index.html").is_file():
        raise SystemExit("Build the web terminal first. See README.md.")
    if "--no-browser" not in sys.argv:
        if ready():
            webbrowser.open(url)
            sys.exit()
        threading.Thread(target=open_when_ready, daemon=True).start()
    print(f"TradeVector is available at {url} while this window is open.")
    uvicorn.run("apps.api.main:app", host="127.0.0.1", port=8090, access_log=False)
