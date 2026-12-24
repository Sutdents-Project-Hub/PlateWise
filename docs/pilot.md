# Pilot plan

Nothing in this file has been carried out. It describes how a school could run the first real test and how an optional USB scale would be checked. Results so far come from simulated lunches and public datasets.

## One school, two weeks

The goal is a baseline, not a verdict. Two weeks of weighed lunches show whether staff can keep up the routine and where waste comes from. A trial needs at least 14 weighed lunches before it starts and 10 during it, so judging a change takes about five weeks.

| Who | Role |
| --- | --- |
| Kitchen lead | Agrees on dishes, portions and what can change. Has the final say on preparation and surplus. |
| Two student weighers per lunch | Tare the bins, weigh unserved food and plate waste, enter diners and events. |
| Teacher | Approves the plan, keeps consent forms and checks the data each week. |

**Before day one**

- Get written approval from the school and the kitchen. No photos of people. Diners are counted, never named.
- Pick one device and switch it to **Local data** (Data settings). Use the same browser profile every day. Export a JSON backup after every lunch.
- Agree on bins. Keep unserved food and plate waste apart every time. Weigh each empty bin once and write its weight on it.
- Choose one way to log and keep it. With one bin per dish on both sides, log each dish. With one mixed plate bin, log the lunch as a single entry named **Whole lunch** with the totals for all dishes. That still shows the two causes, but gives no advice per dish. Never split a mixed bin by guessing.
- If the school has past records with the two kinds apart, import them under Data settings. The forecast can then start on day one instead of after three weighed lunches.
- Run one practice lunch. Its numbers are not kept.

**Each lunch**

1. Before service, open **Forecast**, choose the date, open **View forecast and save** for each dish and press **Save first estimate**. New Local data has nothing to forecast from, so skip this until a dish has three weighed lunches that did not run short.
2. Log the lunch: date, diners, events and any shortage. Tick the box that says waste will be weighed later.
3. After service, weigh unserved food and plate waste the way you chose. Weigh on any kitchen scale, or use the weight the caterer already takes, and type it into the leftover log.
4. Under **Leftover totals**, apply and confirm each weight. Press **Confirm zero** where nothing was left. Then press **Finish this lunch** and export the backup.
5. Write anything unusual in a shared notebook, such as a menu swap or a fire drill. Use the lunch's intervention field only for a change being tested.

**Each Friday**

- If the overview shows a weekly finding, read it with the kitchen lead. Early weeks may have too little data for one. Decide whether one change is worth testing later.
- Compare any saved forecasts with what was actually taken.
- Check the export opens, then store it where the teacher keeps school records.

**What counts as done**

| Measure | Target |
| --- | --- |
| Lunches fully weighed | 8 of 10 or more |
| Minutes of weighing per lunch | Recorded each day, aim for under 15 |
| Lunches with unserved food and plate waste kept apart | All weighed lunches |
| Forecast error per dish | Reported with its sign, no target |
| Problems staff raised | Listed, with what was changed |

Report every lunch, including days with no waste and days when the forecast did worse than the kitchen. A two-week baseline cannot show that PlateWise reduced waste. That needs a registered trial afterwards.

**Stop the pilot** if weighing delays service, if food safety is in doubt, or if staff ask to stop.

## Optional later: USB scale

PlateWise needs no hardware. The leftover log can also read scales that send weight as text over a serial connection. This was tested only with a simulated port in Chromium.

**What a scale needs**

- A USB or USB-serial connection that streams readings continuously, such as `ST,GS,+  0.512kg` or `512 g`.
- A desktop browser with Web Serial (Chrome or Edge on Windows, macOS or ChromeOS). Phones, Safari and Firefox cannot connect, so use manual entry there.
- A known baud rate (often 9600) and smallest division (1, 2, 5, 10, 20 or 50 g).

**Acceptance test for a new scale**

1. Open **Connect a scale** in the leftover log and confirm readings appear and settle.
2. Tare an empty bin. Add three known weights one at a time, for example 100 g, 250 g and 500 g. Each should be logged once, within one division.
3. Press the bin briefly by hand and let go within a second. Nothing should be logged.
4. Lift the bin off for a few seconds, then put it back. Recording should stop with a warning. A quicker swap may go unnoticed.
5. Unplug the cable while recording. A warning should appear and block applying the totals.
6. Press **Finish weighing**, then take the bin off. No warning should appear.

Record the model, connection settings, which steps passed and any line the app could not read. If a scale fails step 1 or 2, use manual entry with that scale.

## Photos

Photo assist accepts a camera shot or an uploaded file. Both go through the same estimate on the device, and nothing is uploaded. Test photos with their measured answers are in [samples/photos](../samples/photos/README.md). Those come from Indonesian and international datasets. Before trusting estimates for Taiwanese trays, photograph 30 or more school trays before and after lunch, weigh them, and compare the estimates with the weights.
