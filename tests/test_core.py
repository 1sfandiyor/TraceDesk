from copy import deepcopy
from datetime import timedelta
from io import StringIO
import json
import unittest

from tracedesk import ROOT
from tracedesk.engine import features, load_model, parse_time, rules, score
from tracedesk.replay import replay
from tracedesk.simulate import sessions, stamp
from tracedesk.build import render

MODEL = load_model()
LINES = (ROOT/"examples/sessions.jsonl").read_text().splitlines()
R = json.loads(LINES[0])
REPORT = json.loads((ROOT/"artifacts/metrics.json").read_text())


class Core(unittest.TestCase):
    def test_rule_evidence(self):
        self.assertEqual(rules(features(R)),["AUTH-01","ID-02"])
        self.assertEqual(rules([0,0,0,0,1.7,3,0]),["PAY-03"])

    def test_unknown_label_rejected(self):
        with self.assertRaises(ValueError):
            features(R | {"truth":1})

    def test_amount_type(self):
        for amount in (True, 0, -5, 1.5, "500",10**12):
            with self.subTest(amount=amount), self.assertRaises(ValueError):
                features(R | {"amount":amount})

    def test_stale_and_future(self):
        for n in (0,1,-901):
            ev = [{"at":stamp(parse_time(R["at"])+timedelta(seconds=n)),"kind":"login_known"}]
            with self.assertRaises(ValueError):
                features(R|{"events":ev})

    def test_window_boundary(self):
        ev=[{"kind":"login_known","at":stamp(parse_time(R["at"])-timedelta(minutes=15))}]
        self.assertEqual(features(R|{"events":ev})[0],0)

    def test_events_order(self):
        with self.assertRaises(ValueError):
            features(R|{"events":R["events"][::-1]})

    def test_reject_unsupported_event(self):
        r=deepcopy(R)
        r["events"][0]["kind"]="unknown"
        with self.assertRaises(ValueError):
            features(r)

    def test_login_required(self):
        with self.assertRaises(ValueError):
            features(R|{"events":R["events"][:1]})

    def test_replay(self):
        out=StringIO()
        replay(LINES,out)
        results=[json.loads(line) for line in out.getvalue().splitlines()]
        self.assertEqual([r["review"] for r in results],[True,True,True,False])

    def test_reject_repeat(self):
        with self.assertRaisesRegex(ValueError,"line 2"):
            replay(LINES[:1]*2,StringIO())

    def test_redact_bad_input(self):
        with self.assertRaisesRegex(ValueError,"Rejected record on line 1"):
            replay(["private"],StringIO())

    def test_no_id_signal(self):
        self.assertEqual(score(R,MODEL)["score"],score(R|{"id":"TD-01000"},MODEL)["score"])

    def test_cutoffs_monotone(self):
        workload=[v["tp"]+v["fp"] for v in REPORT["curve"].values()]
        self.assertEqual(workload,sorted(workload,reverse=True))

    def test_held_out_replay(self):
        counts=[0]*4
        baseline=[0]*4
        found=set()
        for day, row, y in sessions():
            if day<48:
                continue
            a=score(row,MODEL)
            counts[2*y+int(a["review"])]+=1
            baseline[2*y+int(bool(a["signals"]))]+=1
            if a["review"]:
                found.add(row["id"])
        for sample,name in [(counts,"result"),(baseline,"baseline")]:
            self.assertEqual(sample,[REPORT[name][k] for k in ("tn","fp","fn","tp")])
        self.assertEqual(found,{c["id"] for c in json.loads((ROOT/"artifacts/queue.json").read_text())})

    def test_html(self):
        page=render()
        self.assertNotIn("@@",page)
        self.assertNotIn("<script src",page)
        self.assertIn("SERVER=false",page)


if __name__=="__main__":
    unittest.main()
