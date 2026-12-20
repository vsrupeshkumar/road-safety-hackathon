# Pilot plan, two-phone checklist and cost estimate

Nothing in this file has been carried out. It is the plan for turning synthetic evidence into
field evidence, written so that a reviewer can see exactly what is still missing.

## 1. Two-phone check (owner, about 30 minutes, no riding)

Run while parked or walking, never while riding. Record pass, fail or skipped for each line.

1. Serve the build over HTTPS (any static HTTPS host or a tunnel to `npm start`). Open it on two
   phones in their normal browsers. Wait for **Offline ready** on both.
2. Phone A: **Live GPS → Create group**. Phone B joins with the QR code.
3. Both phones: **Start GPS**. Note the accuracy shown. Stand still: **Report at my location**
   should stay locked for about 8 s, then unlock. Walk: it should lock again.
4. Phone A: aeroplane mode. Report a pothole. Choose **Forward offline report** and show the QR.
5. Phone B (with data): **Receive report**, scan, **Relay to group**. Group count rises by one.
6. Phone A: leave aeroplane mode. The count must **not** rise again (one observation, one vote).
7. Wait 15 minutes without new reports. The spot disappears on both phones.
8. Note any screen where text overflows, a button is hard to hit, or the screen reader skips a control.

## 2. Supervised closed-course pilot (proposed)

* **Question.** On a closed course, does a rider get a correct ahead-warning for a marked hazard
  before a fixed distance, and how often is a warning wrong?
* **Setting.** A closed loop of at least 1 km (college campus road or test track) with two marked
  "hazards" (cones, no real pothole). No public road, no speed above 30 km/h, helmets, a marshal.
* **Participants.** 6 riders with their own Android phones (mixed price bands), consent forms,
  no personal data stored beyond a random profile ID.
* **Design.** Three phones report each marked spot while parked beside it. Riders then pass in both
  directions, 10 passes each, phone in a mount with screen visible and audio on. Conditions in a
  counterbalanced order: ordinary delivery, and one reporter offline with forwarding.
* **Measures.** Logged on the phone: GPS accuracy, direction estimate, warning shown (time, spot),
  distance to the cone at first warning. Ground truth: marshal log of pass times and direction.
* **Pre-declared success.** Correct ahead-warning before 60 m on at least 80% of passes, wrong-direction
  warnings on at most 5% of passes. Report all passes, including failed ones.
* **Not measured.** Crash reduction, real potholes, real traffic, behaviour change.

## 3. Cost estimate (INR, assumptions)

| Item | Assumption | Estimate |
| --- | --- | --- |
| Hosting the relay | One small VPS or free-tier static host plus a tiny Node process; SQLite on disk | ₹0–₹1,000 per month |
| Domain and HTTPS | Domain renewal; certificate from a free CA | about ₹800–₹1,200 per year |
| Pilot riders' data | 6 riders × 2 sessions; the app uses kilobytes per minute | under ₹100 total |
| SMS forwarding | Only if riders choose SMS; ordinary carrier rates | ₹0–₹1 per message |
| Cones, phone mounts, marshal refreshments | One day | ₹3,000–₹6,000 |
| Native apps (not planned for the pilot) | Store fees if ever needed | Play: one-time fee; App Store: yearly fee |

Prices are assumptions to be checked by the owner before spending anything. No paid resource has
been created for this project.
