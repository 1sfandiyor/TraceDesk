import unittest
import numpy as np
from tracedesk.train import choose, counts
from tracedesk.simulate import sessions


class Training(unittest.TestCase):
    def test_tied_f1(self):
        v={str(i):{"f1":float(i in (21,22))} for i in range(1,100)}
        self.assertEqual(choose(v),22)

    def test_metrics(self):
        m=counts(np.array([0,0,0,1,1]),[1,0,0,0,1])
        self.assertEqual((m["tp"],m["fp"],m["fn"],m["tn"]),(1,1,1,2))
        self.assertEqual(m["f1"],.5)

    def test_split_no_overlap(self):
        dates=[[],[],[]]
        for day,s,y in sessions():
            dates[int(day>=36)+int(day>=48)].append(s["at"])
        self.assertLess(max(dates[0]),min(dates[1]))
        self.assertLess(max(dates[1]),min(dates[2]))
