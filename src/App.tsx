import { useMemo, useState } from 'react'
import { schools, schoolKey, type School } from './data/schools'
import { Explorer } from './components/Explorer'
import { LeakDetector } from './components/LeakDetector'
import { Overview } from './components/Overview'
import { Planner } from './components/Planner'
import { EPA_K12_URL, EPA_MEDIAN_URL, SOURCES } from './lib/constants'
import type { BenchmarkMode } from './lib/waste'
import { cityMedians } from './lib/waste'

type Tab = 'overview' | 'explorer' | 'leaks' | 'planner'

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'explorer', label: 'Waste explorer' },
  { id: 'leaks', label: 'Leak detector' },
  { id: 'planner', label: 'Retrofit planner' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('overview')
  const [mode, setMode] = useState<BenchmarkMode>('national')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const medians = useMemo(() => cityMedians(schools), [])
  const selected = schools.find((school) => schoolKey(school) === selectedKey) ?? null

  function openSchool(school: School, nextTab?: Tab) {
    setSelectedKey(schoolKey(school))
    if (nextTab) setTab(nextTab)
  }

  function openWhitney() {
    const whitney = schools.find((school) => school.name.includes('Whitney Young'))
    if (whitney) setSelectedKey(schoolKey(whitney))
    setTab('planner')
  }

  return (
    <div className="min-h-screen">
      <header className="no-print border-b border-ink/15 bg-ink text-panel">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-serif text-3xl leading-none tracking-tight">ClearWatt</p>
            <p className="mt-1 max-w-xl text-sm text-panel/80">
              K-12 school energy and utility waste auditor. Buildings reported to city benchmarking programs — public, private, and religious.
            </p>
          </div>
          <nav className="flex flex-wrap gap-1" aria-label="Modules">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`px-3 py-2 text-sm ${tab === item.id ? 'bg-pine text-white' : 'text-panel/75 hover:bg-white/10 hover:text-white'}`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {tab === 'overview' && (
          <Overview
            onExplore={() => setTab('explorer')}
            onLeaks={() => setTab('leaks')}
            onWhitney={openWhitney}
            onBenchmark={() => setTab('explorer')}
            onDiagnose={() => setTab('leaks')}
            onAct={() => setTab('planner')}
          />
        )}
        {tab === 'explorer' && (
          <Explorer
            schools={schools}
            mode={mode}
            medians={medians}
            selectedKey={selectedKey}
            onMode={setMode}
            onSelect={(school) => openSchool(school)}
            onPlan={(school) => openSchool(school, 'planner')}
          />
        )}
        {tab === 'leaks' && <LeakDetector />}
        {tab === 'planner' && (
          <Planner
            school={selected}
            mode={mode}
            medians={medians}
            onBrowse={() => setTab('explorer')}
            onPick={(school) => setSelectedKey(schoolKey(school))}
          />
        )}
      </main>

      <footer className="no-print mx-auto max-w-6xl px-4 pb-10 text-xs leading-relaxed text-mute">
        <p>
          ENERGY STAR: districts spend over $8 billion a year on energy, and more than 30% can go to waste
          ({' '}
          <a className="underline" href={EPA_K12_URL}>energystar.gov/k-12</a>
          ). National median site EUI for K-12 is 48.5 kBtu/sq ft
          ({' '}
          <a className="underline" href={EPA_MEDIAN_URL}>Portfolio Manager median table</a>
          ).
        </p>
        <p className="mt-2">
          Sources:{' '}
          <a className="underline" href={SOURCES.Chicago.landing}>Chicago</a>
          {' · '}
          <a className="underline" href={SOURCES['New York City'].landing}>New York City LL84</a>
          {' · '}
          <a className="underline" href={SOURCES.Seattle.landing}>Seattle</a>
          . Retrieved 2026-12-11. No paid API keys. Open-Meteo is used only for degree days and fails over to bundled normals.
        </p>
      </footer>
    </div>
  )
}
