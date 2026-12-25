import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { exact, download, secs } from './CrossingWords.tsx'
import { expectation, firstDifference, replay, type CrossingCase, type Difference, type Replay } from './evaluate/crossing.ts'
import { exportCase, parseCase } from './evaluate/crossingCase.ts'

const maxBytes = 512 * 1024
type Result =
  | { state: 'match' | 'no-answer'; title: string; run: Replay }
  | { state: 'different'; title: string; run: Replay; first: Difference }
  | { state: 'refused'; reason: string; detail: string }
  | { state: 'not-saved'; detail: string }

const outcomeWords = { timely: 'Advisory in time', late: 'Advisory too late', missed: 'No advisory', unavailable: 'Timing not available' }
// Values from a file are shown as text, shortened, and never as markup or links.
const show = (v: unknown) => {
  const text = typeof v === 'string' ? v : (JSON.stringify(v) ?? 'nothing')
  return text.length > 200 ? `${text.slice(0, 200)}…` : text
}

function check(text: string): Result {
  const parsed = parseCase(text)
  if (!parsed.ok) return { state: 'refused', reason: show(parsed.reason), detail: parsed.detail ? show(parsed.detail) : '' }
  const c = parsed.case
  const run = replay(c)
  const title = show(c.title)
  if (!c.expected) return { state: 'no-answer', title, run }
  const first = firstDifference(c.expected, expectation(run))
  return first ? { state: 'different', title, run, first } : { state: 'match', title, run }
}

export function CrossingReplayFile({ c, both, say }: { c: CrossingCase; both: Replay; say: (text: string) => void }) {
  const [result, setResult] = useState<Result | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const open = async (f: File | undefined) => {
    if (!f) return
    if (input.current) input.current.value = ''
    let r: Result
    try {
      r = f.size > maxBytes ? { state: 'refused', reason: 'too-large', detail: '' } : check(await f.text())
    } catch {
      r = { state: 'refused', reason: 'unreadable', detail: '' }
    }
    setResult(r)
    say(
      r.state === 'match' ? 'Replay file checked. It matches.'
        : r.state === 'different' ? 'Replay file checked. It does not match.'
          : r.state === 'refused' ? 'Replay file refused.' : 'Replay file recomputed.',
    )
  }
  const save = () => {
    try {
      download('roadrelay-crossing-replay.json', exportCase({ ...c, expected: expectation(both) }))
    } catch (error) {
      setResult({ state: 'not-saved', detail: error instanceof RangeError ? error.message : 'The browser refused the download.' })
      say('Replay file not saved.')
    }
  }
  return (
    <section className="cxFiles" aria-labelledby="cxFilesTitle">
      <h2 id="cxFilesTitle">Do not trust this page. Check it.</h2>
      <p className="cxLead">
        Save the run you see above and open it in another browser. That browser works the answer out again from the inputs
        and compares every change on the screen, every alert and the distances. The file holds made-up data only: no account, no invite code, no real position.
      </p>
      <div className="cxRow">
        <button type="button" className="btn" onClick={save}>
          <Download aria-hidden="true" /> Export replay file
        </button>
        <label className="btn cxFile">
          <Upload aria-hidden="true" /> Import replay file
          <input ref={input} type="file" accept=".json,application/json" onChange={(e) => open(e.target.files?.[0])} />
        </label>
      </div>
      {result ? (
        <div className="cxVerdict cxChecked" data-tone={result.state === 'match' ? 'warned' : 'silent'} data-result={result.state}>
          {result.state === 'not-saved' ? (
            <>
              <strong>No file was saved</strong>
              <p>{result.detail}</p>
            </>
          ) : result.state === 'refused' ? (
            <>
              <strong>This file was not accepted</strong>
              <p>Reason: {result.reason}{result.detail ? `, ${result.detail}` : ''}</p>
            </>
          ) : (
            <>
              <strong>
                {result.state === 'match' ? 'Same result, worked out again here' : result.state === 'different' ? 'This file does not match its own inputs' : 'Worked out here. The file had no answer to compare'}
              </strong>
              <p className="cxFileTitle">Title in the file: “{result.title}”</p>
              {result.state === 'different' ? (
                <dl className="cxFacts">
                  <div><dt>First difference at</dt><dd>{result.first.atMs === null ? 'the summary' : exact(result.first.atMs)}</dd></div>
                  <div><dt>Field</dt><dd>{show(result.first.field)}</dd></div>
                  <div><dt>The file says</dt><dd>{show(result.first.expected)}</dd></div>
                  <div><dt>Worked out here</dt><dd>{show(result.first.actual)}</dd></div>
                </dl>
              ) : (
                <dl className="cxFacts">
                  <div><dt>Result</dt><dd>{outcomeWords[result.run.any.outcome]}</dd></div>
                  <div><dt>First advisory</dt><dd>{result.run.any.firstAheadMs === null ? 'None' : exact(result.run.any.firstAheadMs)}</dd></div>
                  <div><dt>Before braking has to start</dt><dd>{result.run.any.marginMs === null ? 'None' : secs(result.run.any.marginMs)}</dd></div>
                  <div><dt>Decisions replayed</dt><dd>{result.run.frames.length}</dd></div>
                </dl>
              )}
            </>
          )}
        </div>
      ) : null}
    </section>
  )
}
