import unittest

import numpy as np

from supply import COSTS, daily, matched


class SupplyTest(unittest.TestCase):
    def test_interpolation(self):
        curve = [(30, 1), (12, 3), (20, 2), (22, 2)]
        self.assertEqual(matched((18, 2), curve), -2)
        self.assertEqual(matched((22, 1.5), curve), -3)
        self.assertIsNone(matched((18, 0), curve))
        self.assertIsNone(matched((18, 4), curve))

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


if __name__ == "__main__":
    unittest.main()
