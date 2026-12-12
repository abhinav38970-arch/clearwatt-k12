import {
  MEDIAN_SITE_EUI,
  RECOVERABLE_CAP,
  type City,
} from './constants'
import { median, quantile } from './stats'
import type { School } from '../data/schools'

export type BenchmarkMode = 'national' | 'weather' | 'city'

export interface WasteView {
  benchmarkEui: number
  comparedEui: number | null
  comparable: boolean
  uncappedExcessKbtu: number
  recoverableKbtu: number
  recoverableCost: number
  recoverableCo2Tons: number | null
  relativeToCity: number
  aboveBenchmark: boolean
}

export interface Proof {
  schoolCount: number
  comparableCount: number
  sqft: number
  aboveMedian: number
  aboveMedianPct: number
  atLeastDouble: number
  scoredCount: number
  scoreBelow50: number
  scoreBelow75: number
  annualEnergyCost: number
  recoverableCost: number
  recoverableCo2Tons: number
  ghgSchoolCount: number
  flaggedCount: number
  byCity: Record<City, { count: number; recoverableCost: number; annualEnergyCost: number; medianEui: number }>
  medianEui: number
  p25Eui: number
  p75Eui: number
}

export function cityMedians(list: School[]): Record<City, number> {
  const found: Partial<Record<City, number>> = {}
  for (const school of list) {
    if (found[school.city] == null) found[school.city] = school.cityMedianEui
  }
  return {
    Chicago: found.Chicago ?? median(list.filter((s) => s.city === 'Chicago').map((s) => s.siteEUI)),
    'New York City': found['New York City'] ?? median(list.filter((s) => s.city === 'New York City').map((s) => s.siteEUI)),
    Seattle: found.Seattle ?? median(list.filter((s) => s.city === 'Seattle').map((s) => s.siteEUI)),
  }
}

export function wasteFor(school: School, mode: BenchmarkMode, cityMedian: number): WasteView {
  const relativeToCity = school.euiVsCityMedian || (cityMedian > 0 ? school.siteEUI / cityMedian : 0)
  if (mode === 'national') {
    return {
      benchmarkEui: MEDIAN_SITE_EUI,
      comparedEui: school.siteEUI,
      comparable: true,
      uncappedExcessKbtu: school.uncappedExcessKbtu,
      recoverableKbtu: school.recoverableKbtu,
      recoverableCost: school.recoverableCost,
      recoverableCo2Tons: school.recoverableCo2Tons,
      relativeToCity,
      aboveBenchmark: school.siteEUI > MEDIAN_SITE_EUI,
    }
  }

  if (mode === 'weather') {
    const compared = school.weatherNormalizedEui
    if (compared == null || school.recoverableCostWn == null) {
      return {
        benchmarkEui: MEDIAN_SITE_EUI,
        comparedEui: null,
        comparable: false,
        uncappedExcessKbtu: 0,
        recoverableKbtu: 0,
        recoverableCost: 0,
        recoverableCo2Tons: null,
        relativeToCity,
        aboveBenchmark: false,
      }
    }
    const uncapped = Math.max(0, (compared - MEDIAN_SITE_EUI) * school.sqft)
    const recoverableKbtu = Math.min(uncapped, RECOVERABLE_CAP * school.siteEnergyKbtu)
    const co2 =
      school.ghgTons != null && school.siteEnergyKbtu > 0
        ? school.ghgTons * (recoverableKbtu / school.siteEnergyKbtu)
        : null
    return {
      benchmarkEui: MEDIAN_SITE_EUI,
      comparedEui: compared,
      comparable: true,
      uncappedExcessKbtu: uncapped,
      recoverableKbtu,
      recoverableCost: school.recoverableCostWn,
      recoverableCo2Tons: co2,
      relativeToCity,
      aboveBenchmark: compared > MEDIAN_SITE_EUI,
    }
  }

  const benchmark = school.cityMedianEui || cityMedian
  const uncapped = Math.max(0, (school.siteEUI - benchmark) * school.sqft)
  return {
    benchmarkEui: benchmark,
    comparedEui: school.siteEUI,
    comparable: true,
    uncappedExcessKbtu: uncapped,
    recoverableKbtu: school.recoverableKbtuVsCity,
    recoverableCost: school.recoverableCostVsCity,
    recoverableCo2Tons:
      school.ghgTons != null && school.siteEnergyKbtu > 0
        ? school.ghgTons * (school.recoverableKbtuVsCity / school.siteEnergyKbtu)
        : null,
    relativeToCity,
    aboveBenchmark: school.siteEUI > benchmark,
  }
}

