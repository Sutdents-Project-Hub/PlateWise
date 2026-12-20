# Public data lab

The parent app at commit `36f4250` predicts food **served per dish** using a local lunch log. None of these data sources measures that target. These are independent tasks. Do not join schools by date across countries, overwrite the demo or infer a reduction caused by the app.

Two later studies build on these sources. [SUPPLY.md](SUPPLY.md) turns attendance into preparation decisions. [VISION.md](VISION.md) replaces the color model below with CLIP features.

## Reproduce locally

Run in this directory with Python 3.11, curl and an internet connection on the first run.

```sh
python3.11 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python ingest.py
OPENBLAS_NUM_THREADS=1 .venv/bin/python train.py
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

## Results

[Generated scores](../src/research/report.json) include the manifest digest, sample counts, per-year Swedish scores, Finnish daily predictions and Indonesian folds. All values below are mean absolute errors, so smaller is better.

| Prediction | Held out | Reference | Fitted model |
| --- | --- | ---: | ---: |
| Plate waste, g per diner | Finland, 18 consistent days | 7.50 | 4.82 |
| Plate waste, g per diner | Finland, all 20 days | 7.34 | 4.49 |
| Attendance, plates per service day | Sweden, 10,156 site-days | 18.96 (20 days), 14.43 (5 days) | 13.18 |
| Leftover share, percentage points | Indonesia, 514 pairs | 35.70 | 19.09 |
| Leftover mass given starting mass, g | Same 514 pairs | 26.36 | 17.84 |

- Finland covers one secondary school. Train through March 14, 2025. Evaluate March 17 to April 11. The menu and weekday ridge (penalty 5) still misses April 3 by over 12 g per diner. The model cannot identify the effect of an intervention.
- Sweden has 64,270 positive rows. Exclude 3,202 ambiguous records, then reserve each site's first 20 observations for history. Train on 50,232 site-days through 2018. Test from January 2019 to June 2020. The ridge (penalty 20) predicts a ratio to the previous 20-day mean using counts, variability, gaps and calendar features. It beats that mean at 29 of 34 sites. Error rises from 12.55 in 2019 to 14.37 in 2020. Closed days and unknown sites are outside this test.
- LeFood-Set has 678 spreadsheet records. Exclude 154 incomplete image pairs and 10 impossible weights. Use 45 color, texture and change features on paired 64 × 64 images. Across five folds grouped by 34 food labels, model error ranges from 12.75 to 26.39 points. The bundled 64-tree Extra Trees estimator is refit on all 514 after evaluation. The scores describe held-out folds with Pillow preprocessing. Browser decoding and resizing can differ. Lighting, backgrounds and food types may change accuracy. Always weigh food for the lunch log.
- Hsinchu County has 140,007 raw rows in 2018 and 131,163 distinct dish entries across 24,620 school-days at 131 schools after filtering. The app includes 500 of 15,201 distinct names in the original language.

The scripts generate three JSON files under `web/src/research/`. Repeat both commands and compare with `git diff -- ../src/research` from here. Two runs on the development machine produced identical SHA-256 digests. Raw downloads and the Python environment can be removed after reproduction. The app runs from the committed files.

### Optional check in Chromium

With Node 24, web dependencies and Playwright with Chromium available to Node, run in this directory after ingesting. If Playwright is external, point NODE_PATH at its node_modules directory.

```sh
OPENBLAS_NUM_THREADS=1 .venv/bin/python browser_inputs.py | node browser_check.mjs
```

This refits the five training folds and sends their trees and held-out photos over a local pipe. Chromium executes the same TypeScript functions as the Lab. No images are uploaded. The check updates [browser results](../src/research/browser.json). In Chromium 159.0.8154.6, the 514 held-out predictions averaged **19.42 percentage points** absolute error and **18.08 g** given measured starting weights. The browser and Python predictions differed by 2.11 points on average. **123 of 514** browser estimates missed by more than 30 points. This is a prototype for exploring uncertainty. Keep scale measurements as ground truth.
