import { useEffect, useRef } from 'react'
import { save } from './account.ts'
import type { Cases } from './cases.ts'
import { caseEntry } from './history.ts'

// While signed in, each change to a hazard case is written to the rider's saved history.
// Changes made before this page opened are not replayed. The Account page can back those up.
export function useCaseHistory(cases: Cases) {
  const seen = useRef<Record<string, string> | null>(null)
  useEffect(() => {
    const now: Record<string, string> = {}
    for (const c of Object.values(cases)) now[c.key] = `${c.status}@${c.history.at(-1)?.at ?? 0}`
    const before = seen.current
    seen.current = now
    if (before === null) return
    for (const c of Object.values(cases))
      if (before[c.key] !== now[c.key] && c.status !== 'Open') void save(caseEntry(c, Date.now()))
  }, [cases])
}
