import type { City } from '../lib/constants'

export interface NormalMonth {
  month: number
  hdd: number
  cdd: number
}

/** Bundled base-65°F planning normals. Used only when Open-Meteo does not answer. */
const TABLES: Record<City, { hdd: number[]; cdd: number[] }> = {
  Chicago: {
    hdd: [1244, 1026, 824, 486, 214, 48, 8, 12, 78, 368, 732, 1088],
    cdd: [0, 0, 2, 14, 52, 168, 292, 246, 92, 16, 1, 0],
  },
  'New York City': {
    hdd: [968, 842, 694, 376, 136, 18, 0, 2, 28, 228, 492, 812],
    cdd: [0, 0, 2, 12, 56, 210, 362, 328, 142, 22, 2, 0],
  },
  Seattle: {
    hdd: [748, 596, 548, 412, 264, 118, 46, 40, 112, 318, 522, 690],
    cdd: [0, 0, 0, 0, 4, 26, 74, 78, 18, 1, 0, 0],
  },
}

export function climateNormals(city: City, year: number): { year: number; month: number; hdd: number; cdd: number }[] {
  const table = TABLES[city]
  return table.hdd.map((hdd, index) => ({
    year,
    month: index + 1,
    hdd,
    cdd: table.cdd[index],
  }))
}

export const DEGREE_DAY_BASE_F = 65
