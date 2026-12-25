import { useEffect, useRef, useState } from 'react'
import { reviewErrors, reviewLimits, type SiteReview } from './crossing.ts'
import { towards, whole } from './CrossingWords.tsx'
import { demoSites } from './evaluate/crossing.ts'
import { lengthM } from './route.ts'
import { difference, lookOf, type Difference, type Look, type Settled } from './secondLook.ts'

const differs: Record<Difference, string> = {
  'one-saw-a-clear-view': 'one saw a blocked view and the other a clear one',
  'other-direction': 'they name different approaches',
  'other-place': 'they name places more than 50 m apart',
}
/** The outcome in words. The draft is the first answer. */
export function lookResult(said: Settled | null, draft: SiteReview, looks: readonly Look[]) {
  if (said?.state === 'agreed')
    return said.by[0] === 0
      ? 'Two people agree. You can install it now.'
      : 'The second and third person agree, and the first was different. Installing uses what those two saw.'
  if (said?.state === 'clear') return 'Two people saw a clear view. There is nothing to install.'
  if (said?.state === 'unresolved') return 'Three people, three answers. Nothing can be installed. Look at the place again together, then write a new draft.'
  const why = looks[0] ? difference(lookOf(draft), looks[0]) : null
  return `The two people do not agree: ${why ? differs[why] : 'their answers differ'}. Ask a third person.`
}

const middle = (demoSites[0].fromM + demoSites[0].toM) / 2
const number = (text: string) => (text.trim() === '' ? Number.NaN : Number(text))

/** A later person's answer, given without seeing the first. Every field starts empty, because
 * someone who only confirms repeats the mistake. */
export function CrossingLook({ draft, person, save, stop }: { draft: SiteReview; person: number; save: (l: Look) => void; stop: () => void }) {
  const [sees, setSees] = useState<Look['sees'] | null>(null)
  const [direction, setDirection] = useState<1 | -1 | null>(null)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [error, setError] = useState('')
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])
  const submit = () => {
    if (!sees) return setError('Say whether the view is blocked or clear.')
    if (sees === 'clear') return save({ sees })
    if (!direction) return setError('Say which riders cannot see the crossing.')
    const look: Look = { sees, direction, fromM: number(from), toM: number(to) }
    if (reviewErrors({ ...draft, direction, fromM: look.fromM, toM: look.toM }).includes('interval'))
      return setError(`Enter two places from 0 to ${whole(lengthM)} m, the start first and at most ${reviewLimits.maxLengthM} m apart.`)
    save(look)
  }
  return (
    <form
      className="cxLook" noValidate
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <h3 ref={title} tabIndex={-1}>{person === 2 ? 'Second' : 'Third'} person: what do you see?</h3>
      <p>Hand over the phone. Look at the place yourself, then answer. The earlier answer is hidden, so you cannot copy it by accident.</p>
      <p className="cxNote">For this rehearsal, the made-up crossing is at {whole(middle)} m.</p>
      <fieldset className="cxChoice">
        <legend>The view of the crossing</legend>
        {(['blocked', 'clear'] as const).map((x) => (
          <label key={x}>
            <input type="radio" name="sees" checked={sees === x} onChange={() => setSees(x)} />
            <span>{x === 'blocked' ? 'Blocked for some riders' : 'Clear from both sides'}</span>
          </label>
        ))}
      </fieldset>
      {sees === 'blocked' ? (
        <>
          <fieldset className="cxChoice">
            <legend>Blocked for riders coming from</legend>
            {([1, -1] as const).map((d) => (
              <label key={d}>
                <input type="radio" name="lookDirection" checked={direction === d} onChange={() => setDirection(d)} />
                <span>{towards(d)}</span>
              </label>
            ))}
          </fieldset>
          <div className="cxPair">
            <div className="cxField">
              <label htmlFor="cx-look-from">Starts at (metres)</label>
              <input id="cx-look-from" type="number" inputMode="decimal" step="any" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="cxField">
              <label htmlFor="cx-look-to">Ends at (metres)</label>
              <input id="cx-look-to" type="number" inputMode="decimal" step="any" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>
        </>
      ) : null}
      {error ? <p className="cxError" role="alert">{error}</p> : null}
      <div className="cxRow">
        <button type="submit" className="btn dark">Save my answer</button>
        <button type="button" className="btn" onClick={stop}>Stop without answering</button>
      </div>
    </form>
  )
}
