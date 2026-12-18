# Corridor data

RoadRelay ships a filtered extract from [OpenFreeMap](https://openfreemap.org/) using the [OpenMapTiles](https://openmaptiles.org/) schema. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The derived map database in `public/corridor.json` and the sampled route coordinates in `src/route.ts` are available on the same terms. No map service is contacted while replaying the ride.

The source is the 20261214_190122_pt snapshot, zoom 14, x 12096–12099 and y 7247–7250 inclusive. Each tile is 4096 units square. Coordinates are relative to the northwest corner of tile (12096, 7247), increasing east and south. The map is a simplified illustration of the corridor. Street labels and the sampled line are approximate. Hazard positions, responders and facilities are fictional.

To regenerate the base geometry when that snapshot is available, decode the 16 vector tiles using `@mapbox/vector-tile` and `pbf`. For each line of each feature in layers landcover, landuse, park, water, waterway and transportation, emit a JSON tuple of layer name, class, name, and a list of points. Each point is [local x + (tile x − 12096) × 4096, local y + (tile y − 7247) × 4096]. Pass the resulting JSON array to `python3 scripts/map.py raw.json` from the repository root. The committed extract is enough to build and run.

Road distance uses the piecewise linear route scaled at latitude 20.29°. The display converts its interpolated points back to WGS84. Neither the simplified geometry nor the synthetic incident coordinates should be used for navigation or emergency response.
