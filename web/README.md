# PlateWise web

Use Node.js 24 and pnpm in this directory. No secrets, environment variables or Python installation are required to run the app.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev
```

Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` before delivery. Use `pnpm preview --host 127.0.0.1 --port 4187 --strictPort` for an offline test. Open [the preview](http://127.0.0.1:4187) online once to populate the cache, then reload offline. Stop with Ctrl+C. Reopen all tabs after rebuilding to activate updated service workers.

The entry point in src/main.tsx owns navigation, language and storage. See [architecture](../docs/architecture.md) for the file behind each feature. The slow trial simulation runs only with `VITE_REVIEW_SIM=1 pnpm test`. The campus illustration and icons in public/ are original SVG artwork and derivatives.

See [research](research/README.md), [preparation](research/SUPPLY.md) and [photos](research/VISION.md) for optional Python training and Chromium validation. Keep the generated JSON files separate from raw data and hand-written formatting changes.
