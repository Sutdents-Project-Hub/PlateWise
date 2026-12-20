import unittest
import json
from datetime import date, timedelta
from subprocess import check_output
from pathlib import Path

from supply_attendance import series

import numpy as np

from supply import COSTS, app_buffer, daily, matched


class SupplyTest(unittest.TestCase):
    def test_interpolation(self):
        curve = [(30, 1), (12, 3), (20, 2), (22, 2)]
        self.assertEqual(matched((18, 2), curve), -2)
        self.assertEqual(matched((22, 1.5), curve), -3)
        self.assertIsNone(matched((18, 0), curve))
        self.assertIsNone(matched((18, 4), curve))

    def test_withheld_day_gets_no_plan_and_no_error(self):
        days = [f"2025-01-0{i}" for i in range(1, 10)]
        rows = [(d, False, 100) for d in days] + [("2025-08-01", False, 300), ("2025-08-02", False, 100)]
        plans = list(app_buffer(rows, [100]*11))
        self.assertTrue(np.isfinite(plans[8]).all())
        self.assertTrue(np.isnan(plans[9]).all())
        # The 200 extra guests on the withheld day never reach the buffer.
        self.assertEqual(set(plans[10]), {100})

    def test_prior_service_only_and_site_isolation(self):
        sites = [1, 2, 1, 2, 1, 1]
        actual = [120, 80, 100, 90, 100, 105]
        def plan(values):
            return daily(sites, [2000]*6, values, [True]*6)
        plans = plan(actual)
        # 100 base, first service gives no history. After 120 and 100,
        # ratio 1 ties (smaller wins), while ratio 4 favors 120.
        self.assertEqual(plans[:, list(COSTS).index(4)].tolist(),
                         [100, 100, 120, 100, 120, 120])
        self.assertEqual(plans[4, 0], 100)
        np.testing.assert_array_equal(plans[:5], plan(actual[:4]+[200, 200])[:5])


    def test_shared_attendance_sequence(self):
        # Cross language, including short history, ties and score eviction.
        rows = [((date(2024, 1, 1)+timedelta(days=i+i//5*2)).isoformat(),
                 i % 4 == 1, 80 + (37*i % 19) + 25*(i%4 == 1) if i < 90 else 140+i//4)
                for i in range(175)]
        expected = list(series(rows, 60))[1:]
        script = """
import {attendance} from './src/supply/attendance.ts'
import {readFileSync} from 'node:fs'
const rows=JSON.parse(readFileSync(0,'utf8')).map(([date,event,people])=>({date,event,people}))
console.log(JSON.stringify(rows.slice(1).map(target=>{
  const {people,method}=attendance(rows,target)
  return [people,method]
})))
"""
        actual = check_output(["node", "--input-type=module", "-e", script],
                              cwd=Path(__file__).resolve().parents[1],
                              input=json.dumps(rows), text=True)
        self.assertEqual(json.loads(actual), [list(x) for x in expected])


if __name__ == "__main__":
    unittest.main()
