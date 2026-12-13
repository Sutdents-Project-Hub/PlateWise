# Architecture

PlateWise runs as a Vite, React and TypeScript offline PWA under `web/`. It has no server, remote database, runtime prediction API or Compose service.

## Local records

- **core.ts** validates one lunch per date, positive diner counts and integer grams. Unserved food plus plate waste cannot exceed preparation. Per-diner metrics divide total waste by total attendance. Missing factors suppress affected cost or carbon estimates. Dining reminders use the latest record per normalized restaurant and dish name.
- **main.tsx** separates demo and live records by origin and localStorage key. An empty workspace can restore a matching JSON backup. Legacy backups default to an empty forecast list. CSV exports repeat neither attendance nor votes after the first dish of each meal. Storage and votes are editable on the device.
- **Trial.tsx** groups meals by intervention. Match each to the nearest unused untreated lunch before the intervention began with identical menu and event status. Compare grams per diner and shortages. Selection and attendance changes limit causal interpretation.

## Forecasts and photos

- **forecast.ts** uses up to 60 earlier records for the same dish, excluding shortages after selecting the window. It predicts grams served per diner from prepared minus unserved mass. At least three usable records are required. After five records, rolling tests compare the historical mean with ridge regression using relative attendance, weekday and event status. The penalty is 1 with an unpenalized intercept. Use ridge only when at least three tests show lower mean absolute error and the event condition has been observed. These tests select a method. Independent future meals are needed to estimate performance.
- **Plan.tsx** stores a first prediction for today or later before the corresponding lunch. Enter expected diners and inspect the absolute difference from observed servings after logging. Shortages obscure unmet demand. Staff make the final supply decision.
- **photo.ts** compares a central 64-bin RGB histogram with locally confirmed menu examples. A suggestion requires at least two sampled candidate classes, intersection of at least 0.65 and lead of at least 0.12. This uncalibrated similarity cannot measure weight. Raw photos are discarded.
- **Research.tsx** loads a separate, read-only [public study](../web/research/README.md). Finnish coefficients replay published days. Sweden contributes aggregate counts and scores only. Independent photo regression estimates leftover share from two images processed locally. A measured starting weight is required for grams. No result enters the lunch log or alters supply decisions. Lunch autocomplete and Lab search share 500 original dish names from Taiwan. External source links require network access.
