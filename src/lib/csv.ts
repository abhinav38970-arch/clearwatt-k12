import { daysInMonth } from './format'
import type { MeterMonth } from './anomaly'

export interface ParsedCsv {
  months: MeterMonth[]
  errors: string[]
  warnings: string[]
  unoccupiedRatio: number | null
  hasDegreeDays: boolean
}

const HEADER_ALIASES: Record<string, string> = {
  month: 'month',
  date: 'date',
  timestamp: 'timestamp',
  time: 'timestamp',
  datetime: 'timestamp',
  kwh: 'kwh',
  electricity_kwh: 'kwh',
  electric_kwh: 'kwh',
  therms: 'therms',
  gas_therms: 'therms',
  therm: 'therms',
  cost: 'cost',
  cost_usd: 'cost',
  bill: 'cost',
  days: 'days',
  billing_days: 'days',
  days_in_billing_period: 'days',
  hdd: 'hdd',
  cdd: 'cdd',
  occupied_kw: 'occupiedKw',
  unoccupied_kw: 'unoccupiedKw',
  water_gal: 'waterGal',
  gallons: 'waterGal',
}

function normalizeHeader(value: string): string {
  const key = value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')
  return HEADER_ALIASES[key] ?? key
}

function parseNumber(value: string): number | null {
  const cleaned = value.trim().replace(/[$,]/g, '')
  if (!cleaned) return null
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? parsed : null
}

function splitCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const source = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < source.length; i++) {
    const char = source[i]
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += char
      continue
    }
    if (char === '"') quoted = true
    else if (char === ',') {
      row.push(cell)
      cell = ''
    } else if (char === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else if (char !== '\r') cell += char
  }
  if (cell.length || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((cells) => cells.some((value) => value.trim() !== ''))
}

function monthFromParts(year: number, month: number): { year: number; month: number } | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12 || year < 1990 || year > 2100) {
    return null
  }
  return { year, month }
}

const MONTH_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

export function parseMonthLabel(value: string, fallbackYear = 2024): { year: number; month: number } | null {
  const text = value.trim()
  const iso = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(text)
  if (iso) return monthFromParts(Number(iso[1]), Number(iso[2]))
  const slash = /^(\d{1,2})\/(\d{4})$/.exec(text)
  if (slash) return monthFromParts(Number(slash[2]), Number(slash[1]))
  const named = /^([A-Za-z]+)\s+(\d{4})$/.exec(text)
  if (named) {
    const index = MONTH_NAMES.indexOf(named[1].slice(0, 3).toLowerCase())
    if (index >= 0) return monthFromParts(Number(named[2]), index + 1)
  }
  const nameOnly = MONTH_NAMES.indexOf(text.slice(0, 3).toLowerCase())
  if (nameOnly >= 0) return monthFromParts(fallbackYear, nameOnly + 1)
  if (/^\d{1,2}$/.test(text)) return monthFromParts(fallbackYear, Number(text))
  return null
}

function stampFromTimestamp(value: string): { year: number; month: number; day: number; hour: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2})/.exec(value.trim())
  if (!match) return null
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
  }
}

function isUnoccupied(year: number, month: number, day: number, hour: number): boolean {
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  const weekend = weekday === 0 || weekday === 6
  return weekend || hour < 7 || hour >= 17
}

export function parseMeterCsv(text: string): ParsedCsv {
  const errors: string[] = []
  const warnings: string[] = []
  const table = splitCsv(text.trim())
  if (table.length === 0) {
    return { months: [], errors: ['The file is empty.'], warnings, unoccupiedRatio: null, hasDegreeDays: false }
  }
  const header = table[0].map(normalizeHeader)
  const index = (name: string) => header.indexOf(name)
  const hasKwh = index('kwh') >= 0
  const hasTherms = index('therms') >= 0
  if (!hasKwh && !hasTherms) {
    return {
      months: [],
      errors: ['Need a kwh or therms column. Expected headers such as month,kwh,therms,cost.'],
      warnings,
      unoccupiedRatio: null,
      hasDegreeDays: false,
    }
  }
  if (table.length < 2) {
    return { months: [], errors: ['The file has a header but no data rows.'], warnings, unoccupiedRatio: null, hasDegreeDays: false }
  }

  const timestampIdx = index('timestamp')
  if (timestampIdx >= 0) return parseInterval(table, header, errors, warnings)

  const monthIdx = index('month') >= 0 ? index('month') : index('date')
  if (monthIdx < 0) {
    return {
      months: [],
      errors: ['Need a month column (YYYY-MM) or a timestamp column for interval data.'],
      warnings,
      unoccupiedRatio: null,
      hasDegreeDays: false,
    }
  }

  const months: MeterMonth[] = []
  let degreeDays = 0
  for (let r = 1; r < table.length; r++) {
    const cells = table[r]
    const label = cells[monthIdx] ?? ''
    const when = parseMonthLabel(label)
    if (!when) {
      errors.push(`Row ${r + 1}: could not read month "${label}".`)
      continue
    }
    const kwh = hasKwh ? parseNumber(cells[index('kwh')] ?? '') : 0
    const therms = hasTherms ? parseNumber(cells[index('therms')] ?? '') : 0
    if (kwh == null || therms == null) {
      errors.push(`Row ${r + 1}: kWh and therms must be numbers.`)
      continue
    }
    if (kwh < 0 || therms < 0) {
      errors.push(`Row ${r + 1}: use cannot be negative.`)
      continue
    }
    const daysRaw = index('days') >= 0 ? parseNumber(cells[index('days')] ?? '') : null
    if (index('days') >= 0 && cells[index('days')]?.trim() && daysRaw == null) {
      errors.push(`Row ${r + 1}: billing days are not a number.`)
      continue
    }
    const days = daysRaw && daysRaw > 0 ? daysRaw : daysInMonth(when.year, when.month)
    const readOpt = (name: string) => {
      const idx = index(name)
      if (idx < 0) return undefined
      const parsed = parseNumber(cells[idx] ?? '')
      return parsed == null ? undefined : parsed
    }
    const hdd = readOpt('hdd')
    const cdd = readOpt('cdd')
    if (hdd != null && cdd != null) degreeDays++
    months.push({
      id: `${when.year}-${String(when.month).padStart(2, '0')}-${r}`,
      label: `${when.year}-${String(when.month).padStart(2, '0')}`,
      year: when.year,
      month: when.month,
      days,
      kwh,
      therms,
      cost: readOpt('cost'),
      waterGal: readOpt('waterGal'),
      hdd,
      cdd,
      occupiedKw: readOpt('occupiedKw'),
      unoccupiedKw: readOpt('unoccupiedKw'),
    })
  }
  if (months.length === 0 && errors.length === 0) errors.push('No usable billing rows.')
  if (months.length > 0 && months.length < 12) {
    warnings.push(`Only ${months.length} months were read. Weather regression needs 12.`)
  }
  return {
    months,
    errors,
    warnings,
    unoccupiedRatio: ratioFromKw(months),
    hasDegreeDays: degreeDays === months.length && months.length > 0,
  }
}

