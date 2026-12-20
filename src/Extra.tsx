import { Moon, Sun } from 'lucide-react'
import { Account } from './Account.tsx'
import { Notices } from './Notices.tsx'
import { PreRide } from './PreRide.tsx'
import { Procedure } from './Procedure.tsx'

export type ExtraPage = 'account' | 'procedure' | 'preride' | 'notices'
const tabs: [ExtraPage, string][] = [
  ['preride', 'Before you ride'],
  ['notices', 'Notices'],
  ['procedure', 'Emergency'],
  ['account', 'Account'],
]
export const extraPages = tabs.map(([id]) => id)

// The pages that sit beside the ride, not inside it: planning before, help during a crash,
// and the account after.
export function Extra({
  page,
  dark,
  theme,
  back,
}: {
  page: ExtraPage
  dark: boolean
  theme: () => void
  back: () => void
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
        ) : (
          <Notices />
        )}
      </main>
    </div>
  )
}
