# PlateWise

A kilogram of rice left in the serving tray calls for a different decision than a kilogram scraped from plates. PlateWise helps students and cafeteria staff weigh both, ask diners what happened and check the next lunch against an earlier forecast.

## Try it locally

Install Node.js 24 and pnpm. On macOS, double-click [開啟展示.command](開啟展示.command). For a manual start, run these commands from the repository root.

```sh
cd web
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm preview --host 127.0.0.1 --port 4187 --strictPort
```

Open [PlateWise](http://127.0.0.1:4187). Stop the preview with Ctrl+C. Use the same address, port and browser profile to keep access to saved records. Close old tabs and reopen after a rebuild if the offline cache still shows the previous version.

The first visit opens in English with simulated meals. The language button switches to Traditional Chinese and remembers your choice. Open **Lab** for results on external datasets. Public records never replace your own meals.

| View | Try this |
| --- | --- |
| Overview | Open a bar to inspect a lunch. Compare matched meals and check shortages below the chart. |
| Lunch log | Record diners, prepared food, unserved food and plate waste in grams. Search the original Hsinchu dish names. |
| Feedback | Collect anonymous votes on one device. Repeat votes are possible. |
| Forecast | Save the first forecast before adding a lunch. Compare it with the amount served later. |
| Dining out | Select a branch to see a reminder. Log 0% left for the same dish to clear it. No GPS or push notifications. |
| Lab | Replay a Finnish school day, compare Swedish attendance forecasts, try two dish photos and search Taiwanese menus. |

## Data and evidence

Use the top-right data settings to switch between simulated and local records, export lunch CSV or back up to JSON. Restore a matching backup into an empty local workspace. Keep shared cafeteria records and personal dining on separate devices or browser profiles. Omit names, contact details and identifiable photos. Never commit exports.

PlateWise is a local competition prototype. No deployment, cloud account, API key or backend is required. The public benchmarks measure prediction errors. A local field trial and competition eligibility remain open.

- [Research results, attribution, licenses and reproducible training](web/research/README.md) cover Kuusisto et al., Malefors, Sari et al. and Taiwan’s Ministry of Education. The Swedish source is restricted to noncommercial use.
- [Three-minute demo and comparison with HLA Eco-OS](docs/competition.md)
- [Campus pilot and acceptance checks](docs/project-overview.md)
- [Architecture and model boundaries](docs/architecture.md)
- [Development commands](web/README.md) and [project profile](docs/project-profile.md)
