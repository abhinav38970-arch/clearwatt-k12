import { useEffect, useMemo, useState } from 'react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { METER_PROFILES, buildProfile, sampleWhitneyCsv, type ProfileId } from '../data/meterProfiles'
import { analyzeMeters, type LeakAnalysis, type MeterMonth } from '../lib/anomaly'
import { monthsToCsv, parseMeterCsv } from '../lib/csv'
import type { City } from '../lib/constants'
import { formatMoney, formatNumber } from '../lib/format'
import { resolveDegreeDays, type DegreeDaySeries } from '../lib/weather'

export function LeakDetector() {
  const [profileId, setProfileId] = useState<ProfileId | null>('whitney')
  const [uploaded, setUploaded] = useState<MeterMonth[] | null>(null)
  const [uploadRatio, setUploadRatio] = useState<number | null>(null)
  const [uploadNote, setUploadNote] = useState('')
  const [fileDegreeDays, setFileDegreeDays] = useState(false)
  const [city, setCity] = useState<City>('Chicago')
  const [year, setYear] = useState(2024)
  const [weather, setWeather] = useState<DegreeDaySeries | null>(null)
  const [analysis, setAnalysis] = useState<LeakAnalysis | null>(null)
  const [busy, setBusy] = useState(false)
  const [rows, setRows] = useState<MeterMonth[]>([])

  useEffect(() => {
    const profile = METER_PROFILES.find((item) => item.id === profileId)
    if (profile) {
      setCity(profile.city)
      setYear(profile.year)
    }
  }, [profileId])

  useEffect(() => {
    let cancelled = false
    async function run() {
      setBusy(true)
      const series = fileDegreeDays && uploaded
        ? {
            months: [],
            source: 'file' as const,
            note: 'Degree days were read from the uploaded file (base 65°F).',
          }
        : await resolveDegreeDays(city, year)
      if (cancelled) return
      const months = profileId
        ? buildProfile(profileId, series.source === 'file' ? [] : series.months)
        : uploaded ?? []
      const result = analyzeMeters(months, {
        degreeDays: series.source === 'file' ? undefined : series.months,
        unoccupiedRatio: profileId ? null : uploadRatio,
      })
      if (cancelled) return
      setWeather(series)
      setRows(months)
      setAnalysis(result)
      setBusy(false)
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [profileId, uploaded, uploadRatio, fileDegreeDays, city, year])

  const chart = useMemo(
    () =>
      (analysis?.months ?? []).map((month) => ({
        label: month.label.slice(5),
        kwh: Math.round(month.kwh),
        predicted: Math.round(month.predictedKwh),
      })),
    [analysis],
  )

  function onFile(file: File) {
    const reader = new FileReader()
    reader.onload = () => {
      const parsed = parseMeterCsv(String(reader.result ?? ''))
      setProfileId(null)
      setUploaded(parsed.months)
      setUploadRatio(parsed.unoccupiedRatio)
      setFileDegreeDays(parsed.hasDegreeDays)
      setUploadNote([...parsed.errors, ...parsed.warnings].join(' ') || `${parsed.months.length} rows loaded.`)
      const first = parsed.months[0]
      if (first) setYear(first.year)
    }
    reader.readAsText(file)
  }

  function downloadSample() {
    downloadText('edusave-whitney-young-sample.csv', sampleWhitneyCsv())
  }

  return (
    <div className="space-y-5">
      <section className="panel p-4 sm:p-5">
        <p className="stat-label">Module 2</p>
        <h1 className="font-serif text-2xl">Utility-bill and meter leak detector</h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-mute">
          Monthly electricity and gas are divided by days in the billing period, then regressed on heating and cooling degree days (base 65°F).
          The fit is repeated once with the largest positive residual held out, so one extreme month cannot hide inside the weather slope.
          A month is flagged when its modified z-score exceeds 3.5. Unoccupied load above 60% of occupied load reads as stuck HVAC.
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {METER_PROFILES.map((profile) => (
            <button
              key={profile.id}
              type="button"
              aria-pressed={profileId === profile.id}
              onClick={() => {
                setProfileId(profile.id)
                setUploaded(null)
                setFileDegreeDays(false)
                setUploadNote('')
              }}
              className={`border p-3 text-left ${profileId === profile.id ? 'border-pine bg-moss' : 'border-line bg-white'}`}
            >
              <div className="font-medium">{profile.title}</div>
              <p className="mt-1 text-xs leading-relaxed text-mute">{profile.summary}</p>
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          <button type="button" className="border border-ink px-3 py-2" onClick={downloadSample}>
            Download sample CSV
          </button>
          <label className="border border-line bg-white px-3 py-2">
            Upload CSV
            <input
              className="sr-only"
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) onFile(file)
              }}
            />
          </label>
          <label>
            City
            <select className="ml-2 border border-line bg-white px-2 py-1" value={city} onChange={(e) => setCity(e.target.value as City)}>
              <option>Chicago</option>
              <option>New York City</option>
              <option>Seattle</option>
            </select>
          </label>
          <label>
            Year
            <input className="ml-2 w-24 border border-line bg-white px-2 py-1" type="number" value={year} onChange={(e) => setYear(Number(e.target.value) || 2024)} />
          </label>
        </div>
        {uploadNote && <p className="mt-2 text-sm text-brass">{uploadNote}</p>}
      </section>

      <section className="panel p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="stat-label">{busy ? 'Running' : 'Result'}</p>
            <h2 className="font-serif text-xl">{analysis?.message ?? 'Waiting for a bill file.'}</h2>
            <p className="mt-1 text-sm text-mute">{weather?.note}</p>
          </div>
          {analysis?.ok && (
            <button type="button" className="border border-line px-3 py-2 text-sm" onClick={() => downloadText('edusave-meter-scan.csv', monthsToCsv(rows))}>
              Export this scan
            </button>
          )}
        </div>
        {analysis && !analysis.ok && <p className="mt-3 border border-brass bg-brassbg px-3 py-2 text-sm">{analysis.message}</p>}
        {analysis?.ok && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              <Mini label="Excess kWh" value={formatNumber(Math.round(analysis.totalExcessKwh))} />
              <Mini label="Excess therms" value={formatNumber(Math.round(analysis.totalExcessTherms))} />
              <Mini label="Excess cost" value={formatMoney(analysis.totalExcessCost)} />
              <Mini
                label="Baseload ratio"
                value={analysis.baseloadRatio == null ? '—' : analysis.baseloadRatio.toFixed(2)}
              />
            </div>
            <ul className="mt-4 space-y-2 text-sm leading-relaxed">
              {analysis.findings.map((finding) => (
                <li key={finding} className="border-l-2 border-pine pl-3">{finding}</li>
              ))}
            </ul>
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart} margin={{ top: 8, right: 12, bottom: 0, left: 8 }}>
                  <CartesianGrid stroke="#e4dfd4" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#5e584e" label={{ value: 'Month', position: 'insideBottomRight', offset: -4, fontSize: 11, fill: '#5c584e' }} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    stroke="#5e584e"
                    width={46}
                    tickFormatter={formatAxisKwh}
                    label={{ value: 'kWh', angle: -90, position: 'insideLeft', fontSize: 11, fill: '#5c584e' }}
                  />
                  <Tooltip formatter={(value) => formatNumber(typeof value === 'number' ? value : Number(value))} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="kwh" name="Actual kWh" stroke="#164E4A" strokeDasharray="5 3" dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="predicted" name="Weather model" stroke="#1B4D3E" dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-mute">
                  <tr>
                    <th className="py-1 pr-3">Month</th>
                    <th className="py-1 pr-3">Days</th>
                    <th className="py-1 pr-3">kWh</th>
                    <th className="py-1 pr-3">Therms</th>
                    <th className="py-1 pr-3">z kWh</th>
                    <th className="py-1 pr-3">z gas</th>
                    <th className="py-1">Flag</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.months.map((month) => {
                    const flagged = month.electricFlag || month.gasFlag || month.waterFlag
                    return (
                      <tr key={month.id} className={flagged ? 'bg-claybg' : 'border-b border-line/70'}>
                        <td className="py-1 pr-3">{month.label}</td>
                        <td className="num py-1 pr-3">{month.days}</td>
                        <td className="num py-1 pr-3">{formatNumber(Math.round(month.kwh))}</td>
                        <td className="num py-1 pr-3">{formatNumber(Math.round(month.therms))}</td>
                        <td className="num py-1 pr-3">{month.electricZ.toFixed(1)}</td>
                        <td className="num py-1 pr-3">{month.gasZ.toFixed(1)}</td>
                        <td className="py-1">{flagged ? 'Outlier' : ''}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-line bg-white px-3 py-2">
      <p className="stat-label">{label}</p>
      <p className="num text-lg">{value}</p>
    </div>
  )
}

function formatAxisKwh(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) {
    const millions = value / 1_000_000
    return `${Number.isInteger(millions) ? millions.toFixed(0) : millions.toFixed(1)}M`
  }
  if (abs >= 1_000) return `${Math.round(value / 1_000)}k`
  return String(value)
}

function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
