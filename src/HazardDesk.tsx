import { WarningLab } from './WarningLab.tsx'
import { FixFirst } from './FixFirst.tsx'
import type { useCases } from './useCases.ts'
import { useState } from 'react'
import { ChevronRight, Footprints, Construction, TriangleAlert, Route } from 'lucide-react'
import { MapView } from './Map.tsx'
import type { Hazard } from './engine.ts'
import { hazardDistance, sector } from './route.ts'

const icons = { 'Blind crossing': Footprints, 'Loose gravel': Construction, Pothole: TriangleAlert }
const groups = ['All', 'Confirmed', 'Pending'] as const

export function HazardDesk({
  spots,
  open,
  m,
  dark,
  now,
  wet,
  caseTools,
}: {
  spots: Hazard[]
  open: (key: string) => void
  m: number
  dark: boolean
  now: number
  wet: boolean
  caseTools: ReturnType<typeof useCases>
}) {
  const [view, setView] = useState<'Reports' | 'Fix-first'>('Reports')
  const [filter, show] = useState<(typeof groups)[number]>('All')
  const confirmed = spots.filter((s) => s.confirmed).length
  const counts = [spots.length, confirmed, spots.length - confirmed]
  const visible = spots.filter((s) => filter === 'All' || s.confirmed === (filter === 'Confirmed'))
  return (
    <section className="hazardWorkspace">
      <div className="evidence">
        <div className="reportTabs viewTabs">
          {(['Reports', 'Fix-first'] as const).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === view}
              onClick={() => setView(name)}
            >
              {name}
            </button>
          ))}
        </div>
        {view === 'Fix-first' ? (
          <FixFirst spots={spots} cases={caseTools.cases} actions={caseTools} wet={wet} now={now} />
        ) : (
          <>
            <div className="reportTabs">
              {groups.map((name, i) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={name === filter}
                  onClick={() => show(name)}
                >
                  {name}
                  <b>{counts[i]}</b>
                </button>
              ))}
            </div>
            {visible.map((item) => {
              const Icon = icons[item.kind]
              const age = Math.max(0, Math.floor((now - item.last) / 60000))
              const gap = item.m - Math.round(m)
              return (
                <button
                  type="button"
                  className="reportRow"
                  key={item.key}
                  onClick={() => open(item.key)}
                >
                  <span className={`reportIcon ${item.confirmed ? 'verified' : ''}`}>
                    <Icon />
                  </span>
                  <span className="reportInfo">
                    <span className="reportType">
                      <b>{item.kind}</b>
                      <em className={item.confirmed ? '' : 'gray'}>
                        {item.confirmed ? 'Confirmed' : 'Pending'}
                      </em>
                    </span>
                    <span>
                      {sector(item.m)} ·{' '}
                      {gap === 0
                        ? 'At rider'
                        : hazardDistance(Math.abs(item.m - m)) + (gap > 0 ? ' ahead' : ' behind')}
                    </span>
                    <small>
                      {item.m} m from start · {item.count} rider{item.count === 1 ? '' : 's'} ·{' '}
                      {age ? `${age} min ago` : 'Just now'}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              )
            })}
            {!visible.length && (
              <p className="noMatches">
                {spots.length
                  ? 'No reports match this filter.'
                  : 'No current reports. Add a hazard to start a review.'}
              </p>
            )}
          </>
        )}
      </div>
      <div className="reportMap">
        <div className="reportTitle">
          <Route />
          NH 16 <WarningLab />
        </div>
        <div className="mapStage">
          <MapView spots={visible} m={m} dark={dark} select={(h) => open(h.key)} />
        </div>
      </div>
    </section>
  )
}
