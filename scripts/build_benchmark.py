#!/usr/bin/env python3
"""Rebuild the ClearWatt school benchmark from the bundled extract + city feeds.

The checked-in file at src/data/schools_benchmark.json is the app's source of
truth. Re-run this only when refreshing public data (network required):

  python3 scripts/build_benchmark.py

Rules baked into the output (DevWOC data audit):
- Drop NYC parent/campus aggregates whose property_id is another K-12 row's
  parent_property_id. Those rows double-count buildings that are also reported
  on their own. Names start with "Campus " or "Benchmarking Group", or otherwise
  roll several child buildings into one line.
- NYC electricity_use_grid_purchase is already kBtu. Do not multiply by 3.412
  (that factor is only the kWh conversion, and the kWh figure is the *_1 field).
- Keep Seattle site EUI as (electricity_kbtu + natural_gas_kbtu) / GFA.
- Price energy at $0.13/kWh, $1.10/therm, and $0.025/kBtu for the residual.
  If reported electricity + gas exceeds site energy, scale those fuels down to
  site energy so the bill cannot exceed reported use.
- Recoverable energy is min(uncapped excess over the 48.5 median, 30% of use).
"""

from __future__ import annotations

import json
import math
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src" / "data" / "schools_benchmark.json"
CACHE = Path("/tmp/clearwatt-raw")

MEDIAN = 48.5
KBTU_PER_KWH = 3.412
ELEC_RATE = 0.13
GAS_RATE = 1.10
OTHER_RATE = 0.025


def num(value):
    if value is None or value in ("", "Not Available", "Not Applicable: Standalone Property"):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if math.isnan(number) or math.isinf(number):
        return None
    return number


def iround(value: float) -> int:
    return int(math.floor(value + 0.5))


def r1(value: float | None):
    if value is None:
        return None
    return round(value + 0.0, 1)


def blended(elec_kbtu: float, gas_kbtu: float, site_kbtu: float):
    elec = elec_kbtu
    gas = gas_kbtu
    fuel = elec + gas
    if site_kbtu > 0 and fuel > site_kbtu:
        scale = site_kbtu / fuel
        elec *= scale
        gas *= scale
    other = max(0.0, site_kbtu - elec - gas)
    cost = elec * (ELEC_RATE / KBTU_PER_KWH) + gas * (GAS_RATE / 100.0) + other * OTHER_RATE
    rate = cost / site_kbtu if site_kbtu else 0.0
    return cost, rate


NYC_FUEL_FIELDS = [
    "electricity_use_grid_purchase",
    "natural_gas_use_kbtu",
    "fuel_oil_1_use_kbtu",
    "fuel_oil_2_use_kbtu",
    "fuel_oil_4_use_kbtu",
    "fuel_oil_5_6_use_kbtu",
    "diesel_2_use_kbtu",
    "propane_use_kbtu",
    "district_steam_use_kbtu",
    "district_hot_water_use_kbtu",
    "district_chilled_water_use",
]


