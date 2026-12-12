import { BASELOAD_FLAG, DEFAULT_ELEC_RATE, DEFAULT_GAS_RATE, MIN_REGRESSION_MONTHS, UNOCCUPIED_RATIO_LIMIT, Z_THRESHOLD } from './constants'
import { scoreDegreeDayModel, type DegreeDayFit } from './ols'
import { mean, modifiedZScores } from './stats'
import type { DegreeMonth } from './weather'

export interface MeterMonth {
  id: string
  label: string
  year: number
  month: number
  days: number
  kwh: number
  therms: number
  cost?: number
  waterGal?: number
  hdd?: number
  cdd?: number
  occupiedKw?: number
  unoccupiedKw?: number
}

export interface MonthFinding {
  id: string
  label: string
  days: number
  kwh: number
  therms: number
  kwhPerDay: number
  thermsPerDay: number
  hdd: number
  cdd: number
  predictedKwh: number
  predictedTherms: number
  electricZ: number
  gasZ: number
  waterZ: number | null
  electricFlag: boolean
  gasFlag: boolean
  waterFlag: boolean
  excessKwh: number
  excessTherms: number
  excessCost: number
  cause: string
}

export interface LeakAnalysis {
  ok: boolean
  message: string
  months: MonthFinding[]
  baseloadRatio: number | null
  unoccupiedRatio: number | null
  stuckHvac: boolean
  highBaseload: boolean
  findings: string[]
  totalExcessKwh: number
  totalExcessTherms: number
  totalExcessCost: number
  electricModel: DegreeDayFit | null
  gasModel: DegreeDayFit | null
}

export interface AnalyzeOptions {
  elecRate?: number
  gasRate?: number
  unoccupiedRatio?: number | null
  degreeDays?: DegreeMonth[]
}

function lookupDegreeDays(month: MeterMonth, series: DegreeMonth[] | undefined): { hdd: number; cdd: number } {
  if (month.hdd != null && month.cdd != null) return { hdd: month.hdd, cdd: month.cdd }
  const match = series?.find((row) => row.year === month.year && row.month === month.month)
    ?? series?.find((row) => row.month === month.month)
  return { hdd: match?.hdd ?? 0, cdd: match?.cdd ?? 0 }
}

function causeFor(month: number, electricFlag: boolean, gasFlag: boolean, waterFlag: boolean): string {
  const parts: string[] = []
  const heating = month <= 3 || month >= 11
  const cooling = month >= 6 && month <= 9
  if (electricFlag && cooling) {
    parts.push('Cooling-season electricity is above the degree-day line. Likely a chiller left in manual, simultaneous heat and cool, or a failed economizer.')
  } else if (electricFlag && heating) {
    parts.push('Heating-season electricity is above the degree-day line. Likely electric reheat, resistance heat, or a schedule that never set back.')
  } else if (electricFlag) {
    parts.push('Electricity is above the weather model. Check HVAC schedules, reheat, and equipment left in hand.')
  }
  if (gasFlag && heating) {
    parts.push('Gas is well above the heating-degree-day line. Likely a boiler leak, a valve that failed open, or an outdoor-air damper stuck open.')
  } else if (gasFlag) {
    parts.push('Gas use does not follow the weather model. Check the boiler plant and domestic hot water.')
  }
  if (waterFlag) parts.push('Water use spiked. Check leaks, irrigation, or a fixture stuck open.')
  return parts.join(' ')
}

