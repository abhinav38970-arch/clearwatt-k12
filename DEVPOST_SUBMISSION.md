# ClearWatt — Devpost submission

**Tagline:** K-12 school energy and utility waste auditor

**Track:** Sustainability / resource optimization

## Inspiration

EPA ENERGY STAR says K-12 districts spend over $8 billion a year on energy and that more than 30 percent of that use goes to waste (<https://www.energystar.gov/buildings/resources-audience/k-12-schools>). The national median K-12 site EUI is 48.5 kBtu per square foot (<https://portfoliomanager.energystar.gov/pdf/reference/US%20National%20Median%20Table.pdf>). City benchmarking files already name the buildings. They are hard to read as a school-board decision.

## What it does

ClearWatt loads **2,312** K-12 school buildings reported to Chicago, New York City, and Seattle — public, private, and religious — and turns them into three tools:

1. **Waste explorer.** 1,818 buildings (78.6%) sit above the EPA median. Reported bills are **$392.8 million a year**. A 30% cap on excess use leaves **$86.6 million a year** and **276,724 metric tons of CO₂e** that a screen can defend. Against each city’s own median the recoverable figure is **$43.1 million**. Weather-normalized EUI is still above 48.5 for **87.2%** of Chicago and New York rows that report it (82.6% across all three cities). The list ranks buildings by EUI versus their city median, not by raw dollars, and it shows the data year plus quality flags.
2. **Leak detector.** Upload a year of electricity and gas, or open a built-in Whitney Young, Seattle boiler, or NYC chiller profile. Use is weather-normalized per billing day against heating and cooling degree days. Modified z-scores flag the months, with an offline climate-normal fallback.
3. **Retrofit planner.** Five K-12 measures ranked by simple payback. Stacked savings are multiplicative and capped at the recoverable share. One click writes a principal / school-board memo (print, CSV, JSON).

No paid keys. The page works offline after load; Open-Meteo is optional.

## How we built it

Vite, React, TypeScript, Tailwind, Recharts, Vitest. The committee-verified `schools_benchmark.json` is bundled. NYC campus parents (143), duplicate BIN pairs (24), and demolished or inactive Seattle rows (7) are already out. NYC grid electricity is kept in kBtu — it is not multiplied by 3.412. GitHub Actions publishes `dist/` to GitHub Pages at `/clearwatt-k12/`.

## Challenges

NYC publishes both a kBtu field and a kWh field. Treating the kBtu field as kWh overstated bills. Campus totals double-count their own schools. Seattle has no single “site EUI” history in the older extract, so site EUI stays `(electricity + gas) / floor area`, while weather-normalized EUI, score, and GHG are now kept when the city sent them. A national median in a cold climate is the wrong denominator, so the app shows that comparison beside the city median and the weather-normalized EUI.

## Accomplishments

The banner, the tests, and `verified_stats.json` match to the dollar: 2,312 schools, 78.6% above 48.5, $392,760,004 in bills, $86,587,531 recoverable, 276,724 t CO₂e.

## What’s next

A district login is intentionally out of scope. Next would be interval meters from a real building automation system and a reviewed utility tariff, still without a paid key.

## AI-assisted coding disclosure

Built with AI-assisted coding in Cursor for Dev Winter of Creativity. The author directed the product, the public-data rules, the methodology, and the review. The verified dataset is the source of the published totals.

## 90-second demo script

- **0:00** “School districts spend $8 billion a year on energy. EPA says more than 30 percent is wasted.”
- **0:10** Banner: 2,312 real benchmarking buildings, 1,818 over the EPA median, $86.6 million a year recoverable, 276,724 tons. These files include private and religious schools, not only public ones.
- **0:25** Switch to the same-city median. Chicago’s own median is 72.2, not 48.5, and recoverable dollars fall to $43.1 million. The list is sorted by EUI versus that city median. Mow Hall is first, not the largest bill.
- **0:40** Search Whitney Young CPS. Site EUI 154, ENERGY STAR 3, about $429,000 a year, roughly four teacher-years at $100,000.
- **0:55** Open the Whitney sample in the leak detector. January electricity and the overnight baseload are flagged. Mention the offline degree-day fallback.
- **1:10** Planner: HVAC setback pays back before the envelope. Stacked savings are multiplicative and capped. Open the action memo.
- **1:25** “Real city data, no API keys, open source.”
