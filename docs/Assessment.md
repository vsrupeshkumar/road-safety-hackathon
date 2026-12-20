# Chance of winning: an honest estimate

**Written 20 December 2026, submission day. This is a judgement, not a measurement.** Nobody outside the organisers has the entry count, the judges or the scoring weights. The numbers below are my reading of the brief against what this repository can show.

## The estimate

| Outcome | Estimate | Why a range |
|:--|--:|:--|
| Shortlisted | 35–50% | Complete, runnable, on theme, honest about limits |
| Top three | 10–20% | Strong engineering, but no field evidence |
| First place | 3–7% | Depends on the weakest point below and on who else entered |

If the pool is a few hundred entries and judges weigh polish and demo clarity, the low ends apply. If judges weigh technical depth and honesty about results, the high ends apply.

## How the brief maps to what exists

The brief asks for honest results, credited sources, a demonstrable build, a plan for the real world and a clear fit to Theme 2.

| Criterion | Evidence in this repository | Gap |
|:--|:--|:--|
| Honest results | Every figure states its data and its limits. All seven U-turn windows that fail are listed. See [Validation](Validation.md) | None known |
| Credited sources | OpenStreetMap, Open-Meteo, the three Configure 2026 projects as inspiration, [third-party notices](../public/third-party.txt) | None known |
| Demonstrable | Opens in a browser with no account. Works offline. 69 Node tests and 44 browser tests | The scripted crash and tyre signals are not real sensors |
| Real-world plan | [Deployment plan](Deployment.md): who runs it, cost, a four-week trial | No road authority or emergency service has agreed to anything |
| Theme fit | Two-wheeler riders (warnings, fall check). Pedestrians appear as crossing hazards | Pedestrian protection is thin compared with rider protection |

## What helps

- **Offline first.** A rider with no data can still pass a report on by QR or SMS. Most entries assume a connection.
- **Honest evidence.** Results include failures and limits, which judges tend to trust.
- **One engine, many views.** The warning, the forecast, the calculator and the tests all call the same functions in `src/engine.ts`.
- **Small steps.** Each feature is a small function with a test, not one large module.

## What hurts

1. **No field data.** There has been no ride with a real phone on a real road. This is the biggest gap, and no amount of polish closes it.
2. **No partner.** A pilot needs a road authority, a rider group or a delivery fleet. None is named.
3. **Simulated impact.** Nothing shows fewer crashes or faster help.
4. **Crowded idea space.** Crowd-sourced hazard maps and crash detection exist already. The niche here is the offline relay with direction-aware priorities.
5. **Look and feel.** The landing page is now distinctive. The ride workbench still uses the earlier look.

## What would move the numbers most

| Action | Effect on top-three odds |
|:--|:--|
| Ten rides on NH 16 with real phones, with the logs published | Large |
| A named rider group or fleet that agrees to a four-week trial | Large |
| A two-minute screen recording that shows the offline hand-off | Medium |
| Pedestrian crossing warnings with data from the same corridor | Small to medium |

## How this estimate could be wrong

It could be too high if many entries include real device tests, which is common for hardware-heavy themes. It could be too low if the judges mostly score engineering rigour. I cannot check either from here.
