# Three-minute demo

Use a clean browser profile in English. Say up front that the campus lunches are simulated and that the Lab uses separate public datasets.

| Seconds | Screen | What to show |
| --- | --- | --- |
| 0–20 | Overview | A kilogram in a tray and a kilogram scraped off plates suggest different changes. Show both colors. |
| 20–50 | Lunch log and Feedback | Open a bar, explain tare weight and add a vote. Distinguish measured grams from an opinion. |
| 50–85 | Forecast | Change expected diners and event status. Save tomorrow's first rice forecast. Explain why shortages hide demand. |
| 85–120 | Lab | Replay April 3, 2025. The model predicted 23.49 g per diner and the school observed 11.25 g. Explain why a lower average error still leaves large misses. |
| 120–145 | Overview | Compare matched meals and shortages. Ask what a school would need to measure before changing portions. |
| 145–165 | Dining out | Select Corner Noodles. Log the same dish with 0% left and show the reminder disappearing. Use a fresh demo profile for another take. |
| 165–180 | Lab | Show the photo error count and explain why the pilot uses scales. End with the next school measurement. |

## Compare versions

The HLA Eco-OS 3.0 handoff is a separate archive. Its ZIP comment contains `17ed776e1d9429bb62501571e83428fe0cad6223`. That identifier is outside this repository's history. The first column summarizes the original PRODUCT.md and is not an independent benchmark of the old app.

| Area | HLA Eco-OS 3.0 | PlateWise before public data, `36f4250` | PlateWise with Lab, `845b577` |
| --- | --- | --- | --- |
| Decision | Household buying, cooking and ordering | School portions and unserved food, repeat restaurant visits | Same decisions plus public evidence for separate prediction tasks |
| Inputs | Photo or manual food record, waste category | Weighed dish totals, attendance, votes, prior visits | Adds a searchable Taiwan menu index and optional paired photos in Lab |
| Evidence | Household history and footprint | Rolling local forecasts and simulated lunches | Adds held-out errors, benchmark comparisons and failure cases |
| Scope | Household shopping lists and food advice | Local offline school prototype | English first, Chinese switch, independent research view |

Use the following from the PlateWise root to inspect change history without replacing your files.

```sh
git log --oneline --reverse 36f4250..HEAD
git diff --stat 36f4250..HEAD
git diff 36f4250..845b577 -- web/src
```

The [research report](../web/research/README.md) compares each model with a simple predictor on the same observations. These differences cannot establish accuracy gains over Eco-OS or the local serving forecast. Testing either requires a shared target, identical test cases and measured outcomes.

## Submission checklist

- Disclose the earlier HLA work, the development timeline and the actual contributions of students and mentors. PlateWise draws on that problem domain. It does not import the earlier code, weights, private images, conversations, surveys or videos.
- Document Codex assistance with code, interface, artwork, documentation, training scripts and tests. Keep evidence of student research, implementation, tests and presentations separate.
- Identify simulated examples and illustrative coefficients in web/src/core.ts. Confirm attribution for original art and all dependencies, including React, Vite, Tailwind, Radix Dialog, Lucide, Manrope, Zod, Vite PWA, Vitest, Playwright, Pillow and scikit-learn.
- Retain [source credits and licensing terms](../web/research/README.md). Review the Swedish noncommercial restriction before external distribution. Keep raw data, personal records and identifiable photos out of the submission.
- Check [GenHacks rules](https://genhacks-open.devpost.com/rules) and [submission requirements](https://genhacks-open.devpost.com/). Confirm eligibility for work related to the prior project with the organizer. No publication, submission or eligibility approval has occurred here.
