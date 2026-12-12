import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { School } from '../data/schools'
import { schoolKey } from '../data/schools'
import { MEDIAN_SITE_EUI, SOURCES, type City } from '../lib/constants'
import { formatCompactMoney, formatEui, formatMoney, formatNumber, formatSchoolName } from '../lib/format'
import { equivalents, wasteFor, buildProof, type BenchmarkMode } from '../lib/waste'

const PAGE = 40
const CITY_COLOR: Record<City, string> = {
  Chicago: '#164E4A',
  'New York City': '#1c3d5a',
  Seattle: '#8a5a28',
}

type SortKey = 'relative' | 'score' | 'recoverable' | 'eui' | 'sqft' | 'name'

interface Props {
  schools: School[]
  mode: BenchmarkMode
  medians: Record<City, number>
  selectedKey: string | null
  onMode: (mode: BenchmarkMode) => void
  onSelect: (school: School) => void
  onPlan: (school: School) => void
}

export function Explorer({ schools, mode, medians, selectedKey, onMode, onSelect, onPlan }: Props) {
  const [query, setQuery] = useState('')
  const [city, setCity] = useState<'All' | City>('All')
  const [score, setScore] = useState('all')
  const [size, setSize] = useState('all')
  const [built, setBuilt] = useState('all')
  const [doubleOnly, setDoubleOnly] = useState(false)
  const [hideFlagged, setHideFlagged] = useState(false)
  const [sort, setSort] = useState<SortKey>('relative')
  const [page, setPage] = useState(0)
  const [teacher, setTeacher] = useState(100_000)
  const [chromebook, setChromebook] = useState(300)
  const [classroom, setClassroom] = useState(1_000)
  const [openKey, setOpenKey] = useState<string | null>(selectedKey)

  const proof = useMemo(() => buildProof(schools, mode), [schools, mode])
  const eqs = equivalents(proof.recoverableCost, teacher, chromebook, classroom)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return schools.filter((school) => {
      if (city !== 'All' && school.city !== city) return false
      if (hideFlagged && school.dataQualityFlag) return false
      if (doubleOnly && school.siteEUI < MEDIAN_SITE_EUI * 2) return false
      if (score === 'lt50' && !(school.energyStarScore != null && school.energyStarScore < 50)) return false
      if (score === 'lt75' && !(school.energyStarScore != null && school.energyStarScore < 75)) return false
      if (score === 'gte75' && !(school.energyStarScore != null && school.energyStarScore >= 75)) return false
      if (score === 'none' && school.energyStarScore != null) return false
      if (size === 's' && school.sqft >= 50_000) return false
      if (size === 'm' && (school.sqft < 50_000 || school.sqft >= 150_000)) return false
      if (size === 'l' && (school.sqft < 150_000 || school.sqft >= 400_000)) return false
      if (size === 'xl' && school.sqft < 400_000) return false
      if (built === 'pre' && !(school.yearBuilt != null && school.yearBuilt < 1950)) return false
      if (built === 'mid' && !(school.yearBuilt != null && school.yearBuilt >= 1950 && school.yearBuilt < 1980)) return false
      if (built === 'late' && !(school.yearBuilt != null && school.yearBuilt >= 1980 && school.yearBuilt < 2000)) return false
      if (built === 'new' && !(school.yearBuilt != null && school.yearBuilt >= 2000)) return false
      if (!q) return true
      return `${school.name} ${school.address} ${school.id} ${school.city}`.toLowerCase().includes(q)
    })
  }, [schools, query, city, score, size, built, doubleOnly, hideFlagged])

  const sorted = useMemo(() => {
    const rows = filtered.map((school) => ({ school, waste: wasteFor(school, mode, medians[school.city]) }))
    rows.sort((a, b) => {
      if (sort === 'name') return a.school.name.localeCompare(b.school.name)
      if (sort === 'sqft') return b.school.sqft - a.school.sqft
      if (sort === 'eui') return b.school.siteEUI - a.school.siteEUI
      if (sort === 'recoverable') return b.waste.recoverableCost - a.waste.recoverableCost
      if (sort === 'score') {
        const as = a.school.energyStarScore ?? 101
        const bs = b.school.energyStarScore ?? 101
        return as - bs
      }
      return b.waste.relativeToCity - a.waste.relativeToCity
    })
    return rows
  }, [filtered, mode, medians, sort])

  useEffect(() => setPage(0), [query, city, score, size, built, doubleOnly, hideFlagged, sort, mode])

  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE))
  const visible = sorted.slice(page * PAGE, page * PAGE + PAGE)
  const opened = sorted.find((row) => schoolKey(row.school) === openKey) ?? schools
    .map((school) => ({ school, waste: wasteFor(school, mode, medians[school.city]) }))
    .find((row) => schoolKey(row.school) === openKey)

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpenKey(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const scatter = useMemo(
    () =>
      schools
        .filter((school) => school.energyStarScore != null && (!hideFlagged || !school.dataQualityFlag))
        .map((school) => ({
          eui: school.siteEUI,
          score: school.energyStarScore,
          city: school.city,
          name: formatSchoolName(school.name),
        })),
    [schools, hideFlagged],
  )

  const histogram = useMemo(() => {
    const bins = [
      { label: '≤48.5', test: (eui: number) => eui <= 48.5 },
      { label: '48.5–65', test: (eui: number) => eui > 48.5 && eui <= 65 },
      { label: '65–80', test: (eui: number) => eui > 65 && eui <= 80 },
      { label: '80–97', test: (eui: number) => eui > 80 && eui < 97 },
      { label: '≥97', test: (eui: number) => eui >= 97 },
    ]
    return bins.map((bin) => {
      const row: Record<string, string | number> = { label: bin.label }
      for (const name of ['Chicago', 'New York City', 'Seattle'] as const) {
        row[name] = schools.filter((school) => {
          if (school.city !== name) return false
          if (hideFlagged && school.dataQualityFlag) return false
          return bin.test(school.siteEUI)
        }).length
      }
      return row
    })
  }, [schools, hideFlagged])

  return (
    <div className="space-y-5">
      <section className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="stat-label">Proof of problem · live from the cleaned file</p>
            <h1 className="mt-1 font-serif text-2xl text-ink">Where reported school energy sits against a benchmark</h1>
          </div>
          <fieldset className="flex flex-wrap gap-1">
            <legend className="sr-only">Benchmark</legend>
            {(
              [
                ['national', 'EPA median 48.5'],
                ['weather', 'Weather-normalized vs 48.5'],
                ['city', 'Same-city median'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={mode === id}
                onClick={() => onMode(id)}
                className={`border px-2.5 py-1.5 text-xs ${mode === id ? 'border-pine bg-pine text-panel' : 'border-line bg-panel text-ink'}`}
              >
                {label}
              </button>
            ))}
          </fieldset>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
          <Kpi label="Buildings" value={formatNumber(proof.schoolCount)} note={`${formatNumber(proof.sqft / 1e6, 1)}M sq ft`} />
          <Kpi
            label="Above benchmark"
            value={`${proof.aboveMedianPct.toFixed(1)}%`}
            note={`${formatNumber(proof.aboveMedian)} of ${formatNumber(proof.comparableCount)}`}
          />
          <Kpi label="Score below 50" value={formatNumber(proof.scoreBelow50)} note={`${formatNumber(proof.scoredCount)} scored`} />
          <Kpi label="Recoverable / yr" value={formatCompactMoney(proof.recoverableCost)} note={`of ${formatCompactMoney(proof.annualEnergyCost)} bills`} />
          <Kpi label="CO₂e avoidable" value={`${formatNumber(Math.round(proof.recoverableCo2Tons))} t`} note={`${formatNumber(proof.ghgSchoolCount)} with GHG`} />
        </div>
        <p className="mt-3 text-sm leading-relaxed text-mute">
          About {formatNumber(Math.round(eqs.teachers))} teacher-years at {formatMoney(teacher)},{' '}
          {formatNumber(Math.round(eqs.chromebooks))} Chromebooks at {formatMoney(chromebook)}, or{' '}
          {formatNumber(Math.round(eqs.classrooms))} classroom supply budgets at {formatMoney(classroom)}. Those prices are assumptions.
        </p>
        <div className="mt-2 flex flex-wrap gap-3 text-xs text-mute">
          <label>Teacher $<input className="ml-1 w-24 border border-line bg-white px-1 py-0.5" type="number" value={teacher} min={1} onChange={(e) => setTeacher(Number(e.target.value) || 0)} /></label>
          <label>Chromebook $<input className="ml-1 w-20 border border-line bg-white px-1 py-0.5" type="number" value={chromebook} min={1} onChange={(e) => setChromebook(Number(e.target.value) || 0)} /></label>
          <label>Classroom $<input className="ml-1 w-20 border border-line bg-white px-1 py-0.5" type="number" value={classroom} min={1} onChange={(e) => setClassroom(Number(e.target.value) || 0)} /></label>
        </div>
        <p className="mt-3 border-t border-line pt-3 text-sm leading-relaxed">
          Chicago, New York City, and Seattle are colder than the national mix, so a gap versus 48.5 overstates pure waste.
          City medians are Chicago {medians.Chicago.toFixed(1)}, NYC {medians['New York City'].toFixed(1)}, Seattle {medians.Seattle.toFixed(1)}.
          Weather-normalized EUI is the city’s own figure where it was reported
          {mode === 'weather' ? ` (${formatNumber(proof.schoolCount - proof.comparableCount)} buildings omitted)` : ''}.
          Recoverable energy is capped at 30% of use. {formatNumber(proof.flaggedCount)} rows carry a data-quality flag and stay in the totals unless you hide them below.
        </p>
      </section>

      <section className="grid gap-4 lg:grid-cols-5">
        <div className="panel p-3 lg:col-span-3">
          <p className="stat-label mb-2">Site EUI vs ENERGY STAR score</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
                <CartesianGrid stroke="#e4dfd4" />
                <XAxis dataKey="eui" type="number" name="Site EUI" tick={{ fontSize: 11 }} stroke="#5e584e" />
                <YAxis dataKey="score" type="number" name="Score" domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#5e584e" width={32} />
                <Tooltip formatter={(value, name) => [typeof value === 'number' ? value.toFixed?.(1) ?? value : value, name]} />
                <ReferenceLine x={48.5} stroke="#164E4A" strokeDasharray="4 3" />
                {(['Chicago', 'New York City', 'Seattle'] as const).map((name) => (
                  <Scatter key={name} name={name} data={scatter.filter((row) => row.city === name)} fill={CITY_COLOR[name]} isAnimationActive={false} />
                ))}
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 text-xs text-mute">Horizontal axis is site EUI (kBtu/sq ft). Vertical axis is the ENERGY STAR score. The dashed line is the national median, 48.5.</p>
        </div>
        <div className="panel p-3 lg:col-span-2">
          <p className="stat-label mb-2">Buildings by site EUI bin</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={histogram} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
                <CartesianGrid stroke="#e4dfd4" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#5e584e" />
                <YAxis tick={{ fontSize: 11 }} stroke="#5e584e" width={32} />
                <Tooltip />
                <Bar dataKey="Chicago" stackId="a" fill={CITY_COLOR.Chicago} isAnimationActive={false} />
                <Bar dataKey="New York City" stackId="a" fill={CITY_COLOR['New York City']} isAnimationActive={false} />
                <Bar dataKey="Seattle" stackId="a" fill={CITY_COLOR.Seattle} isAnimationActive={false} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="panel p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <label className="text-sm md:col-span-2">
            <span className="stat-label">Search</span>
            <input
              className="mt-1 w-full border border-line bg-white px-2 py-2"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name, address, or id"
            />
          </label>
          <label className="text-sm">
            <span className="stat-label">City</span>
            <select className="mt-1 w-full border border-line bg-white px-2 py-2" value={city} onChange={(e) => setCity(e.target.value as 'All' | City)}>
              <option>All</option>
              <option>Chicago</option>
              <option>New York City</option>
              <option>Seattle</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="stat-label">Sort</span>
            <select className="mt-1 w-full border border-line bg-white px-2 py-2" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              <option value="relative">EUI vs city median</option>
              <option value="score">ENERGY STAR, worst first</option>
              <option value="recoverable">Recoverable $/yr</option>
              <option value="eui">Site EUI</option>
              <option value="sqft">Floor area</option>
              <option value="name">Name</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="stat-label">ENERGY STAR</span>
            <select className="mt-1 w-full border border-line bg-white px-2 py-2" value={score} onChange={(e) => setScore(e.target.value)}>
              <option value="all">All scores</option>
              <option value="lt50">Below 50</option>
              <option value="lt75">Below 75</option>
              <option value="gte75">75 or better</option>
              <option value="none">Unscored</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="stat-label">Floor area</span>
            <select className="mt-1 w-full border border-line bg-white px-2 py-2" value={size} onChange={(e) => setSize(e.target.value)}>
              <option value="all">All sizes</option>
              <option value="s">10–50k sq ft</option>
              <option value="m">50–150k</option>
              <option value="l">150–400k</option>
              <option value="xl">400k+</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="stat-label">Year built</span>
            <select className="mt-1 w-full border border-line bg-white px-2 py-2" value={built} onChange={(e) => setBuilt(e.target.value)}>
              <option value="all">Any year</option>
              <option value="pre">Before 1950</option>
              <option value="mid">1950–1979</option>
              <option value="late">1980–1999</option>
              <option value="new">2000 and later</option>
            </select>
          </label>
          <div className="flex flex-col justify-end gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={doubleOnly} onChange={(e) => setDoubleOnly(e.target.checked)} />
              Site EUI at least 2× 48.5
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={hideFlagged} onChange={(e) => setHideFlagged(e.target.checked)} />
              Hide flagged rows
            </label>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-mute">
            Showing {formatNumber(visible.length ? page * PAGE + 1 : 0)}–{formatNumber(Math.min(sorted.length, page * PAGE + visible.length))} of {formatNumber(sorted.length)}.
            Ranked by site EUI divided by that city’s median.
          </p>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              const whitney = schools.find((row) => row.name.includes('Whitney Young'))
              if (!whitney) return
              setCity('All')
              setQuery('')
              setScore('all')
              setDoubleOnly(false)
              setHideFlagged(false)
              setOpenKey(schoolKey(whitney))
              onSelect(whitney)
            }}
          >
            Whitney Young case study
          </button>
        </div>

        <div className="mt-3 hidden md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wide text-mute">
              <tr>
                <th className="py-2 pr-3 font-medium">Building</th>
                <th className="py-2 pr-3 font-medium">Year</th>
                <th className="py-2 pr-3 font-medium">Site EUI</th>
                <th className="py-2 pr-3 font-medium">Vs city</th>
                <th className="py-2 pr-3 font-medium">Score</th>
                <th className="py-2 pr-3 font-medium">Recoverable</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ school, waste }) => (
                <tr
                  key={schoolKey(school)}
                  className={`cursor-pointer border-b border-line/80 ${schoolKey(school) === selectedKey ? 'bg-moss' : 'hover:bg-paper'}`}
                  onClick={() => {
                    setOpenKey(schoolKey(school))
                    onSelect(school)
                  }}
                >
                  <td className="py-2 pr-3">
                    <div className="font-medium">{formatSchoolName(school.name)}</div>
                    <div className="text-xs text-mute">
                      {school.city === 'New York City' ? school.address : school.city}
                      {school.city === 'New York City' ? '' : ` · ${school.address}`}
                    </div>
                    <Flags school={school} />
                  </td>
                  <td className="num py-2 pr-3">{school.dataYear}</td>
                  <td className="num py-2 pr-3">{formatEui(school.siteEUI)}</td>
                  <td className="num py-2 pr-3">{waste.relativeToCity.toFixed(2)}×</td>
                  <td className="num py-2 pr-3">{school.energyStarScore ?? '—'}</td>
                  <td className="num py-2 pr-3">{formatMoney(waste.recoverableCost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-3 space-y-2 md:hidden">
          {visible.map(({ school, waste }) => (
            <button
              key={schoolKey(school)}
              type="button"
              className="w-full border border-line bg-white p-3 text-left"
              onClick={() => {
                setOpenKey(schoolKey(school))
                onSelect(school)
              }}
            >
              <div className="font-medium">{formatSchoolName(school.name)}</div>
              <div className="text-xs text-mute">{school.city === 'New York City' ? `${school.address} · ` : ''}{school.dataYear}</div>
              <div className="mt-1 text-sm">
                EUI {formatEui(school.siteEUI)} · {waste.relativeToCity.toFixed(2)}× city · {formatMoney(waste.recoverableCost)}/yr
              </div>
              <Flags school={school} />
            </button>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between text-sm">
          <button type="button" className="border border-line px-3 py-1 disabled:opacity-40" disabled={page === 0} onClick={() => setPage((n) => n - 1)}>Previous</button>
          <span className="text-mute">Page {page + 1} of {pageCount}</span>
          <button type="button" className="border border-line px-3 py-1 disabled:opacity-40" disabled={page + 1 >= pageCount} onClick={() => setPage((n) => n + 1)}>Next</button>
        </div>
      </section>

      {opened && (
        <div className="fixed inset-0 z-20 flex justify-end bg-ink/40" role="presentation" onClick={() => setOpenKey(null)}>
          <aside
            role="dialog"
            aria-label="School detail"
            className="h-full w-full max-w-md overflow-y-auto bg-panel p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="stat-label">{opened.school.city} · data year {opened.school.dataYear}</p>
                <h2 className="font-serif text-2xl leading-tight">{formatSchoolName(opened.school.name)}</h2>
                <p className="text-sm text-mute">{opened.school.address}</p>
              </div>
              <button type="button" className="border border-line px-2 py-1 text-sm" onClick={() => setOpenKey(null)}>Close</button>
            </div>
            <Flags school={opened.school} />
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <Metric label="Reported site EUI" value={`${formatEui(opened.school.siteEUI)} kBtu/sq ft`} />
              <Metric label="Weather-normalized EUI" value={opened.school.weatherNormalizedEui == null ? 'Not reported' : `${formatEui(opened.school.weatherNormalizedEui)}`} />
              <Metric label="ENERGY STAR" value={opened.school.energyStarScore == null ? 'Not scored' : String(opened.school.energyStarScore)} />
              <Metric label="Floor area" value={`${formatNumber(opened.school.sqft)} sq ft`} />
              <Metric label="Excess vs 48.5" value={`${formatEui(opened.school.siteEUI - MEDIAN_SITE_EUI)} EUI`} />
              <Metric label="Excess vs city median" value={`${formatEui(opened.school.siteEUI - medians[opened.school.city])} EUI`} />
              <Metric label="Uncapped excess" value={`${formatNumber(opened.waste.uncappedExcessKbtu)} kBtu`} />
              <Metric label="Recoverable kBtu" value={`${formatNumber(Math.round(opened.waste.recoverableKbtu))} kBtu`} />
              <Metric label="Annual energy cost" value={formatMoney(opened.school.annualEnergyCost)} />
              <Metric label="Recoverable $/yr" value={formatMoney(opened.waste.recoverableCost)} />
              <Metric label="CO₂e avoidable" value={opened.waste.recoverableCo2Tons == null ? 'Not in rollup' : `${formatNumber(opened.waste.recoverableCo2Tons, 0)} t`} />
              <Metric label="Year built" value={opened.school.yearBuilt == null ? '—' : String(Math.round(opened.school.yearBuilt))} />
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-mute">
              Recoverable kBtu is the lesser of uncapped excess and 30% of site energy ({formatNumber(opened.school.siteEnergyKbtu)} kBtu).
              Dollars use the blended rate of ${opened.school.costRate.toFixed(4)} per kBtu
              ($0.13/kWh, $1.10/therm, $0.025/kBtu residual).
              {opened.school.source === 'seattle' ? ' Seattle site EUI is (electricity + gas kBtu) / floor area, steam excluded. Demolished and inactive buildings are omitted. Weather-normalized EUI, ENERGY STAR, and GHG are included when the city reported them.' : ''}
              {opened.school.fuelReconciliation && opened.school.fuelReconciliation !== 'ok' ? ` Fuel check: ${opened.school.fuelReconciliation}.` : ''}
              {opened.school.dataQualityFlag ? ` Flag: ${opened.school.dataQualityFlag}.` : ''}
            </p>
            <div className="mt-3 text-sm">
              {formatMoney(opened.waste.recoverableCost)} ≈ {equivalents(opened.waste.recoverableCost, teacher, chromebook, classroom).teachers.toFixed(1)} teacher-years,{' '}
              {formatNumber(Math.round(equivalents(opened.waste.recoverableCost, teacher, chromebook, classroom).chromebooks))} Chromebooks,{' '}
              {formatNumber(Math.round(equivalents(opened.waste.recoverableCost, teacher, chromebook, classroom).classrooms))} classroom budgets.
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="bg-pine px-3 py-2 text-sm text-panel" onClick={() => onPlan(opened.school)}>
                Plan retrofits
              </button>
              <a className="border border-line px-3 py-2 text-sm" href={SOURCES[opened.school.city].landing} target="_blank" rel="noreferrer">
                Verify {opened.school.city} source
              </a>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}

function Kpi({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="border border-line bg-white px-3 py-2">
      <p className="stat-label">{label}</p>
      <p className="num text-xl text-ink">{value}</p>
      <p className="text-xs text-mute">{note}</p>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="stat-label">{label}</dt>
      <dd className="num mt-0.5">{value}</dd>
    </div>
  )
}

function Flags({ school }: { school: School }) {
  if (!school.dataQualityFlag) return null
  return (
    <div className="mt-1">
      <span className="bg-brassbg px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-brass">
        {school.dataQualityFlag}
      </span>
    </div>
  )
}
