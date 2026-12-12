import raw from './schools_benchmark.json'
import type { City } from '../lib/constants'

export interface School {
  city: City
  source: 'chicago' | 'nyc' | 'seattle'
  id: string
  name: string
  address: string
  year: number
  dataYear: number
  sqft: number
  siteEUI: number
  weatherNormalizedEui: number | null
  energyStarScore: number | null
  electricityKbtu: number | null
  gasKbtu: number | null
  siteEnergyKbtu: number
  ghgTons: number | null
  yearBuilt: number | null
  lat: number | null
  lon: number | null
  costRate: number
  annualEnergyCost: number
  uncappedExcessKbtu: number
  recoverableKbtu: number
  recoverableCost: number
  recoverableCo2Tons: number | null
  cityMedianEui: number
  euiVsCityMedian: number
  recoverableCostWn: number | null
  recoverableKbtuVsCity: number
  recoverableCostVsCity: number
  dataQualityFlag: string | null
  fuelReconciliation: string | null
}

export interface DatasetMeta {
  retrieved: string
  rebuilt: string
  count: number
  notes: string
  benchmark: { k12MedianSiteEUI: number; k12MedianSourceEUI: number; url: string }
  sources: { city: string; name: string; url: string; landing: string }[]
}

interface RawFile {
  meta: DatasetMeta
  schools: School[]
}

const file = raw as unknown as RawFile

export const datasetMeta: DatasetMeta = file.meta
export const schools: School[] = file.schools

export function schoolKey(school: School): string {
  return `${school.source}:${school.id}`
}
