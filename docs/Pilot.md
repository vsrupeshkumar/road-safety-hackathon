# Pilot plan, two-phone checklist and cost estimate

Nothing in this file has been carried out. It is the plan for turning synthetic evidence into
field evidence, written so that a reviewer can see exactly what is still missing.

## 0. Hear it on your own phone (owner, about 5 minutes, parked)

This needs no GPS, no group and no HTTPS. The computer and the phone use the same Wi-Fi.

1. On the computer: `npm run build`, then `HOST=0.0.0.0 npm start`
   (Windows PowerShell: `$env:HOST="0.0.0.0"; npm start`).
2. On the phone: open `http://<the computer's IP address>:3000/#live`. Turn the volume up.
3. Press **Hear a test ride**. You should hear six lines in 68 s: voice on, 400 m, 200 m, 100 m,
   GPS lost, GPS is back.
4. Read the **Voice** line for each language. Write down which voices this phone has.
5. To film it, use a second phone, so that the sound is real. Say in the film that the position
   and the report are made up.
6. Stop the server on the computer (Ctrl+C) afterwards. Anyone on the Wi-Fi can open it.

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

## 4. Crossing Check pilot (proposed)

Crossing Check is separate from the group relay above. A person who has looked at a crossing records
that its view is blocked from one direction, and the phone keeps that record for use without a network.
In this build every record is synthetic and stays in a rehearsal. Nobody has agreed to run any part of
this plan. Partner interest, price and willingness to pay are all untested.

### Who does what

| Role | Job | Who could fill it (a hypothesis) |
| --- | --- | --- |
| Pilot operator | Owns the list of approaches, decides what is inspected next, answers for the service | Safety lead of a campus, city road cell or delivery fleet |
| Site reviewer | Visits, records interval, direction and reason, sets the expiry | Trained road-safety or civil-engineering staff |
| Second checker | Visits the place and answers alone, without seeing the first answer. Nothing is installed until two people agree. If they differ, a third person looks | Anyone trained except the reviewer of that site |
| Withdrawal owner | Withdraws a record the same working day when works, closure or a complaint makes it doubtful | Pilot operator, with a named deputy |
| Privacy contact | Answers riders' questions, checks exports hold no personal data, handles deletion requests | Institution's data-protection contact |
| Safety reviewer | Approves the closed-course plan and can stop any session | Qualified person outside the project team |

### Schedule

* **First look.** Two people, daylight, from the footway. Record the direction of approach, where the
  crossing starts and ends, and why the view is blocked. Do not record people or number plates.
* **Repeat.** Every 30 days. A record that is not looked at again expires on the phone by itself and the
  advisory goes silent. Expiry does not mean the crossing became clear.
* **Withdrawal.** Raises the revision, so an older copy cannot bring the record back. A phone that is
  offline keeps the old record until it next connects or the record expires. That is the main reason to
  keep the interval short.

### Cost per maintained approach

`node scripts/pilot-cost.mjs` prints this table. Change any input, for example `--approaches=40 --hourly=450`.

| Case | One-time inspection | Reviews / year | Shared / year | First year | Later years |
| --- | --: | --: | --: | --: | --: |
| Base: 20 approaches, review every 30 days | ₹500 | ₹1,317 | ₹1,250 | ₹3,067 | ₹2,567 |
| Only 5 approaches | ₹500 | ₹1,317 | ₹5,000 | ₹6,817 | ₹6,317 |
| 100 approaches, same shared effort (optimistic) | ₹500 | ₹1,317 | ₹250 | ₹2,067 | ₹1,567 |
| Review every 15 days | ₹500 | ₹2,533 | ₹1,250 | ₹4,283 | ₹3,783 |
| Labour at twice the rate | ₹1,000 | ₹2,633 | ₹2,150 | ₹5,783 | ₹4,783 |

Base assumptions, all to be replaced by quotes: ₹300 per person-hour; first inspection 2 people for
45 minutes plus 10 minutes of data entry; repeat visit 1 person for 20 minutes; one unplanned visit a
year; hosting ₹500 a month and a domain ₹1,000 a year; 4 support hours a month; training 3 people for
4 hours a year. Not included: insurance, legal review, phones, and any change to the road itself.

The largest item is the repeat visit, not the software.

### Steps, each with a stop rule

1. **Parked phones, no riding.** Two phones, a campus map and synthetic records. Check install, offline
   reload, expiry and withdrawal by hand. Stop if any expired or withdrawn record still gives an advisory.
2. **Closed course.** Section 2's course, consent, marshal and speed limit, plus one mock blind approach
   made with a screen and cones. No pedestrian and no person standing in for one. The field targets in
   section 2 stay as written and are not lab results.
3. **Decision.** Take the logs, including failures, to the operator and the safety reviewer. Going on to
   a public road needs a separate plan and permission, and is outside this proposal.

### The adoption question this pilot has to answer

Will an operator pay a reviewer to come back every 30 days, for a year, after the novelty has gone? The
simulation cannot answer this, and the service is only as good as the last visit.
