import { describe, expect, it } from 'vitest'
import stats from '../data/verified_stats.json'
import { schools } from '../data/schools'
import { RECOVERABLE_CAP } from './constants'
import { buildProof } from './waste'

const headline = stats.all

describe('verified school file', () => {
  it('matches the committee headline counts and dollars', () => {
    const proof = buildProof(schools, 'national')
    expect(proof.schoolCount).toBe(headline.schools)
    expect(schools.filter((s) => s.city === 'Chicago')).toHaveLength(stats.byCity.Chicago.schools)
    expect(schools.filter((s) => s.city === 'New York City')).toHaveLength(stats.byCity['New York City'].schools)
    expect(schools.filter((s) => s.city === 'Seattle')).toHaveLength(stats.byCity.Seattle.schools)
    expect(new Set(schools.map((s) => `${s.source}:${s.id}`)).size).toBe(2312)
    expect(proof.aboveMedian).toBe(headline.aboveNational)
    expect(Number(proof.aboveMedianPct.toFixed(1))).toBe(headline.pctAboveNational)
    expect(proof.annualEnergyCost).toBe(headline.annualEnergyBillUsd)
    expect(proof.recoverableCost).toBe(headline.recoverableUsdVsNational)
    expect(Math.round(proof.recoverableCo2Tons)).toBe(headline.recoverableCo2eTons)
    expect(proof.sqft).toBe(headline.sqftTotal)
    expect(proof.atLeastDouble).toBe(headline.atLeast2xNational)
    expect(proof.scoredCount).toBe(headline.scored)
    expect(proof.scoreBelow50).toBe(headline.scoreBelow50)
    expect(proof.scoreBelow75).toBe(headline.scoreBelow75)
    expect(proof.ghgSchoolCount).toBe(headline.ghgRows)
    expect(proof.flaggedCount).toBe(stats.flaggedRows)
    expect(proof.byCity.Chicago.medianEui).toBe(stats.cityMedianEui.Chicago)
    expect(proof.byCity['New York City'].medianEui).toBe(stats.cityMedianEui['New York City'])
    expect(proof.byCity.Seattle.medianEui).toBe(stats.cityMedianEui.Seattle)
  })

  it('matches weather-normalized and same-city benchmark totals', () => {
    const weather = buildProof(schools, 'weather')
    const city = buildProof(schools, 'city')
    expect(weather.comparableCount).toBe(headline.wnRows)
    expect(weather.aboveMedian).toBe(headline.wnAboveNational)
    expect(Number(weather.aboveMedianPct.toFixed(1))).toBe(headline.pctWnAboveNational)
    expect(weather.recoverableCost).toBe(headline.recoverableUsdVsWeatherNormalized)
    expect(city.aboveMedian).toBe(headline.aboveOwnCityMedian)
    expect(Number(city.aboveMedianPct.toFixed(1))).toBe(headline.pctAboveOwnCityMedian)
    expect(city.recoverableCost).toBe(headline.recoverableUsdVsCityMedian)
    const chicagoNyc = schools.filter((s) => s.city !== 'Seattle' && s.weatherNormalizedEui != null)
    const chicagoNycAbove = chicagoNyc.filter((s) => (s.weatherNormalizedEui ?? 0) > 48.5).length
    expect(Number(((100 * chicagoNycAbove) / chicagoNyc.length).toFixed(1))).toBe(87.2)
  })

  it('keeps every recoverable kBtu inside the 30% cap and drops the old excess field', () => {
    for (const school of schools) {
      expect(Number.isFinite(school.siteEUI)).toBe(true)
      expect(Number.isFinite(school.sqft)).toBe(true)
      expect(Number.isFinite(school.annualEnergyCost)).toBe(true)
      expect(Number.isFinite(school.recoverableCost)).toBe(true)
      expect(school.recoverableKbtu).toBeLessThanOrEqual(school.uncappedExcessKbtu + 1)
      expect(school.recoverableKbtu).toBeLessThanOrEqual(RECOVERABLE_CAP * school.siteEnergyKbtu + 1)
      expect(school).not.toHaveProperty('excessKbtu')
    }
  })

  it('has no duplicate ids and no demolished or inactive Seattle rows', () => {
    const seattle = schools.filter((s) => s.city === 'Seattle')
    expect(seattle.some((s) => /demolished|inactive/i.test(s.name))).toBe(false)
    expect(seattle.filter((s) => s.ghgTons != null).length).toBe(stats.byCity.Seattle.ghgRows)
    expect(seattle.filter((s) => s.energyStarScore != null).length).toBe(stats.byCity.Seattle.scored)
  })

  it('checks NYC fuel components within 3% where the city breakdown reconciles', () => {
    const nyc = schools.filter((s) => s.source === 'nyc')
    const reconciled = nyc.filter((s) => s.fuelReconciliation === 'ok')
    expect(nyc).toHaveLength(stats.nycFuelSumAssertion.nycRows)
    expect(reconciled).toHaveLength(stats.nycFuelSumAssertion.passWithin3pct)
    expect(nyc.filter((s) => s.fuelReconciliation !== 'ok')).toHaveLength(
      stats.nycFuelSumAssertion.rowsMissingElecOrSite + stats.nycFuelSumAssertion.failWithin3pct,
    )
  })

  it('spot-checks Whitney Young and the default rank order', () => {
    const whitney = schools.find((s) => s.name.includes('Whitney Young'))
    const spot = stats.spotChecks.find((row) => row.name.includes('Whitney Young'))
    expect(whitney?.siteEUI).toBe(spot?.siteEUI)
    expect(whitney?.energyStarScore).toBe(spot?.energyStarScore)
    expect(whitney?.recoverableCost).toBe(spot?.recoverableCost)
    expect(whitney?.sqft).toBe(spot?.sqft)
    const ranked = schools
      .filter((s) => !s.dataQualityFlag)
      .slice()
      .sort((a, b) => b.euiVsCityMedian - a.euiVsCityMedian)
    expect(ranked[0].name).toBe(stats.top10ByEuiVsCityMedian[0].name)
    expect(Number(ranked[0].euiVsCityMedian.toFixed(2))).toBe(stats.top10ByEuiVsCityMedian[0].euiVsCityMedian)
  })
})
