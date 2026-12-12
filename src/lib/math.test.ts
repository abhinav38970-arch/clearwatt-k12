import { describe, expect, it } from 'vitest'
import { climateNormals } from '../data/climateNormals'
import { buildProfile } from '../data/meterProfiles'
import { analyzeMeters } from './anomaly'
import { parseMeterCsv } from './csv'
import { fitDegreeDayModel } from './ols'
import { planRetrofits } from './retrofit'
import { cappedRecoverableKbtu } from './waste'
import { resolveDegreeDays } from './weather'
import { modifiedZScores } from './stats'

describe('recoverable cap', () => {
  it('never returns more than 30% of site energy', () => {
    const wide = cappedRecoverableKbtu(200, 100_000, 20_000_000)
    expect(wide.uncappedExcessKbtu).toBeGreaterThan(wide.recoverableKbtu)
    expect(wide.recoverableKbtu).toBeCloseTo(0.3 * 20_000_000, 5)
    const tight = cappedRecoverableKbtu(50, 100_000, 5_000_000)
    expect(tight.recoverableKbtu).toBeCloseTo(tight.uncappedExcessKbtu, 5)
    expect(tight.recoverableKbtu).toBeLessThanOrEqual(0.3 * 5_000_000)
  })
})

describe('OLS and modified z', () => {
  it('recovers a known positive degree-day line', () => {
    const hdd = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    const cdd = [0, 0, 1, 1, 2, 3, 4, 4, 3, 2, 1, 0]
    const y = hdd.map((h, i) => 10 + 2 * h + 0.5 * cdd[i])
    const fit = fitDegreeDayModel(y, hdd, cdd)
    expect(fit.intercept).toBeCloseTo(10, 4)
    expect(fit.hddSlope).toBeCloseTo(2, 4)
    expect(fit.cddSlope).toBeCloseTo(0.5, 4)
    expect(fit.r2).toBeGreaterThan(0.999)
  })

  it('clamps a negative cooling slope to zero', () => {
    const hdd = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    const cdd = [5, 4, 3, 2, 1, 0, 1, 2, 3, 4, 2, 1]
    const y = hdd.map((h, i) => 20 + 3 * h - 4 * cdd[i])
    const fit = fitDegreeDayModel(y, hdd, cdd)
    expect(fit.cddSlope).toBe(0)
    expect(fit.hddSlope).toBeGreaterThan(0)
  })

  it('drops a collinear degree-day driver instead of failing', () => {
    const hdd = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    const cdd = hdd.map((h) => h * 2)
    const y = hdd.map((h) => 5 + 3 * h)
    const fit = fitDegreeDayModel(y, hdd, cdd)
    expect(fit.collinear).toBe(true)
    expect(fit.predicted.every((value) => Number.isFinite(value))).toBe(true)
    expect(fit.r2).toBeGreaterThan(0.99)
  })

  it('falls back when MAD is zero and flags nothing when every residual matches', () => {
    const flat = modifiedZScores([4, 4, 4, 4, 4])
    expect(flat.scaleKind).toBe('none')
    expect(flat.scores.every((score) => score === 0)).toBe(true)
    const spiked = modifiedZScores([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 80])
    expect(spiked.scaleKind).toBe('mean-ad')
    expect(spiked.scores[11]).toBeGreaterThan(3.5)
    expect(spiked.scores.slice(0, 11).every((score) => score < 3.5)).toBe(true)
  })
})

describe('meter leak scan', () => {
  it('refuses a regression with fewer than 12 months', () => {
    const result = analyzeMeters([
      { id: '1', label: '2024-01', year: 2024, month: 1, days: 31, kwh: 100, therms: 10, hdd: 100, cdd: 0 },
    ])
    expect(result.ok).toBe(false)
    expect(result.message).toMatch(/12/)
  })

  it('still flags a January spike when that month is also the coldest', () => {
    const days = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    const hdd = [1225, 830, 728, 440, 137, 18, 1, 1, 18, 230, 574, 1025]
    const cdd = [0, 0, 0, 6, 32, 239, 242, 253, 131, 19, 0, 0]
    const months = hdd.map((heat, index) => {
      const noise = 1 + (((index * 17) % 7) - 3) * 0.006
      let kwh = (340_000 + 70 * heat + 80 * cdd[index]) * noise
      if (index === 0) kwh += 700_000
      return {
        id: `live-${index}`,
        label: `2024-${String(index + 1).padStart(2, '0')}`,
        year: 2024,
        month: index + 1,
        days: days[index],
        kwh,
        therms: (5_500 + 30 * heat) * noise,
        hdd: heat,
        cdd: cdd[index],
        occupiedKw: 510,
        unoccupiedKw: 398,
      }
    })
    const result = analyzeMeters(months)
    expect(result.months[0].electricFlag).toBe(true)
    expect(result.months.slice(1).every((month) => !month.electricFlag)).toBe(true)
  })

  it('flags January on the Whitney and Seattle profiles and July on the NYC profile', () => {
    const whitney = analyzeMeters(buildProfile('whitney', climateNormals('Chicago', 2024)))
    expect(whitney.ok).toBe(true)
    expect(whitney.months[0].electricFlag).toBe(true)
    expect(whitney.stuckHvac).toBe(true)
    expect(whitney.unoccupiedRatio ?? 0).toBeGreaterThan(0.6)

    const seattle = analyzeMeters(buildProfile('seattle-boiler', climateNormals('Seattle', 2024)))
    expect(seattle.months[0].gasFlag).toBe(true)
    expect(seattle.stuckHvac).toBe(false)

    const nyc = analyzeMeters(buildProfile('nyc-chiller', climateNormals('New York City', 2024)))
    expect(nyc.months[6].electricFlag).toBe(true)
    expect(nyc.stuckHvac).toBe(false)
  })

  it('normalizes uneven billing periods by day before flagging', () => {
    const months = Array.from({ length: 12 }, (_, index) => {
      const days = index === 0 ? 40 : 28
      const perDay = index === 5 ? 200 : 100
      return {
        id: `m${index}`,
        label: `2024-${String(index + 1).padStart(2, '0')}`,
        year: 2024,
        month: index + 1,
        days,
        kwh: perDay * days,
        therms: 10 * days,
        hdd: 10 * days,
        cdd: 2 * days,
      }
    })
    const result = analyzeMeters(months)
    expect(result.ok).toBe(true)
    expect(result.months[0].electricFlag).toBe(false)
    expect(result.months[5].electricFlag).toBe(true)
  })
})

