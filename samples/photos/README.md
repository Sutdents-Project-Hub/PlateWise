# Photo assist samples

In **Home → Dining out → Estimate from photos** or **Lab → Try a single dish**, select the matching before and after JPEGs from [pairs.csv](pairs.csv). On supported devices you can also take both photos from the same angle. Keep faces out. Enter the starting net food weight if you want grams. Choose **Estimate by colour** or download the optional model and choose **Identify and estimate**.

**Use sample photos** fetches one pair from the app host per press, cycling through IDs 531, 456 and 342. These files require a connection and are excluded from the offline precache. The result includes the measured percentage. Selecting your own file removes that comparison. In Dining, confirmation fills the form. Save only real records.

For station camera assistance, load the optional model, select a supported menu and point the camera at a dish photo displayed on another screen. Check the suggested dish manually and use a scale for weights. Screen reflections can affect recognition.

## Reading the data

- [pairs.csv](pairs.csv) lists Indonesian LeFood-Set IDs, normalized original labels, English glosses, filenames and food masses in grams. Both fraction columns run from 0 to 1. Multiply by 100 for percentages. Measured fraction is final mass divided by starting mass.
- The app models were refitted on all 514 pairs. These examples cannot establish accuracy. Compare measurements against **clip_outer_fraction**, the Python prediction from a fold that excluded the dish, on the original images. Use the [full evaluation](../../web/research/VISION.md) for performance claims. The selected subset is deliberately stratified.
- [dishes.csv](dishes.csv) contains international Open Images validation photos and credits. Categories are mapped human labels, sometimes noisy or referring to part of a scene. Fish includes seafood. Neither collection represents Taiwanese school lunches.

## Credits and reuse

All JPEGs were orientation-corrected, downscaled where necessary to a maximum long edge of 800 px, stripped of metadata and re-encoded at quality 85.

- Pairs and in-app copies from [LeFood-Set v1](https://doi.org/10.17632/cchsk79jkt.1) by Yuita Arum Sari, Yudi Arimba Wani and Atsushi Nakazawa under [CC BY 4.0 legal code](https://creativecommons.org/licenses/by/4.0/legalcode).
- [Open Images V7](https://storage.googleapis.com/openimages/web/download_v7.html) validation photos under [CC BY 2.0 legal code](https://creativecommons.org/licenses/by/2.0/legalcode) according to the attribution index. Keep the individual author, title and original page in dishes.csv with each photo. [Google's annotations](https://storage.googleapis.com/openimages/web/factsfigures.html) are under CC BY 4.0.

## Rebuild

From web/research with the research requirements installed, run `python vision_samples.py` after ingest and vision training. Use `--raw PATH` to read an existing id.zip and held.json elsewhere. Without held.json the prediction column is blank. Open Images files download over HTTPS into the local ignored .raw directory. The script regenerates the CSVs and JPEGs. Keep this guide in place.

Take 8 pairs at ≤10%, 14 strictly between 10% and 90%, then 8 at ≥90%. Prefer the least-used dish across all selections, then the nearest fraction to 5%, 50% or 95%, then the lowest ID. Use the first two sorted candidates per category from vision_external.py, three for rice, chicken and fish. For fish use the three prepared seafood scenes at positions 3, 6 and 8 in the sorted shortlist.

## Synthetic Taiwan lunch trays

[generated.csv](generated.csv) lists 12 AI-generated before/after pairs in generated/ for demonstrating a Taiwanese school lunch setting and practicing the upload workflow only. They depict multiple foods on a compartment tray, outside the single-dish assumption. **Never use these images to assess accuracy.** Low, medium and high are prompt instructions only. There are no measured masses or true fractions. The in-app button uses only measured LeFood-Set pairs.

OpenAI image_gen produced three 2-by-4 sheets. Its interface did not disclose the model version. The CSV records each exact prompt and row. The left and right tiles were exported as separate 512 × 384 JPEGs. The rebuild script leaves these synthetic assets untouched. Regenerating from prompts may produce different images.
