"""Run the matched GPS tests. Pass a Microsoft data directory to repeat Seattle too."""
import csv
import json
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
target = root / '.data' / 'results'
target.mkdir(exist_ok=True, parents=True)


def js(name, *args):
    return json.loads(subprocess.check_output(
        ['node', '--experimental-strip-types', 'scripts/'+name+'.mjs', *map(str, args)], cwd=root))


def save(name, value):
    (target / name).write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n')


def save_rows(name, rows):
    with (target / name).open('w', newline='') as stream:
        writer = csv.DictWriter(stream, fieldnames=rows[0].keys(), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


def aggregate(rows):
    v = {key: sum(r[key] for r in rows)
         for key in ['n', 'positive', 'correct', 'issued', 'emptyCorrect']}
    if 'wrongWay' in rows[0]:
        v['wrongWay'] = sum(r['wrongWay'] for r in rows)
    tp = v['correct']
    def rate(n, d):
        return round(n*100/d, 2) if d else None
    v.update(precision=rate(tp,v['issued']), recall=rate(tp,v['positive']),
             f1=rate(tp*2,v['positive']+v['issued']), accuracy=rate(tp+v['emptyCorrect'],v['n']))
    return v


drive = '-'
if len(sys.argv) > 1:
    drive = target / 'seattle.json'
    with drive.open('wb') as f:
        subprocess.run([sys.executable, str(root/'scripts/seattle.py'), sys.argv[1]],
                       stdout=f, check=True)
baseline = root / 'docs/baseline'
with (baseline/'benchmark.csv').open() as f:
    old = {(int(r['seed']), r['scenario'], r['method']): r for r in csv.DictReader(f)}
rows = []
verified = 0
for seed in range(20261219, 20261225):
    run = js('benchmark', drive if seed == 20261219 else '-', seed)
    if seed == 20261219:
        save('benchmark.json', run)
        if drive != '-':
            ref = json.loads((baseline/'benchmark.json').read_text())['seattle']
            for old_run, new_run in zip(ref, run['seattle'], strict=True):
                for bucket in ('all', 'moving'):
                    for name, result in old_run[bucket].items():
                        key = 'previous' if name == 'live' else name
                        if new_run[bucket][key] != result:
                            raise ValueError(f'Seattle control mismatch {name} {bucket}')
    for scenario, methods in run['metrics'].items():
        for name, row in methods.items():
            rows.append(dict(seed=seed, scenario=scenario, method=name, **row))
            if name == 'live':
                continue
            prior = old[seed, scenario, 'live' if name == 'previous' else name]
            for key in ['n','positive','issued','correct','emptyCorrect']:
                if row[key] != int(prior[key]):
                    raise ValueError(f'Baseline mismatch {seed} {scenario} {name} {key}')
            verified += 1
    print(seed,run['metrics']['combined']['live'],flush=True)
if verified != len(old):
    raise ValueError('Incomplete historical comparison')
save_rows('benchmark.csv', rows)
pooled = {scenario: {name: aggregate([r for r in rows if r['scenario']==scenario
                                    and r['method']==name]) for name in methods}
          for scenario, methods in run['metrics'].items()}
save('pooled.json',pooled)
india = {key: js('india', root / 'data' / (file+'.json')) for key,file in
         [('initial','nh16'), ('development','nh16-development'), ('heldOut','nh16-holdout')]}
india_rows = []
for index, radius in enumerate([5,10,25]):
    for group in ('all','forward','reverse','stationary','masked','natural','cold','reversal','postChange','cruising'):
        for method in ['previous','live']:
            series = []
            for part, sample in india.items():
                row = sample['assumptions'][index][method][group]
                series.append(row)
                india_rows.append(dict(part=part, radius=radius, group=group, method=method, **row))
            india_rows.append(dict(part='pooled', radius=radius, group=group, method=method, **aggregate(series)))
save('india.json',india)
save_rows('india.csv',india_rows)
# These supplementary checks do not change the original replay denominators.
save('additional.json', js('india', root/'data/nh16-additional.json'))
save('reversals.json', js('reversals'))
save('stress.json', js('stress'))
print('Reproduced historical benchmark rows',verified)
print('Pooled synthetic decisions',pooled['combined']['live'])
print('Results saved under',target)
