import { schools } from '../data/schools'
import { EPA_MEDIAN_URL, SOURCES } from '../lib/constants'
import { formatCompactMoney, formatNumber } from '../lib/format'
import { buildProof } from '../lib/waste'

interface Props {
  onExplore: () => void
  onLeaks: () => void
  onWhitney: () => void
  onBenchmark: () => void
  onDiagnose: () => void
  onAct: () => void
}

export function Overview({ onExplore, onLeaks, onWhitney, onBenchmark, onDiagnose, onAct }: Props) {
  const national = buildProof(schools, 'national')
  const city = buildProof(schools, 'city')
  const chicagoNyc = schools.filter((school) => school.city !== 'Seattle' && school.weatherNormalizedEui != null)
  const chicagoNycAbove = chicagoNyc.filter((school) => (school.weatherNormalizedEui ?? 0) > 48.5).length
  const weatherPct = chicagoNyc.length ? (100 * chicagoNycAbove) / chicagoNyc.length : 0
  const teachers = Math.round(national.recoverableCost / 100_000)

  return (
    <div className="space-y-8">
      <section className="max-w-3xl">
        <p className="stat-label">Chicago · New York City · Seattle</p>
        <h1 className="mt-2 font-serif text-4xl leading-tight tracking-tight text-ink sm:text-5xl">
          School energy waste, named by building.
        </h1>
        <p className="mt-3 text-base leading-relaxed text-mute">
          ClearWatt reads municipal benchmarking filings and shows which K-12 buildings are using more energy than the EPA median, where the bill is leaking, and which fixes pay back.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          value={formatNumber(national.schoolCount)}
          label="K-12 school buildings audited"
          note={`Chicago, NYC, Seattle · ${formatNumber(national.sqft / 1e6, 1)}M sq ft`}
        />
        <Stat
          value={`${national.aboveMedianPct.toFixed(1)}%`}
          label="Above EPA national median"
          note={`${weatherPct.toFixed(1)}% even weather-normalized in Chicago and NYC`}
        />
        <Stat
          value={`${formatCompactMoney(national.recoverableCost)} / yr`}
          label="Recoverable utility waste"
          note={`~${formatNumber(teachers)} teacher salaries · ${formatCompactMoney(city.recoverableCost)} vs own-city median`}
        />
        <Stat
          value={`${formatNumber(Math.round(national.recoverableCo2Tons))} t`}
          label="Avoidable CO₂e per year"
          note={`Across ${formatNumber(national.ghgSchoolCount)} schools that report emissions`}
        />
      </section>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" onClick={onExplore}>
          Explore the {formatNumber(national.schoolCount)} schools →
        </button>
        <button type="button" className="btn-secondary" onClick={onLeaks}>
          Try the leak detector
        </button>
        <button type="button" className="btn-secondary" onClick={onWhitney}>
          See Whitney Young case study
        </button>
      </div>

      <section>
        <h2 className="font-serif text-2xl">Who ClearWatt is built for</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <Audience
            title="Facilities directors"
            body="Spot the worst-performing buildings and catch stuck HVAC or boiler leaks from monthly bills before paying for an on-site audit."
          />
          <Audience
            title="Principals and school boards"
            body="Turn a filing into a one-page printable action memo with ranked fixes, payback, and teacher-salary equivalents."
          />
          <Audience
            title="Students, parents, and taxpayers"
            body="Look up a reported school in Chicago, New York City, or Seattle and compare it with the EPA median and same-city peers."
          />
        </div>
      </section>

      <section>
        <h2 className="font-serif text-2xl">How it works</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <Step n="01" title="Benchmark" line="Rank every filing against 48.5 and against its own city." onClick={onBenchmark} />
          <Step n="02" title="Diagnose" line="Weather-normalize a year of bills and flag the abnormal months." onClick={onDiagnose} />
          <Step n="03" title="Act" line="Rank five retrofits by payback and export the board memo." onClick={onAct} />
        </div>
      </section>

      <p className="border-t border-line pt-4 text-xs leading-relaxed text-mute">
        Filings from{' '}
        <a className="underline" href={SOURCES.Chicago.landing}>Chicago Energy Benchmarking</a>,{' '}
        <a className="underline" href={SOURCES['New York City'].landing}>NYC Local Law 84</a>, and{' '}
        <a className="underline" href={SOURCES.Seattle.landing}>Seattle Building Energy Benchmarking</a>.
        EPA ENERGY STAR K-12 median is 48.5 kBtu/sq ft (
        <a className="underline" href={EPA_MEDIAN_URL}>national median table</a>
        ).
      </p>
    </div>
  )
}

function Stat({ value, label, note }: { value: string; label: string; note: string }) {
  return (
    <div className="border border-ink/15 bg-white px-4 py-4">
      <p className="num text-3xl leading-none text-ink sm:text-4xl">{value}</p>
      <p className="mt-3 text-sm font-medium text-ink">{label}</p>
      <p className="mt-1 text-xs leading-relaxed text-mute">{note}</p>
    </div>
  )
}

function Audience({ title, body }: { title: string; body: string }) {
  return (
    <div className="border border-line bg-white p-4">
      <h3 className="font-serif text-xl">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-mute">{body}</p>
    </div>
  )
}

function Step({ n, title, line, onClick }: { n: string; title: string; line: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="border border-line bg-white p-4 text-left hover:border-pine">
      <p className="num text-xs tracking-widest text-pine">{n}</p>
      <p className="mt-2 font-serif text-xl">{title}</p>
      <p className="mt-1 text-sm leading-relaxed text-mute">{line}</p>
    </button>
  )
}
