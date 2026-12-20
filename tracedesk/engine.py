"""One feature definition for training, offline scoring and the REST service."""
from datetime import datetime, timedelta
from math import exp, log1p
import json
import re

from . import ROOT

NAMES = ("failed", "device", "reset", "payee", "relative", "velocity", "night")
FIELDS = {"id", "at", "amount", "usual", "velocity", "events"}
KINDS = {"auth_failed", "login_known", "login_new", "password_reset", "add_payee"}


def load_model():
    return json.loads((ROOT / "artifacts/model.json").read_text())


def parse_time(value):
    if type(value) is not str or not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", value):
        raise ValueError("Expected a second-resolution UTC time ending in Z")
    return datetime.fromisoformat(value[:-1] + "+00:00")


def features(session):
    """A payment request and only the preceding 15 minutes of the same session."""
    if type(session) is not dict or session.keys() != FIELDS:
        raise ValueError("Unexpected or missing session fields")
    if type(session["id"]) is not str or not re.fullmatch(r"TD-[0-9]{5}", session["id"]):
        raise ValueError("Expected a synthetic TD-00000 style id")
    for key, low, high in [("amount", 1, 10**10), ("usual", 1, 10**10), ("velocity", 0, 100)]:
        if type(session[key]) is not int or not low <= session[key] <= high:
            raise ValueError(f"Invalid {key}")
    at = parse_time(session["at"])
    events = session["events"]
    if type(events) is not list or not 1 <= len(events) <= 32:
        raise ValueError("Expected 1-32 session events")
    prev = at - timedelta(minutes=15)
    kinds = []
    for event in events:
        if type(event) is not dict or event.keys() != {"at", "kind"}:
            raise ValueError("Invalid event fields")
        t = parse_time(event["at"])
        if not prev <= t < at:
            raise ValueError("Out-of-order, future or stale event")
        prev = t
        kind = event["kind"]
        if type(kind) is not str or kind not in KINDS:
            raise ValueError("Unknown event")
        kinds.append(kind)
    if kinds.count("login_new") + kinds.count("login_known") != 1:
        raise ValueError("Expected one successful login")
    return [
        kinds.count("auth_failed"), int("login_new" in kinds),
        int("password_reset" in kinds), int("add_payee" in kinds),
        log1p(session["amount"] / session["usual"]), session["velocity"],
        int((at.hour + 5) % 24 < 6),
    ]


def rules(x):
    failed, new, reset, payee, relative, speed, _ = x
    flags = []
    if failed >= 3 and new:
        flags.append("AUTH-01")
    if reset and payee:
        flags.append("ID-02")
    if relative >= log1p(4) and speed >= 3:
        flags.append("PAY-03")
    return flags


def score(session, model):
    x = features(session)
    terms = [(v - m) * w for v, m, w in zip(x, model["mean"], model["weights"], strict=True)]
    z = model["bias"] + sum(terms)
    p = 1 / (1 + exp(-z))
    return {"id": session["id"], "score": p, "review": p >= model["threshold"],
            "signals": rules(x), "contributions": dict(zip(NAMES, terms, strict=True)),
            "version": model["version"]}
