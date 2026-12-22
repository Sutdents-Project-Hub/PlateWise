# Architecture

PlateWise runs as a Vite, React and TypeScript offline PWA under `web/`. It has no server, remote database, runtime prediction API or Compose service.

## Records and storage

- **core.ts** defines every stored record with Zod. One lunch per date, positive diner counts and integer grams. Unserved food plus plate waste cannot exceed preparation. A lunch marked pending stays out of every result until its waste is weighed. Missing factors suppress cost or carbon estimates.
- **main.tsx** separates demo and live records by localStorage key and refuses to write over changes from another tab. Backups restore only into an empty workspace of the same mode. Restored surplus reservations are checked again and reopened if no longer valid. Pages other than Overview and Lunch log load as separate chunks, fetched right after startup. A page that fails to load shows a reload button.
- **shell.tsx** keeps the current page in the address, so the phone's back button returns to the last page or closes an open sheet. It also offers installation and announces a waiting update, applied only when the user taps it. There is no native iOS or Android build.
- Storage is editable on the device and has no accounts. Use separate devices or browser profiles for cafeteria and household records.

## Features

| Area | Files | Rule |
| --- | --- | --- |
| Leftover log | `Station.tsx`, `station/` | Weights are typed in. A USB or simulated scale is an optional input, and the scale rules below apply only to it. Applying weights asks inside the app and is refused if the lunch changed meanwhile. Log an increase of at least 10 g after three or more steady samples over 1.2 seconds. Staff pick the scale's smallest division, which is never guessed. Warn when an increase stays unrecorded for 4.5 seconds. Stop when the weight drops and stays down, changes after a gap of over three seconds, or arrives as five unreadable lines in a row. Tare and Finish weighing both wait for a fresh reading that holds still. Finishing first means taking the container off raises nothing. The stop blocks applying weights to that lunch in every open tab until staff mark it reviewed. Taring again clears only warnings raised at that station since it was opened. A quick bin swap can go unnoticed, more so on scales that report slowly. Readings change a lunch only after staff apply them. |
| Weekly review | `Overview.tsx`, `review/findings.ts` | Compare two seven-lunch periods with permutation tests, adjusted for the comparisons in one review. Report nothing when no pattern passes. |
| School report | `report/` | Summarize the last four or eight weeks on one page. Leave out lunches still awaiting weighing. Compare with the prior period only after five weighed lunches there, and event with regular days only after three of each. Handed-over food is listed by date and never added to waste reductions. |
| Trials | `Trial.tsx`, `review/findings.ts` | Register the change, target and start date first. Compare 10 tagged lunches with untreated lunches among the prior 14, within the same menu and event group, using a weighted Welch interval. Fix the included lunches at completion. Later weight corrections still count. |
| Preparation | `forecast.ts`, `Plan.tsx`, `supply/` | Estimate attendance with the simple rule that had the lowest recent error on the school's own lunches. Multiply by the amount taken per diner, then add a buffer for the chosen cost of running short. The buffer uses combined past errors, only those from the same kind of day (event or regular) once there are 20, or assumes the count is right when staff type one. The card also shows what was cooked and left at up to five recent lunches of the same kind. See [SUPPLY.md](../web/research/SUPPLY.md). |
| Rescue | `Rescue.tsx`, `rescue-core.ts`, `rescue/` | Apply hard limits first (allergens, storage, time left, pickup window, daily capacity). Then optimize matched weight and suitability jointly. Search is exact up to 12 listings and approximate above that. Unrecognized allergen text, or a partner whose empty avoid list was never confirmed, needs manual confirmation at reservation and at handover. Lowering a collected weight returns the difference to the list for new safety checks. |
| Household | `Home.tsx`, `home-core.ts`, `home/`, `Dining.tsx` | Track remaining grams per purchase. Suggest amounts from up to four complete weeks, including weeks without a purchase. Dining reminders use the latest order per dish and branch within 28 days. |
| Photos | `vision/` | Estimate leftover share from two photos and suggest dish names on the device. Results fill an editable field and never save by themselves. See [VISION.md](../web/research/VISION.md). |
| Lab | `Research.tsx`, `research/`, `supply/SupplyEvidence.tsx` | Read-only [public study](../web/research/README.md), separate from local records. |

## Limits built into the design

- Trial results are observational. In simulations with one fixed menu and independent lunches, 2.6% of trials without a real change were judged lower. That rose to 4.8% and 11.5% when neighboring lunches had a correlation of 0.2 and 0.5. Other menu mixes ranged from 1.5% to 2.9% with independent lunches and from 7.4% to 11.7% at a correlation of 0.5.
- Event-day trials are weaker. Their controls are the same high days that prompted the trial, so waste often falls on its own. With no real change, simulations judged 12.1% to 19.3% of them lower. The app says so in the result heading.
- Control lunches are fixed at registration. Lunches without two matches on each side are listed and left out, and a trial with under 80% comparable lunches gets no verdict. The chance of detecting a 10% or 20% reduction is estimated from the registered controls and hidden when there are too few.
- Shortage flags apply to a whole lunch, so demand that was never served stays hidden.
- The scale detector can merge fast additions, split slow pours or mistake long hand pressure for food. It has been tested with simulated serial data only.
- Rescue storage limits are conservative application rules. They do not certify food as safe.
- Photo estimates are weakest for partly eaten portions, with a mean error of about 17 points. Scales remain the record of truth.
