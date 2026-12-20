"""Summarize reviewed sessions without printing notes."""
from pathlib import Path
from contextlib import closing
import os
import sqlite3


def summary(db):
    sql = Path(__file__).with_suffix(".sql").read_text()
    return list(db.execute(sql))


if __name__ == "__main__":
    path = Path(os.getenv("TRACEDESK_DB", "desk.sqlite3")).resolve()
    if not path.exists():
        raise SystemExit("Start the local API and save a review first.")
    with closing(sqlite3.connect(path.as_uri()+"?mode=ro", uri=True)) as conn:
        for row in summary(conn):
            print(*row)
