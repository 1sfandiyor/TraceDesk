"""Single-user loopback API. Decisions can only reference the fixture queue."""
from contextlib import closing
from datetime import datetime, timezone
import json
import os
import sqlite3
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import ROOT
from .build import render
from .engine import load_model, score

MODEL = load_model()
ALERTS = {r["id"] for r in json.loads((ROOT/"artifacts/queue.json").read_text())}
PAGE = render(server=True)
app = FastAPI(title="TraceDesk", version="1.0", docs_url=None, redoc_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost","127.0.0.1","testserver"])


class Decision(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    status: Literal["open","escalated","closed"]
    note: str = Field(min_length=3, max_length=400)
    version: int = Field(ge=0, le=1000000)


def connect():
    db = sqlite3.connect(os.getenv("TRACEDESK_DB","desk.sqlite3"),timeout=4)
    db.row_factory = sqlite3.Row
    db.execute("""CREATE TABLE IF NOT EXISTS actions (
        id TEXT NOT NULL, version INTEGER NOT NULL, status TEXT NOT NULL,
        note TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (id,version))""")
    return db


@app.middleware("http")
async def local_only(request: Request, call_next):
    if request.method == "POST":
        origin = request.headers.get("origin")
        if origin and origin != str(request.base_url).rstrip("/"):
            return JSONResponse({"detail":"Cross-origin request rejected"},status_code=403)
        if request.headers.get("content-type","").split(";")[0] != "application/json":
            return JSONResponse({"detail":"Expected JSON"},status_code=415)
        length = request.headers.get("content-length","")
        if not length.isdigit() or len(length)>5 or int(length)>16384:
            return JSONResponse({"detail":"Provide a small JSON body"},status_code=413)
    response = await call_next(request)
    response.headers.update({"Cache-Control":"no-store", "X-Content-Type-Options":"nosniff",
                             "X-Frame-Options":"DENY", "Referrer-Policy":"no-referrer"})
    return response


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse({"detail":"Invalid request fields"},status_code=422)


@app.get("/", response_class=HTMLResponse)
def home():
    return PAGE


@app.get("/api/health")
def health():
    return {"ok":True, "model":MODEL["version"], "cases":len(ALERTS)}


@app.post("/api/score")
def classify(session: dict):
    try:
        return score(session, MODEL)
    except (ValueError,OverflowError):
        raise HTTPException(422, "Invalid synthetic session") from None


@app.get("/api/history")
def history():
    with closing(connect()) as db:
        return [dict(r) for r in db.execute("SELECT * FROM actions ORDER BY rowid")]


@app.post("/api/cases/{case_id}", status_code=201)
def record(case_id: str, action: Decision):
    if case_id not in ALERTS:
        raise HTTPException(404,"Unknown case")
    if len(action.note.strip())<3 or any(ord(c)<32 and c!="\n" for c in action.note):
        raise HTTPException(422,"Enter a short rationale")
    row = {"id":case_id, "at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
           "status":action.status, "version":action.version+1, "note":action.note.strip()}
    with closing(connect()) as db, db:
        db.execute("BEGIN IMMEDIATE")
        current = db.execute("SELECT COALESCE(MAX(version),0) FROM actions WHERE id=?",
                             (case_id,)).fetchone()[0]
        if current != action.version:
            raise HTTPException(409,"Case changed. Reload and review its history.")
        db.execute("INSERT INTO actions VALUES (:id,:version,:status,:note,:at)", row)
    return row
