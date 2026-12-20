# TraceDesk

**Which payment alerts deserve a second look?** TraceDesk pairs an explainable ML classifier with a small investigation desk for reviewing fictional payment requests. The analyst can reconstruct a session, challenge the alert, record a decision and export a handoff.

**[Open the demo](https://yulchiyev.uz/tracedesk/)** · [O‘zbekcha demo](https://yulchiyev.uz/tracedesk/?lang=uz) · [Model card](docs/MODEL.md) · [Investigation notes](docs/INVESTIGATION.md) · [Security boundaries](docs/SECURITY.md)

### Try it in one minute

1. In **Field guide**, open **TD-30000**. Check the login events and the payment relative to its typical value. Expand the score explanation.
2. Write a fictional note, save a decision and export the report. Compare **TD-24236**, a false alarm.
3. In **Model lab**, lower the cutoff from 44 to 20. The workload rises from 159 to 200 alerts to find five more simulated fraud cases.

### Results on the held-out synthetic period

| Method | Alerts | False alerts | Missed cases | Precision | Recall | F1 |
|---|---:|---:|---:|---:|---:|---:|
| Any of three rules | 330 | 195 | 46 | 40.9% | 74.6% | 52.8% |
| Logistic regression | 159 | 17 | 39 | 89.3% | 78.5% | 83.5% |

30,000 simulated sessions, split chronologically into 18,000 training, 6,000 validation and 6,000 test examples. The model threshold was selected on validation. The test set contains 181 simulated fraud cases. Results apply only to this simulation. No customer data, live SIEM or bank integrations are used.

### Run locally

Use Python 3.12 from the repository root. The pre-trained scorer and static build use only the Python standard library.

```bash
python3 -m tracedesk.replay < examples/sessions.jsonl
python3 -m tracedesk.build
xdg-open TraceDesk.html
```

Alternatively open the generated HTML in any modern browser. Decisions are local to that browser. The following version uses a separate SQLite database for decision history.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn tracedesk.api:app --host 127.0.0.1 --port 8000
```

Open [the local desk](http://127.0.0.1:8000). After saving a decision run `python -m tracedesk.audit` in another terminal from the same folder to summarize the latest dispositions using SQL. Keep the service on loopback. Only use fictional notes.

### Rebuild and test

```bash
python -m pip install -r requirements-ml.txt
python -m tracedesk.train
python -m tracedesk.build
python -m unittest discover -s tests -v
node tests/parity.cjs
```

The Node.js check uses no npm packages. It compares every queued browser score and rule hit with Python. The training step also checks all 6,000 held-out predictions against scikit-learn. Restart the API after rebuilding the artifacts.

### Design

- [Generator](tracedesk/simulate.py) creates timestamped sessions and a separate hidden label.
- [Feature extraction](tracedesk/engine.py) validates a 15-minute event window, evaluates three rules and returns additive log-odds contributions.
- [Training](tracedesk/train.py) fits a scikit-learn pipeline and exports JSON coefficients, a threshold curve and review fixtures.
- [Review desk](web/desk.js) is available offline in English and Uzbek. No keys or model service required.
- [FastAPI](tracedesk/api.py) provides local scoring and versioned SQLite decisions. A stale write returns HTTP 409.

| Endpoint | Purpose |
|---|---|
| GET /api/health | Model version and fixture count |
| POST /api/score | One JSON object from [sessions.jsonl](examples/sessions.jsonl) |
| GET /api/history | Decision history for this local workspace |
| POST /api/cases/TD-24236 | JSON containing status (open, escalated, closed), note and current version, initially 0 |

For a disposable local container, run `docker build -t tracedesk .` and `docker run --rm -p 127.0.0.1:8000:8000 tracedesk`. Removing the container discards its local notes.

Independent educational project by [Isfandiyor Yo‘lchiyev](https://yulchiyev.uz/), developed with AI assistance.
