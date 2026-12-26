# PlateWise

**School lunch waste comes in two kinds, and they need different fixes.** Food that was never served points to headcount and batch size. Food left on plates points to portions, menu or time to eat. A single total hides which one you have.

PlateWise is an offline phone app for school kitchens and the students who help them. Log the two apart, see what to change, get a suggested quantity for tomorrow's lunch and pass on food nobody touched.

**[Open the live demo](https://platewise-three-roan.vercel.app)**. It needs no account and starts with simulated lunches.

[Watch the demo · 2:12](docs/genhacks/video/Demo.mp4) · [Read the story](docs/devpost.md) · [Technical report](docs/genhacks/Technical_Report.pdf) · [English captions](docs/genhacks/video/Demo.srt)

![Campus overview with unserved food and plate waste shown apart, and four demo steps](docs/images/overview.png)

| Log two weights | See what to change | Plan the next lunch | A partner answers by link |
| --- | --- | --- | --- |
| ![Leftover log with a typed weight of 2700 grams](docs/images/log.png) | ![Finding that event days leave more food unserved](docs/images/finding.png) | ![Suggested rice for 90 diners after 20 students are away](docs/images/plan.png) | ![Partner page offering sweet potato rice, with buttons to accept or decline](docs/images/partner.png) |

All figures in the pictures are simulated.

It matters now because Taiwan bans feeding food waste to pigs from January 2027, and schools in cities such as Taipei and Tainan already record their lunch waste. [Why now, who decides and what exists already](docs/market.md) lists the sources. No school has used PlateWise yet, and all campus records in the demo are simulated.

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
| Overview | Follow the four demo steps. Compare unserved food with plate waste and read the weekly finding, then register a 10-lunch trial. Open the finished demo trial to see its comparison and dates. **School report** makes a one-page summary to print or copy. **Copy daily weights** gives a table to paste into the school's own spreadsheet or reporting form. |
| Lunch log | Record diners, prepared food, unserved food and plate waste in grams. Tick **weighed later** to keep a lunch out of results until its waste is on the scale. |
| Leftover log | Type the weight of food left on plates and food never served, such as 2700 g of rice. Record, then review and apply it to the lunch. No hardware is needed. An electronic scale and camera assist are optional. |
| Feedback station | Collect anonymous votes on one device. Repeat votes are possible. |
| Forecast | Start from the estimated attendance or type your own count. Enter how many students are **away that day** to subtract them from a regular day. Tick **School event** and choose how costly running short would be. Compare the suggestion with what was cooked and left at similar past lunches. |
| Rescue | Match unserved food with nearby partners by time, storage, allergens and daily capacity. **Ask this partner** makes a message with a link. The partner answers on their own phone without an account, and staff confirm the reply before anything is reserved. **Open partner view** lets one person try both sides. Nothing is sent automatically. |
| Household | Log waste at home, use up a purchase in parts and get a shopping amount based on recent weeks. Dining out shows the last leftovers for a chosen restaurant branch. No location tracking. |
| Lab | Compare two photos of one dish, replay a Finnish school day, inspect the Swedish preparation simulation and search Taiwanese menus. |

PlateWise is designed for phones first and widens for tablets and desktops. Open Settings to install it. Installation needs HTTPS or localhost, so use the live demo on a phone. A phone on the same Wi-Fi cannot install from the local preview. The optional USB scale works only in desktop browsers with Web Serial.

## Data and evidence

Use Settings at the top right to switch between simulated and local records, import past lunches from a spreadsheet, export lunch CSV or back up to JSON. Import works in Local data only. It reads a CSV file or pasted cells, including Big5 files and Minguo years, shows a preview first and never overwrites a saved date. Restore a matching backup into an empty local workspace. Keep shared cafeteria records and personal dining on separate devices or browser profiles. Omit names, contact details and identifiable photos. Never commit exports.

PlateWise is a competition prototype. The live demo is a set of static files on Vercel, rebuilt from `web/` whenever `main` is pushed. There is no backend, account, API key or language model service, and records stay in the visitor's browser. The app stays usable offline. Two buttons contact outside hosts, and only when pressed: the 91 MB photo model (Hugging Face and jsDelivr) and the weather lookup (Open-Meteo). Photos never leave the browser.

Public benchmarks measure prediction errors and simulated decisions. No school has tested PlateWise, so it makes no claim of measured waste reduction. Physical scales and competition eligibility also remain unconfirmed. The [pilot plan](docs/pilot.md) describes how a school would run the first test and check a scale.

- [Research results, attribution, licenses and reproducible training](web/research/README.md) cover Kuusisto et al., Malefors, Sari et al. and Taiwan’s Ministry of Education. The Swedish source is restricted to noncommercial use.
- [Preparation decisions](web/research/SUPPLY.md) and [photo estimates](web/research/VISION.md) give methods, errors and limits.
- [Judge path, questions and comparison with HLA Eco-OS](docs/competition.md) and [Devpost project story](docs/devpost.md)
- [Market research from public sources](docs/market.md) and [optional user test questions](docs/user-tests.md)
- [Campus pilot and acceptance checks](docs/project-overview.md)
- [Architecture and model boundaries](docs/architecture.md)
- [Development commands](web/README.md) and [project profile](docs/project-profile.md)

## License

The source code is under the [MIT License](LICENSE). Photos, public data and results derived from them keep their own terms, listed with [the photos](samples/photos/README.md) and [the research](web/research/README.md). The Swedish data allows noncommercial use only.
