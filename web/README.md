# PlateWise web

Use Node.js 24 and pnpm in this directory. No secrets, environment variables or Python installation are required to run the app.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev
```

Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` before delivery. Use `pnpm preview --host 127.0.0.1 --port 4187 --strictPort` for an offline test. Open [the preview](http://127.0.0.1:4187) online once to populate the cache, then reload offline. Stop with Ctrl+C. Reopen all tabs after rebuilding to activate updated service workers.

The entry point in src/main.tsx owns navigation, language and storage. See [architecture](../docs/architecture.md) for the file behind each feature. The slow trial simulation runs only with `VITE_REVIEW_SIM=1 pnpm test`. The app icon in public/ is original artwork.

## Look

The colors come from tomato and egg, a school lunch staple. Egg yellow always means unserved food and tomato red always means plate waste, on every page and chart. Do not use either for anything else. Deep green marks actions and good news, and crimson marks errors. Every color has a label or a number beside it.

The app icon is an empty plate that smiles, with the two kinds of waste as its eyes. Use Lucide icons in the interface, never emoji. The tokens are at the top of src/style.css, and src/kinds.tsx draws the shared marks for both kinds of waste.

Show a picture first, then a chart, then words. src/pictures.tsx holds the food, plate faces and scenes, all drawn for this app. Food keeps its natural colors and never stands for a number. src/food-kind.ts picks the drawing from the dish name in either language, and an unknown name gets a plain covered dish. The name always appears beside the drawing or is read out by screen readers, so a wrong drawing never hides which dish it is.

See [research](research/README.md), [preparation](research/SUPPLY.md) and [photos](research/VISION.md) for optional Python training and Chromium validation. Keep the generated JSON files separate from raw data and hand-written formatting changes.
