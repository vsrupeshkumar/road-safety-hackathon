import { Suspense, lazy } from 'react'
import {
  Bell,
  CircleUser,
  Gauge,
  GitCompare,
  MessagesSquare,
  Moon,
  ShieldCheck,
  Siren,
  Sun,
} from 'lucide-react'
import { Account } from './Account.tsx'
import type { Hazard } from './engine.ts'
import { Notices } from './Notices.tsx'
import { Plan } from './Plan.tsx'
import { PreRide } from './PreRide.tsx'
import { Procedure } from './Procedure.tsx'
import { Rooms } from './Rooms.tsx'

const Evidence = lazy(() => import('./Evidence.tsx').then((m) => ({ default: m.Evidence })))
const RelayLab = lazy(() => import('./RelayLab.tsx').then((m) => ({ default: m.RelayLab })))
const Sources = lazy(() => import('./Sources.tsx').then((m) => ({ default: m.Sources })))

export type ExtraPage =
  'account' | 'procedure' | 'preride' | 'notices' | 'plan' | 'rooms' | 'evidence' | 'sources' | 'lab'
const tabs: [ExtraPage, string, string][] = [
  ['plan', 'What if', 'Plan'],
  ['rooms', 'Rooms', 'Rooms'],
  ['preride', 'Before you ride', 'Check'],
  ['notices', 'Notices', 'Alerts'],
  ['procedure', 'Emergency', 'Emergency'],
  ['lab', 'Relay lab', 'Lab'],
  ['evidence', 'Evidence', 'Evidence'],
  ['sources', 'Data sources', 'Sources'],
  ['account', 'Account', 'You'],
]
export const extraPages = tabs.map(([id]) => id)
const icons = {
  plan: GitCompare,
  rooms: MessagesSquare,
  preride: ShieldCheck,
  notices: Bell,
  account: CircleUser,
}

// The pages that sit beside the ride: planning before, help during a crash, and the account
// after. On a phone they get a tab bar at the bottom and a quiet bar at the top; on a wide
// screen the same pages sit in a top bar.
export function Extra({
  page,
  dark,
  theme,
  back,
  spots,
  now,
}: {
  page: ExtraPage
  dark: boolean
  theme: () => void
  back: () => void
  spots: Hazard[]
  now: number
}) {
  return (
    <div className="extraShell">
      <header className="extraBar">
        <button type="button" className="brand" aria-label="RoadRelay home" onClick={back}>
          <img src="./mark.svg" alt="" />
          <span>RoadRelay</span>
        </button>
        <nav className="extraNav" aria-label="More pages">
          {tabs.map(([id, label]) => (
            <a key={id} href={`#${id}`} aria-current={page === id ? 'page' : undefined}>
              {label}
            </a>
          ))}
        </nav>
        <div className="extraTools">
          <a
            className="sos"
            href="#procedure"
            aria-label="Emergency steps"
            aria-current={page === 'procedure' ? 'page' : undefined}
          >
            <Siren /> <span>SOS</span>
          </a>
          <button type="button" className="btn" onClick={back}>
            Back to the ride
          </button>
          <button
            type="button"
            className="icon"
            aria-label={dark ? 'Day mode' : 'Night mode'}
            onClick={theme}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </div>
      </header>
      <main className="extraMain">
        {page === 'account' ? (
          <Account />
        ) : page === 'procedure' ? (
          <Procedure />
        ) : page === 'preride' ? (
          <PreRide />
        ) : page === 'plan' ? (
          <Plan spots={spots} now={now} />
        ) : page === 'rooms' ? (
          <Rooms spots={spots} />
        ) : page === 'evidence' || page === 'sources' || page === 'lab' ? (
          <Suspense fallback={<p className="hint">Loading…</p>}>
            {page === 'evidence' ? <Evidence /> : page === 'lab' ? <RelayLab /> : <Sources />}
          </Suspense>
        ) : (
          <Notices />
        )}
        {page === 'plan' || page === 'account' || page === 'rooms' ? (
          <a className="evLink" href="#evidence">
            <ShieldCheck /> Official road safety numbers for Tamil Nadu and Chennai
          </a>
        ) : null}
      </main>
      <nav className="tabBar" aria-label="Tabs">
        <button type="button" onClick={back}>
          <Gauge />
          <span>Ride</span>
        </button>
        {tabs
          .filter(([id]) => !['procedure', 'evidence', 'sources', 'lab'].includes(id))
          .map(([id, , short]) => {
            const Icon = icons[id as keyof typeof icons]
            return (
              <a key={id} href={`#${id}`} aria-current={page === id ? 'page' : undefined}>
                <Icon />
                <span>{short}</span>
              </a>
            )
          })}
      </nav>
    </div>
  )
}
