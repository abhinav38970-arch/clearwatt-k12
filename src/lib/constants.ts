export const MEDIAN_SITE_EUI = 48.5
export const MEDIAN_SOURCE_EUI = 104.4
export const KBTU_PER_KWH = 3.412
export const KBTU_PER_THERM = 100
export const DEFAULT_ELEC_RATE = 0.13
export const DEFAULT_GAS_RATE = 1.1
export const OTHER_RATE_PER_KBTU = 0.025
export const RECOVERABLE_CAP = 0.3
export const TEACHER_SALARY = 100_000
export const CHROMEBOOK_COST = 300
export const CLASSROOM_BUDGET = 1_000
export const Z_SCALE = 0.6745
export const Z_THRESHOLD = 3.5
export const UNOCCUPIED_RATIO_LIMIT = 0.6
export const BASELOAD_FLAG = 0.78
export const MIN_REGRESSION_MONTHS = 12
export const COLLINEAR_LIMIT = 0.95
export const LOW_EUI_FLAG = 8
export const LOW_OCCUPANCY = 50

export const CITIES = ['Chicago', 'New York City', 'Seattle'] as const
export type City = (typeof CITIES)[number]

export const SOURCES = {
  Chicago: {
    label: 'Chicago Energy Benchmarking',
    landing: 'https://data.cityofchicago.org/d/xq83-jr8c',
  },
  'New York City': {
    label: 'NYC Local Law 84 (CY2021)',
    landing: 'https://data.cityofnewyork.us/d/7x5e-2fxh',
  },
  Seattle: {
    label: 'Seattle Building Energy Benchmarking',
    landing: 'https://cos-data.seattle.gov/d/teqw-tu6e',
  },
} as const

export const EPA_K12_URL = 'https://www.energystar.gov/buildings/resources-audience/k-12-schools'
export const EPA_MEDIAN_URL =
  'https://portfoliomanager.energystar.gov/pdf/reference/US%20National%20Median%20Table.pdf'

export const HVAC_SAVINGS_DEFAULT = 0.1
export const LED_SITE_FRACTION = 0.08
export const SENSOR_SITE_FRACTION = 0.03
export const ENVELOPE_GAS_FRACTION = 0.12
export const PLUMBING_GAS_FRACTION = 0.04
export const WATER_SAVINGS_PER_SQFT = 0.05
