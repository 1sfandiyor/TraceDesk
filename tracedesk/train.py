"""Rebuild the model, evaluation, replay fixtures and demo from a fixed seed."""
import json
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, roc_auc_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from . import ROOT
from .engine import NAMES, features, rules, score
from .simulate import SEED, sessions


def counts(y, pred):
    tn, fp, fn, tp = map(int, np.bincount(2*y + np.asarray(pred, dtype=int), minlength=4))
    return dict(tp=tp, fp=fp, fn=fn, tn=tn, precision=tp/max(1,tp+fp), recall=tp/max(1,tp+fn),
                f1=2*tp/max(1,2*tp+fp+fn))


def evaluate(y, p):
    return {str(i): counts(y, p >= i / 100) for i in range(1,100)}


def choose(validation):
    # Maximise F1, breaking ties in favour of less review work.
    return max(range(1,100), key=lambda i: (validation[str(i)]["f1"], i))


def write(name, data):
    (ROOT / name).write_text(json.dumps(data, indent=2, allow_nan=False)+"\n", encoding="utf-8")


def train():
    blocks = [[], [], []]
    for day, s, y in sessions():
        blocks[int(day>=36) + int(day>=48)].append((s, y))
    def matrix(rows):
        return np.array([features(r) for r,_ in rows]), np.array([y for _,y in rows])
    x_train, y_train = matrix(blocks[0])
    x_val, y_val = matrix(blocks[1])
    pipe = make_pipeline(StandardScaler(), LogisticRegression(max_iter=500, tol=1e-8))
    pipe.fit(x_train, y_train)
    val = evaluate(y_val, pipe.predict_proba(x_val)[:,1])
    best = choose(val)
    scaler, clf = pipe.steps[0][1], pipe.steps[1][1]
    model = dict(version="td-lr-1", seed=SEED, features=NAMES, mean=scaler.mean_.tolist(),
                 weights=(clf.coef_[0]/scaler.scale_).tolist(), bias=float(clf.intercept_[0]),
                 threshold=best/100)
    x, y = matrix(blocks[2])
    p = pipe.predict_proba(x)[:,1]
    curve = evaluate(y, p)
    flags = [rules(row) for row in x]
    report = dict(train=len(x_train), validation=len(x_val), test=len(x), positive=int(sum(y)),
                  validation_result=val[str(best)], selected=best, result=curve[str(best)],
                  average_precision=float(average_precision_score(y,p)), roc_auc=float(roc_auc_score(y,p)),
                  baseline=counts(y,[bool(f) for f in flags]), curve=curve)
    cases = []
    for (s, label), prob in zip(blocks[2],p,strict=True):
        actual = score(s, model)
        if abs(actual["score"]-prob) > 1e-10:
            raise RuntimeError("Mismatch in exported model")
        if actual["review"]:
            cases.append(s | {"truth":label})
    cases.sort(key=lambda c: c["at"])
    write("artifacts/model.json", model)
    write("artifacts/metrics.json", report)
    write("artifacts/queue.json", cases)
    sample = [{k:v for k,v in c.items() if k!="truth"} for c in cases[:3]]
    sample.append(next(s for s,_ in blocks[2] if not score(s,model)["review"]))
    (ROOT/"examples/sessions.jsonl").write_text("".join(json.dumps(s)+"\n" for s in sample))
    print({k:v for k,v in report.items() if k!="curve"})


if __name__ == "__main__":
    train()
