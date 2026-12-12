import { climateNormals, DEGREE_DAY_BASE_F } from '../data/climateNormals'
import type { City } from './constants'

export interface DegreeMonth {
  year: number
  month: number
  hdd: number
  cdd: number
}

export interface DegreeDaySeries {
  months: DegreeMonth[]
  source: 'open-meteo' | 'offline-normals' | 'file'
  note: string
}

const PLACES: Record<City, { lat: number; lon: number; tz: string }> = {
  Chicago: { lat: 41.8781, lon: -87.6298, tz: 'America/Chicago' },
  'New York City': { lat: 40.7128, lon: -74.006, tz: 'America/New_York' },
  Seattle: { lat: 47.6062, lon: -122.3321, tz: 'America/Los_Angeles' },
}

export function degreeDaysFromDaily(dates: string[], tempsF: Array<number | null>, base = DEGREE_DAY_BASE_F): DegreeMonth[] {
  const buckets = new Map<string, DegreeMonth>()
  for (let i = 0; i < dates.length; i++) {
    const date = dates[i]
    const temp = tempsF[i]
    if (!date || temp == null || Number.isNaN(temp)) continue
    const year = Number(date.slice(0, 4))
    const month = Number(date.slice(5, 7))
    const key = `${year}-${month}`
    const slot = buckets.get(key) ?? { year, month, hdd: 0, cdd: 0 }
    slot.hdd += Math.max(0, base - temp)
    slot.cdd += Math.max(0, temp - base)
    buckets.set(key, slot)
  }
  return [...buckets.values()].sort((a, b) => a.year - b.year || a.month - b.month)
}

export async function resolveDegreeDays(
  city: City,
  year: number,
  fetchImpl: typeof fetch = fetch,
): Promise<DegreeDaySeries> {
  const place = PLACES[city]
  const url = new URL('https://archive-api.open-meteo.com/v1/archive')
  url.searchParams.set('latitude', String(place.lat))
  url.searchParams.set('longitude', String(place.lon))
  url.searchParams.set('start_date', `${year}-01-01`)
  url.searchParams.set('end_date', `${year}-12-31`)
  url.searchParams.set('daily', 'temperature_2m_mean')
  url.searchParams.set('temperature_unit', 'fahrenheit')
  url.searchParams.set('timezone', place.tz)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetchImpl(url, { signal: controller.signal })
    if (!response.ok) throw new Error(`Open-Meteo HTTP ${response.status}`)
    const body = (await response.json()) as {
      daily?: { time?: string[]; temperature_2m_mean?: Array<number | null> }
    }
    const dates = body.daily?.time
    const temps = body.daily?.temperature_2m_mean
    if (!dates || !temps) throw new Error('Open-Meteo payload missing daily temperatures')
    const months = degreeDaysFromDaily(dates, temps).filter((month) => month.year === year)
    if (months.length < 12) throw new Error('Open-Meteo returned an incomplete year')
    return {
      months,
      source: 'open-meteo',
      note: `Open-Meteo archive for ${city}, ${year}, base ${DEGREE_DAY_BASE_F}°F.`,
    }
  } catch {
    return {
      months: climateNormals(city, year),
      source: 'offline-normals',
      note: `Open-Meteo did not respond. Using bundled base-${DEGREE_DAY_BASE_F}°F climate normals for ${city} so the scan still runs.`,
    }
  } finally {
    clearTimeout(timer)
  }
}
