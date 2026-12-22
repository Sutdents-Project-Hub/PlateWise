# Three-minute demo

**One line.** PlateWise tells a school kitchen what its lunch waste means: food that was never served needs a different fix from food left on plates.

**Track.** Healthcare & Environmental. The strength is measuring and deciding, so do not sell it as an AI project.

Record the app at phone size (390 × 844), in English and with a clean browser profile. Say up front that the campus lunches are simulated. Before each take, press **Demo data** at the top of the page, then **Reset demo data**. The spoken lines should total under 400 words.

| Seconds | Screen | What to show and say |
| --- | --- | --- |
| 0–20 | Photo of a lunch line, or the overview | From January 2027 Taiwan stops feeding food waste to pigs. Some cities already have schools record their lunch waste. A single number does not tell a kitchen what to change. |
| 20–35 | Overview | Two kinds of waste, side by side. Never served means check the headcount and the batch. Left on plates means check portions and the menu. |
| 35–70 | Step 1, Weigh | Tare, add 1.5 kg and 1.2 kg. Each steady weight is logged without typing. Press Finish weighing, Apply, then Confirm. Rice left on plates goes from 2.654 kg to 2.7 kg. That number is about portions, so do not say it changes the batch. Go back to the overview. |
| 70–85 | Overview, step 2 | On event days much more food is never served. One class is away and the kitchen was not told. |
| 85–120 | Overview, step 3 | Enter from step 3, which turns School event on. The weighing page button opens a regular day instead. The app expects about 90 diners and suggests 16.5 kg of rice. The last five event lunches averaged 20.72 kg cooked, 5.177 kg never served. A regular day needs 21 kg. Raise the cost of running short from 4× to 9× and the suggestion climbs to 18 kg. |
| 120–135 | Forecast | Point at the shortage risk. The app has 14 similar lunches and wants 20, so it shows no percentage. It says when it does not know. |
| 135–150 | Rescue | Prevention comes first. If untouched food remains and local rules allow it, staff can match it by time, storage and allergens. |
| 150–170 | Lab, tap View the Swedish preparation simulation | We replayed our rule on 10,136 public Swedish lunch days. At the same average shortage it left 2.2 fewer portions per site a day than the last count with the same buffer, and 4.8 fewer than a daily percentage. Gains were uneven. |
| 170–180 | Team | If the user tests have happened, one thing the students learned. If not, only the next step: one school, two weeks. |

The forecast figures held on every start date from 22 December 2026 to 4 January 2027. Check them once more on the day of filming. The scenario makes the kitchen overcook on event days, so never present the difference as a saving.

## Questions judges may ask

| Question | Honest answer |
| --- | --- |
| Could a spreadsheet do this? | The sums, yes. Someone would still have to split the waste, find similar days, weigh a shortage against leftovers and notice when there is too little data. The app does that between lunch and the next order. |
| Where is the AI? | Attendance uses whichever simple rule had the lowest error on the school's own past lunches. A learned input joins the food estimate only after it clearly beats the plain average. On-device image models estimate leftovers from two photos as a side tool. |
| Who asked for this? | Quote [user tests and interviews](user-tests.md) only once they have happened. Until then, say that no school has used it. |
| Did it reduce waste? | Not shown. The campus data is simulated and the Swedish study is a replay of attendance. |
| Commercial systems exist, so what is new? | Leanpath and others track waste too, with paid hardware for professional kitchens. We found no free tool for Taiwanese schools that starts from the weighing they already do. See [market.md](market.md). |
| Is it safe to give the surplus away? | Only food that never reached the serving line, checked by staff, where local rules allow it. Several places in Taiwan do not. |

## What we can claim

