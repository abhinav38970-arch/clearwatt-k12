import { COLLINEAR_LIMIT } from './constants'
import { correlation, mean, rSquared, variance } from './stats'

export interface DegreeDayFit {
  intercept: number
  hddSlope: number
  cddSlope: number
  usedHdd: boolean
  usedCdd: boolean
  collinear: boolean
  predicted: number[]
  residuals: number[]
  r2: number
}

/** Gaussian elimination. Returns null when a pivot is effectively zero. */
export function solveLinear(matrix: number[][], vector: number[]): number[] | null {
  const n = vector.length
  const a = matrix.map((row, i) => [...row, vector[i]])
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row
    }
    if (Math.abs(a[pivot][col]) < 1e-10) return null
    ;[a[col], a[pivot]] = [a[pivot], a[col]]
    const divisor = a[col][col]
    for (let j = col; j <= n; j++) a[col][j] /= divisor
    for (let row = 0; row < n; row++) {
      if (row === col) continue
      const factor = a[row][col]
      for (let j = col; j <= n; j++) a[row][j] -= factor * a[col][j]
    }
  }
  return a.map((row) => row[n])
}

interface Coeffs {
  intercept: number
  hdd: number
  cdd: number
}

function fitSelected(y: number[], hdd: number[], cdd: number[], useHdd: boolean, useCdd: boolean): Coeffs | null {
  const columns: number[][] = [y.map(() => 1)]
  if (useHdd) columns.push(hdd)
  if (useCdd) columns.push(cdd)
  const k = columns.length
  const xtx = Array.from({ length: k }, () => Array(k).fill(0))
  const xty = Array(k).fill(0)
  for (let i = 0; i < y.length; i++) {
    for (let a = 0; a < k; a++) {
      xty[a] += columns[a][i] * y[i]
      for (let b = 0; b < k; b++) xtx[a][b] += columns[a][i] * columns[b][i]
    }
  }
  const beta = solveLinear(xtx, xty)
  if (!beta) return null
  let index = 1
  return {
    intercept: beta[0],
    hdd: useHdd ? beta[index++] : 0,
    cdd: useCdd ? beta[index] ?? 0 : 0,
  }
}

/**
 * OLS of daily use on daily HDD and CDD.
 * Collinear drivers are reduced to the one more correlated with use.
 * Negative slopes are clamped to 0 by refitting without that driver.
 */
export function fitDegreeDayModel(y: number[], hdd: number[], cdd: number[]): DegreeDayFit {
  const eps = 1e-8
  let useHdd = variance(hdd) > eps
  let useCdd = variance(cdd) > eps
  let collinear = false
  if (useHdd && useCdd && Math.abs(correlation(hdd, cdd)) > COLLINEAR_LIMIT) {
    collinear = true
    if (Math.abs(correlation(hdd, y)) >= Math.abs(correlation(cdd, y))) useCdd = false
    else useHdd = false
  }

  let coeffs = fitSelected(y, hdd, cdd, useHdd, useCdd)
  if (!coeffs) {
    useHdd = false
    useCdd = false
    coeffs = { intercept: mean(y), hdd: 0, cdd: 0 }
  }
  if (useHdd && coeffs.hdd < 0) {
    useHdd = false
    coeffs = fitSelected(y, hdd, cdd, false, useCdd) ?? { intercept: mean(y), hdd: 0, cdd: 0 }
  }
  if (useCdd && coeffs.cdd < 0) {
    useCdd = false
    coeffs = fitSelected(y, hdd, cdd, useHdd, false) ?? { intercept: mean(y), hdd: 0, cdd: 0 }
  }
  if (coeffs.hdd < 0) coeffs = { ...coeffs, hdd: 0 }
  if (coeffs.cdd < 0) coeffs = { ...coeffs, cdd: 0 }

  const predicted = y.map((_, i) => coeffs.intercept + coeffs.hdd * hdd[i] + coeffs.cdd * cdd[i])
  const residuals = y.map((value, i) => value - predicted[i])
  return {
    intercept: coeffs.intercept,
    hddSlope: useHdd ? coeffs.hdd : 0,
    cddSlope: useCdd ? coeffs.cdd : 0,
    usedHdd: useHdd && coeffs.hdd > 0,
    usedCdd: useCdd && coeffs.cdd > 0,
    collinear,
    predicted,
    residuals,
    r2: rSquared(y, predicted),
  }
}

/**
 * One closed-form fit, then a second fit with the largest positive residual
 * held out. Scoring uses the second fit so a single extreme month cannot
 * hide inside the weather slope.
 */
export function scoreDegreeDayModel(y: number[], hdd: number[], cdd: number[]): DegreeDayFit {
  const first = fitDegreeDayModel(y, hdd, cdd)
  if (y.length < 4) return first
  let hold = -1
  let maxResidual = 0
  first.residuals.forEach((residual, index) => {
    if (residual > maxResidual) {
      maxResidual = residual
      hold = index
    }
  })
  if (hold < 0) return first
  const keep = y.map((_, index) => index).filter((index) => index !== hold)
  const refit = fitDegreeDayModel(
    keep.map((index) => y[index]),
    keep.map((index) => hdd[index]),
    keep.map((index) => cdd[index]),
  )
  const predicted = y.map((_, index) => refit.intercept + refit.hddSlope * hdd[index] + refit.cddSlope * cdd[index])
  const residuals = y.map((value, index) => value - predicted[index])
  return {
    ...refit,
    predicted,
    residuals,
    r2: rSquared(y, predicted),
  }
}
