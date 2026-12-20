# Competitors, batch 3

Source: the README text of four public hackathon entries, read as written. I did not run their code and did not verify any number they quote. Nothing here is copied; everything in RoadRelay was written from the idea alone.

| Entry | Idea (from its README) | What RoadRelay now has | Still open |
|---|---|---|---|
| FogShield Rider Alert | Pre-ride fog alert. Braking physics gives a safe-speed cap, spoken in Hindi. | **Before you ride** (`#preride`). The rider says how far they can see. The page gives a speed cap from stopping distance (reaction time plus braking, wet or dry, night aware), says it aloud in English or Hindi, and shares it. | No real visibility feed. Friction and reaction figures are assumptions. |
| RouteSafe | Reads traffic notices into hazard alerts that expire. | **Road notices** (`#notices`). Rule-based reader for dates, hours, places and alternate route. It shows what it understood and when the notice is in force or ended. A notice with unclear dates is never used for warnings. | English only. No Gujarati or SMS rendering. Place names are a heuristic. |
| VRU-Pulse | Video analysis, safe-route scoring with a night and glare multiplier. | Not built. Night-aware stopping distance is the only overlap. | Video analysis, route scoring multiplier. |
| BlindGuard | Blind-spot geometry behind stopped buses, collision-risk warning. | Not built. | Whole feature. |

## Design change in this batch

Feedback was that the earlier screens looked large and static, and that no ordinary rider wants a JSON or CSV file. So:

- Sharing now produces plain messages (ride diary, ride record, fix-first list, pre-ride advice) through the phone's share sheet or WhatsApp.
- Files remain, but sit in a closed "technical copy" section for insurers, police and city data teams.
- The Account, Procedure, Before you ride and Notices pages use one compact layout: thin bar, one narrow column, small buttons.

## Fixed along the way

A failed upload after reconnecting was never retried, and a 5xx reply dropped the queued entry. The outbox now keeps the entry and retries with a growing delay (up to five tries).
