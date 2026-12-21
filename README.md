# PlateWise

A kilogram of rice left in the serving tray calls for a different decision than a kilogram scraped from plates. PlateWise helps students and cafeteria staff weigh both, decide how much to prepare, pass on safe surplus and test one change at a time.

## Try it locally

Install Node.js 24 and pnpm. On macOS, double-click [開啟展示.command](開啟展示.command). For a manual start, run these commands from the repository root.

```sh
cd web
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm preview --host 127.0.0.1 --port 4187 --strictPort
```

Open [PlateWise](http://127.0.0.1:4187). Stop the preview with Ctrl+C. Use the same address, port and browser profile to keep access to saved records. Close old tabs and reopen after a rebuild if the offline cache still shows the previous version.

The first visit opens in English with simulated meals. The language button switches to Traditional Chinese and remembers your choice. Open **Lab** for results on external datasets. On a phone it is the flask icon at the top. Public records never replace your own meals.

| View | Try this |
| --- | --- |
| Overview | Read waste per diner and the weekly finding, then register a 10-lunch trial. Open the finished demo trial to see its comparison and dates. |
| Lunch log | Record diners, prepared food, unserved food and plate waste in grams. Tick **weighed later** to keep a lunch out of results until its waste is on the scale. |
| Weighing station | Choose **Simulated**, tare, then add 120 g and 50 g. Each steady increase is logged once. Apply the totals to the lunch. A USB scale and camera assist are optional. |
| Feedback station | Collect anonymous votes on one device. Repeat votes are possible. |
| Forecast | Start from the estimated attendance or type your own count. Choose dishes and how costly running short would be. Compare the suggested preparation with the usual amount and its shortage risk. |
| Rescue | Match unserved food with nearby partners by time, storage, allergens and daily capacity. Reserve, hand over and correct the collected weight. Nothing is sent automatically. |
| Household | Log waste at home, use up a purchase in parts and get a shopping amount based on recent weeks. Dining out shows the last leftovers for a chosen restaurant branch. No location tracking. |
| Lab | Compare two photos of one dish, replay a Finnish school day, inspect the Swedish preparation simulation and search Taiwanese menus. |

PlateWise is designed for phones first and widens for tablets and desktops. Open Data settings to install it. Installation needs HTTPS or localhost, so a phone on the same Wi-Fi cannot install from the local preview. The USB scale works only in desktop browsers with Web Serial.

## Data and evidence

Use the top-right data settings to switch between simulated and local records, export lunch CSV or back up to JSON. Restore a matching backup into an empty local workspace. Keep shared cafeteria records and personal dining on separate devices or browser profiles. Omit names, contact details and identifiable photos. Never commit exports.

PlateWise is a local competition prototype. No deployment, cloud account, API key or backend is required. The app stays usable offline. Two buttons contact outside hosts, and only when pressed: the 91 MB photo model (Hugging Face and jsDelivr) and the weather lookup (Open-Meteo). Photos never leave the browser.

Public benchmarks measure prediction errors and simulated decisions. No school has tested PlateWise, so it makes no claim of measured waste reduction. Physical scales and competition eligibility also remain unconfirmed. The [pilot plan](docs/pilot.md) describes how a school would run the first test and check a scale.

- [Research results, attribution, licenses and reproducible training](web/research/README.md) cover Kuusisto et al., Malefors, Sari et al. and Taiwan’s Ministry of Education. The Swedish source is restricted to noncommercial use.
- [Preparation decisions](web/research/SUPPLY.md) and [photo estimates](web/research/VISION.md) give methods, errors and limits.
- [Three-minute demo and comparison with HLA Eco-OS](docs/competition.md)
- [Campus pilot and acceptance checks](docs/project-overview.md)
- [Architecture and model boundaries](docs/architecture.md)
- [Development commands](web/README.md) and [project profile](docs/project-profile.md)