| Claim | Evidence | Do not say |
| --- | --- | --- |
| At equal average shortfall, the app’s preparation rule left 4.8 fewer portions per site-day than the last count plus a percentage retuned daily (95% interval 2.1 to 8.8), and 2.2 fewer than the last count with the same buffer (0.5 to 5.0) | Simulation on 10,136 Swedish site-days at 34 sites, averaging 101 diners and assuming every diner takes the same portion. Gains are uneven, with site medians of 1.2 and 0.3 portions. The comparisons were chosen after seeing earlier results. | PlateWise cut waste at a school, or predicts attendance much better than the last count |
| Leftover share from two photos has a mean error of 9.4 points, down from 19.4 with color features | 514 Indonesian photo pairs, whole dishes held out | It works on Taiwanese trays, or replaces a scale |
| A trial without a real change is judged lower about 2.5% of the time | Our simulation with independent lunches and one menu. Related lunches raise it to 5% or 12%, and event-day trials to 12% or more. | Trial results prove cause |
| Rescue applies every hard limit before ranking | Automated tests, including comparison with exhaustive search | The app guarantees food safety |
| Household, rescue and campus figures in demo mode | Simulated records | Any of them as results |

## Compare versions

The HLA Eco-OS 3.0 handoff is a separate archive. Its ZIP comment contains `17ed776e1d9429bb62501571e83428fe0cad6223`. That identifier is outside this repository's history. The first column summarizes the original PRODUCT.md and is not an independent benchmark of the old app.

| Area | HLA Eco-OS 3.0 | PlateWise with Lab, `845b577` | Current PlateWise |
| --- | --- | --- | --- |
| Decision | Household buying, cooking and ordering | School portions and unserved food, repeat restaurant visits | How much to prepare, what to change next, who can take the surplus, what to buy |
| Inputs | Photo or manual food record, waste category | Weighed dish totals, attendance, votes, prior visits, Taiwan menu index | Adds scale sessions, weather, partners, purchases and on-device photo estimates |
| Evidence | Household history and footprint | Rolling local forecasts, simulated lunches, held-out public benchmarks | Adds registered trials with intervals, shortage risk from past errors and a matched-shortfall simulation |
| Scope | Household shopping lists and food advice | Local offline school prototype | Campus, surplus handover and household in one offline app |

Use the following from the PlateWise root to inspect change history without replacing your files.

```sh
git log --oneline --reverse 36f4250..HEAD
git diff --stat 36f4250..HEAD
git diff 845b577..HEAD -- web/src
```

The [research report](../web/research/README.md) compares each model with a simple predictor on the same observations. These differences cannot establish accuracy gains over Eco-OS or the local serving forecast. Testing either requires a shared target, identical test cases and measured outcomes.

## Submission checklist

- Disclose the earlier HLA work, the development timeline and the actual contributions of students and mentors. PlateWise draws on that problem domain. It does not import the earlier code, weights, private images, conversations, surveys or videos.
- Disclose that Codex and Claude wrote or reviewed most of the code, interface, artwork, documentation, training scripts and tests. Keep evidence of student research, implementation, tests and presentations separate.
- Identify simulated examples and illustrative coefficients in web/src/core.ts. Confirm attribution for original art and all dependencies, including React, Vite, Tailwind, Radix Dialog, Lucide, Manrope, Zod, Vite PWA, Vitest, Playwright, Pillow, scikit-learn, Transformers.js and ONNX Runtime. Credit CLIP (MIT), DINOv2 (Apache 2.0, comparison only), LeFood-Set (CC BY 4.0), Open Images (annotations CC BY 4.0, images CC BY 2.0) and Open-Meteo (CC BY 4.0, free API for noncommercial use).
- Retain [source credits and licensing terms](../web/research/README.md). Review the Swedish noncommercial restriction before external distribution. Keep raw data, personal records and identifiable photos out of the submission.
- Check [GenHacks rules](https://genhacks-open.devpost.com/rules) and [submission requirements](https://genhacks-open.devpost.com/). Confirm eligibility for work related to the prior project with the organizer. No publication, submission or eligibility approval has occurred here.
