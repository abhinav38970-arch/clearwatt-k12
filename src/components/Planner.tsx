import { useMemo, useState } from 'react'
import type { School } from '../data/schools'
import { schools } from '../data/schools'
import type { City } from '../lib/constants'
import { DEFAULT_ELEC_RATE, DEFAULT_GAS_RATE, HVAC_SAVINGS_DEFAULT } from '../lib/constants'
import { formatMoney, formatNumber, formatPayback, formatSchoolName } from '../lib/format'
import { planRetrofits, type PlannerBuilding, type RetrofitPlan } from '../lib/retrofit'
import { wasteFor, type BenchmarkMode } from '../lib/waste'

interface Props {
  school: School | null
  mode: BenchmarkMode
  medians: Record<City, number>
  onBrowse: () => void
  onPick: (school: School) => void
}

export function Planner({ school, mode, medians, onBrowse, onPick }: Props) {
  const [elecRate, setElecRate] = useState(DEFAULT_ELEC_RATE)
  const [gasRate, setGasRate] = useState(DEFAULT_GAS_RATE)
  const [rebatePct, setRebatePct] = useState(0)
  const [hvacFraction, setHvacFraction] = useState(HVAC_SAVINGS_DEFAULT)
  const [selected, setSelected] = useState<string[]>(['hvac', 'led', 'sensors', 'envelope', 'plumbing'])
  const [showMemo, setShowMemo] = useState(false)
  const [custom, setCustom] = useState(false)
  const [draft, setDraft] = useState({
    name: 'Custom school',
    city: 'Chicago',
    address: '',
    sqft: 150000,
    siteEui: 80,
    electricityKbtu: 4_000_000,
    gasKbtu: 6_000_000,
  })

  const building = useMemo(() => toBuilding(custom ? null : school, custom ? draft : null, mode, medians), [school, custom, draft, mode, medians])
  const portfolioFactor = useMemo(() => {
    let ghg = 0
    let energy = 0
    for (const row of schools) {
      if (row.ghgTons && row.siteEnergyKbtu) {
        ghg += row.ghgTons
        energy += row.siteEnergyKbtu
      }
    }
    return energy ? ghg / energy : 0
  }, [])

  const plan = useMemo(() => {
    if (!building) return null
    return planRetrofits(
      { ...building, co2PerKbtu: building.ghgTons && building.siteEnergyKbtu ? building.ghgTons / building.siteEnergyKbtu : portfolioFactor },
      { elecRate, gasRate, rebatePct, hvacFraction },
      selected,
    )
  }, [building, elecRate, gasRate, rebatePct, hvacFraction, selected, portfolioFactor])

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }

  if (showMemo && building && plan) {
    return (
      <Memo
        building={building}
        plan={plan}
        mode={mode}
        onBack={() => setShowMemo(false)}
      />
    )
  }

  return (
    <div className="space-y-5">
      <section className="panel p-4 sm:p-5">
        <p className="stat-label">Module 3</p>
        <h1 className="font-serif text-2xl">Retrofit and payback planner</h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-mute">
          Five K-12 measures, ranked by simple payback. Stacked savings use 1 − ∏(1 − sᵢ) and cannot exceed this building’s recoverable share of site energy.
          Rates and the rebate are planning assumptions, not a bid.
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <button type="button" className="border border-line px-3 py-2" onClick={onBrowse}>Choose from the explorer</button>
          <button type="button" className="border border-line px-3 py-2" onClick={() => setCustom((value) => !value)}>
            {custom ? 'Use selected building' : 'Enter a custom building'}
          </button>
          <button
            type="button"
            className="bg-pine px-3 py-2 text-panel"
            onClick={() => {
              const whitney = schools.find((row) => row.name.includes('Whitney Young'))
              if (!whitney) return
              setCustom(false)
              onPick(whitney)
            }}
          >
            Use Whitney Young CPS
          </button>
        </div>
        {custom && (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Field label="Name" value={draft.name} onChange={(value) => setDraft({ ...draft, name: value })} />
            <Field label="City" value={draft.city} onChange={(value) => setDraft({ ...draft, city: value })} />
            <Field label="Address" value={draft.address} onChange={(value) => setDraft({ ...draft, address: value })} />
            <Field label="Sq ft" value={String(draft.sqft)} numeric onChange={(value) => setDraft({ ...draft, sqft: Number(value) || 0 })} />
            <Field label="Site EUI" value={String(draft.siteEui)} numeric onChange={(value) => setDraft({ ...draft, siteEui: Number(value) || 0 })} />
            <Field label="Electric kBtu" value={String(draft.electricityKbtu)} numeric onChange={(value) => setDraft({ ...draft, electricityKbtu: Number(value) || 0 })} />
            <Field label="Gas kBtu" value={String(draft.gasKbtu)} numeric onChange={(value) => setDraft({ ...draft, gasKbtu: Number(value) || 0 })} />
          </div>
        )}
        {!custom && school && (
          <p className="mt-3 text-sm">
            Planning for <strong>{formatSchoolName(school.name)}</strong>, {school.city}, data year {school.dataYear}.
            Benchmark mode: {mode === 'national' ? 'EPA median' : mode === 'weather' ? 'weather-normalized EUI' : 'same-city median'}.
          </p>
        )}
        {!custom && !school && <p className="mt-3 text-sm text-mute">Select a building in the explorer, or enter custom inputs.</p>}
      </section>

      {building && plan && (
        <section className="panel p-4">
          <div className="grid gap-4 md:grid-cols-3">
            <Slider label={`Electricity $${elecRate.toFixed(2)}/kWh`} min={0.08} max={0.3} step={0.01} value={elecRate} onChange={setElecRate} />
            <Slider label={`Gas $${gasRate.toFixed(2)}/therm`} min={0.6} max={2.5} step={0.05} value={gasRate} onChange={setGasRate} />
            <Slider label={`Rebate ${Math.round(rebatePct * 100)}% of capital`} min={0} max={0.5} step={0.05} value={rebatePct} onChange={setRebatePct} />
            <Slider label={`HVAC savings ${Math.round(hvacFraction * 100)}% of site energy`} min={0.05} max={0.15} step={0.01} value={hvacFraction} onChange={setHvacFraction} />
          </div>
          <p className="mt-3 text-sm text-mute">
            Repriced annual bill {formatMoney(plan.annualEnergyCost)}. Recoverable share {(plan.recoverableFraction * 100).toFixed(1)}% of site energy.
            Package uses {(plan.cappedFraction * 100).toFixed(1)}% after stacking
            {plan.rawFraction > plan.recoverableFraction ? ' (the raw stack was higher and was capped)' : ''}.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-mute">
                <tr>
                  <th className="py-2 pr-2">Use</th>
                  <th className="py-2 pr-3">Measure</th>
                  <th className="py-2 pr-3">Upfront</th>
                  <th className="py-2 pr-3">$/yr</th>
                  <th className="py-2 pr-3">Payback</th>
                  <th className="py-2 pr-3">10-yr net</th>
                  <th className="py-2">t CO₂e</th>
                </tr>
              </thead>
              <tbody>
                {plan.measures.map((measure) => (
                  <tr key={measure.id} className="border-t border-line align-top">
                    <td className="py-2 pr-2">
                      <input type="checkbox" checked={measure.selected} onChange={() => toggle(measure.id)} aria-label={`Include ${measure.name}`} />
                    </td>
                    <td className="py-2 pr-3">
                      <div className="font-medium">{measure.name}</div>
                      <div className="text-xs text-mute">{measure.rationale}</div>
                    </td>
                    <td className="num py-2 pr-3">{formatMoney(measure.netCost)}</td>
                    <td className="num py-2 pr-3">{formatMoney(measure.annualSavings)}</td>
                    <td className="num py-2 pr-3">{formatPayback(measure.simplePaybackYears)}</td>
                    <td className="num py-2 pr-3">{formatMoney(measure.tenYearNet)}</td>
                    <td className="num py-2">{formatNumber(measure.co2eTons, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 grid gap-3 border border-pine bg-moss p-3 sm:grid-cols-4">
            <Mini label="Package $/yr" value={formatMoney(plan.packageSavings)} />
            <Mini label="Net capital" value={formatMoney(plan.packageNetCost)} />
            <Mini label="Simple payback" value={formatPayback(plan.packagePaybackYears)} />
            <Mini label="10-year net" value={formatMoney(plan.packageTenYearNet)} />
          </div>
          <button type="button" className="mt-4 bg-ink px-4 py-2 text-sm text-panel" onClick={() => setShowMemo(true)}>
            School board / principal action memo
          </button>
        </section>
      )}
    </div>
  )
}

function toBuilding(
  school: School | null,
  draft: { name: string; city: string; address: string; sqft: number; siteEui: number; electricityKbtu: number; gasKbtu: number } | null,
  mode: BenchmarkMode,
  medians: Record<City, number>,
): (PlannerBuilding & { ghgTons: number | null }) | null {
  if (draft) {
    const site = draft.siteEui * draft.sqft
    const uncapped = Math.max(0, (draft.siteEui - 48.5) * draft.sqft)
    return {
      name: draft.name,
      city: draft.city,
      address: draft.address,
      sqft: draft.sqft,
      siteEnergyKbtu: site,
      electricityKbtu: draft.electricityKbtu,
      gasKbtu: draft.gasKbtu,
      ghgTons: null,
      recoverableKbtu: Math.min(uncapped, 0.3 * site),
      co2PerKbtu: 0,
    }
  }
  if (!school) return null
  const cityMedian = medians[school.city]
  const waste = wasteFor(school, mode, cityMedian)
  return {
    name: formatSchoolName(school.name),
    city: school.city,
    address: school.address,
    sqft: school.sqft,
    siteEnergyKbtu: school.siteEnergyKbtu,
    electricityKbtu: school.electricityKbtu ?? 0,
    gasKbtu: school.gasKbtu ?? 0,
    ghgTons: school.ghgTons,
    recoverableKbtu: waste.recoverableKbtu,
    co2PerKbtu: 0,
  }
}

function Memo({
  building,
  plan,
  mode,
  onBack,
}: {
  building: PlannerBuilding & { ghgTons: number | null }
  plan: RetrofitPlan
  mode: BenchmarkMode
  onBack: () => void
}) {
  const benchmark =
    mode === 'weather' ? 'weather-normalized site EUI versus the EPA median of 48.5' : mode === 'city' ? 'the same-city median site EUI' : 'the EPA K-12 national median site EUI of 48.5'
  const payload = {
    building: building.name,
    city: building.city,
    benchmark,
    generated: new Date().toISOString().slice(0, 10),
    package: {
      annualSavings: Math.round(plan.packageSavings),
      netCost: Math.round(plan.packageNetCost),
      paybackYears: plan.packagePaybackYears,
      tenYearNet: Math.round(plan.packageTenYearNet),
      co2eTons: Math.round(plan.packageCo2),
      cappedFraction: plan.cappedFraction,
    },
    measures: plan.measures.filter((measure) => measure.selected).map((measure) => ({
      name: measure.name,
      netCost: Math.round(measure.netCost),
      annualSavings: Math.round(measure.annualSavings),
      paybackYears: measure.simplePaybackYears,
      tenYearNet: Math.round(measure.tenYearNet),
      co2eTons: Math.round(measure.co2eTons),
    })),
  }
  const csv = [
    'measure,net_cost,annual_savings,simple_payback_years,ten_year_net,co2e_tons',
    ...plan.measures.filter((measure) => measure.selected).map((measure) =>
      [
        `"${measure.name}"`,
        Math.round(measure.netCost),
        Math.round(measure.annualSavings),
        measure.simplePaybackYears?.toFixed(2) ?? '',
        Math.round(measure.tenYearNet),
        Math.round(measure.co2eTons),
      ].join(','),
    ),
    `"Stacked package (capped)",${Math.round(plan.packageNetCost)},${Math.round(plan.packageSavings)},${plan.packagePaybackYears?.toFixed(2) ?? ''},${Math.round(plan.packageTenYearNet)},${Math.round(plan.packageCo2)}`,
  ].join('\n')

  return (
    <div>
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <button type="button" className="border border-line px-3 py-2 text-sm" onClick={onBack}>Back to planner</button>
        <button type="button" className="bg-ink px-3 py-2 text-sm text-panel" onClick={() => window.print()}>Print / save PDF</button>
        <button type="button" className="border border-line px-3 py-2 text-sm" onClick={() => download('clearwatt-action-memo.csv', csv, 'text/csv')}>Export CSV</button>
        <button type="button" className="border border-line px-3 py-2 text-sm" onClick={() => download('clearwatt-action-memo.json', JSON.stringify(payload, null, 2), 'application/json')}>Export JSON</button>
      </div>
      <article id="action-memo" className="print-sheet panel mx-auto max-w-3xl bg-white p-6 sm:p-8">
        <p className="stat-label">ClearWatt · school board action memo</p>
        <h1 className="mt-1 font-serif text-3xl leading-tight">{building.name}</h1>
        <p className="text-sm text-mute">{building.address ? `${building.address} · ` : ''}{building.city}</p>
        <p className="mt-4 text-sm leading-relaxed">
          This screening memo compares the building with {benchmark}. Recoverable energy is capped at 30% of site use
          and at {(plan.recoverableFraction * 100).toFixed(1)}% for this building. Doing every checked measure together saves
          {' '}{(plan.cappedFraction * 100).toFixed(1)}% of site energy after multiplicative stacking
          (1 − product of (1 − each savings share)), not the sum of the rows.
          Combined utility savings are {formatMoney(plan.packageSavings)} per year against {formatMoney(plan.packageNetCost)} of net capital,
          a simple payback of {formatPayback(plan.packagePaybackYears)}. Ten-year undiscounted net is {formatMoney(plan.packageTenYearNet)}.
          Estimated CO₂e reduction is {formatNumber(plan.packageCo2, 0)} metric tons per year
          {building.ghgTons == null ? ' (portfolio emissions factor, because this building has no GHG total in the rollup)' : ''}.
        </p>
        <table className="mt-4 w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-mute">
            <tr>
              <th className="py-1">Measure</th>
              <th className="py-1">Net cost</th>
              <th className="py-1">$/yr</th>
              <th className="py-1">Payback</th>
            </tr>
          </thead>
          <tbody>
            {plan.measures.filter((measure) => measure.selected).map((measure) => (
              <tr key={measure.id} className="border-t border-line">
                <td className="py-1 pr-2">{measure.name}</td>
                <td className="num py-1">{formatMoney(measure.netCost)}</td>
                <td className="num py-1">{formatMoney(measure.annualSavings)}</td>
                <td className="num py-1">{formatPayback(measure.simplePaybackYears)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-4 text-xs leading-relaxed text-mute">
          Chicago, New York City, and Seattle are colder than the national school stock. A gap versus 48.5 is not an audit finding by itself.
          Costs assume $0.13/kWh and $1.10/therm unless the sliders were moved, plus $0.025/kBtu for other fuels.
          HVAC setback is a 5–15% operational range. LED is about $1.50/sq ft and 8% of site energy. Sensors are $0.40/sq ft and 3%.
          Envelope is $2.50/sq ft and 12% of gas. Low-flow plumbing is $0.15/sq ft, 4% of gas, and $0.05/sq ft-yr of water.
          This is a planning screen, not an investment-grade audit.
        </p>
      </article>
    </div>
  )
}

function Field({ label, value, onChange, numeric }: { label: string; value: string; onChange: (value: string) => void; numeric?: boolean }) {
  return (
    <label className="text-sm">
      <span className="stat-label">{label}</span>
      <input className="mt-1 w-full border border-line bg-white px-2 py-1" inputMode={numeric ? 'decimal' : 'text'} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

function Slider({ label, min, max, step, value, onChange }: { label: string; min: number; max: number; step: number; value: number; onChange: (value: number) => void }) {
  return (
    <label className="text-sm">
      <span className="stat-label">{label}</span>
      <input className="mt-2 w-full" type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="stat-label">{label}</p>
      <p className="num text-lg">{value}</p>
    </div>
  )
}

function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