function ratioFromKw(months: MeterMonth[]): number | null {
  const ready = months.filter((month) => month.occupiedKw != null && month.unoccupiedKw != null && (month.occupiedKw ?? 0) > 0)
  if (ready.length === 0) return null
  const occupied = ready.reduce((sum, month) => sum + (month.occupiedKw ?? 0), 0) / ready.length
  const unoccupied = ready.reduce((sum, month) => sum + (month.unoccupiedKw ?? 0), 0) / ready.length
  return occupied > 0 ? unoccupied / occupied : null
}

function parseInterval(table: string[][], header: string[], errors: string[], warnings: string[]): ParsedCsv {
  const timestampIdx = header.indexOf('timestamp')
  const kwhIdx = header.indexOf('kwh')
  const thermIdx = header.indexOf('therms')
  if (kwhIdx < 0) {
    return { months: [], errors: ['Interval files need a kwh column.'], warnings, unoccupiedRatio: null, hasDegreeDays: false }
  }
  const groups = new Map<string, MeterMonth>()
  let occupiedKwh = 0
  let unoccupiedKwh = 0
  let occupiedHours = 0
  let unoccupiedHours = 0
  for (let r = 1; r < table.length; r++) {
    const cells = table[r]
    const stamp = stampFromTimestamp(cells[timestampIdx] ?? '')
    if (!stamp) {
      errors.push(`Row ${r + 1}: timestamp must look like 2024-01-15T14:00.`)
      continue
    }
    const kwh = parseNumber(cells[kwhIdx] ?? '')
    const therms = thermIdx >= 0 ? parseNumber(cells[thermIdx] ?? '') ?? 0 : 0
    if (kwh == null || kwh < 0) {
      errors.push(`Row ${r + 1}: kWh must be a non-negative number.`)
      continue
    }
    const key = `${stamp.year}-${String(stamp.month).padStart(2, '0')}`
    const slot = groups.get(key) ?? {
      id: key,
      label: key,
      year: stamp.year,
      month: stamp.month,
      days: daysInMonth(stamp.year, stamp.month),
      kwh: 0,
      therms: 0,
    }
    slot.kwh += kwh
    slot.therms += therms
    groups.set(key, slot)
    if (isUnoccupied(stamp.year, stamp.month, stamp.day, stamp.hour)) {
      unoccupiedKwh += kwh
      unoccupiedHours++
    } else {
      occupiedKwh += kwh
      occupiedHours++
    }
  }
  const months = [...groups.values()].sort((a, b) => a.label.localeCompare(b.label))
  if (months.length < 12) warnings.push(`Interval file covers ${months.length} month(s). Regression needs 12.`)
  const occKw = occupiedHours ? occupiedKwh / occupiedHours : 0
  const unoccKw = unoccupiedHours ? unoccupiedKwh / unoccupiedHours : 0
  return {
    months,
    errors,
    warnings,
    unoccupiedRatio: occKw > 0 ? unoccKw / occKw : null,
    hasDegreeDays: false,
  }
}

export function monthsToCsv(months: MeterMonth[]): string {
  const header = 'month,days,kwh,therms,cost,occupied_kw,unoccupied_kw,hdd,cdd'
  const lines = months.map((month) =>
    [
      month.label,
      month.days,
      round(month.kwh),
      round(month.therms),
      month.cost == null ? '' : round(month.cost),
      month.occupiedKw ?? '',
      month.unoccupiedKw ?? '',
      month.hdd ?? '',
      month.cdd ?? '',
    ].join(','),
  )
  return [header, ...lines].join('\n')
}

function round(value: number): string {
  return String(Math.round(value * 10) / 10)
}
