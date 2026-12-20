# Preparation decisions

## Local planning

For each dish take the last 60 earlier servings. A lunch-wide shortage flag makes every dish a potential lower bound. Exclude those dates from fitting, calibration and scoring. Retain the largest observed shortage-day take per diner as a preparation floor, scaled to expected attendance. This can overprotect unrelated dishes and still miss unmet demand. Risk estimates can be optimistic.

Predict grams taken per diner (prepared minus unserved, including food later scraped from plates). Start with the mean after three usable lunches. Compare separate ridge slopes for event, attendance, weekday match, exact normalized menu match, high and rain. Center and scale from earlier available observations only, with unit penalty and no intercept penalty. Skip missing, constant and out-of-range predictors. After five lunches, accumulate each candidate's reduction in total absolute error in grams against the mean. Choose the largest positive gain with at least three eligible trials, otherwise use the mean. Attendance still converts per-person estimates to totals. Historical weather and counts are observed covariates, so conditional errors omit forecast input uncertainty.

Predict each date before updating scores. From five signed per-person errors onward, use absolute error rank ceil(0.8 × (n + 1)) for a symmetric approximate 80% range, rounded outward. Scale signed errors to expected diners, add forecast grams and clip at zero. Select empirical quantile r/(1+r) at shortage cost r, default 4. Floor at forecast and shortage evidence, then round up to a batch. Report average positive excess and fraction exceeding preparation across these scenarios. No coverage guarantee under changing menus or attendance. Staff decide.

Replay evaluates eligible dates among the latest 30 servings with known menu and event, no target weather, and mean attendance of the five prior servings. Treat logged take as fixed demand. Compare surplus plus r times shortfall. Portion changes or substitutions could change take.

Manual weather works offline. A tap sends only coarse city coordinates and date as location and time inputs to [Open-Meteo](https://open-meteo.com/en/docs), requesting daily maximum temperature (°C) and rain (mm) in local time. The provider sees network metadata. [Free API terms](https://open-meteo.com/en/terms) restrict use to noncommercial projects. Weather data by Open-Meteo under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## External attendance proxy

After [ingestion and source checks](README.md), run `OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 .venv/bin/python supply.py` here to regenerate [aggregate results](../src/supply/evidence.json). Optional argument points to the normalized cache directory. Finland uses DINERS on all 20 intervention dates, independent of waste-field inconsistencies. Sweden uses positive, unambiguous plate counts by site in 2019–2020. See [Kuusisto, Latva & Wilén, CC BY 4.0](https://doi.org/10.5281/zenodo.20825233) and [Malefors, CC BY-NC 3.0](https://doi.org/10.17632/4zr5dwnbbv.2). No Swedish records or fitted parameters ship. Western Finland and author affiliation do not establish a school city. Swedish sites lack verified city mapping. No historical weather join or external weather claim.

Assume one portion per guest. At each site predict from the previous 20 services or their same-weekday subset (fallback to all 20). Require five earlier errors, excluding 20 additional Swedish site-days relative to the attendance study. Apply the same interval rank and 4:1 decision to up to 60 earlier count errors per method, rounding up to whole portions, with no censor flags available. Score each site-day equally. Pinball loss at 0.8 equals (surplus + 4 × shortage) / 5. Coverage measures the point forecast interval before buffering.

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

## Matched shortfall protocol (specified before the comparison)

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

- **Primary** (34 Swedish sites, 10,136 site-days). At 2.589 portions short, mean plus rolling buffer left 21.411 portions versus 25.848 interpolated for fixed, a difference of **−4.438** (95% site bootstrap interval −6.322 to −2.314). The direct 4:1 comparison has different shortfalls. Matching interpolates between fixed 4:1 and 9:1 outcomes.
- Lag ridge improved point MAE from 18.926 to 13.080 portions. With a buffer it left more unmet demand than the buffered mean at 4:1. At its own 2.798 shortfall, surplus differences were −6.282 versus the interpolated buffered mean (−11.301 to −1.388) and −10.059 versus fixed (−15.516 to −4.440). All three intervals used 2,000 supported draws each. They omit training uncertainty and cross-site shocks.
- Finland's rolling rule lost to fixed on 4:1 pinball (12.280 versus 12.080). At 2.750 short, the interpolated surplus difference was −0.575 portions. This small sample cannot establish a reliable advantage.

The JSON frontier arrays contain [mean surplus, mean shortfall] in cost-ratio order. Interpolated comparisons represent mixtures of policies. They do not guarantee a particular fixed percentage achieves that outcome.

## Dish forecast regression check

Run `python3 supply_demo.py` here with Node 24, web dependencies and Git history available. Replaying the **simulated** 24-lunch demo after eight warm-up dates gives 16 dates × 4 dishes = 64 paired predictions. The historical mean versus multi-feature ridge selector (559046b) had 308.6875 g MAE per dish-serving. The single-feature selector (803b642) had 204.953125 g. Keep the single-feature version on this evidence. This check supplies observed attendance, menu, event and weather and cannot establish real-world accuracy. Finland supplies attendance, weekday and menu IDs, but plate waste and combined kitchen/serving waste cannot recover grams taken per dish. No valid Finnish dish-target comparison was possible.
