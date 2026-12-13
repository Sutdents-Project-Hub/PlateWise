# Public data lab

The parent app at commit `36f4250` predicts food **served per dish** using a local lunch log. None of these data sources measures that target. These are independent tasks. Do not join schools by date across countries, overwrite the demo or infer a reduction caused by the app.

## Reproduce locally

Run in this directory with Python 3.11, curl and an internet connection on the first run.

```sh
python3.11 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python ingest.py
```

The importer verifies 26 files against SHA-256 in sources.json, reads workbooks and images without executing file content and writes .raw/normalized.json. Do not commit downloaded records, images, identifiers, the environment or raw model objects. A changed checksum requires source review, including when publishers repackage archives.

## Sources and adaptations

- **Finland** — Arja Kuusisto, Jenni Latva and Ella Wilén, [Food waste dataset: secondary school in Finland 2024–2025](https://doi.org/10.5281/zenodo.20825233), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Recalculate grams per diner from PW g and DINERS. Kitchen and serving waste are combined in KSW. The missing KSW value on September 2 does not affect plate waste.
- **Sweden** — Christopher Malefors, [Data of guest attendance in Swedish public catering from 2010 to 2020, v2](https://doi.org/10.17632/4zr5dwnbbv.2), [CC BY-NC 3.0](https://creativecommons.org/licenses/by-nc/3.0/). Noncommercial research only. The attendance proxy counts plates. Ignore empty or nonpositive totals. Exclude all ambiguous positive records sharing a canteen and date. Do not distribute source rows or fitted Swedish parameters. Recheck permitted use before commercial use or external distribution.
- **Taiwan** — Ministry of Education, [Hsinchu County 2018 lunch menus](https://data.gov.tw/dataset/88379), [Open Government Data License 1.0](https://data.gov.tw/license). Use the downloadable archive of the [campus platform](https://data.gov.tw/dataset/98339). Count each dish once per school and date. Exclude blanks and the generic seasoning entry. Preserve original dish names. Frequency does not measure popularity or waste.
- **Indonesia** — Yuita Arum Sari, Yudi Arimba Wani and Atsushi Nakazawa, [LeFood-Set v1](https://doi.org/10.17632/cchsk79jkt.1), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Use complete before/after pairs, exclude impossible weights and check for identical image files. No original photographs are bundled.

## Evaluation protocol selected before fitting

1. Finland. Freeze a ridge regression on the first 135 school days using menu ID and weekday. Test on the final 20 intervention days against the training mean. Primary analysis drops March 17 (inconsistent rate) and April 7 (inconsistent kg and g). Report sensitivity across all 20 using PW g. The intervention is a distribution change.
2. Sweden. Fit a global ridge on positive service days through 2018. Predict the next observed service day in 2019–2020 from each site's prior counts and calendar features. Compare against trailing 20- and 5-observation means. Earlier test outcomes may enter later lag windows, never earlier predictions. No target-day guest counts as inputs.
3. Indonesia. Estimate leftover share from the pair of photos. Compare an ensemble of randomized regression trees to the training median share. Hold out entire dish classes with five grouped folds. Only for converting shares to grams, use measured starting grams. No after-weight or observer score as an input.
4. Taiwan. Index dish names, without imputing weights. These records contain no labels for a waste predictor.

Use mean absolute error (MAE). A lower value is better. Publish all outcomes including failures.
