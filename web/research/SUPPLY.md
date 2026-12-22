# Preparation decisions

## Local planning

For each dish learn from the last 60 earlier usable servings. Predict grams taken (prepared minus unserved, including plate waste) per diner. Exclude lunch-wide shortage flags from fitting, calibration, usual preparation and scoring. Only shortages with the same event status can raise the preparation floor. Scale the largest such take to expected diners, capped at 125% of the maximum usable take per diner for that event condition (all usable servings if unseen). This keeps one censored record within a quarter above observed peak demand while allowing headroom. The quarter is a review guardrail, not an estimated demand limit. Show the source date when it raises the batch count, flag clipping and leave the decision to staff. Meal-wide flags can overprotect unrelated dishes and hidden unmet demand can still cause shortages.

Start with the mean after three usable lunches. Compare separate unit-penalty ridge slopes for event, attendance, weekday match, normalized menu match, high and rain. Center and scale using earlier observations only. Skip missing, constant and out-of-range inputs. After five lunches track each candidate’s absolute error reduction in grams versus the mean over the last 60 servings. Require at least ten eligible trials, wins on at least 65% and more than 15% total error reduction. Select the largest qualifying gain. These conservative thresholds reduce selection on noise and can delay useful signals. Attendance always scales the per-diner estimate. Warn outside the observed usable diner range or after 60 days without usable history. Withhold estimates below half the minimum, above twice the maximum or after 180 days. These are operational limits, not fitted thresholds.

Predict each date before updating scores. Each past estimate is replayed from the lunches available then, which needs at most three windows of 60. Keep the last 60 errors as pairs: diners missed and grams per diner missed. Apply the pair to the new lunch as (expected diners + diners missed) × (expected grams per diner + grams missed), clipped at zero. Headcount errors therefore stay in diners and appetite errors grow with the crowd. Event and regular lunches vary by different amounts, so once 20 of the last 60 pairs share the target's event status, use only those. Days when the app would have withheld its estimate add no pair. From five pairs onward, use absolute error rank ceil(0.8 × (n + 1)) for a symmetric approximate 80% range, rounded outward. Use rank min(n, ceil((n + 1) × r/(1+r))) for shortage cost r, default 4. Floor at forecast and bounded shortage evidence, then round up to a batch, ignoring excess below one millionth of a batch so that rounding dust never opens another one. Report average positive excess and estimate risk as (exceedances + 1)/(n + 1). Hide percentages below 20 pairs with the same event status or when the floor raises the batch count. With a typed headcount, ranges and risks assume it is right and diners missed is zero. They describe past errors on average. Conditions other than events are not separated, so an unusual day can be riskier than the percentage shown. Observed weather and changing menus also limit calibration.

The card compares the recommendation with the mean weight cooked and unserved at up to five earlier weighed lunches with the same dish and event status, excluding shortages. Differences smaller than one batch are treated as similar. This comparison uses actual logged weights without rescaling and cannot predict savings.

The simulated kitchen now cooks for 110 diners plus a small buffer even when one class (19–21 diners) is away. Previously, preparation tracked actual attendance. Replay gives the rule recorded attendance, menu and event without target weather, so it has information the simulated kitchen lacked. Live records cannot establish what staff knew in advance. Among the latest 30 weighed servings exclude shortages and unsupported or uncalibrated dates. Use logged take as fixed demand. Total weighted loss equals surplus plus r times shortfall. **Simulated demo** (2026-12-22, `python3 supply_noise.py`) at 4:1 with 500 g batches, 114 eligible dish-days: logged 1,562.200 kg prepared and 242.832 kg unserved, replay 1,404.000 kg prepared, 85.401 kg left and 0.769 kg short. Weighted loss fell from 242.832 to 88.477 kg-equivalent, with 0 worse dish-days out of 114. The scenario makes the kitchen overcook on event days, so a gain is built in. It shows how the page works and is no evidence of savings. Portion changes and substitution could change take.