describe('csv parser', () => {
  it('reports empty files, bad numbers, and missing columns', () => {
    expect(parseMeterCsv('').errors[0]).toMatch(/empty/i)
    expect(parseMeterCsv('month,kwh\n').errors[0]).toMatch(/no data/i)
    expect(parseMeterCsv('note\nhello').errors[0]).toMatch(/kwh or therms/i)
    const bad = parseMeterCsv('month,kwh,therms\n2024-01,nope,10')
    expect(bad.errors[0]).toMatch(/numbers/i)
  })

  it('reads a monthly file with degree days', () => {
    const parsed = parseMeterCsv('month,days,kwh,therms,hdd,cdd\n2024-01,31,1000,50,800,0\n')
    expect(parsed.errors).toEqual([])
    expect(parsed.months[0].kwh).toBe(1000)
    expect(parsed.months[0].days).toBe(31)
    expect(parsed.hasDegreeDays).toBe(true)
  })
})

describe('retrofit package', () => {
  const building = {
    name: 'Test School',
    city: 'Chicago',
    address: '1 Main',
    sqft: 100_000,
    siteEnergyKbtu: 10_000_000,
    electricityKbtu: 4_000_000,
    gasKbtu: 6_000_000,
    ghgTons: 700,
    recoverableKbtu: 500_000,
    co2PerKbtu: 700 / 10_000_000,
  }

  it('stacks savings multiplicatively and caps them at the recoverable fraction', () => {
    const plan = planRetrofits(building, { elecRate: 0.13, gasRate: 1.1, rebatePct: 0, hvacFraction: 0.1 })
    const raw = 1 - plan.measures.reduce((product, measure) => product * (1 - measure.siteFraction), 1)
    expect(plan.rawFraction).toBeCloseTo(raw, 6)
    expect(plan.rawFraction).toBeGreaterThan(plan.recoverableFraction)
    expect(plan.cappedFraction).toBeCloseTo(plan.recoverableFraction, 6)
    expect(plan.cappedFraction).toBeLessThanOrEqual(0.3)
    expect(plan.packageSavings).toBeLessThanOrEqual(plan.recoverableFraction * plan.annualEnergyCost + 1)
    const additive = plan.measures.reduce((sum, measure) => sum + measure.siteFraction, 0)
    expect(plan.rawFraction).toBeLessThan(additive)
  })

  it('shortens payback when the rebate rises and ranks HVAC ahead of the envelope', () => {
    const base = planRetrofits(building, { elecRate: 0.13, gasRate: 1.1, rebatePct: 0, hvacFraction: 0.1 })
    const rebated = planRetrofits(building, { elecRate: 0.13, gasRate: 1.1, rebatePct: 0.5, hvacFraction: 0.1 })
    const hvac = base.measures.find((measure) => measure.id === 'hvac')
    const led = base.measures.find((measure) => measure.id === 'led')
    const envelope = base.measures.find((measure) => measure.id === 'envelope')
    expect(hvac?.simplePaybackYears ?? 99).toBeLessThan(envelope?.simplePaybackYears ?? 0)
    expect(led?.upfrontCost).toBeCloseTo(100_000 * 1.5, 5)
    expect(hvac?.netCost).toBeCloseTo(100_000 * 0.3, 5)
    const rebatedHvac = rebated.measures.find((measure) => measure.id === 'hvac')
    expect(rebatedHvac?.netCost).toBeCloseTo((hvac?.netCost ?? 0) / 2, 5)
    expect(rebatedHvac?.simplePaybackYears ?? 99).toBeLessThan(hvac?.simplePaybackYears ?? 0)
    expect(hvac && envelope && base.measures.indexOf(hvac)).toBeLessThan(base.measures.indexOf(envelope!))
  })
})

describe('offline weather fallback', () => {
  it('uses bundled normals when Open-Meteo fails', async () => {
    const result = await resolveDegreeDays('Chicago', 2024, async () => {
      throw new Error('offline')
    })
    expect(result.source).toBe('offline-normals')
    expect(result.months).toHaveLength(12)
    expect(result.months[0].hdd).toBe(climateNormals('Chicago', 2024)[0].hdd)
    expect(result.note).toMatch(/bundled/i)
  })
})
