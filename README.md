# EduSave

Repository: <https://github.com/abhinav38970-arch/edusave>. Published site: <https://abhinav38970-arch.github.io/edusave/>.

K-12 school energy and utility waste auditor for buildings reported to city benchmarking programs in Chicago, New York City, and Seattle. The file covers public, private, and religious schools. No paid API keys. The app runs in the browser.

## Proof of problem

Committee-verified file, retrieved 2026-12-11. **2,312** buildings, **257.6 million sq ft**. Campus aggregates, duplicate NYC buildings, and demolished or inactive Seattle rows are already removed.

| | Buildings | Above EPA site EUI 48.5 | Annual bill | Recoverable vs 48.5 | Recoverable vs own-city median | Avoidable CO₂e |
|---|---:|---:|---:|---:|---:|---:|
| All three cities | 2,312 | 1,818 (78.6%) | $392.8M | $86.6M | $43.1M | 276,724 t |
| Chicago | 543 | 493 (90.8%) | $100.6M | $25.2M | $10.6M | 104,023 t |
| New York City | 1,619 | 1,298 (80.2%) | $281.7M | $61.1M | $31.5M | 172,212 t |
| Seattle | 150 | 27 (18.0%) | $10.5M | $0.35M | $0.96M | 488 t |

Other checks from the same file: 746 of 2,285 scored buildings are below ENERGY STAR 50. Weather-normalized EUI is above 48.5 for 87.2% of Chicago and New York rows that report it, and for 82.6% of all three cities (2,271 rows). Own-city medians are Chicago **72.2**, New York City **64.3**, Seattle **35.4**.

$86.6M is about 866 teacher-years at a $100,000 fully loaded salary. That salary, a $300 Chromebook, and a $1,000 classroom budget are labeled assumptions in the app.

## Verified citations

1. “K-12 school districts spend over $8 billion nationwide on energy costs each year.” More than 30 percent of energy use goes to waste, and ten percent can be saved with low-cost measures. EPA ENERGY STAR, <https://www.energystar.gov/buildings/resources-audience/k-12-schools> (fetched 2026-12-11).
2. K-12 national median site EUI **48.5** kBtu/sq ft, source EUI **104.4**. ENERGY STAR Portfolio Manager technical reference, <https://portfoliomanager.energystar.gov/pdf/reference/US%20National%20Median%20Table.pdf> (parsed 2026-12-11).

No other national statistics are claimed.

## Screenshots

![Overview](docs/screenshots/landing.png)

![Waste explorer](docs/screenshots/explorer.png)

![Leak detector](docs/screenshots/leak-detector.png)

![Retrofit memo](docs/screenshots/retrofit-memo.png)

## Architecture

```mermaid
flowchart LR
  subgraph browser [Browser only]
    JSON[schools_benchmark.json]
    Explorer[Waste explorer]
    Leaks[Leak detector]
    Plan[Retrofit planner]
    JSON --> Explorer
    JSON --> Plan
    Leaks --> OLS[OLS on HDD and CDD]
    OLS --> MAD[Modified z-score]
  end
  Meteo[Open-Meteo archive] -. optional .-> Leaks
  Normals[Bundled degree-day normals] --> Leaks
```

GitHub Pages serves `dist/` at `/edusave/`. There is no backend.

## Run locally

```bash
npm ci
npm test
npm run build
npm run preview
```

Open `http://127.0.0.1:4173/edusave/`.

## Data and methodology

Sources, no API key:

- Chicago Energy Benchmarking, <https://data.cityofchicago.org/d/xq83-jr8c>
- NYC LL84 CY2021, <https://data.cityofnewyork.us/d/7x5e-2fxh>
- Seattle Building Energy Benchmarking, <https://cos-data.seattle.gov/d/teqw-tu6e> (`data.seattle.gov/2bpz-gwpy` returns 404)

Cleaning already applied in `src/data/schools_benchmark.json`:

- Latest reporting year per building, site EUI from 0 to 400, floor area at least 10,000 sq ft.
- **143 NYC campus / benchmarking-group parents dropped** so child buildings are not counted twice.
- **24 NYC duplicate building pairs dropped** (shared BIN, similar floor area, not siblings of the same campus). The more complete record was kept.
- **7 demolished or inactive Seattle rows dropped.**
- NYC `electricity_use_grid_purchase` is **already kBtu**. It is not multiplied by 3.412. The kWh field is `electricity_use_grid_purchase_1`. On 1,594 reconciled NYC rows, itemized fuels match site energy within 3%. Thirteen source rows itemize less than 97% of site energy and are tagged; twelve lack electricity or site energy. The gap is priced at $0.025/kBtu.
- Seattle site EUI is `(electricity_kbtu + naturalgas_kbtu) / floor area`. Steam is excluded. Weather-normalized EUI, ENERGY STAR score, and GHG are included when the city reported them.
- Bill = electricity kBtu × ($0.13 / 3.412) + gas kBtu × ($1.10 / 100) + residual kBtu × $0.025. If electricity plus gas exceeds site energy, those fuels are scaled down to site energy.
- `uncappedExcessKbtu` is energy above the benchmark. `recoverableKbtu` is the minimum of that excess and 30% of site energy. `recoverableCost` is `recoverableKbtu × costRate`. The old `excessKbtu` field is gone so the cap cannot disagree with the dollars.

Module 1 can switch the benchmark to the EPA median (48.5), weather-normalized EUI versus 48.5, or the building’s own city median. The default sort is site EUI divided by the city median, not raw dollars. Rows with site EUI under 8, NYC occupancy under 50%, or Seattle “Not Compliant” stay in the totals and can be hidden. Each row shows `dataYear`.

Module 2 fits `use per day ~ a + b·HDD/day + c·CDD/day` (base 65°F). Negative slopes are refit at zero. Collinear HDD and CDD keep the driver that tracks use. A month is flagged when the modified z-score `0.6745·(residual−median)/MAD` exceeds 3.5. If MAD is 0, the scale is the mean absolute deviation; if that is also 0, nothing is flagged. Regression requires 12 months. Unoccupied kW above 60% of occupied kW is called stuck HVAC. Open-Meteo is tried first and replaced by bundled monthly normals if it fails.

Module 3 prices five measures (HVAC setback 5–15% of site energy at $0.30/sq ft, LED at $1.50/sq ft and 8% of site energy, sensors at $0.40/sq ft and 3%, envelope at $2.50/sq ft and 12% of gas, low-flow plumbing at $0.15/sq ft, 4% of gas, and $0.05/sq ft-yr of water). Combined savings are `1 − ∏(1 − sᵢ)` and are capped at the building’s recoverable fraction. The memo prints and exports CSV and JSON.

## Limitations

These three cities are colder than the national school stock, so a gap versus 48.5 is not pure waste. That is why recoverable energy is capped at 30% and why the city-median and weather-normalized views exist. The planner is a screen, not an audit. Costs are planning rates, not tariffs. Benchmark filings are self-reported. Seattle’s site EUI leaves steam out. A few NYC fuel breakdowns do not add up to site energy in the city’s own file.

## DevWOC disclosure

This project was built with AI-assisted coding in Cursor for the Dev Winter of Creativity hackathon. The author set the product, the public data rules, the methodology, and the review. The committee-verified `schools_benchmark.json` and `verified_stats.json` are the numbers the app and tests lock to.

## Deploy

Pushing `main` runs `.github/workflows/deploy.yml`, which tests, builds, and publishes `dist/` to GitHub Pages for the `edusave` repository (`base: '/edusave/'`).
