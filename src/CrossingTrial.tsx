import { useState } from 'react'
import trial from './data/crossing-evaluation.json'
import later from './data/crossing-posthoc.json'

type Arm = 'reports' | 'reviews' | 'simple' | 'directional'
const names: Record<Arm, string> = {
  reports: 'Riders’ reports only',
  reviews: 'Reports + site review',
  simple: 'Reports + simple 300 m alert',
  directional: 'Reports + 300 m alert that checks direction',
}
const arms: Arm[] = ['reports', 'reviews', 'simple']
const count = (n: number) => n.toLocaleString('en-IN')

/** One set of names for all arms, so no figure is typed in by hand here. The last row was added
 * after the declared trial and is marked so. */
function rowsFor(disconnected: boolean) {
  const run = trial.comparisons.find((c) => c.id === `${disconnected ? 'disconnected' : 'connected'}-100`)
  if (!run) throw Error('Trial result missing')
  const keys = disconnected ? ['D2', 'E2', 'S2'] : ['D', 'E', 'S']
  const timing = run.timing.blindCrossings as unknown as Record<string, { timely: number; eligible: number; timelyPer100: number }>
  const alerts = run.alerts as unknown as Record<string, {
    falseAlerts: number; falsePer100Traversals: number; falseFromReviews: { recordWrong: number; recordTrue: number }
  }>
  const extra = disconnected ? later.disconnected.N2 : later.connected.N
  return [
    ...arms.map((arm, i) => ({ arm, ...timing[keys[i]], ...alerts[keys[i]] })),
    { arm: 'directional' as Arm, ...extra.timing, ...extra.alerts },
  ]
}

// The unflattering result stays next to the good one: more warnings in time, and more wrong ones.
export function CrossingTrial() {
  const [disconnected, setDisconnected] = useState(false)
  const rows = rowsFor(disconnected)
  const [reports, reviews, , directional] = rows
  const most = Math.max(...rows.map((r) => r.falsePer100Traversals))
  const { recordWrong, recordTrue } = reviews.falseFromReviews
  return (
    <section className="cxTrial" aria-labelledby="cxTrialTitle">
      <h2 id="cxTrialTitle">Does it help over many rides? More warnings, and more wrong ones.</h2>
      <p className="cxLead">
        We wrote the rules down first, then simulated {count(trial.scenarios)} mornings and {count(trial.traversals)} rides.
        The site list contains mistakes on purpose: wrong places, wrong directions and views that were cleared later.
      </p>
      <button type="button" className="cxToggle" aria-pressed={disconnected} onClick={() => setDisconnected(!disconnected)}>
        <i aria-hidden="true" />
        <span><b>Cut every rider’s data</b><small>{disconnected ? 'On. Phones keep only their last update.' : 'Off. Phones have data.'}</small></span>
      </button>
      <table className="cxTable cxTrialTable">
        <caption className="sr">Blind crossings warned about in time, and wrong alerts, for four kinds of warning</caption>
        <thead>
          <tr>
            <td />
            <th scope="col">Warned in time</th>
            <th scope="col">Wrong alerts per 100 rides</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.arm} data-arm={r.arm}>
              <th scope="row">{names[r.arm]}{r.arm === 'directional' ? <small className="cxAdded">Added after the trial</small> : null}</th>
              <td>
                <b>{r.timelyPer100.toFixed(1)}%</b> <small>{count(r.timely)} of {count(r.eligible)}</small>
                <i className="cxBar" aria-hidden="true"><i style={{ width: `${r.timelyPer100}%` }} /></i>
              </td>
              <td>
                <b>{r.falsePer100Traversals.toFixed(1)}</b> <small>{count(r.falseAlerts)} alerts</small>
                <i className="cxBar" data-bad aria-hidden="true"><i style={{ width: `${(100 * r.falsePer100Traversals) / most}%` }} /></i>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="cxTrialNotes">
        <p>
          <b>It failed our own test.</b> We allowed at most 0.5 extra wrong alerts per 100 rides. Site reviews added{' '}
          {(reviews.falsePer100Traversals - reports.falsePer100Traversals).toFixed(1)}. So we do not claim an improvement.
        </p>
        <p>
          <b>Bad records are the main cause.</b> Of {count(recordWrong + recordTrue)} wrong review alerts, {count(recordWrong)} came
          from a record that was wrong. In the other {count(recordTrue)}, the record was right, but the alert had the wrong
          direction or road, or stayed on after the crossing.
        </p>
        <p>
          <b>Checking the direction does most of the work.</b> A plain alert with that one check comes close to ours:{' '}
          {count(directional.timely)} in time and {directional.falsePer100Traversals.toFixed(1)} wrong per 100 rides. A reviewer found this
          after the trial, so we show it.
        </p>
      </div>
      <p className="cxNote">
        Synthetic rides, reports and survey mistakes. The mistake rates are our guesses, so the wrong-alert numbers depend on them.
        Nothing here was measured on a real road. Repeat it: <code>npm run crossing:trial</code>
      </p>
    </section>
  )
}
