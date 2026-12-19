# NH 16 public GPS replay

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The four derived JSON databases here are made available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). They describe movement, with no confirmed hazards, vehicle classes or rider identities.

The source was the [OSM trackpoints API](https://wiki.openstreetmap.org/wiki/API_v0.6#GPS_traces) retrieved on 19 December 2026. The query covers the Bhubaneswar pilot area in Odisha. [First page](https://api.openstreetmap.org/api/0.6/trackpoints?bbox=85.77,20.26,85.85,20.31&page=0). Page numbers can shift when tracks change, so the benchmark uses the frozen projections in this folder. Replaying the benchmark requires no connection to OpenStreetMap.

| File | Pages | Timed points | Within 80 m | Duplicates removed | Retained | Segments |
|---|---|---:|---:|---:|---:|---:|
| nh16.json | 0–9 | 50,000 | 14,298 | 113 | 14,185 | 143 |
| nh16-development.json | 10–14 | 25,000 | 5,587 | 3 | 5,584 | 13 |
| nh16-holdout.json | 15–19 | 25,000 | 9,209 | 994 | 8,215 | 27 |
| nh16-additional.json | 20–22 | 10,130 | 1,403 | 0 | 1,403 | 72 |

The [preparation script](../scripts/prepare-india.mjs) projects each timestamped GPX point onto the app’s NH 16 centreline. It removes repeated timestamp and coordinate triples across each batch and all previous batches. Page boundaries, track segment breaks, excursions outside the corridor, duplicate points, non-increasing time and gaps over ten seconds start new segments. Each pair in a track contains milliseconds elapsed from its start and metres along the road from Baramunda, rounded to 0.1 m. No absolute timestamps, source IDs or original coordinates are included. The programme cannot deduplicate repeat drives recorded by different devices or establish independence between tracks.

If you already have the original GPX pages, use the following commands from the project root in Bash. Give the files two-digit page numbers. Each output stores only the data after the last separator.

~~~sh
node --experimental-strip-types scripts/prepare-india.mjs raw/{00..09}.gpx > data/nh16.json
node --experimental-strip-types scripts/prepare-india.mjs raw/{00..09}.gpx --exclude-prior raw/{10..14}.gpx > data/nh16-development.json
node --experimental-strip-types scripts/prepare-india.mjs raw/{00..14}.gpx --exclude-prior raw/{15..19}.gpx > data/nh16-holdout.json
node --experimental-strip-types scripts/prepare-india.mjs raw/{00..19}.gpx --exclude-prior raw/{20..22}.gpx > data/nh16-additional.json
~~~

Pages 20–22 are scored separately from the original pool to keep the comparison fixed. See [benchmark design and limitations](../docs/Validation.md). No recorded trail is bundled into the web application or used to locate live riders.
