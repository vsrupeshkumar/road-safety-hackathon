import official from './data/official.json'
import registry from './data/sources.json'

type Item = {
  id?: string
  title: string
  publisher?: string
  url?: string
  page?: string
  licence?: string
  why?: string
  integrated?: boolean
  limits?: string
  observation?: string
  sha256?: string
  retrieved?: string
  accepted?: Record<string, number>
  rejected?: number
  probe?: { status: number }
}
const kinds = [
  ['Official historical data', 'green', 'Published statistics, shown as published'],
  ['Community observations', 'orange', 'Reports from riders, unverified until confirmed'],
  ['Modelled scenarios', 'yellow', 'What-if results from stated assumptions'],
  ['Demonstration data', 'red', 'Made-up examples that show how the app works'],
] as const

export function Sources() {
  const primary = registry.primary as Item[]
  const found = (registry.discovered?.resources ?? []) as Item[]
  const blocked = found.filter((f) => f.probe?.status !== 200)
  return (
    <div className="evidence">
      <h1>Data sources</h1>
      <p className="lede">
        Every number on the evidence page comes from the document below. Nothing is estimated or
        filled in.
      </p>

      <section className="card" aria-labelledby="src-kinds">
        <h2 id="src-kinds">Four kinds of data, always labelled</h2>
        <ul className="kinds">
          {kinds.map(([name, level, text]) => (
            <li key={name}>
              <span className="chip" data-level={level}>
                {name}
              </span>{' '}
              {text}
            </li>
          ))}
        </ul>
      </section>

      {primary.map((p) => (
        <section className="card" key={p.id}>
          <h2>{p.title}</h2>
          <dl className="facts">
            <dt>Publisher</dt>
            <dd>{p.publisher}</dd>
            {p.observation ? (
              <>
                <dt>Period</dt>
                <dd>{p.observation}</dd>
              </>
            ) : null}
            <dt>Licence</dt>
            <dd>{p.licence}</dd>
            {p.retrieved ? (
              <>
                <dt>Downloaded</dt>
                <dd>{new Date(p.retrieved).toLocaleDateString('en-IN')}</dd>
              </>
            ) : null}
            {p.sha256 ? (
              <>
                <dt>SHA-256</dt>
                <dd className="mono">{p.sha256}</dd>
              </>
            ) : null}
            {p.accepted ? (
              <>
                <dt>Records kept</dt>
                <dd>
                  {p.accepted.states} states and UTs, {p.accepted.cities} cities,{' '}
                  {p.accepted.timeBands} time bands. Rejected: {p.rejected}.
                </dd>
              </>
            ) : null}
            {p.limits ? (
              <>
                <dt>Limits</dt>
                <dd>{p.limits}</dd>
              </>
            ) : null}
            {p.why ? (
              <>
                <dt>Not used because</dt>
                <dd>{p.why}</dd>
              </>
            ) : null}
          </dl>
          {p.url ? (
            <a href={p.url} target="_blank" rel="noreferrer">
              Open the source
            </a>
          ) : null}
        </section>
      ))}

      <section className="card" aria-labelledby="src-checks">
        <h2 id="src-checks">Checks run on every build</h2>
        <ul className="kinds">
          {official.checks.map((c) => (
            <li key={c.name}>
              <span className="chip" data-level={c.ok ? 'green' : 'red'}>
                {c.ok ? 'Pass' : 'Fail'}
              </span>{' '}
              {c.name}
            </li>
          ))}
        </ul>
        <p className="hint">
          Location precision:{' '}
          {Object.entries(official.quality.locationPrecision)
            .map(([k, v]) => `${k} ${v}`)
            .join(', ')}
          . No record has coordinates, so nothing is drawn as a point on a map.
        </p>
      </section>

      <section className="card" aria-labelledby="src-open">
        <h2 id="src-open">Found on data.gov.in, not used</h2>
        <p className="hint">
          {found.length} road-accident resources were listed on the Open Government Data portal.{' '}
          {blocked.length} could not be fetched by a script (the file server refused automated
          requests, which we did not work around). The portal states that published data carries the
          Government Open Data Licence - India.
        </p>
        <ul className="srcList">
          {found.slice(0, 12).map((f) => (
            <li key={f.page}>
              <a href={f.page} target="_blank" rel="noreferrer">
                {f.title}
              </a>
              <span className="hint"> HTTP {f.probe?.status || 'n/a'}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
