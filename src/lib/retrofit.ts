import {
  ENVELOPE_GAS_FRACTION,
  HVAC_SAVINGS_DEFAULT,
  LED_SITE_FRACTION,
  PLUMBING_GAS_FRACTION,
  RECOVERABLE_CAP,
  SENSOR_SITE_FRACTION,
  WATER_SAVINGS_PER_SQFT,
} from './constants'
import { blendedAnnualCost } from './waste'

export interface PlannerBuilding {
  name: string
  city: string
  address: string
  sqft: number
  siteEnergyKbtu: number
  electricityKbtu: number
  gasKbtu: number
  ghgTons: number | null
  recoverableKbtu: number
  co2PerKbtu: number
}

export interface PlannerAssumptions {
  elecRate: number
  gasRate: number
  rebatePct: number
  hvacFraction: number
}

export interface RetrofitMeasure {
  id: string
  name: string
  rationale: string
  siteFraction: number
  upfrontCost: number
  rebate: number
  netCost: number
  annualSavings: number
  simplePaybackYears: number | null
  tenYearNet: number
  co2eTons: number
  selected: boolean
}

export interface RetrofitPlan {
  measures: RetrofitMeasure[]
  annualEnergyCost: number
  costRate: number
  rawFraction: number
  cappedFraction: number
  recoverableFraction: number
  packageSavings: number
  packageCo2: number
  packageUpfront: number
  packageNetCost: number
  packagePaybackYears: number | null
  packageTenYearNet: number
}

const COSTS: Record<string, number> = {
  hvac: 0.3,
  led: 1.5,
  sensors: 0.4,
  envelope: 2.5,
  plumbing: 0.15,
}

function payback(netCost: number, annualSavings: number): number | null {
  if (annualSavings <= 0) return null
  return netCost / annualSavings
}

export function planRetrofits(
  building: PlannerBuilding,
  assumptions: PlannerAssumptions,
  selectedIds?: string[],
): RetrofitPlan {
  const site = building.siteEnergyKbtu
  const priced = blendedAnnualCost(
    building.electricityKbtu,
    building.gasKbtu,
    site,
    assumptions.elecRate,
    assumptions.gasRate,
  )
  const elecShare = site > 0 ? Math.min(1, Math.max(0, building.electricityKbtu) / site) : 0
  const gasShare = site > 0 ? Math.min(1, Math.max(0, building.gasKbtu) / site) : 0
  const hvacFraction = Math.min(0.15, Math.max(0.05, assumptions.hvacFraction || HVAC_SAVINGS_DEFAULT))
  const specs = [
    {
      id: 'hvac',
      name: 'HVAC setback scheduling and recommissioning',
      rationale: 'Planning range is 5–15% of site energy. Default is the 10% midpoint of low-cost operational measures.',
      siteFraction: hvacFraction,
      dollars: hvacFraction * priced.cost,
      savedKbtu: hvacFraction * site,
    },
    {
      id: 'led',
      name: 'LED lighting retrofit',
      rationale: 'About $1.50 per sq ft. Savings are 8% of site energy, capped at reported electricity.',
      siteFraction: Math.min(LED_SITE_FRACTION, elecShare),
      dollars: Math.min(LED_SITE_FRACTION, elecShare) * site * (assumptions.elecRate / 3.412),
      savedKbtu: Math.min(LED_SITE_FRACTION, elecShare) * site,
    },
    {
      id: 'sensors',
      name: 'Occupancy and daylight sensors',
      rationale: 'About $0.40 per sq ft. Savings are 3% of site energy, capped at reported electricity.',
      siteFraction: Math.min(SENSOR_SITE_FRACTION, elecShare),
      dollars: Math.min(SENSOR_SITE_FRACTION, elecShare) * site * (assumptions.elecRate / 3.412),
      savedKbtu: Math.min(SENSOR_SITE_FRACTION, elecShare) * site,
    },
    {
      id: 'envelope',
      name: 'Building envelope and weatherization',
      rationale: 'About $2.50 per sq ft. Savings are 12% of reported gas, priced as heating-fuel reduction.',
      siteFraction: ENVELOPE_GAS_FRACTION * gasShare,
      dollars: ENVELOPE_GAS_FRACTION * gasShare * site * (assumptions.gasRate / 100),
      savedKbtu: ENVELOPE_GAS_FRACTION * gasShare * site,
    },
    {
      id: 'plumbing',
      name: 'Low-flow plumbing',
      rationale: 'About $0.15 per sq ft. Energy savings are 4% of gas (domestic hot water) plus $0.05/sq ft-yr of water.',
      siteFraction: PLUMBING_GAS_FRACTION * gasShare,
      dollars: PLUMBING_GAS_FRACTION * gasShare * site * (assumptions.gasRate / 100) + building.sqft * WATER_SAVINGS_PER_SQFT,
      savedKbtu: PLUMBING_GAS_FRACTION * gasShare * site,
    },
  ]

  const chosen = new Set(selectedIds ?? specs.map((spec) => spec.id))
  const measures: RetrofitMeasure[] = specs.map((spec) => {
    const upfront = (COSTS[spec.id] ?? 0) * building.sqft
    const rebate = upfront * Math.min(0.5, Math.max(0, assumptions.rebatePct))
    const netCost = upfront - rebate
    const annualSavings = spec.dollars
    const years = payback(netCost, annualSavings)
    return {
      id: spec.id,
      name: spec.name,
      rationale: spec.rationale,
      siteFraction: spec.siteFraction,
      upfrontCost: upfront,
      rebate,
      netCost,
      annualSavings,
      simplePaybackYears: years,
      tenYearNet: annualSavings * 10 - netCost,
      co2eTons: spec.savedKbtu * building.co2PerKbtu,
      selected: chosen.has(spec.id),
    }
  })

  const active = measures.filter((measure) => measure.selected)
  const rawFraction = 1 - active.reduce((product, measure) => product * (1 - measure.siteFraction), 1)
  const recoverableFraction = site > 0 ? Math.min(RECOVERABLE_CAP, Math.max(0, building.recoverableKbtu / site)) : 0
  const cappedFraction = Math.min(rawFraction, recoverableFraction)
  const energyDollars = cappedFraction * priced.cost
  const water = active.some((measure) => measure.id === 'plumbing') ? building.sqft * WATER_SAVINGS_PER_SQFT : 0
  const recoverableDollars = recoverableFraction * priced.cost
  const packageSavings = Math.min(energyDollars + water, recoverableDollars)
  const packageCo2 = cappedFraction * site * building.co2PerKbtu
  const packageUpfront = active.reduce((sum, measure) => sum + measure.upfrontCost, 0)
  const packageNetCost = active.reduce((sum, measure) => sum + measure.netCost, 0)
  const ranked = [...measures].sort((a, b) => {
    if (a.simplePaybackYears == null) return 1
    if (b.simplePaybackYears == null) return -1
    return a.simplePaybackYears - b.simplePaybackYears
  })

  return {
    measures: ranked,
    annualEnergyCost: priced.cost,
    costRate: priced.costRate,
    rawFraction,
    cappedFraction,
    recoverableFraction,
    packageSavings,
    packageCo2,
    packageUpfront,
    packageNetCost,
    packagePaybackYears: payback(packageNetCost, packageSavings),
    packageTenYearNet: packageSavings * 10 - packageNetCost,
  }
}
