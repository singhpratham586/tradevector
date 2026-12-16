"""Prepare a single persistent state directory, then run one unprivileged worker."""

import os
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def start():
    os.chdir(ROOT)
    if os.getenv("RAILWAY_PROJECT_ID") or os.getenv("TV_PRIVATE") == "1":
        os.environ["TV_PRIVATE"] = "1"
        if not re.fullmatch("[a-f0-9]{64}", os.getenv("TV_ACCESS_HASH", "")):
            raise SystemExit("Set TV_ACCESS_HASH before starting the private service.")
    state = ROOT / "state"
    state.mkdir(exist_ok=True)
    if os.getuid() == 0:
        import pwd

        account = pwd.getpwnam("terminal")
        os.chown(state, account.pw_uid, account.pw_gid)
        os.setgroups([])
        os.setgid(account.pw_gid)
        os.setuid(account.pw_uid)
    os.umask(0o077)
    # Seed public daily prices on the first boot only. Never copy account data.
    saved = state / "markets"
    saved.mkdir(exist_ok=True)
    for source in (ROOT / "infrastructure" / "initial-prices").glob("*.json"):
        target = saved / source.name
        if not target.exists():
            temp = target.with_suffix(".tmp")
            shutil.copyfile(source, temp)
            temp.replace(target)
    os.execv(
        sys.executable,
        [
            sys.executable,
            "-m",
            "uvicorn",
            "apps.api.main:app",
            "--host",
            "0.0.0.0",
            "--port",
            str(int(os.getenv("PORT", "8090"))),
            "--no-access-log",
            "--workers",
            "1",
        ],
    )


if __name__ == "__main__":
    start()