export function buildProof(list: School[], mode: BenchmarkMode = 'national'): Proof {
  const medians = cityMedians(list)
  const views = list.map((school) => ({ school, waste: wasteFor(school, mode, medians[school.city]) }))
  const comparable = views.filter((row) => row.waste.comparable)
  const above = comparable.filter((row) => row.waste.aboveBenchmark).length
  const scored = list.filter((school) => school.energyStarScore != null)
  const euis = list.map((school) => school.siteEUI)
  const byCity = {} as Proof['byCity']
  for (const city of ['Chicago', 'New York City', 'Seattle'] as const) {
    const rows = views.filter((row) => row.school.city === city)
    byCity[city] = {
      count: rows.length,
      recoverableCost: rows.reduce((sum, row) => sum + row.waste.recoverableCost, 0),
      annualEnergyCost: rows.reduce((sum, row) => sum + row.school.annualEnergyCost, 0),
      medianEui: medians[city],
    }
  }
  return {
    schoolCount: list.length,
    comparableCount: comparable.length,
    sqft: list.reduce((sum, school) => sum + school.sqft, 0),
    aboveMedian: above,
    aboveMedianPct: comparable.length ? (100 * above) / comparable.length : 0,
    atLeastDouble: list.filter((school) => school.siteEUI >= MEDIAN_SITE_EUI * 2).length,
    scoredCount: scored.length,
    scoreBelow50: scored.filter((school) => (school.energyStarScore ?? 100) < 50).length,
    scoreBelow75: scored.filter((school) => (school.energyStarScore ?? 100) < 75).length,
    annualEnergyCost: list.reduce((sum, school) => sum + school.annualEnergyCost, 0),
    recoverableCost: views.reduce((sum, row) => sum + row.waste.recoverableCost, 0),
    recoverableCo2Tons: views.reduce((sum, row) => sum + (row.waste.recoverableCo2Tons ?? 0), 0),
    ghgSchoolCount: list.filter((school) => school.ghgTons != null).length,
    flaggedCount: list.filter((school) => school.dataQualityFlag != null).length,
    byCity,
    medianEui: median(euis),
    p25Eui: quantile(euis, 0.25),
    p75Eui: quantile(euis, 0.75),
  }
}

export function equivalents(dollars: number, teacher = 100_000, chromebook = 300, classroom = 1_000) {
  return {
    teachers: teacher > 0 ? dollars / teacher : 0,
    chromebooks: chromebook > 0 ? dollars / chromebook : 0,
    classrooms: classroom > 0 ? dollars / classroom : 0,
  }
}

/** Pricing used for both the dataset build and the planner sliders. */
export function blendedAnnualCost(
  elecKbtu: number,
  gasKbtu: number,
  siteKbtu: number,
  elecRate = 0.13,
  gasRate = 1.1,
): { cost: number; costRate: number } {
  let elec = elecKbtu
  let gas = gasKbtu
  const fuel = elec + gas
  if (siteKbtu > 0 && fuel > siteKbtu) {
    const scale = siteKbtu / fuel
    elec *= scale
    gas *= scale
  }
  const other = Math.max(0, siteKbtu - elec - gas)
  const cost = elec * (elecRate / 3.412) + gas * (gasRate / 100) + other * 0.025
  return { cost, costRate: siteKbtu > 0 ? cost / siteKbtu : 0 }
}

export function cappedRecoverableKbtu(siteEui: number, sqft: number, siteKbtu: number, benchmark = MEDIAN_SITE_EUI) {
  const uncapped = Math.max(0, (siteEui - benchmark) * sqft)
  const recoverable = Math.min(uncapped, RECOVERABLE_CAP * siteKbtu)
  return { uncappedExcessKbtu: uncapped, recoverableKbtu: recoverable }
}
