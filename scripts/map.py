"""Filter the decoded OMT features for our offline corridor. See docs/map.md."""
import json
import sys

groups = {}
for layer, kind, name, line in json.load(open(sys.argv[1], encoding='utf8')):
    if layer == 'transportation':
        if kind in ('path', 'service'):
            group = 'lanes'
        elif kind in ('primary', 'trunk', 'secondary', 'tertiary', 'rail'):
            group = kind
        else:
            group = 'minor'
    elif layer in ('park','landcover','landuse'):
        group = 'green' if layer != 'landuse' or kind in ('pitch','playground','garden','park','stadium','grass','wood') else 'block'
    elif layer in ('waterway', 'water'):
        group = layer
    else:
        continue
    if not any(-500 < x < 15400 and 400 < y < 14600 for x, y in line):
        continue
    groups.setdefault(group, []).append(line)

with open('public/corridor.json', 'w', encoding='utf8') as output:
    json.dump(groups, output, separators=(',', ':'))
