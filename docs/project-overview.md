# Campus pilot and acceptance checks

## Pilot design

1. Agree on the menu, measurement permission and feasible portion changes with staff. Mark unobservable quantities as missing outside the log. Skip meals when the two waste streams cannot be separated.
2. Record date, actual diners, events and shortages. Tare containers and weigh each prepared dish, unserved food and plate leftovers in cooked grams. Never allocate mixed waste to dishes by guesswork.
3. Leave the intervention blank during baseline. Try one change at a time, such as offering two first portions with refills. Keep its name consistent. Track feedback, refills and shortages alongside waste. Staff remain in control.
4. Save forecasts before service. Use matching dish names afterward. Report matched and unmatched counts, per-diner waste and shortages. Keep zero-waste days and unfavorable results. Attendance, menu and event differences can affect comparisons.
5. Document the source and weight basis for prices and carbon factors. Estimated waste burden cannot establish savings without comparable procurement records.

## Verification

Run the [web checks](../web/README.md). In a fresh local workspace enter 50 diners, 5,000 g prepared, 500 g unserved and 1,000 g plate waste. Expect 1.5 kg total waste, 30% and 30 g per diner. Changing plate waste to 4,900 g must block saving. Save a demo forecast, log the same dish on its target day and inspect the error. Check that demo and live records remain separate after reload.

Earlier Chromium checks exercised lunch entry, feedback, menu samples, reminders and clearing them, CSV export, JSON restoration, offline writes and a simulated next-day comparison. The public-data version adds tests of forecast replay, weighted error summaries, photo features, exported trees and menu suggestions. Chromium checks covered English defaults, remembered Chinese, offline Lab reload, input validation, dish search, a real image pair and Lab layout at widths from 320 to 1,360 pixels. See [model validation](../web/research/README.md) for the separate held-out experiments.

No physical phone, Safari, concurrent multi-user workflow, scale integration or local school impact has been verified. The paired-image experiment does not measure the accuracy of the lunch log's color matching.
