# PlateWise: Two Kinds of School Lunch Waste, Two Fixes

Two schools waste the same amount of lunch for different reasons. PlateWise logs unserved food and plate waste apart, shows what to change and suggests how much to cook tomorrow. Free and offline.

**GenHacks 2026** · Healthcare & Environmental

[Demo film · 2:12](genhacks/video/Demo.mp4) · [English captions](genhacks/video/Demo.srt) · [Narration](genhacks/video/Narration.m4a) · [Technical report](genhacks/Technical_Report.pdf)

## Inspiration

Two school kitchens each weigh a bin of leftover rice. One bin came straight from the pot. The other came back on plates. Should both kitchens cook less tomorrow?

In one Swedish town, 64% of food waste was never served ([Eriksson et al., 2017](https://doi.org/10.1016/j.wasman.2017.01.035)). In 78 Italian primary schools, most was left on plates ([Falasconi et al., 2025](https://doi.org/10.3390/su17177836)). Schools in [Taipei and Tainan](https://github.com/Sutdents-Project-Hub/PlateWise/blob/main/docs/market.md) already record lunch waste. We wanted each weighing to tell a cook which decision to revisit.

## What it does

PlateWise is a free phone app for school kitchens and the students who help them. It works offline, with no account and no special hardware. The [live demo](https://platewise-three-roan.vercel.app) opens with sample lunches. Follow four steps.

1. **Log two kinds of leftovers.** Choose plate waste and rice, type 2700 grams, press Record and confirm. Food left in the pot is logged the same way.
2. **See what to change.** In the demo, event days leave over three times as much unserved food per diner as regular days. One class is away. A separate trial compares 14 earlier lunches with 10 during a change in portion options. It shows an association, without establishing cause.
3. **Plan the next lunch.** For the next event day the app suggests 16.5 kg of rice, where the kitchen usually cooked 20.72 kg. Say that running short is worse and it suggests 18 kg.
4. **Pass on untouched food.** Where local rules allow it, the app suggests a partner by time, distance, storage and allergens. The partner answers from their own phone, and staff confirm before anything is reserved.

## How we built it

- **No server.** React, TypeScript and Vite, built as an installable offline web app. Records stay in the browser.
- **Preparation estimates.** Attendance uses whichever simple rule had the lowest recent error on the school's own lunches. A buffer from past errors covers the chosen cost of running short.
- **Links instead of accounts.** A surplus offer and its reply travel in the part of a link after `#`, which browsers never send to a server.
- **Optional photo estimates.** A CLIP image model estimates the leftover share from two photos. Photos never leave the browser, and typed weights stay the record.
- **Checks.** Automated tests cover calculations, matching and storage rules. Every page passed automated accessibility rules (axe, WCAG 2.2 AA).

## Challenges we ran into

- **A fair comparison.** Using the last headcount with the same buffer narrowed our initial advantage.
- **A risk figure that misled.** A review found the app showing about 16.5% shortage risk while sample event lunches ran short 26.6% of the time and regular ones 4.5%. Each kind of day now uses its own error history once it has enough lunches.

## Accomplishments that we're proud of

- **Measured on public data.** In a replay of 10,136 lunch days at 34 Swedish sites, at the same average shortage, our rule left 2.2 fewer portions per site a day than the last headcount with the same buffer (95% interval 0.5 to 5.0). Against the last headcount plus a percentage retuned daily it left 4.8 fewer (2.1 to 8.8). The replay assumes equal portions. We chose comparisons after seeing earlier results. Gains varied by site.
- **Photo error halved.** Two-photo estimates miss by 9.4 percentage points on average, down from 19.4 with colour features, on 514 Indonesian photo pairs. They are untested on Taiwanese trays.
- **Field results.** No school has used PlateWise yet. The replay estimates portions, without measuring waste reduction in a kitchen.

## What we learned

On attendance alone, our rule beat the last headcount at just 13 of 34 sites. About half the gain came from the extra portions held in reserve. That finding put a practical question on the planning screen. How costly would it be to run short today?

The event-day pattern is built into the sample kitchen. A real kitchen would need to weigh both kinds of leftovers over time to see whether a change helped.

## What's next

- **One school, two weeks, two numbers a day,** to test logging. Comparing a change takes 14 lunches before and 10 during. Our [pilot plan](https://github.com/Sutdents-Project-Hub/PlateWise/blob/main/docs/pilot.md) says what to measure and when to stop.
- **Check the optional tools.** Compare photo estimates with 30 weighed Taiwanese trays, and test a USB scale.

## Tools and sources

| Tool, model or data | Used for |
| --- | --- |
| OpenAI Codex and Claude Code | Wrote or reviewed most code, interface, artwork, documentation, training scripts and tests |
| CLIP ViT-B/32 (OpenAI, MIT), Transformers.js, ONNX Runtime Web | Optional on-device photo estimates and dish suggestions |
| DINOv2 Small (Meta, Apache 2.0) | Research comparison only, not in the app |
| OpenAI image generation | 12 illustrative tray photo pairs excluded from accuracy tests |
| React, Vite, Tailwind CSS, Radix Dialog, Lucide, Zod, Vite PWA, Vitest, Playwright, scikit-learn, Pillow, Gabarito and Figtree fonts | App, tests and research scripts |
| Malefors (Sweden, CC BY-NC 3.0), Kuusisto et al. (Finland), LeFood-Set (Indonesia), Open Images V7, Taiwan Ministry of Education menus, Open-Meteo | Evaluation data, sample photos, menu search, optional weather |
| Templates | None for the app or interface |

**Earlier work.** HLA Eco-OS 3.0 addressed household food waste. PlateWise carries the question into school kitchens with new code. It uses none of the earlier project's code, weights, images, conversations, surveys or videos. Repository history begins on 13 December 2026.

**Team contributions.** Kitchen workflow design separated the two weighings and defined the handover checks. Engineering built offline logging and preparation estimates. Evaluation compared forecasts, shortage buffers and photo estimates against public datasets.

## Demo video

**PlateWise | What was left in the pot?**

Follow a school lunch from weighing leftovers to planning the next event day. See how attendance, the risk of running short and untouched surplus change the kitchen’s options.

https://platewise-three-roan.vercel.app
https://github.com/Sutdents-Project-Hub/PlateWise

## Gallery

| Image | Caption |
| --- | --- |
| [Cover](genhacks/Thumbnail.png) | PlateWise: two kinds of school lunch waste, two different fixes. |
| [01 Problem](genhacks/gallery/01_Problem.png) | The same total can hide two problems: food never served, or food left on plates. |
| [02 Solution](genhacks/gallery/02_Solution.png) | Log the two apart on a phone, see what to change, then plan tomorrow's lunch. Free and offline. |
| [03 Workflow](genhacks/gallery/03_Workflow.png) | Four steps: log two weights, see what to change, plan the next lunch, pass on untouched food. |
| [04 Feature A](genhacks/gallery/04_Feature_A.png) | Split by kind, a pattern shows: event days leave far more unserved food. Sample lunches. |
| [05 Feature B](genhacks/gallery/05_Feature_B.png) | Event-day example. 16.5 kg of rice suggested for an event day, against 20.72 kg usually cooked. |
| [06 Architecture](genhacks/gallery/06_Architecture.png) | Everything runs in the browser: no server, no account, and records stay on the device. |
| [07 Results](genhacks/gallery/07_Results.png) | Swedish replay, same buffer and mean shortfall. Leftovers fell by 2.2 portions per site-day. |
| [08 Impact](genhacks/gallery/08_Impact.png) | No school has used PlateWise yet. Next: one school, two weeks, two numbers a day. |
