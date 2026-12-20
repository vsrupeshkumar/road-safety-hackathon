import { Download, Send } from 'lucide-react'
import { ShareButton } from './ShareButton.tsx'
import { useState } from 'react'
import {
  type CaseRec,
  type Cases,
  type Info,
  escalation,
  overdue,
  proofNeeded,
  scorecard,
} from './cases.ts'
import type { Hazard } from './engine.ts'
import { type Ranked, cityMessage, csv, dueDays, geojson, isNight, rank } from './fixfirst.ts'
import { sector } from './route.ts'

type Actions = {
  send: (key: string, info: Info) => void
  claim: (key: string) => void
  pass: (key: string, rider: number) => void
}
const day = 86400000

function download(text: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const fmt = (t: number) =>
  new Date(t).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  })

export function FixFirst({
  spots,
  cases,
  actions,
  wet,
  now,
}: {
  spots: Hazard[]
  cases: Cases
  actions: Actions
  wet: boolean
  now: number
}) {
  // A demo control so escalation can be seen without waiting a week.
  const [skew, setSkew] = useState(0)
  const [writing, write] = useState<string>()
  const [copied, copy] = useState('')
  const at = now + skew * day
  const list = rank(spots, { night: isNight(now), wet })
  const card = scorecard(
    cases,
    list.map((x) => x.hazard.key),
    at,
  )
  const closed = Object.values(cases).filter(
    (c) => c.status === 'Verified fixed' && c.info && !list.some((x) => x.hazard.key === c.key),
  )
  const status = (k: string) => cases[k]?.status ?? 'Open'

  return (
    <section className="fixFirst" aria-label="Fix-first list">
      <fieldset className="fixCard">
        <legend className="srOnly">Agency scorecard</legend>
        {(
          [
            ['Open', card.open],
            ['Overdue', card.overdue],
            ['Verified fixed', card.fixed],
            ['Reopened', card.reopened],
          ] as const
        ).map(([label, n]) => (
          <div key={label}>
            <b>{n}</b>
            <span>{label}</span>
          </div>
        ))}
      </fieldset>
      <div className="fixTools">
        <ShareButton
          label="Share this list"
          disabled={!list.length}
          text={() =>
            `Roads to fix first (RoadRelay):\n${list
              .slice(0, 5)
              .map(
                (x, i) =>
                  `${i + 1}. ${x.hazard.kind} near ${sector(x.hazard.m)}, ${x.band} danger, ${x.hazard.count} riders`,
              )
              .join('\n')}\nRanked by danger to riders. Check on site before you act.`
          }
        />
        <details className="techCopy">
          <summary>For the city's data team</summary>
          <div className="row">
            <button
              type="button"
              className="btn"
              disabled={!list.length}
              onClick={() =>
                download(
                  JSON.stringify(geojson(list, now, status), null, 2),
                  'roadrelay-hazards.geojson',
                  'application/geo+json',
                )
              }
            >
              <Download /> GeoJSON
            </button>
            <button
              type="button"
              className="btn"
              disabled={!list.length}
              onClick={() => download(csv(list, status), 'roadrelay-hazards.csv', 'text/csv')}
            >
              <Download /> CSV
            </button>
          </div>
        </details>
        <button type="button" className="link" onClick={() => setSkew(skew + 8)}>
          Demo: skip 8 days{skew ? ` (+${skew})` : ''}
        </button>
      </div>
      <p className="fixNote">
        Ranked by danger to riders: severity × riders reporting × night or rain. A starting point,
        not validated against crashes. Deadlines are {dueDays.High}, {dueDays.Medium} and{' '}
        {dueDays.Low} days for High, Medium and Low. The agency is an assumption to confirm.
      </p>
      {list.map((x, i) => (
        <Row
          key={x.hazard.key}
          x={x}
          i={i}
          c={cases[x.hazard.key]}
          at={at}
          actions={actions}
          writing={writing === x.hazard.key}
          toggle={() => write(writing === x.hazard.key ? undefined : x.hazard.key)}
          copied={copied === x.hazard.key}
          copy={() => copy(x.hazard.key)}
        />
      ))}
      {closed.map((c) => (
        <article className="fixRow closed" key={c.key} aria-label={`Closed ${c.info?.kind}`}>
          <header>
            <b>{c.info?.kind}</b>
            <span>{c.info ? sector(c.info.m) : ''}</span>
            <em className="status sVerifiedfixed">Verified fixed</em>
          </header>
          <small>
            Closed {c.closedAt ? fmt(c.closedAt) : ''} by {c.passes.length} riders passing cleanly.
            The warning is off.
          </small>
          <details>
            <summary>History</summary>
            <ol>
              {c.history.map((h, j) => (
                <li key={`${h.at}-${j}`}>
                  {fmt(h.at)} · {h.text}
                </li>
              ))}
            </ol>
          </details>
        </article>
      ))}
      {!list.length && !closed.length && (
        <p className="noMatches">
          No confirmed hazards to rank. Three distinct riders must report one first.
        </p>
      )}
    </section>
  )
}

