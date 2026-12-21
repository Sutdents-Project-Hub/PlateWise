# Optional on-device photo estimates

## Reproduce

Run in `web/research` after the [Python 3.11 setup and ingest](README.md#reproduce-locally) and the web install. Use the updated requirements. Each step consumes the previous outputs. Node must resolve Playwright with Chromium installed (set `NODE_PATH` to the external node_modules directory if needed). The measured run used Playwright 1.66.0-alpha-2026-11-18 and Chromium 159.0.8154.6.

```sh
export OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=1
.venv/bin/python vision_embed.py
.venv/bin/python vision_train.py
.venv/bin/python vision_dishes.py
.venv/bin/python vision_external.py
.venv/bin/python browser_inputs.py --vision | node browser_check.mjs --vision
```

Leave out both `--vision` flags to replay the original Chromium benchmark. Downloads, embeddings and held-out heads stay under ignored `.raw/`. Keep this directory until all steps finish. Verify SHA-256 before changing pins. The single-thread browser pass decodes 1,028 photos and can take several minutes. The check feeds the worker local pinned files through intercepted requests, forces WASM and fails if the mean absolute difference exceeds one point.

## Paired leftover share

Use the same 514 pairs and five unshuffled scikit-learn GroupKFold splits by 34 dish labels as [train.py](train.py). [LeFood-Set v1](https://doi.org/10.17632/cchsk79jkt.1), Yuita Arum Sari, Yudi Arimba Wani and Atsushi Nakazawa, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Starting and final masses define the target. Only photos enter the predictor.

Average integer pixel bins over the full image to 224 × 224, apply model-specific RGB normalization and L2-normalize projected CLIP or DINOv2 CLS embeddings. Fit ridge on after minus before, after, cosine and squared cosine. Within each outer training split, minimize pooled absolute error over four inner dish-grouped folds, four feature weightings, four ridge penalties and three slopes around 50%. Clip to [0, 1]. Report each encoder separately. CLIP serves both tasks with one download. DINOv2 was more accurate for share alone.

Use the selected configuration’s 80th percentile absolute inner out-of-fold residual as a symmetric radius, clipping endpoints to [0, 1]. This empirical calibration reuses inner selection data and weights photos equally. It offers no formal guarantee for unseen dishes. Report coverage only on outer tests. The shipped CLIP head repeats selection and calibration over the full data after evaluation. Its radius is 17.09 points.

| Method | MAE (points) | Fold MAE range | Misses over 30 points | Coverage |
| --- | ---: | ---: | ---: | ---: |
| Training median | 35.70 | | | |
| Colour trees, Python | 19.09 | 12.75–26.39 | 125/514 (24.32%) | |
| Colour trees, Chromium | 19.42 | | 123/514 (23.93%) | |
| DINOv2 small, Python | 8.25 | 7.53–9.30 | 34/514 (6.61%) | 406/514 (78.99%) |
| CLIP B/32, Python | 9.40 | 7.60–11.97 | 41/514 (7.98%) | 418/514 (81.32%) |
| CLIP B/32, Chromium | 9.40 | 7.60–11.97 | 41/514 (7.98%) | 418/514 (81.32%) |

[Chromium results](../src/vision/browser.json) differ from [Python](../src/vision/scores.json) by 0.000072 points on average and 0.000673 at most per pair. With measured starting mass the Chromium MAE is 7.15 g. The mean Python interval width is 24.75 points. These results describe WASM on this corpus. WebGPU and different decoders may differ.

## Where CLIP misses

[Generated segments](../src/vision/scores.json) use the measured mass ratio only for reporting after all outer predictions. The two extremes account for 342 of 514 pairs. Overall MAE understates the difficulty of estimating partial portions. Bias is prediction minus measurement, in percentage points.

| Measured share | Pairs | Python MAE | Bias | Misses over 30 points | Covered by 80% range |
| --- | ---: | ---: | ---: | ---: | ---: |
| ≤10% | 239 | 2.90 | +2.33 | 5 | 229/239 |
| >10% and <90% | 172 | 17.05 | +2.94 | 24 | 110/172 |
| ≥90% | 103 | 11.71 | −10.00 | 12 | 79/103 |

We tested a correction for partial portions with the same nested grouped splits. Within each outer training fold, group the selected configuration’s inner out-of-fold **predictions** into fixed 10-point bins. Add the median measured-minus-predicted residual for that bin to each outer prediction and clip to [0, 1]. Use zero for empty bins. Keep the original interval radius for this diagnostic. No outer outcomes determine a correction.

Overall MAE declined from 9.40 to 9.32 points, but large misses rose from 41 to 51. Middle MAE rose from 17.05 to 17.91 points, with 32 large misses instead of 24. Middle coverage fell to 103/172. We retained the original head and ranges. This exploratory comparison needs independent replication.

## Zero-shot dish suggestions

Freeze two English templates per class and average unit text vectors offline. The 32 bilingual labels cover common lunch foods including the demo menu and [Hsinchu entries](README.md#sources-and-adaptations). Score the before image by cosine. Abstain below 0.20 or a lead of 0.015, with fewer than two matches or an incompletely supported menu. Keep up to three candidates for manual review. These thresholds are fixed heuristics. No dish classifier fitting, photo prototypes, prompt selection or threshold tuning used either test. CLIP pretraining overlap is unknown.

[Open Images V7](https://storage.googleapis.com/openimages/web/download_v7.html) validation is independent of all share training. Use human positives from Google’s [CC BY 4.0 annotations](https://storage.googleapis.com/openimages/web/factsfigures.html) and only images marked [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) in the attribution index. In each of 11 mapped categories, take the first ten sorted IDs or all if fewer, excluding images with multiple mapped positives. Preserve the original authors and landing URLs locally in the index. The [upload sample pack](../../samples/photos/README.md) distributes resized examples with credits and includes three LeFood-Set pairs for the online sample button. These pairs were used for fitting. Use outer-fold predictions for evaluation. Labels can describe one item in a larger scene.

Separately map Indonesian LeFood-Set before images to nine coarse categories, including both nasi and tim as rice. The share experiment uses these pairs, but its head is never involved in recognition. Exclude 144 unmapped images from ranking accuracy and audit them separately. Neither source measures performance in Taiwanese cafeterias.

| Test | Top 1 | Top 3 | Answered | Correct among answers |
| --- | ---: | ---: | ---: | ---: |
| Open Images, five | 98.06% | 100% | 96/103 | 96/96 |
| Open Images, 32 | 70.87% | 93.20% | 61/103 | 55/61 |
| Indonesia, five | 76.22% | 96.76% | 230/370 | 202/230 |
| Indonesia, 32 | 54.59% | 80.54% | 55/370 | 35/55 |

Five-item menus simulate a known choice with four random distractors from mapped classes (NumPy seed 42). For unmapped items draw five distractors. Even then the model suggested a name for 50/144 with a menu and 26/144 with all labels. Always confirm. Use scales for actual records.

## Runtime and licenses

[CLIP ViT-B/32 ONNX](https://huggingface.co/Xenova/clip-vit-base-patch32) uses the [OpenAI MIT license](https://github.com/openai/CLIP/blob/main/LICENSE), copyright 2021 OpenAI. [Xenova DINOv2 small](https://huggingface.co/Xenova/dinov2-small) converts [Meta’s Apache-2.0 weights](https://huggingface.co/facebook/dinov2-small) for comparison only. Runtime pins and hashes are in [assets.ts](../src/vision/assets.ts). Research pins are in the vision Python scripts. No third-party weights ship in Git.

The optional button downloads 90,562,216 bytes including the Q4 encoder, config and ONNX Runtime Web files from Hugging Face and jsDelivr. Hosts can see download requests. Photos and menu names stay local. Cache Storage can be cleared or evicted. The PWA precaches the worker code. The worker checks file hashes, prefers WebGPU and restarts on WASM if needed. Cancel terminates the worker. Colour trees remain available without the download. One dish, the same framing and similar lighting are assumed. The callback returns fractions in [0, 1], with null bounds for colour and null dish for abstentions. It never saves data.


[The shared client](../src/vision/client.ts) serializes photo pairs and camera frames in one worker per tab. The station offers the same explicit download or cached load as the Lab and Dining. Without a ready model or a menu, station recognition returns no dish and makes no request. Its score is a cosine similarity, not a probability. Cached loads and WASM retries cannot download missing files. A service worker must control the page for lazy chunks to work offline. Reload after the initial online installation.

Dining loads photo assist on demand. Confirmation fills an editable dish when known and rounds the leftover share to an integer percent. Only the separate save action writes a visit. Lunch logging no longer teaches histograms. Existing backups keep their legacy samples.
