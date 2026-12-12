export function mean(values: number[]): number {
  if (values.length === 0) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

export function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[mid]
  return (sorted[mid - 1] + sorted[mid]) / 2
}

/** Linear interpolation on (n−1)·p, matching the quartile check used on this file. */
export function quantile(values: number[], p: number): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const h = (sorted.length - 1) * p
  const lo = Math.floor(h)
  const hi = Math.ceil(h)
  if (lo === hi) return sorted[lo]
  return sorted[lo] * (hi - h) + sorted[hi] * (h - lo)
}

export function variance(values: number[]): number {
  if (values.length === 0) return 0
  const center = mean(values)
  return values.reduce((sum, value) => sum + (value - center) ** 2, 0) / values.length
}

export function correlation(left: number[], right: number[]): number {
  const n = Math.min(left.length, right.length)
  if (n === 0) return 0
  const leftMean = mean(left.slice(0, n))
  const rightMean = mean(right.slice(0, n))
  let num = 0
  let leftSq = 0
  let rightSq = 0
  for (let i = 0; i < n; i++) {
    const lx = left[i] - leftMean
    const rx = right[i] - rightMean
    num += lx * rx
    leftSq += lx * lx
    rightSq += rx * rx
  }
  if (leftSq === 0 || rightSq === 0) return 0
  return num / Math.sqrt(leftSq * rightSq)
}

/**
 * Modified z-score, 0.6745·(x−median)/scale.
 * Scale is MAD. When MAD is 0, scale falls back to the mean absolute deviation.
 * When that is also 0, every score is 0 and nothing is flagged.
 */
export function modifiedZScores(values: number[]): { scores: number[]; scale: number; scaleKind: 'mad' | 'mean-ad' | 'none' } {
  if (values.length === 0) return { scores: [], scale: 0, scaleKind: 'none' }
  const center = median(values)
  const absDev = values.map((value) => Math.abs(value - center))
  const mad = median(absDev)
  if (mad > 0) {
    return {
      scores: values.map((value) => (Z(value, center, mad))),
      scale: mad,
      scaleKind: 'mad',
    }
  }
  const meanAd = mean(absDev)
  if (meanAd > 0) {
    return {
      scores: values.map((value) => Z(value, center, meanAd)),
      scale: meanAd,
      scaleKind: 'mean-ad',
    }
  }
  return { scores: values.map(() => 0), scale: 0, scaleKind: 'none' }
}

function Z(value: number, center: number, scale: number): number {
  return (0.6745 * (value - center)) / scale
}

export function rSquared(actual: number[], predicted: number[]): number {
  if (actual.length === 0) return 0
  const center = mean(actual)
  let total = 0
  let residual = 0
  for (let i = 0; i < actual.length; i++) {
    total += (actual[i] - center) ** 2
    residual += (actual[i] - predicted[i]) ** 2
  }
  if (total === 0) return 1
  return 1 - residual / total
}
