# Three-minute demo

Record the app at phone size (390 × 844), in English and with a clean browser profile. Show the desktop layout for a second at the end if there is room. Say up front that the campus lunches are simulated and that the Lab uses separate public datasets.

Reset the demo data before each take (Data settings → Reset demo data).

| Seconds | Screen | What to show |
| --- | --- | --- |
| 0–15 | Overview | One lunch, two bins. Food left in the tray and food left on plates need different fixes. Weigh both to know which. |
| 15–45 | Weighing station | Choose Simulated, tare, add 120 g and 50 g. Two readings appear without typing. Apply them to the lunch. Press **Finish weighing** first. An unexpected drop would stop recording until staff review it. Say that a USB scale uses the same path and has not been tested on hardware. |
| 45–75 | Overview | Read the weekly finding. Open **Plan a 10-lunch trial**. The demo has too few event lunches to estimate the chance of detecting a change, and the app says so instead of guessing. Then open the finished simulated trial and its interval. |
| 75–110 | Forecast | Show the estimated attendance and its range. Tick School event and watch it change. Untick it, then change the cost of running short from 4× to 9× and watch the suggestion and risk move. With School event ticked the app shows how many similar lunches it has instead of a percentage. Explain why a shortage hides demand. |
| 110–135 | Rescue | Read the suggested partner for sweet potato rice. Open **Other partners and reasons** to show why one was ruled out, then reserve. |
| 135–150 | Household | Log part of a purchase as used. Show the dining reminder for a chosen branch. |
| 150–175 | Lab | Show the photo error table, including the weak middle range, and the Swedish simulation. |
| 175–180 | Overview | Name the next step, one school weighing real lunches for a week. |

## What we can claim

| Claim | Evidence | Do not say |
| --- | --- | --- |
| At equal average shortfall, the app’s preparation rule left 4.8 fewer portions per site-day than the last count plus a percentage retuned daily (95% interval 2.1 to 8.8), and 2.2 fewer than the last count with the same buffer (0.5 to 5.0) | Simulation on 10,136 Swedish site-days at 34 sites, averaging 101 diners and assuming every diner takes the same portion. Gains are uneven, with site medians of 1.2 and 0.3 portions. The comparisons were chosen after seeing earlier results. | PlateWise cut waste at a school, or predicts attendance much better than the last count |
| Leftover share from two photos has a mean error of 9.4 points, down from 19.4 with color features | 514 Indonesian photo pairs, whole dishes held out | It works on Taiwanese trays, or replaces a scale |
| A trial without a real change is judged lower about 2.5% of the time | Our simulation with independent lunches and one menu. Related lunches raise it to 5% or 11%, and event-day trials to 12% or more. | Trial results prove cause |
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
