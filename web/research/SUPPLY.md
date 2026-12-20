# Preparation decisions

## Local planning

For each dish take the last 60 earlier servings. A lunch-wide shortage flag makes every dish a potential lower bound. Exclude those dates from fitting, calibration and scoring. Retain the largest observed shortage-day take per diner as a preparation floor, scaled to expected attendance. This can overprotect unrelated dishes and still miss unmet demand. Risk estimates can be optimistic.

Predict grams taken per diner (prepared minus unserved, including food later scraped from plates). Start with the mean after three usable lunches. Compare separate ridge slopes for event, attendance, weekday match, exact normalized menu match, high and rain. Center and scale from earlier available observations only, with unit penalty and no intercept penalty. Skip missing, constant and out-of-range predictors. After five lunches, accumulate each candidate's reduction in total absolute error in grams against the mean. Choose the largest positive gain with at least three eligible trials, otherwise use the mean. Attendance still converts per-person estimates to totals. Historical weather and counts are observed covariates, so conditional errors omit forecast input uncertainty.

Predict each date before updating scores. From five signed per-person errors onward, use absolute error rank ceil(0.8 × (n + 1)) for a symmetric approximate 80% range, rounded outward. Scale signed errors to expected diners, add forecast grams and clip at zero. Select empirical quantile r/(1+r) at shortage cost r, default 4. Floor at forecast and shortage evidence, then round up to a batch. Report average positive excess and fraction exceeding preparation across these scenarios. No coverage guarantee under changing menus or attendance. Staff decide.

Replay evaluates eligible dates among the latest 30 servings with known menu and event, no target weather, and mean attendance of the five prior servings. Treat logged take as fixed demand. Compare surplus plus r times shortfall. Portion changes or substitutions could change take.

Manual weather works offline. A tap sends only coarse city coordinates and date as location and time inputs to [Open-Meteo](https://open-meteo.com/en/docs), requesting daily maximum temperature (°C) and rain (mm) in local time. The provider sees network metadata. [Free API terms](https://open-meteo.com/en/terms) restrict use to noncommercial projects. Weather data by Open-Meteo under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## External attendance proxy

After [ingestion and source checks](README.md), run `python3 supply.py` here to regenerate [aggregate results](../src/supply/evidence.json). Optional argument points to the normalized cache directory. Finland uses DINERS on all 20 intervention dates, independent of waste-field inconsistencies. Sweden uses positive, unambiguous plate counts by site in 2019–2020. See [Kuusisto, Latva & Wilén, CC BY 4.0](https://doi.org/10.5281/zenodo.20825233) and [Malefors, CC BY-NC 3.0](https://doi.org/10.17632/4zr5dwnbbv.2). No Swedish records or fitted parameters ship. Western Finland and author affiliation do not establish a school city. Swedish sites lack verified city mapping. No historical weather join or external weather claim.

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
