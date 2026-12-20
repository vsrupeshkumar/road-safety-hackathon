import { useEffect, useMemo, useState } from 'react'

type Official = typeof import('./data/official.json')
const n = (v: number | null | undefined) =>
  v == null ? 'not published' : v.toLocaleString('en-IN')
const YEARS = [2020, 2021, 2022, 2023, 2024]

function Bars({
  rows,
  label,
}: {
  rows: { name: string; value: number; mark?: boolean }[]
  label: string
}) {
  const top = Math.max(...rows.map((r) => r.value), 1)
  return (
    <ol className="bars" aria-label={label}>
      {rows.map((r) => (
        <li key={r.name} data-mark={r.mark || undefined}>
          <span className="barName">{r.name}</span>
          <span className="barTrack" aria-hidden="true">
            <i style={{ width: `${Math.max(2, (r.value / top) * 100)}%` }} />
          </span>
          <b>{n(r.value)}</b>
        </li>
      ))}
    </ol>
  )
}

export function Evidence() {
  const [d, setD] = useState<Official | null>(null)
  const [fail, setFail] = useState(false)
  const [metric, setMetric] = useState<'accidents' | 'killed'>('killed')
  useEffect(() => {
    import('./data/official.json').then(
      (m) => setD(m.default as Official),
      () => setFail(true),
    )
  }, [])
  const tn = useMemo(() => d?.states.find((s) => s.name === 'Tamil Nadu'), [d])
  if (fail)
    return (
      <p className="problem">
        The official statistics could not be loaded. Try again when you are online.
      </p>
    )
  if (!d || !tn) return <p className="hint">Loading official statistics…</p>

  const stateRows = d.states
    .map((s) => ({
      name: s.name,
      value: (s[metric] ?? s.accidents)[4] ?? 0,
      mark: s.name === 'Tamil Nadu',
    }))
    .sort((a, b) => b.value - a.value)
  const rank = stateRows.findIndex((r) => r.name === 'Tamil Nadu') + 1
  const cityRows = [...d.cities.rows]
    .sort((a, b) => b.killed[1] - a.killed[1])
    .slice(0, 10)
    .map((c) => ({
      name: c.name,
      value: c.killed[1],
      mark: /Chennai|Coimbatore|Madurai|Tiruchirappalli/.test(c.name),
    }))
  const users = d.roadUsers.rows
    .map((r) => ({ name: r.name.replace(/ \(.*/, ''), value: r.killed[1] }))
    .sort((a, b) => b.value - a.value)
  const usersTotal = d.roadUsers.total?.[1] ?? 1
  const pct = (name: string) =>
    Math.round(((users.find((u) => u.name === name)?.value ?? 0) / usersTotal) * 1000) / 10
  const chennai = d.cities.rows.find((c) => c.name === 'Chennai')
  const bands = d.national.timeBands
  const total = d.national.timeTotal?.[4] ?? 1
  const night = bands.filter((b) => /Night/.test(b.band)).reduce((s, b) => s + (b.years[4] ?? 0), 0)

  return (
    <div className="evidence">
      <h1>Road safety evidence</h1>
      <p className="lede">
        <span className="chip" data-level="green">
          Official historical data
        </span>{' '}
        Counts published by the Ministry of Road Transport and Highways in <i>{d.source.title}</i>.
        These are yearly totals for states and cities, not crash locations.{' '}
        <a href="#sources">Sources and checks</a>
      </p>

      <section className="card" aria-labelledby="ev-tn">
        <h2 id="ev-tn">Tamil Nadu, 2020 to 2024</h2>
        <table className="evTable">
          <thead>
            <tr>
              <th scope="col">Year</th>
              <th scope="col">Accidents</th>
              <th scope="col">People killed</th>
            </tr>
          </thead>
          <tbody>
            {YEARS.map((y, i) => (
              <tr key={y}>
                <th scope="row">{y}</th>
                <td>{n(tn.accidents[i])}</td>
                <td>{n(tn.killed?.[i])}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">
          In 2024 Tamil Nadu ranked {rank} of {stateRows.length} states and UTs for{' '}
          {metric === 'killed' ? 'deaths' : 'accidents'}. These are counts. They are not adjusted
          for population, vehicles or reporting practice, so they do not show that one state is more
          dangerous than another.
        </p>
      </section>

      <section className="card" aria-labelledby="ev-ru">
        <h2 id="ev-ru">Who is killed, India 2024</h2>
        <p>
          Two-wheeler riders and passengers were <b>{pct('Two-wheelers')}%</b> of the{' '}
          {n(usersTotal)} people killed, and pedestrians <b>{pct('Pedestrians')}%</b> (shares
          calculated here from the published counts).
        </p>
        <Bars
          rows={users.map((u) => ({
            ...u,
            mark: u.name === 'Two-wheelers' || u.name === 'Pedestrians',
          }))}
          label="People killed by road-user category, India 2024"
        />
      </section>

      <section className="card" aria-labelledby="ev-st">
        <h2 id="ev-st">States compared, 2024</h2>
        <fieldset className="seg inline">
          <legend className="srOnly">Measure</legend>
          <button
            type="button"
            aria-pressed={metric === 'killed'}
            onClick={() => setMetric('killed')}
          >
            People killed
          </button>
          <button
            type="button"
            aria-pressed={metric === 'accidents'}
            onClick={() => setMetric('accidents')}
          >
            Accidents
          </button>
        </fieldset>
        <Bars
          rows={stateRows.slice(0, 10)}
          label={`Top 10 states by ${metric === 'killed' ? 'deaths' : 'accidents'}, 2024`}
        />
      </section>

      <section className="card" aria-labelledby="ev-ch">
        <h2 id="ev-ch">Chennai and other big cities</h2>
        {chennai ? (
          <p>
            Chennai recorded <b>{n(chennai.accidents[1])}</b> accidents,{' '}
            <b>{n(chennai.killed[1])}</b> deaths and <b>{n(chennai.injured[1])}</b> injuries in 2024
            (2023: {n(chennai.accidents[0])}, {n(chennai.killed[0])}, {n(chennai.injured[0])}).
          </p>
        ) : null}
        <Bars rows={cityRows} label="Ten million-plus cities with the most deaths, 2024" />
        <p className="hint">
          Tamil Nadu cities are highlighted. City figures cover the city police area only.
        </p>
      </section>

      <section className="card" aria-labelledby="ev-tm">
        <h2 id="ev-tm">When accidents happen, India 2024</h2>
        <Bars
          rows={bands.map((b) => ({
            name: b.band.replace(/ hrs/, ''),
            value: b.years[4] ?? 0,
            mark: /Night/.test(b.band),
          }))}
          label="Accidents by time of day, India 2024"
        />
        <p className="hint">
          {Math.round((night / total) * 1000) / 10}% of all accidents fell in the four night bands
          (calculated here from the published counts). Night traffic is lighter, so this is not a
          measure of risk per trip.
        </p>
      </section>

      <p className="hint">
        Not shown, because no official data could be used: crash or black-spot locations, repair
        records, and rates per person or per vehicle. See <a href="#sources">Data sources</a> for
        why.
      </p>
    </div>
  )
}
