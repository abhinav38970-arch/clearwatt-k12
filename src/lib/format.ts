export function formatNumber(value: number, digits = 0): string {
  return value.toLocaleString('en-US', {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  })
}

export function formatMoney(value: number, digits = 0): string {
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  })
}

export function formatCompactMoney(value: number): string {
  const sign = value < 0 ? '−' : ''
  const abs = Math.abs(value)
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(1)}B`
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`
  if (abs >= 10_000) return `${sign}$${(abs / 1_000).toFixed(1)}k`
  return formatMoney(value)
}

export function formatEui(value: number | null): string {
  if (value == null || Number.isNaN(value)) return '—'
  return value.toFixed(1)
}

export function formatPayback(years: number | null): string {
  if (years == null || !Number.isFinite(years)) return 'n/a'
  if (years < 0) return 'immediate'
  return `${years.toFixed(1)} yr`
}

export function formatSchoolName(name: string): string {
  return name.replace(/\s*-\s*CPS\b/g, ' CPS').replace(/\s{2,}/g, ' ').trim()
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}
