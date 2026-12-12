import type { MeterMonth } from '../lib/anomaly'
import type { City } from '../lib/constants'
import { daysInMonth } from '../lib/format'
import { DEFAULT_ELEC_RATE, DEFAULT_GAS_RATE } from '../lib/constants'
import type { DegreeMonth } from '../lib/weather'
import { climateNormals } from './climateNormals'

export type ProfileId = 'whitney' | 'seattle-boiler' | 'nyc-chiller'

export interface MeterProfile {
  id: ProfileId
  city: City
  year: number
  title: string
  school: string
  summary: string
}

export const METER_PROFILES: MeterProfile[] = [
  {
    id: 'whitney',
    city: 'Chicago',
    year: 2024,
    title: 'Whitney Young CPS — stuck HVAC',
    school: 'Whitney Young CPS',
    summary: 'January electric spike plus unoccupied load at 78% of occupied load. Built to show a schedule that never sets back.',
  },
  {
    id: 'seattle-boiler',
    city: 'Seattle',
    year: 2024,
    title: 'Seattle winter boiler leak',
    school: 'Seattle elementary (sample)',
    summary: 'January gas use jumps well above the heating-degree-day line. Electric setback stays healthy.',
  },
  {
    id: 'nyc-chiller',
    city: 'New York City',
    year: 2024,
    title: 'NYC summer chiller waste',
    school: 'NYC school (sample)',
    summary: 'July electricity sits far above the cooling-degree-day line. A chiller left in manual, not an overnight leak.',
  },
]

function noise(index: number, amp = 0.006): number {
  return 1 + (((index * 17) % 7) - 3) * amp
}

export function buildProfile(id: ProfileId, degreeDays: DegreeMonth[]): MeterMonth[] {
  const byMonth = new Map(degreeDays.map((row) => [row.month, row]))
  const year = degreeDays[0]?.year ?? 2024
  return Array.from({ length: 12 }, (_, index) => {
    const weather = byMonth.get(index + 1) ?? { year, month: index + 1, hdd: 0, cdd: 0 }
    const days = daysInMonth(year, index + 1)
    let kwh = 0
    let therms = 0
    let occupiedKw = 0
    let unoccupiedKw = 0
    if (id === 'whitney') {
      kwh = (340_000 + 70 * weather.hdd + 80 * weather.cdd) * noise(index)
      if (index === 0) kwh += 700_000
      therms = (5_500 + 30 * weather.hdd) * noise(index)
      occupiedKw = 510
      unoccupiedKw = 398
    } else if (id === 'seattle-boiler') {
      kwh = (35_000 + 140 * weather.hdd + 220 * weather.cdd) * noise(index, 0.008)
      therms = (1_400 + 20 * weather.hdd) * noise(index, 0.008)
      if (index === 0) therms *= 5
      occupiedKw = 400
      unoccupiedKw = 150
    } else {
      kwh = (120_000 + 70 * weather.hdd + 140 * weather.cdd) * noise(index)
      if (index === 6) kwh += 620_000
      therms = (3_500 + 24 * weather.hdd) * noise(index)
      occupiedKw = 460
      unoccupiedKw = 200
    }
    const label = `${year}-${String(index + 1).padStart(2, '0')}`
    return {
      id: `${id}-${label}`,
      label,
      year,
      month: index + 1,
      days,
      kwh,
      therms,
      cost: kwh * DEFAULT_ELEC_RATE + therms * DEFAULT_GAS_RATE,
      hdd: weather.hdd,
      cdd: weather.cdd,
      occupiedKw,
      unoccupiedKw,
    }
  })
}

export function sampleWhitneyCsv(): string {
  const months = buildProfile('whitney', climateNormals('Chicago', 2024))
  const header = 'month,days,kwh,therms,cost,occupied_kw,unoccupied_kw,hdd,cdd'
  const lines = months.map((month) =>
    [
      month.label,
      month.days,
      Math.round(month.kwh),
      Math.round(month.therms),
      Math.round(month.cost ?? 0),
      month.occupiedKw,
      month.unoccupiedKw,
      month.hdd,
      month.cdd,
    ].join(','),
  )
  return [header, ...lines].join('\n')
}
