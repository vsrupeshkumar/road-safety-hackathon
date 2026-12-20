import { Moon, Sun } from 'lucide-react'
import { Account } from './Account.tsx'
import { Procedure } from './Procedure.tsx'

// The account and procedure pages. They sit outside the ride dock on purpose: the dock is for
// riding, these are for before and after.
export function Extra({
  page,
  dark,
  theme,
  back,
}: {
  page: 'account' | 'procedure'
  dark: boolean
  theme: () => void
  back: () => void
}) {
  return (
    <>
      <header>
        <div className="wrap bar">
          <button type="button" className="brand" aria-label="RoadRelay home" onClick={back}>
            <img src="./mark.svg" alt="" />
            RoadRelay
          </button>
          <nav className="extraNav" aria-label="Account and procedure">
            <a href="#account" aria-current={page === 'account' ? 'page' : undefined}>
              Account
            </a>
            <a href="#procedure" aria-current={page === 'procedure' ? 'page' : undefined}>
              Procedure
            </a>
          </nav>
          <div className="tools">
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
        </div>
      </header>
      <main className="records wrap">{page === 'account' ? <Account /> : <Procedure />}</main>
    </>
  )
}
