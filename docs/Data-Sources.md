# Data sources

What RoadRelay uses, what it found but could not use, and why. Checked on 2026-12-20.

## Used: MoRTH, Road Accidents in India 2024

- Publisher: Ministry of Road Transport and Highways, Transport Research Wing. Primary source.
- URL: https://morth.gov.in/backend/documents/uploaded/1781177676_V1gUW8tJWT.pdf (PDF, 266 pages)
- SHA-256 of the downloaded file: `b45b0e4d8e14a8d4653790f9080a01b9b95b79008359ba93dc12497064be69b2`
- Tables read: 4.4 (deaths by road user, India), 5.1 (accidents by state), 5.6 (deaths by state), 6.2 (50 million-plus cities, 2023 and 2024), 7.3 (time of day).
- Kept: 36 states and UTs, 50 cities, 9 time bands, 9 road-user categories. Rejected rows: 0.
- Checks (8, all pass, shown on the Data sources page): state accidents and deaths sum to the published All-India totals for each of 2020-2024; time bands sum to the 24-hour total; city accidents, deaths and injured sum to the published totals.
- Licence: **not stated on the document.** The raw PDF is not committed (`data/raw/` is git-ignored). Only the extracted numbers are shipped, with citation. Treat redistribution as unresolved until MoRTH confirms.
- Limits: yearly aggregates only. No coordinates, no individual crash or black-spot locations, no rates (no population or vehicle denominators were loaded).

## Found, not used

- **63 road-accident resources on data.gov.in** (including state fatalities 2020-24, black spots rectified on NHs as of 1 April 2026, deaths by road category 2023-24, Kanniyakumari district tables). The portal footer says published data is under the Government Open Data Licence - India. Every file URL answered HTTP 403 or 405 to an automated client, so none were downloaded. We did not work around this. The list with each status is in `data/registry/sources.json`. If the access rules change, `npm run data:discover` will show it.
- **Black Spot MIS list (8,862 rows) on dataful.in.** Secondary source, custom licence, account needed to download. Not downloaded or redistributed. Rows are chainage text, not coordinates.

## Not available

Official black-spot coordinates, Chennai or Tamil Nadu road-level records, rectification records as data, pothole complaints, rainfall or flood records. No usable source was reached, so nothing is mapped and no route is scored with government data. IMD and ISRO Bhuvan portals exist but were not integrated.

## Reproduce

```bash
npm run data:all      # download, build, verify, report
npm run data:discover # list data.gov.in resources and probe them (about 1 minute)
```

Needs `pdftotext` (poppler-utils). A failed download or a failed reconciliation leaves the last snapshot untouched and writes the reasons to `data/rejected/rejected.json`.
