import { Copy, Plus, X } from 'lucide-react'
import { useState } from 'react'
import type { Hazard } from './engine.ts'
import { sights } from './preride.ts'
import { sector } from './route.ts'
import { ShareButton } from './ShareButton.tsx'
import {
  type Result,
  type Scenario,
  best,
  change,
  evaluate,
  maxVariants,
  sentence,
  shareText,
  speeds,
  starter,
} from './whatif.ts'

const store = 'roadrelay:whatif:1'
const fixOptions: [number, string][] = [
  [0, 'None'],
  [1, 'Worst 1'],
  [3, 'Worst 3'],
  [99, 'All'],
]

function load(now: number): Scenario[] {
  try {
    const raw = JSON.parse(localStorage.getItem(store) ?? 'null')
    if (Array.isArray(raw) && raw.length && raw.length <= maxVariants) {
      const ok = raw.filter(
        (s) =>
          typeof s?.id === 'string' &&
          typeof s.name === 'string' &&
          typeof s.night === 'boolean' &&
          typeof s.wet === 'boolean' &&
          sights.some((x) => x.id === s.sight) &&
          (speeds as readonly number[]).includes(s.speed) &&
          fixOptions.some(([n]) => n === s.fixes),
      )
      if (ok.length === raw.length) return ok.map((s) => ({ ...s, name: s.name.slice(0, 30) }))
    }
  } catch {
    // An unreadable saved plan is replaced by the starter one.
  }
  return starter(now)
}

function Choice<T extends string | number | boolean>({
  label,
  value,
  options,
  set,
}: {
  label: string
  value: T
  options: [T, string][]
  set: (v: T) => void
}) {
  return (
    <fieldset className="seg inline">
      <legend className="srOnly">{label}</legend>
      {options.map(([v, text]) => (
        <button type="button" key={String(v)} aria-pressed={value === v} onClick={() => set(v)}>
          {text}
        </button>
      ))}
    </fieldset>
  )
}

export function Plan({ spots, now }: { spots: Hazard[]; now: number }) {
  const [list, setList] = useState(() => load(now))
  const results: Result[] = list.map((s) => evaluate(spots, s))
  const win = best(results)
  const top = Math.max(1, ...results.map((r) => r.risk))
  const save = (next: Scenario[]) => {
    setList(next)
    try {
      localStorage.setItem(store, JSON.stringify(next))
    } catch {
      // Private mode: the plan still works, it just is not remembered.
    }
  }
  const edit = (at: number, patch: Partial<Scenario>) =>
    save(list.map((s, i) => (i === at ? { ...s, ...patch } : s)))
  const add = () => {
    const last = list[list.length - 1]
    save([...list, { ...last, id: `v${Date.now()}`, name: `Variant ${list.length + 1}` }])
  }
  const empty = results[0]?.total === 0

  return (
    <div className="page plan">
      <h1>What if</h1>
      <p className="lede">
        Same road, different choices. Change the time, the weather, your speed or what gets
        repaired, and see what that does to the danger on your ride.
      </p>
      {empty && (
        <p className="notice" role="status">
          No confirmed hazards on the corridor yet. Report some from the ride, or play the film, and
          the numbers fill in.
        </p>
      )}

      <ul className="variants" aria-label="Variants">
        {list.map((s, i) => {
          const r = results[i]
          const d = i === 0 ? null : change(results[0], r)
          return (
            <li key={s.id} className="panel variant" data-best={i === win && list.length > 1}>
              <div className="variantHead">
                <input
                  aria-label={`Name of variant ${i + 1}`}
                  value={s.name}
                  maxLength={30}
                  onChange={(e) => edit(i, { name: e.target.value })}
                />
                {i === win && list.length > 1 && <span className="chip good">Safest</span>}
                {list.length > 1 && (
                  <button
                    type="button"
                    className="icon"
                    aria-label={`Remove ${s.name}`}
                    onClick={() => save(list.filter((_, n) => n !== i))}
                  >
                    <X />
                  </button>
                )}
              </div>

              <div className="knobs">
                <Choice
                  label="Time of day"
                  value={s.night}
                  options={[
                    [false, 'Day'],
                    [true, 'Night'],
                  ]}
                  set={(night) => edit(i, { night })}
                />
                <Choice
                  label="Road surface"
                  value={s.wet}
                  options={[
                    [false, 'Dry'],
                    [true, 'Wet'],
                  ]}
                  set={(wet) => edit(i, { wet })}
                />
                <Choice
                  label="Speed in kilometres per hour"
                  value={s.speed}
                  options={speeds.map((n) => [n, `${n}`] as [number, string])}
                  set={(speed) => edit(i, { speed })}
                />
                <label className="field">
                  <span>How far you can see</span>
                  <select value={s.sight} onChange={(e) => edit(i, { sight: e.target.value })}>
                    {sights.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label.split('.')[0]} ({x.metres} m)
                      </option>
                    ))}
                  </select>
                </label>
                <div className="field">
                  <span>Repair first</span>
                  <Choice
                    label="Hazards repaired first"
                    value={s.fixes}
                    options={fixOptions}
                    set={(fixes) => edit(i, { fixes })}
                  />
                </div>
              </div>

              <div className="outcome" aria-live="polite">
                <p className="big">
                  <b>{r.risk}</b>
                  <span>danger left</span>
                  {d !== null && r.total > 0 && (
                    <em data-dir={d < 0 ? 'down' : d > 0 ? 'up' : 'same'}>
                      {d === 0 ? 'same as the first' : `${d > 0 ? '+' : ''}${d}% vs the first`}
                    </em>
                  )}
                </p>
                <span className="bar" aria-hidden="true">
                  <i style={{ width: `${Math.round((r.risk / top) * 100)}%` }} />
                </span>
                <p className="plain">{sentence(s, r)}</p>
                {r.misses.length > 0 && (
                  <details className="techCopy">
                    <summary>Hazards you would not stop for</summary>
                    <ul>
                      {r.misses.map((m) => (
                        <li key={m.ranked.hazard.key}>
                          {m.ranked.hazard.kind} near {sector(m.ranked.hazard.m)}. You would see it
                          about {Math.round(m.noticed)} m away and need {r.stop} m.
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      <div className="actions">
        {list.length < maxVariants && (
          <button type="button" className="btn" onClick={add}>
            <Plus /> Add a variant
          </button>
        )}
        <ShareButton text={() => shareText(list, results)} label="Share this comparison" />
        <button type="button" className="btn" onClick={() => save(starter(now))}>
          <Copy /> Start again
        </button>
      </div>
      <p className="hint">
        This is a model of one corridor, Baramunda to Vani Vihar on NH 16, using the hazards this
        app holds. How far you first notice a pothole, and how well you brake on a wet road, are
        written-down assumptions. It compares choices. It does not forecast crashes.
      </p>
    </div>
  )
}