export function analyzeMeters(months: MeterMonth[], options: AnalyzeOptions = {}): LeakAnalysis {
  const elecRate = options.elecRate ?? DEFAULT_ELEC_RATE
  const gasRate = options.gasRate ?? DEFAULT_GAS_RATE
  if (months.length < MIN_REGRESSION_MONTHS) {
    return {
      ok: false,
      message: `Weather regression needs at least ${MIN_REGRESSION_MONTHS} billing months. This file has ${months.length}.`,
      months: [],
      baseloadRatio: null,
      unoccupiedRatio: options.unoccupiedRatio ?? null,
      stuckHvac: false,
      highBaseload: false,
      findings: [],
      totalExcessKwh: 0,
      totalExcessTherms: 0,
      totalExcessCost: 0,
      electricModel: null,
      gasModel: null,
    }
  }

  const prepared = months.map((month) => {
    const weather = lookupDegreeDays(month, options.degreeDays)
    const days = month.days > 0 ? month.days : 1
    return {
      month,
      days,
      hdd: weather.hdd,
      cdd: weather.cdd,
      kwhPerDay: month.kwh / days,
      thermsPerDay: month.therms / days,
      hddPerDay: weather.hdd / days,
      cddPerDay: weather.cdd / days,
    }
  })

  const electricModel = scoreDegreeDayModel(
    prepared.map((row) => row.kwhPerDay),
    prepared.map((row) => row.hddPerDay),
    prepared.map((row) => row.cddPerDay),
  )
  const gasModel = scoreDegreeDayModel(
    prepared.map((row) => row.thermsPerDay),
    prepared.map((row) => row.hddPerDay),
    prepared.map((row) => row.cddPerDay),
  )
  const electricZ = modifiedZScores(electricModel.residuals)
  const gasZ = modifiedZScores(gasModel.residuals)
  const waterValues = prepared.map((row) => row.month.waterGal ?? 0)
  const hasWater = prepared.some((row) => row.month.waterGal != null)
  const waterZ = hasWater ? modifiedZScores(waterValues).scores : prepared.map(() => 0)

  const findingsMonths: MonthFinding[] = prepared.map((row, index) => {
    const electricFlag = electricZ.scores[index] > Z_THRESHOLD
    const gasFlag = gasZ.scores[index] > Z_THRESHOLD
    const waterFlag = hasWater && waterZ[index] > Z_THRESHOLD
    const excessKwhPerDay = electricFlag ? Math.max(0, row.kwhPerDay - electricModel.predicted[index]) : 0
    const excessThermsPerDay = gasFlag ? Math.max(0, row.thermsPerDay - gasModel.predicted[index]) : 0
    const excessKwh = excessKwhPerDay * row.days
    const excessTherms = excessThermsPerDay * row.days
    return {
      id: row.month.id,
      label: row.month.label,
      days: row.days,
      kwh: row.month.kwh,
      therms: row.month.therms,
      kwhPerDay: row.kwhPerDay,
      thermsPerDay: row.thermsPerDay,
      hdd: row.hdd,
      cdd: row.cdd,
      predictedKwh: electricModel.predicted[index] * row.days,
      predictedTherms: gasModel.predicted[index] * row.days,
      electricZ: electricZ.scores[index],
      gasZ: gasZ.scores[index],
      waterZ: hasWater ? waterZ[index] : null,
      electricFlag,
      gasFlag,
      waterFlag,
      excessKwh,
      excessTherms,
      excessCost: excessKwh * elecRate + excessTherms * gasRate,
      cause: causeFor(row.month.month, electricFlag, gasFlag, waterFlag),
    }
  })

  const daily = prepared.map((row) => row.kwhPerDay)
  const baseloadRatio = mean(daily) > 0 ? Math.min(...daily) / mean(daily) : null
  const highBaseload = baseloadRatio != null && baseloadRatio >= BASELOAD_FLAG
  const kwRatio = options.unoccupiedRatio
  const fromColumns = ratioFromColumns(months)
  const unoccupiedRatio = kwRatio ?? fromColumns
  const stuckHvac = unoccupiedRatio != null && unoccupiedRatio > UNOCCUPIED_RATIO_LIMIT

  const findings: string[] = []
  const flagged = findingsMonths.filter((month) => month.electricFlag || month.gasFlag || month.waterFlag)
  if (flagged.length === 0) {
    findings.push('No billing month exceeded the modified z-score threshold of 3.5 after weather normalization.')
  } else {
    for (const month of flagged) findings.push(`${month.label}: ${month.cause}`)
  }
  if (stuckHvac && unoccupiedRatio != null) {
    findings.push(
      `Unoccupied electric load is ${Math.round(unoccupiedRatio * 100)}% of occupied load. Above 60%, that pattern matches fans or pumps that never set back — stuck HVAC or a control leak.`,
    )
  }
  if (highBaseload && baseloadRatio != null) {
    findings.push(
      `Electric baseload (lowest daily use / average daily use) is ${Math.round(baseloadRatio * 100)}%. The building barely turns down between peak and mild months.`,
    )
  }
  if (electricModel.collinear || gasModel.collinear) {
    findings.push('HDD and CDD moved together, so the regression kept only the driver that tracked use more closely.')
  }
  if (electricZ.scaleKind === 'mean-ad' || gasZ.scaleKind === 'mean-ad') {
    findings.push('MAD was zero, so outlier scores used mean absolute deviation instead.')
  }

  return {
    ok: true,
    message: flagged.length
      ? `${flagged.length} month${flagged.length === 1 ? '' : 's'} ${flagged.length === 1 ? 'sits' : 'sit'} above the weather model.`
      : 'No weather-normalized monthly outliers.',
    months: findingsMonths,
    baseloadRatio,
    unoccupiedRatio,
    stuckHvac,
    highBaseload,
    findings,
    totalExcessKwh: findingsMonths.reduce((sum, month) => sum + month.excessKwh, 0),
    totalExcessTherms: findingsMonths.reduce((sum, month) => sum + month.excessTherms, 0),
    totalExcessCost: findingsMonths.reduce((sum, month) => sum + month.excessCost, 0),
    electricModel,
    gasModel,
  }
}

function ratioFromColumns(months: MeterMonth[]): number | null {
  const ready = months.filter((month) => (month.occupiedKw ?? 0) > 0 && month.unoccupiedKw != null)
  if (ready.length === 0) return null
  const occupied = ready.reduce((sum, month) => sum + (month.occupiedKw ?? 0), 0)
  const unoccupied = ready.reduce((sum, month) => sum + (month.unoccupiedKw ?? 0), 0)
  return occupied > 0 ? unoccupied / occupied : null
}