Manual weather works offline. A tap sends only coarse city coordinates and date as location and time inputs to [Open-Meteo](https://open-meteo.com/en/docs), requesting daily maximum temperature (°C) and rain (mm) in local time. The provider sees network metadata. [Free API terms](https://open-meteo.com/en/terms) restrict use to noncommercial projects. Weather data by Open-Meteo under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## External attendance proxy

**First post hoc comparison.** The chart now uses [the local attendance results](#local-attendance-results). Over 10,136 Swedish site-days at 34 sites, the study's rolling 4:1 buffer left **1.596 fewer portions per site-day** than a percentage reselected at each site each day at equal mean shortfall (2.589 portions). The paired site bootstrap 95% interval was 0.783 to 2.612 fewer. This attendance simulation cannot establish measured waste reduction or validate dish-level grams.

After [ingestion and source checks](README.md), run `OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 .venv/bin/python supply.py` here to regenerate [aggregate results](../src/supply/evidence.json). Optional argument points to the normalized cache directory. Finland uses DINERS on all 20 intervention dates, independent of waste-field inconsistencies. Sweden uses positive, unambiguous plate counts by site in 2019–2020. See [Kuusisto, Latva & Wilén, CC BY 4.0](https://doi.org/10.5281/zenodo.20825233) and [Malefors, CC BY-NC 3.0](https://doi.org/10.17632/4zr5dwnbbv.2). No Swedish records or fitted parameters ship. Western Finland and author affiliation do not establish a school city. Swedish sites lack verified city mapping. No historical weather join or external weather claim.

Assume one portion per guest. At each site predict from the previous 20 services or their same-weekday subset (fallback to all 20). Require five earlier errors, excluding 20 additional Swedish site-days relative to the attendance study. For comparability with the original study, use its original empirical rank ceil(n × r/(1+r)) and the same interval rank on up to 60 earlier count errors per method, rounding up to whole portions, with no censor flags available. Score each site-day equally. Pinball loss at 0.8 equals (surplus + 4 × shortage) / 5. Coverage measures the point forecast interval before buffering.

| Site-days | Rule | Pinball | Coverage % | Mean surplus | Mean shortage |
|---|---|---:|---:|---:|---:|
| Finland 20 | Mean | 13.370 | 70 | 26.45 | 10.10 |
| | Mean + buffer | 12.280 | 70 | 50.40 | 2.75 |
| | Weekday | 14.050 | 80 | 28.85 | 10.35 |
| | Weekday + buffer | 13.710 | 80 | 60.35 | 2.05 |
| Sweden 10,136 | Mean | 9.226 | 79.982 | 9.748 | 9.096 |
| | Mean + buffer | 6.353 | 79.982 | 21.411 | 2.589 |
| | Weekday | 9.922 | 79.864 | 10.465 | 9.786 |
| | Weekday + buffer | 7.193 | 79.864 | 23.310 | 3.163 |

Buffers lowered loss and increased simulated waste. Weekday conditioning raised loss in both samples. Finnish mean coverage fell short. These simulations test a decision rule on attendance proxies, without validating dish grams or demonstrating measured waste reduction.

## Original matched shortfall protocol (specified before the comparison)

Primary endpoint: Swedish mean surplus per site-day for the trailing-20 mean with rolling 4:1 residual buffer **minus** fixed-percentage surplus at the same mean shortfall. Negative favors the rolling rule. Fit one percentage per country and cost ratio using only pre-test dates, minimizing total surplus plus r times shortfall on a grid from 0 to 100% in 0.1 percentage point steps, smaller on ties. Compare ratios 1, 2, 4, 9 and 19. Interpolate linearly between adjacent fixed-rule test points bracketing the rolling rule's 4:1 shortfall, retaining the smaller surplus for identical shortfalls. No extrapolation. Matching describes the test trade-off, never selects a deployed percentage.

Resample whole Swedish test sites with replacement in pairs across policies 2,000 times (seed 20261220). Recompute the pooled site-day means and interpolation in each draw, keeping training fixed. Report percentile 95% limits over supported draws and their count. Finland has only one site and 20 test days, too small for site inference. Lag ridge is secondary. For simulated demo lunches compare mean absolute error in whole grams for both versions on all dishes with at least eight earlier lunches, using identical known context.

## Results at equal shortfall

Fixed preparation is the trailing mean times (1 + selected fraction), rounded up. Training ends before 2019-01-01 in Sweden and before 2025-03-17 in Finland. The Swedish lag ridge follows [train.py](train.py), predicting attendance relative to the last 20 services from last count, five-service mean, variability, gap, weekday and month (penalty 20). To obtain honest calibration residuals, refit on earlier years at each January boundary before testing, then freeze the fit through 2018 for 2019–2020. Earlier test errors update buffers only. The same eligible dates are used across policies.

| Additional 4:1 policies | Pinball | Coverage % | Mean surplus | Mean shortage |
|---|---:|---:|---:|---:|
| Finland fixed | 12.080 | 70 | 48.000 | 3.100 |
| Sweden fixed | 6.893 | 79.982 | 21.437 | 3.257 |
| Sweden lag ridge | 6.386 | 80.614 | 6.815 | 6.279 |
| Sweden lag ridge + buffer | 5.120 | 80.614 | 14.407 | 2.798 |

### Why the comparison changed

The prespecified Swedish contrast was **−4.438** portions (95% interval −6.322 to −2.314). At 2.589 portions short, the rolling buffer left 21.411 portions versus 25.848 estimated by joining the fixed 4:1 and 9:1 points. That chord sits above the convex frontier and overstates the advantage. Matching across all 1,001 fixed percentages instead gives **−3.472** (−5.269 to −1.629). Test outcomes only describe the frontier. No matched percentage is fitted into the app.

The stronger daily comparison was added after review. For each site and each service, choose the lowest-loss percentage using **all earlier** services with a trailing-20 forecast at that site, including earlier test days. Evaluate 0–100% in steps of 0.1 percentage point, favoring smaller ties. Add the current loss only after predicting. Use cost ratios 1, 2, 19 and 3 through 9 by 0.25. Match linearly between neighboring shortfalls without extrapolation. The JSON frontier markers show five ratios, with the full daily curve in dailyLine. Each pair is [mean surplus, mean shortfall]. Run `python -B supply_test.py` in the research environment for matching and site isolation checks.

| 4:1 policy | Pinball | Mean surplus | Mean shortage |
|---|---:|---:|---:|
| Sweden daily percentage | 6.597 | 20.434 | 3.138 |
| Sweden rolling with updated app rank | 6.418 | 22.538 | 2.388 |
| Finland daily percentage | 12.160 | 48.000 | 3.200 |
| Finland rolling with updated app rank | 12.510 | 51.750 | 2.700 |

At its own 2.388 shortfall, the finite-sample rank now used by the app gives a Swedish difference of −1.706 (−2.834 to −0.754) versus daily reselection. Lag ridge improved MAE from 18.926 to 13.080 portions, but its original buffered version had greater shortage than the buffered mean at 4:1. At 2.798 short its difference versus daily reselection was −7.514 (−13.029 to −2.144). Each Swedish interval used all 2,000 supported draws. Intervals omit training uncertainty and cross-site shocks.

Finland's original rolling rule lost on pinball to both fixed and daily percentages. At 2.750 short it left 0.700 fewer portions versus daily reselection but 0.150 more versus dense fixed percentages. With the updated rank it left 0.138 more than daily reselection at 2.700 short. One site and 20 days cannot establish a reliable advantage.

## Dish forecast regression check

Run `python3 supply_demo.py` for the historical selectors and `python3 supply_noise.py` for the current selector here with Node 24, web dependencies and Git history available. Replaying the revised **simulated** 40-lunch demo on 2026-12-22 gives 120 paired predictions after eight earlier servings of each dish. The historical mean versus multi-feature ridge selector (559046b) had 405.3 g MAE per dish-serving, the single-feature selector (803b642) 422.2 g and the current stricter selector 405.5 g. The current and earliest selectors are close here, and no next-day demo forecast selects an extra input. This check supplies observed attendance, menu, event and weather and cannot establish real-world accuracy. Finland supplies attendance, weekday and menu IDs, but plate waste and combined kitchen/serving waste cannot recover grams taken per dish. No valid Finnish dish-target comparison was possible.


## Synthetic calibration and false selection

Run `python3 supply_noise.py` from this directory with web dependencies and Node supporting TypeScript stripping. It exercises the current TypeScript code including the demo replay. Seed 20261220, 1,500 independent histories per length, 80–120 diners, independent event, menu and weather, normal take per diner (mean 150 g, SD 15 g), 4:1, 1 g batches. Attendance is exact except in the last two columns. Each row tests a fresh next lunch. Every selected feature is spurious here. Risk below 20 errors is internal only.

| Prior lunches | False selections | Mean estimated risk | Actual shortage | Range coverage | Shortage, count also estimated | Coverage, count also estimated |
|---:|---:|---:|---:|---:|---:|---:|
| 8 | 0 (0%) | 16.67% | 242 (16.13%) | 83.60% | 220 (14.67%) | 84.60% |
| 12 | 0 (0%) | 19.98% | 286 (19.07%) | 82.80% | 286 (19.07%) | 82.93% |
| 20 | 91 (6.07%) | 16.66% | 226 (15.07%) | 84.07% | 213 (14.20%) | 85.73% |
| 30 | 18 (1.20%) | 17.92% | 242 (16.13%) | 83.13% | 268 (17.87%) | 85.40% |
| 60 | 0 (0%) | 18.81% | 290 (19.33%) | 84.13% | 272 (18.13%) | 82.33% |

At 8 and 12 lunches the trial gate precludes selection. Tests with strong event, rain, temperature and co-served dish signals still selected the corresponding feature. These controlled checks do not cover correlated inputs, distribution shifts or censored demand.

Crowds of very different size are a separate check. Regular lunches of 60 and event lunches of 180 alternate for 120 days, 500 histories, automatic attendance, 4:1. An independent review found that an earlier version, which pooled whole-lunch gram errors, showed about 16.5% for both but ran short on 4.5% of regular and 26.6% of event lunches. Pairing the errors fixed a constant diner SD. A second review then found that when the SD grows with the crowd, one shared pool still ran short on 4.4% of regular and 25% of event lunches. Each kind of day now uses its own errors:

| Diner SD | Lunch | Shown risk | Actual shortage | Range coverage |
|---:|---|---:|---:|---:|
| 0 | Regular, 60 | 19.3% | 19.8% | 81.8% |
| 0 | Event, 180 | 19.4% | 20.6% | 76.6% |
| 6 | Regular, 60 | 19.4% | 17.2% | 80.8% |
| 6 | Event, 180 | 19.3% | 21.4% | 80.6% |
| 10% of crowd | Regular, 60 | 19.3% | 20.0% | 80.8% |
| 10% of crowd | Event, 180 | 19.4% | 18.4% | 82.8% |

With 500 histories, sampling alone moves an actual shortage rate by about 3.5 points either way. Events here fill half the calendar. A school with few events sees no percentage until 20 fall within the last 60 usable servings.

## Local attendance protocol locked before scoring this selector

This is a **post hoc** study. Previous experiments repeatedly examined the 2019–2020 test period. No Swedish parameters are transferred. Each site independently predicts the next observed service. Service dates are known. No event labels exist in the normalized Swedish counts, so event is always false there.

- Below five prior lunches, carry forward the most recent count. From five use the last five mean. Starting with ten previously scored services, minimize summed absolute count errors over up to 60 past scored services. Score from the sixth service onward, after making that day's prediction. Options in tie order are last five mean, last 20 mean, previous count, same weekday mean (at least two), same event status mean (at least three), and midpoint of the rounded last five mean and previous count. Use up to 20 prior services for matching, fall back to last five and round all predictions half up.
- The only tuned setting was score history. Run `python3 supply_attendance.py` on the normalized cache. On 13,567 Swedish site-days in 2017–2018 with 25 prior observations, MAE for 10, 20, 40 and 60 scores was 10.6931, 10.9010, 10.6279 and 10.4187 diners respectively. Use 60. Earlier records supply history. No post-2018 observations enter this choice.
- Evaluate once on the existing 2019–2020 common dates, also split before and from March 1, 2020. Keep online histories across the split. Compare last 20, frozen lag ridge and local selection. Apply the same finite-sample 4:1 buffer to each, using up to 60 earlier signed count errors (from 20 prior observations, five errors required), round up to whole portions and never go below point demand. Report MAE, pinball and matched surplus versus daily site percentages with the existing 2,000 paired site draws and dense cost grid. Keep original-rank results separately. Adopt only if pooled MAE and 4:1 pinball both beat the buffered last 20. Segments and ridge are descriptive. The original test period is not an independent replication.

## Local attendance results

The adoption rule passed. Over 10,136 site-days (101 diners on average) the selector cut attendance MAE from 18.93 to 10.68 diners and 4:1 pinball loss from 6.418 to 4.444 versus the buffered last-20 mean. It also beat the frozen lag ridge without moving any Swedish parameter.

The selector and previous-count rows run the app’s own automatic rule with a constant 100 g per diner and 100 g batches. All 10,136 headcounts and 4:1 preparations matched the TypeScript app exactly. Their buffers start from the fourth lunch and skip days when the app would have withheld its estimate. The other rows keep the study’s original start at 20 lunches.

| 4:1 policy | MAE | Pinball | Surplus | Shortage |
|---|---:|---:|---:|---:|
| **Local selector + buffer (app)** | 10.685 | 4.444 | 10.605 | 2.904 |
| Previous count + same buffer | 11.412 | 4.850 | 11.566 | 3.171 |
| Previous count + daily percentage | 11.412 | 5.035 | 10.058 | 3.780 |
| Lag ridge + buffer | 13.080 | 5.138 | 15.232 | 2.614 |
| Last 20 + buffer | 18.926 | 6.418 | 22.538 | 2.388 |
| Last 20 + daily percentage | 18.926 | 6.597 | 20.434 | 3.138 |

**The previous count is the fair reference.** The app already filled in the last lunch's count, so a comparison with the last 20 overstates the change. We added the previous count after seeing the first results, and the previous count with the same buffer after an independent review. The percentage is reselected daily per site by the same procedure as above, with cost ratios every 0.5 between 9 and 19 so that resampled matches avoid long chords.

| Surplus difference at equal mean shortfall | Estimate | 95% site bootstrap |
|---|---:|---:|
| App versus previous count + daily percentage, at 2.904 short | **−4.844** | −8.813 to −2.131 |
| App versus previous count + same buffer, at 2.904 short | **−2.248** | −5.012 to −0.549 |
| First comparison before March 2020 (7,836 site-days) | −5.227 | −10.011 to −2.106 |
| First comparison from March 2020 (2,300 site-days) | −3.698 | −5.870 to −2.048 |
| Second comparison before March 2020 | −2.461 | −5.779 to −0.595 |
| Second comparison from March 2020 | −1.508 | −3.118 to −0.306 |
| App versus last 20 + daily percentage, at 2.904 short | −10.845 | −16.918 to −6.102 |

Quote both bold rows together. The first is the whole method against a simple kitchen habit. The second isolates the attendance estimate, so about half of the first comes from the buffer.

Limits of this result:

- Gains are uneven. Against the daily percentage, 29 of 32 comparable sites favored the app with a median of −1.17 portions. Against the same buffer, 22 of 34 did with a median of −0.28. Leaving out the single most influential site (539.5 diners on average) reduces the pooled differences to −3.21 and −1.18.
- On attendance error alone, the selector beat the previous count at only 13 of 34 sites. The mean difference of −0.73 diners has a 95% site interval of −1.90 to +0.003. Treat the point forecast as about as good as the last count.
- The advantage disappears when shortages must be very rare. At 19:1 (1.56 short) the app left 33.6 portions, more than the lag ridge or the buffered last 20 at a similar shortfall. At 9:1 (2.19 short), the highest setting in the app, it still left less than both.
- Equal shortfall means equal average portions short, not equal chances of running short or equal cost ratios.
- Swedish counts carry no event labels, so the event option is untested here. Finland has one site and 20 days and was not used.
- Matched differences describe the test period. They cannot show measured waste reduction, and plates are not grams.

The form of the buffer was chosen on 2017–2018 only (13,567 site-days). Keeping headcount errors in diners gave a 4:1 pinball loss of 4.423, against 4.536 when scaled by the square root of the crowd and 4.671 when scaled fully. The same order held at 2:1 and 9:1. This choice predates the rule that skips withheld days, which moved the 2019–2020 surplus by 0.001 portions.