function Row({
  x,
  i,
  c,
  at,
  actions,
  writing,
  toggle,
  copied,
  copy,
}: {
  x: Ranked
  i: number
  c: CaseRec | undefined
  at: number
  actions: Actions
  writing: boolean
  toggle: () => void
  copied: boolean
  copy: () => void
}) {
  const k = x.hazard.key
  const status = c?.status ?? 'Open'
  const late = c ? overdue(c, x.band, at) : { level: 0, days: 0 }
  const message = cityMessage(x)
  const passes = c?.passes.length ?? 0
  return (
    <article
      className={`fixRow ${x.band.toLowerCase()}`}
      aria-label={`${x.hazard.kind} ${sector(x.hazard.m)}`}
    >
      <header>
        <span className="rank">#{i + 1}</span>
        <b>{x.hazard.kind}</b>
        <span>{sector(x.hazard.m)}</span>
        <em className="band">
          {x.band} · {x.score}
        </em>
        <em className={`status s${status.replace(' ', '')}`}>{status}</em>
      </header>
      <small>
        {x.parts.severity} severity × {x.parts.exposure.toFixed(1)} exposure ({x.hazard.count}{' '}
        riders) × {x.parts.conditions.toFixed(2)} conditions · {x.agency}
      </small>
      {c?.sentAt != null && status !== 'Verified fixed' && (
        <small className={late.level ? 'late' : ''}>
          Due {fmt(c.sentAt + dueDays[x.band] * day)}. {escalation[late.level]}
          {late.level ? ` (${late.days} d late)` : ''}
        </small>
      )}
      {status === 'Repair claimed' && (
        <small>
          Repair claimed, not proven: {passes} of {proofNeeded} clean passes by different riders.
          The warning stays on until then.
        </small>
      )}
      {status === 'Verified fixed' && (
        <small>Closed by riders passing cleanly. The warning is off.</small>
      )}
      <div className="fixActions">
        {(status === 'Open' || status === 'Reopened') && (
          <button type="button" className="btn dark" onClick={toggle}>
            <Send /> {status === 'Reopened' ? 'Send again' : 'Send to the agency'}
          </button>
        )}
        {status === 'Sent' && (
          <button type="button" className="btn" onClick={() => actions.claim(k)}>
            Record the agency’s repair claim
          </button>
        )}
        {status === 'Repair claimed' && (
          <button type="button" className="btn" onClick={() => actions.pass(k, 8 + passes)}>
            Simulate another rider passing cleanly
          </button>
        )}
      </div>
      {writing && (
        <div className="fixMessage">
          <textarea readOnly aria-label="Message to the agency" value={message} rows={4} />
          <div className="fixActions">
            <button
              type="button"
              className="btn"
              onClick={() => navigator.clipboard?.writeText(message).then(copy, copy)}
            >
              {copied ? 'Copied' : 'Copy message'}
            </button>
            <a
              className="btn"
              href={`https://wa.me/?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noreferrer"
            >
              Open WhatsApp
            </a>
            <button
              type="button"
              className="btn dark"
              onClick={() => {
                actions.send(k, {
                  kind: x.hazard.kind,
                  m: x.hazard.m,
                  band: x.band,
                  score: x.score,
                  riders: x.hazard.count,
                })
                toggle()
              }}
            >
              I sent it
            </button>
          </div>
          <small>
            You send it yourself. RoadRelay never posts for you and has no link to any agency.
          </small>
        </div>
      )}
      {c && c.history.length > 0 && (
        <details>
          <summary>History</summary>
          <ol>
            {c.history.map((h, j) => (
              <li key={`${h.at}-${j}`}>
                {fmt(h.at)} · {h.text}
              </li>
            ))}
          </ol>
        </details>
      )}
    </article>
  )
}