def main():
    raise SystemExit(
        "src/data/schools_benchmark.json is the committee-verified file. "
        "Do not regenerate it from this script."
    )
    # The previous bundled file is the population (latest year, EUI 0–400, GFA >= 10k).
    # It may already be a rebuilt file; keep a copy of the original ids by reading
    # the legacy shape if `year` is present, else `dataYear`.
    legacy_path = ROOT / "src" / "data" / "schools_benchmark.json"
    legacy = json.loads(legacy_path.read_text())
    legacy_schools = legacy["schools"]
    nyc_raw = json.loads((CACHE / "nyc_k12.json").read_text())
    fuels = json.loads((CACHE / "nyc_fuels.json").read_text())
    chi_raw = json.loads((CACHE / "chi_k12.json").read_text())
    sea_raw = json.loads((CACHE / "sea_k12.json").read_text())

    parents = set()
    for row in nyc_raw:
        parent = row.get("parent_property_id")
        if parent and "Not Applicable" not in str(parent) and "Not Available" not in str(parent):
            parents.add(str(parent))

    fuel_by = {str(row["property_id"]): row for row in fuels}
    nyc_by = {str(row["property_id"]): row for row in nyc_raw}
    chi_by = defaultdict(list)
    for row in chi_raw:
        chi_by[str(row["id"])].append(row)
    sea_by = defaultdict(list)
    for row in sea_raw:
        sea_by[str(row["osebuildingid"])].append(row)

    schools = []
    for src in legacy_schools:
        source = src["source"]
        sid = str(src["id"])
        data_year = int(src.get("dataYear", src.get("year")))
        if source == "nyc" and sid in parents:
            continue

        elec = num(src.get("electricityKbtu")) or 0.0
        gas = num(src.get("gasKbtu")) or 0.0
        weather = None
        occupancy = None
        compliance = None
        reported_fuel = None

        if source == "nyc":
            raw = nyc_by[sid]
            fuel = fuel_by[sid]
            elec = num(fuel.get("electricity_use_grid_purchase")) or 0.0
            gas = num(fuel.get("natural_gas_use_kbtu")) or 0.0
            reported_fuel = 0.0
            for field in NYC_FUEL_FIELDS:
                reported_fuel += num(fuel.get(field)) or 0.0
            weather = num(raw.get("weather_normalized_site_eui"))
            occupancy = num(raw.get("occupancy"))
        elif source == "chicago":
            rows = [row for row in chi_by[sid] if int(float(row["data_year"])) == data_year]
            raw = rows[0]
            elec = num(raw.get("electricity_use_kbtu")) or 0.0
            gas = num(raw.get("natural_gas_use_kbtu")) or 0.0
            extra = 0.0
            for field in (
                "district_steam_use_kbtu",
                "district_chilled_water_use_kbtu",
                "all_other_fuel_use_kbtu",
            ):
                extra += num(raw.get(field)) or 0.0
            reported_fuel = elec + gas + extra
            weather = num(raw.get("weather_normalized_site_eui_kbtu_sq_ft"))
        else:
            rows = [row for row in sea_by[sid] if int(float(row["datayear"])) == data_year]
            raw = rows[0]
            elec = num(raw.get("electricity_kbtu")) or 0.0
            gas = num(raw.get("naturalgas_kbtu")) or 0.0
            reported_fuel = elec + gas
            weather = num(raw.get("siteeuiwn_kbtu_sf"))
            compliance = raw.get("compliancestatus") or None

        site = float(src["siteEnergyKbtu"])
        sqft = float(src["sqft"])
        site_eui = float(src["siteEUI"])
        cost, rate = blended(elec, gas, site)
        rate = round(rate, 8)
        uncapped = max(0.0, (site_eui - MEDIAN) * sqft)
        recoverable_kbtu = min(uncapped, 0.30 * site)
        uncapped_i = iround(uncapped)
        recoverable_i = min(iround(recoverable_kbtu), uncapped_i, iround(0.30 * site))
        ghg = num(src.get("ghgTons"))
        # Seattle GHG stays out of the rollup. Site EUI there is derived from
        # electricity + gas only, and the proof total is Chicago + NYC.
        if source == "seattle":
            ghg = None
        rec_co2 = (ghg * recoverable_i / site) if ghg is not None and site else None

        flags = []
        if site_eui < 8:
            flags.append("low-eui")
        if source == "nyc" and occupancy is not None and occupancy < 50:
            flags.append("low-occupancy")
        if source == "seattle" and compliance == "Not Compliant":
            flags.append("not-compliant")

        score = num(src.get("energyStarScore"))
        year_built = num(src.get("yearBuilt"))
        schools.append(
            {
                "city": src["city"],
                "source": source,
                "id": sid,
                "name": src["name"],
                "address": src["address"],
                "dataYear": data_year,
                "sqft": sqft,
                "siteEUI": site_eui,
                "weatherNormalizedSiteEui": r1(weather) if weather is not None else None,
                "energyStarScore": score,
                "electricityKbtu": round(elec, 1),
                "gasKbtu": round(gas, 1),
                "reportedFuelKbtu": round(reported_fuel, 1) if reported_fuel is not None else None,
                "siteEnergyKbtu": site,
                "ghgTons": ghg,
                "yearBuilt": year_built,
                "lat": num(src.get("lat")),
                "lon": num(src.get("lon")),
                "occupancy": occupancy,
                "complianceStatus": compliance,
                "qualityFlags": flags,
                "costRate": rate,
                "annualEnergyCost": iround(cost),
                "uncappedExcessKbtu": uncapped_i,
                "recoverableKbtu": recoverable_i,
                "recoverableCost": iround(recoverable_i * rate),
                "recoverableCo2Tons": round(rec_co2, 1) if rec_co2 is not None else None,
            }
        )

    schools.sort(key=lambda row: (row["city"], row["name"], row["id"]))
    payload = {
        "meta": {
            "retrieved": "2026-12-11",
            "rebuilt": "2026-12-12",
            "count": len(schools),
            "notes": (
                "NYC parent/campus aggregates removed (property_id referenced as parent_property_id). "
                "NYC electricity_use_grid_purchase kept in kBtu (not multiplied by 3.412). "
                "Seattle site EUI = (electricity_kbtu + naturalgas_kbtu) / GFA; steam excluded; GHG not rolled up. "
                "Recoverable kBtu = min(uncapped excess over site EUI 48.5, 30% of site energy)."
            ),
            "benchmark": {
                "k12MedianSiteEUI": 48.5,
                "k12MedianSourceEUI": 104.4,
                "url": "https://portfoliomanager.energystar.gov/pdf/reference/US%20National%20Median%20Table.pdf",
            },
            "sources": [
                {
                    "city": "Chicago",
                    "name": "Chicago Energy Benchmarking",
                    "url": "https://data.cityofchicago.org/resource/xq83-jr8c.json?$where=primary_property_type='K-12 School'",
                    "landing": "https://data.cityofchicago.org/d/xq83-jr8c",
                },
                {
                    "city": "New York City",
                    "name": "Energy and Water Data Disclosure for Local Law 84 2022 (CY2021)",
                    "url": "https://data.cityofnewyork.us/resource/7x5e-2fxh.json?$where=largest_property_use_type='K-12 School'",
                    "landing": "https://data.cityofnewyork.us/d/7x5e-2fxh",
                },
                {
                    "city": "Seattle",
                    "name": "Building Energy Benchmarking Data, 2015-Present",
                    "url": "https://cos-data.seattle.gov/resource/teqw-tu6e.json?$where=epapropertytype='K-12 School'",
                    "landing": "https://cos-data.seattle.gov/d/teqw-tu6e",
                },
            ],
        },
        "schools": schools,
    }
    OUT.write_text(json.dumps(payload, separators=(",", ":")))
    bill = sum(row["annualEnergyCost"] for row in schools)
    rec = sum(row["recoverableCost"] for row in schools)
    co2 = sum(row["recoverableCo2Tons"] or 0 for row in schools)
    above = sum(1 for row in schools if row["siteEUI"] > MEDIAN)
    print(f"wrote {OUT} bytes={OUT.stat().st_size}")
    print(f"count {len(schools)} above {above} {round(100*above/len(schools),1)}")
    print(f"bill {bill} rec {rec} co2 {round(co2,1)}")


if __name__ == "__main__":
    main()
