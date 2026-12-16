import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path


def connect():
    path = Path(os.getenv("TRADEVECTOR_DB", "state/terminal.db"))
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=4, isolation_level=None)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    return db


def initialize():
    db = connect()
    try:
        db.executescript(Path(__file__).with_name("schema.sql").read_text())
    finally:
        db.close()


@contextmanager
def transaction(write=False):
    db = connect()
    try:
        db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        yield db
        db.commit()
    except BaseException:
        db.rollback()
        raise
    finally:
        db.close()


def rows(db, sql, *params):
    return [dict(r) for r in db.execute(sql, params)]
