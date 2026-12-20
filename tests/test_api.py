import os
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from fastapi.testclient import TestClient

from tracedesk import ROOT
from tracedesk.api import app

CASE="/api/cases/TD-24236"
DECISION={"status":"escalated","version":0,"note":"New device after three failed logins."}


class Rest(TestCase):
    def setUp(self):
        folder=TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        db=patch.dict(os.environ,{"TRACEDESK_DB":str(Path(folder.name)/"tests.sqlite3")})
        db.start()
        self.addCleanup(db.stop)
        self.c=TestClient(app)
        self.addCleanup(self.c.close)

    def test_health(self):
        self.assertTrue(self.c.get("/api/health").json()["ok"])
        self.assertIn("SERVER=true",self.c.get("/").text)

    def test_scoring(self):
        r=json.loads((ROOT/"examples/sessions.jsonl").read_text().splitlines()[0])
        self.assertTrue(self.c.post("/api/score",json=r).json()["review"])

    def test_unknown_case(self):
        self.assertEqual(self.c.post("/api/cases/TD-00000",json=DECISION).status_code,404)

    def test_non_json(self):
        self.assertEqual(self.c.post(CASE,content="bad").status_code,415)

    def test_oversized(self):
        self.assertEqual(self.c.post(CASE,json={"data":"a"*17000}).status_code,413)

    def test_cross_origin(self):
        self.assertEqual(self.c.post(CASE,json=DECISION,headers={"Origin":"https://example.org"}).status_code,403)

    def test_invalid_field_not_echoed(self):
        r=self.c.post(CASE,json=DECISION|{"other":"private"})
        self.assertEqual(r.status_code,422)
        self.assertNotIn("private",r.text)

    def test_missing_rationale(self):
        self.assertEqual(self.c.post(CASE,json=DECISION|{"note":"    "}).status_code,422)

    def test_stale_writer(self):
        self.assertEqual(self.c.post(CASE,json=DECISION).status_code,201)
        self.assertEqual(self.c.post(CASE,json=DECISION).status_code,409)
        self.assertEqual(len(self.c.get("/api/history").json()),1)

    def test_review_history(self):
        self.c.post(CASE,json=DECISION)
        row=DECISION|{"status":"closed","version":1,"note":"Analyst's review completed."}
        self.assertEqual(self.c.post(CASE,json=row).status_code,201)
        self.assertEqual([r["status"] for r in self.c.get("/api/history").json()],["escalated","closed"])

    def test_audit_latest_only(self):
        from contextlib import closing
        from tracedesk.api import connect
        from tracedesk.audit import summary
        self.c.post(CASE,json=DECISION)
        self.c.post(CASE,json=DECISION|{"status":"closed","version":1})
        with closing(connect()) as db:
            self.assertEqual([tuple(row)[:2] for row in summary(db)],[("closed",1)])
