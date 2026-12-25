import trial from './data/second-look.json'

type Arm = 'D' | 'E1' | 'E3' | 'E3-copy0'
const rows: { arm: Arm; name: string }[] = [
  { arm: 'D', name: 'Riders’ reports only' },
  { arm: 'E1', name: 'One person writes the record' },
  { arm: 'E3', name: 'Two people must agree, and one look in four is copied' },
  { arm: 'E3-copy0', name: 'Two people must agree, and nobody copies' },
]
const count = (n: number) => n.toLocaleString('en-IN')

/** Trial 3: the step before the warning. Every figure comes from the result file. */
export function CrossingPeople() {
  const of = (a: Arm) => ({ ...trial.results[a].timing, ...trial.results[a].alerts })
  const most = Math.max(...rows.map((r) => of(r.arm).falsePer100Traversals))
  const change = trial.differences['E3-minus-E1']
  const fewer = trial.results.E1.alerts.falsePer100Traversals - trial.results.R.alerts.falsePer100Traversals
  const extra = trial.differences['E3-minus-D'].falseAlerts.estimate
  return (
    <section className="cxTrial" id="cxPeople" aria-labelledby="cxPeopleTitle">
      <h2 id="cxPeopleTitle">Fix the record first: ask a second person.</h2>
      <p className="cxLead">
        No warning logic can tell that a record is wrong. So a second person looks at the crossing without seeing the first
        answer. If they differ, a third person decides. We simulated this on {trial.worlds} invented roads and {count(trial.traversals)} rides.
      </p>
      <table className="cxTable cxTrialTable">
        <caption className="sr">Blind crossings warned about in time, and wrong alerts, by how the record was checked</caption>
        <thead>
          <tr>
            <td />
            <th scope="col">Warned in time</th>
            <th scope="col">Wrong alerts per 100 rides</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ arm, name }) => {
            const r = of(arm)
            return (
              <tr key={arm} data-arm={arm}>
                <th scope="row">{name}</th>
                <td>
                  <b>{r.timelyPer100.toFixed(1)}%</b> <small>{count(r.timely)} of {count(r.eligible)}</small>
                  <i className="cxBar" aria-hidden="true"><i style={{ width: `${r.timelyPer100}%` }} /></i>
                </td>
                <td>
                  <b>{r.falsePer100Traversals.toFixed(1)}</b> <small>{count(r.falseAlerts)} alerts</small>
                  <i className="cxBar" data-bad aria-hidden="true"><i style={{ width: `${(100 * r.falsePer100Traversals) / most}%` }} /></i>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="cxTrialNotes">
        <p>
          <b>Fewer wrong alerts.</b> {Math.abs(change.falseAlerts.estimate).toFixed(1)} fewer per 100 rides than with one person. Dropping as
          many records at random removed only {fewer.toFixed(1)}.
        </p>
        <p>
          <b>Copying spoils it.</b> The gain is much larger when nobody copies. That is why this page hides the first answer. In this rehearsal
          one person can still install a record, but it is marked “One person only”.
        </p>
        <p>
          <b>Two of our four tests still fail.</b> Site reviews still add {extra.toFixed(1)} wrong alerts per 100 rides, and we allow 0.5. Warnings in
          time fell by {Math.abs(change.timelyBlindCrossings.estimate).toFixed(1)} points, and we could not rule out a loss above 5. It also takes{' '}
          {trial.looks.E3.visitsPerFirstRecord.toFixed(1)} visits per record instead of 1.
        </p>
      </div>
      <p className="cxNote">
        Synthetic roads, people and mistakes. The mistake and copying rates are our guesses. The rules were written down before the run. Repeat it:{' '}
        <code>npm run crossing:looks</code>
      </p>
    </section>
  )
}
