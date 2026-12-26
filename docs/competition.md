# Competition notes

**One line.** PlateWise tells a school kitchen what its lunch waste means: food that was never served needs a different fix from food left on plates.

**Track.** Healthcare & Environmental. The strength is measuring and deciding, so do not sell it as an AI project.

**No hardware.** PlateWise is a phone app. Staff type the weights a school or caterer already takes. An electronic scale is an optional input and is not part of the pitch.

## Path for a judge opening the app

1. **Log two kinds of leftovers.** Type 2700 for rice left on plates, press Record, then apply and confirm. The lunch goes from 2.654 kg to 2.7 kg.
2. **See what to change.** Much more food is never served on event days than on regular days.
3. **Plan the next event lunch.** Or type 20 under **Away that day** on a regular day: 110 diners become 90 and rice drops from 21 kg to 17.5 kg. For an event day the app expects about 90 diners and 16.5 kg of rice. The last five event lunches averaged 20.72 kg cooked, 5.177 kg never served. A regular day has about 110 diners and 21 kg. Raising the cost of running short from 4× to 9× moves the event suggestion to 18 kg.

4. **Pass on untouched food.** Press **Ask this partner** on Sweet potato rice, then **Open partner view**. Answer as the partner and press **Copy message**. Back in the first tab, press **Paste a reply** and confirm the reservation. The demo food expires after 90 minutes. The page then offers a reset. The school and the partner never need an account.

The figures in steps 1 to 3 were the same on every start date from 22 December 2026 to 4 January 2027. The lunches are simulated and the kitchen overcooks on event days by design, so never present the difference as a saving.

## Questions judges may ask

| Question | Honest answer |
| --- | --- |
| Could a spreadsheet do this? | The sums, yes. Someone would still have to split the waste, find similar days, weigh a shortage against leftovers and notice when there is too little data. The app does that between lunch and the next order. |
| Where is the AI? | Attendance uses whichever simple rule had the lowest error on the school's own past lunches. A learned input joins the food estimate only after it clearly beats the plain average. On-device image models estimate leftovers from two photos as a side tool. |
| Who asked for this? | No school has used it and we ran no survey. Public evidence shows the need: Taichung plans daily weight reports from every school, legislators asked for an audit of leftovers, and a survey found only 27.9% of recorded dishes finished. Sources are in [market.md](market.md). |
| Does forecasting really cut waste? | In a Swedish study, two canteens with a forecasting tool cut serving waste by 34 g a portion, against 11 g in seven reference canteens. That tool was not ours. |
| Do I need a scale connected? | No. Type the weight. |
| Did it reduce waste? | Not shown. The campus data is simulated and the Swedish study is a replay of attendance. |
| Commercial systems exist, so what is new? | Leanpath and others track waste too, with paid hardware for professional kitchens. We found no free tool for Taiwanese schools that starts from the weighing they already do. See [market.md](market.md). |
| Is it safe to give the surplus away? | Only food that never reached the serving line, checked by staff, where local rules allow it. Several places in Taiwan do not. |

## What changed after earlier feedback

Teachers and classmates raised these concerns about the team's earlier project, Eco-OS. They are opinions from around the team, not survey results or judges' comments.

| Concern | What PlateWise does now | Still open |
| --- | --- | --- |
| Helped only families, with little social reach | Moves to school lunch, and matches untouched food with partners who answer from their own phone | No real partner has used it. Some cities do not allow school surplus to be given away |
| Could a spreadsheet do it? Is AI needed? | Uses the simplest rule that predicts best, says when it lacks data, and compares itself with simple baselines on 10,136 public lunch days | Attendance prediction is no better than the last headcount at many sites. The gain comes from the buffer |
| Weight from one photo is hard to trust | Typed weights are the record. Two photos give an optional estimate with its measured error | Not tested on Taiwanese trays |
| Photographing every plate is tiring | One weight per bin per lunch, and past spreadsheets can be imported | Time per lunch is unmeasured |
| Results were simulated | Every demo number is labelled, and claims rest on public data and published studies | No school has used it |
| Forecast should use timetable, menu, weather and history | Absences, event days, weekday, menu and weather are inputs. Menu and weather count only when they clearly help | No live timetable connection |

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

## GenHacks 2026 materials

The [project story](devpost.md) includes the track, methods, results, limitations, team roles, tool credits and gallery. The [technical report](genhacks/Technical_Report.pdf) gives the supporting evidence.

The [demo film](genhacks/video/Demo.mp4) runs 2:12 at 1080p. [English captions](genhacks/video/Demo.srt) and the [edited narration](genhacks/video/Narration.m4a) follow the same timeline.

## Submission checklist

- Disclose the earlier HLA work, the development timeline and the actual contributions of students and mentors. PlateWise draws on that problem domain. It does not import the earlier code, weights, private images, conversations, surveys or videos.
- Disclose that Codex and Claude wrote or reviewed most of the code, interface, artwork, documentation, training scripts and tests. Keep evidence of student research, implementation, tests and presentations separate.
- Identify simulated examples and illustrative coefficients in web/src/core.ts. Confirm attribution for original art and all dependencies, including React, Vite, Tailwind, Radix Dialog, Lucide, Gabarito and Figtree (SIL OFL 1.1), Zod, Vite PWA, Vitest, Playwright, Pillow, scikit-learn, Transformers.js and ONNX Runtime. Credit CLIP (MIT), DINOv2 (Apache 2.0, comparison only), LeFood-Set (CC BY 4.0), Open Images (annotations CC BY 4.0, images CC BY 2.0) and Open-Meteo (CC BY 4.0, free API for noncommercial use).
- Retain [source credits and licensing terms](../web/research/README.md). Review the Swedish noncommercial restriction before external distribution. Keep raw data, personal records and identifiable photos out of the submission.
- Check [GenHacks rules](https://genhacks-open.devpost.com/rules) and [submission requirements](https://genhacks-open.devpost.com/). Confirm eligibility for work related to the prior project with the organizer. The code and the live demo are public. Nothing has been submitted, and eligibility is not confirmed.
