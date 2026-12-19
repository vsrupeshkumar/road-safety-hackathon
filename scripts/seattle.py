"""Project the Microsoft drive onto the published traversal. No network or external packages."""
import csv
import datetime
import json
import math
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

source = Path(sys.argv[1])

def rows(file):
    with (source / file).open() as f:
        table = csv.reader(f, delimiter="\t")
        next(table)
        yield from table

def xy(lon, lat):
    return ((float(lon)+122)*111195*math.cos(math.radians(47.6)), (float(lat)-47.6)*111195)

turns = list(rows("ground_truth_route.txt"))
edges = {key: [] for key, _ in turns}
with zipfile.ZipFile(source / "road_network.zip") as archive:
    with archive.open("road_network.txt") as f:
        for raw in f:
            key = raw.split(b"\t",1)[0].decode()
            if key in edges:
                line = raw.decode().split("(",1)[1].split(")")[0]
                edges[key] = [xy(*vertex.split()) for vertex in line.split(",")]

# Each cell includes every segment within 80 m of any point in the cell.
grid = defaultdict(list)
length = 0
previous = None
for key, direction in turns:
    line = edges[key][::1 if direction=="1" else -1]
    assert line, key
    if previous:
        assert math.dist(previous, line[0]) < 2, key
    previous = line[-1]
    for (x,y),(u,v) in zip(line,line[1:]):
        size = math.hypot(u-x,v-y)
        if not size:
            continue
        for i in range(math.floor((min(x,u)-80)/100),math.floor((max(x,u)+80)/100)+1):
            for j in range(math.floor((min(y,v)-80)/100),math.floor((max(y,v)+80)/100)+1):
                grid[i,j].append((x,y,(u-x)/size,(v-y)/size,size,length))
        length += size

def nearest(x,y):
    best = 80
    m = None
    for a,b,dx,dy,size,start in grid[math.floor(x/100),math.floor(y/100)]:
        d = max(0, min(size, (x-a)*dx+(y-b)*dy))
        error = math.hypot(x-a-dx*d,y-b-dy*d)
        if error < best:
            best, m = error, round(start+d,3)
    return m

samples = []
for date,time,lat,lon,*_ in rows("gps_data.txt"):
    stamp = datetime.datetime.strptime(date+" "+time,"%d-%b-%Y %H:%M:%S")
    if not samples:
        origin = stamp
    t = round((stamp-origin).total_seconds()*1000)
    x,y = xy(lon,lat)
    samples.append(dict(t=t,m=nearest(x,y),x=round(x,2),y=round(y,2)))
print(json.dumps(dict(length=round(length),edges=len(turns),samples=samples)))
