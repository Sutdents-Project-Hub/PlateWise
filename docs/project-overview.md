# Campus pilot and acceptance checks

A step-by-step two-week plan, the USB scale acceptance test and the photo check are in [pilot.md](pilot.md).

## Pilot design

1. Agree on the menu, measurement permission and feasible portion changes with staff. Mark unobservable quantities as missing outside the log. Skip meals when the two waste streams cannot be separated.
2. Type weights into the leftover log. Record date, actual diners, events and shortages. Tare containers and weigh each prepared dish, unserved food and plate leftovers in cooked grams. Never allocate mixed waste to dishes by guesswork.
3. Log at least 14 lunches without an intervention. Register one change at a time from the weekly finding, with a target and start date, before serving it. Pick that trial in the lunch form on each trial day. The comparison opens after 10 tagged and weighed lunches. At least eight of them need a matching menu and event group with two lunches on both sides. Staff remain in control.
4. Save forecasts before service. Use matching dish names afterward. Report matched and unmatched counts, per-diner waste and shortages. Keep zero-waste days and unfavorable results. Attendance, menu and event differences can affect comparisons.
5. List surplus only after staff check temperature, time and allergens. Follow school and local food rules. The app records a handover and does not certify food.
6. Document the source and weight basis for prices and carbon factors. Estimated waste burden cannot establish savings without comparable procurement records.

## Verification

Run the [web checks](../web/README.md). In a fresh local workspace enter 50 diners, 5,000 g prepared, 500 g unserved and 1,000 g plate waste. Expect 1.5 kg total waste, 30% and 30 g per diner. Changing plate waste to 4,900 g must block saving. Save a demo forecast, log the same dish on its target day and inspect the error. Check that demo and live records remain separate after reload.

### Checked in Chromium on simulated data

- Registering a trial, choosing it in the lunch form and reading it back in both languages.
- A pending lunch, from simulated scale capture and undo through applied totals to completion. Renaming a dish keeps its readings.
- Reserving surplus, exporting a backup and restoring it. A reservation that no longer fits the partner's capacity returns to open with a notice. A damaged backup is rejected.
- Asking a partner by link, answering in a separate browser with no records, pasting the reply back and confirming it. A second use of the same reply is refused. The same flow and the import also passed in WebKit.
- Automated accessibility rules (axe, WCAG 2.2 AA) on every page and the new dialogs in both languages, with no violations. This does not replace a screen reader test.
- Importing 30 lunches from a Big5 file with Minguo dates and kilograms into an empty local workspace, then reading the weekly finding and forecast it produced.
- Opening every page offline after the first visit.
- The live site as a new visitor: the four demo steps, a partner reply between two separate browsers, offline reload and the weather lookup.
- Moving between pages with the back button, closing a sheet with it, opening a page from its link and switching between demo and live data.
- Updating. With an older build open, a new build shows a notice, and Update loads it on the same page. It then opens offline.
- Partial collection and a same-day correction keep the total weight. Deleting household waste returns it to the purchase it came from.
- A simulated serial port at 10 readings and 1 reading per second: taring, finishing, silence, lifting the container, switching dish, leaving the page and a second tab open on the same lunch.
- Layout without sideways scrolling at 320, 360, 390 and 1,280 pixels, in both languages with every section open.

The main pages, simulated weighing, sheets, mode switching and layout also passed in WebKit, the engine behind Safari, on a computer.

Automated tests cover calculations, matching, storage rules, scale parsing and detection. See [model validation](../web/research/README.md) for held-out experiments.

### Not verified

Physical scales, a real camera in a cafeteria, WebGPU hardware, Safari itself, Firefox, physical phones, screen readers, printing, several people editing at once, installing on a phone and updating an installed copy, sharing through a real chat app, pasting from desktop Excel, real surplus handovers and any school impact.
