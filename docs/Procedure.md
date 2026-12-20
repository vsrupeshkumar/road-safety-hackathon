# Procedures and sources

These are the step-by-step procedures built into RoadRelay (open **Procedure** from the Account page, or go to `#procedure`). The app and this document are written from the same data (`src/procedure.ts`), and a test fails if they drift apart.

Every outside source was opened and read on **2026-12-20**. We paraphrase them; the original is the authority. Where no source covers a step it says **our own design choice**. None of this is legal or medical advice. In an emergency, call first.

## Emergency numbers

| Number | Use | Source |
|---|---|---|
| 112 | Emergency (police, fire, ambulance) | [Ministry of Home Affairs](#src-erss), [Press Information Bureau](#src-erss-pib) |
| 108 | Ambulance (health) | [Press Information Bureau](#src-erss-pib) |
| 1033 | National highway helpline | [Indian Highways Management Company Ltd](#src-nh1033) |

## You see or have a crash

*For: Anyone at the scene*

1. **Make the place safe before you help.** Stop well short of the crash with hazard lights on. Ask other drivers to stop in each direction. Switch off engines. No smoking near spilt fuel. *Source: [St John Ambulance](#src-sja).*
2. **Call 112. On a national highway also call 1033.** 112 reaches police, fire and ambulance (108). 1033 sends the highway ambulance, patrol vehicle and a crane on NHAI stretches. Say where you are, how many are hurt and what the injuries look like. *Source: [Ministry of Home Affairs](#src-erss), [Press Information Bureau](#src-erss-pib), [Indian Highways Management Company Ltd](#src-nh1033), [St John Ambulance](#src-sja).*
3. **Say exactly where you are.** Use the position box on this page, a kilometre stone or the nearest landmark. A precise place saves minutes. *Our own design choice. No outside source.*
4. **Do not move people unless there is danger. Support the head and neck.** Assume any casualty may have a neck or spine injury. The source does not cover helmets, so do what the 112 call-taker tells you about the helmet. *Source: [St John Ambulance](#src-sja).*
5. **You can help without fear of the law.** Section 134A protects a Good Samaritan from civil and criminal action for harm that results from their negligence while helping, and you cannot be forced to give personal details. *Source: [Press Information Bureau](#src-good-samaritan), [Press Information Bureau](#src-rah-veer).*
6. **Tell the hospital about cashless treatment.** PM RAHAT covers up to ₹1.5 lakh per victim for up to 7 days from the crash, on any category of road. Ask the hospital desk about the scheme and whether it is a designated hospital. *Source: [Press Information Bureau](#src-pm-rahat).*

## Get a road hazard fixed

*For: A riding group and its coordinator*

1. **Wait until three different riders confirm it.** RoadRelay only calls a spot confirmed when three riders report the same hazard within 15 minutes, so one mistaken tap does not become a complaint. *Our own design choice. No outside source.*
2. **Work from the fix-first list, worst first.** The list ranks by danger, night and wet-road weighting and how many riders were exposed. The weights are our assumptions, not a standard. *Our own design choice. No outside source.*
3. **On a national highway, raise it with 1033.** The 1033 helpline takes road-condition and pothole complaints on NHAI stretches. For other roads, find who owns the road first. The app cannot tell you that yet. *Source: [Indian Highways Management Company Ltd](#src-nh1033).*
4. **Keep the evidence pack with its digest.** Build the pack on the Event log page. The SHA-256 digest shows the file was not edited afterwards. It does not prove the events happened. *Our own design choice. No outside source.*
5. **Close the case only after three clean passes.** After the agency says it repaired the spot, three different riders must pass it with no report before the case shows Verified fixed. *Our own design choice. No outside source.*

## Run a field test with riders

*For: A test lead*

1. **Give each rider a plain notice and ask for consent.** Say what is collected, why, for how long and how to delete it. Keep the notice separate from other text. Riders under 18 need a parent’s consent. *Source: [Ministry of Electronics and IT](#src-dpdp), [Press Information Bureau](#src-dpdp-rules).*
2. **Start and stop the app only while parked.** Mount the phone before the ride. Nobody touches it while moving. Review bump suggestions at a stop. *Our own design choice. No outside source.*
3. **Ride at normal pace on a route the group knows.** No staged crashes and no riding faster to trigger alerts. The aim is to see real false alarms, not to produce a good number. *Our own design choice. No outside source.*
4. **Write down every result, including failures.** Count false alerts per hour, missed bumps and cancelled alerts. Report them all before changing any threshold. *Our own design choice. No outside source.*
5. **Delete a rider’s data when they ask.** Signed-in riders can export and erase everything from the Account page. Riders who never signed in have nothing on the server. *Source: [Ministry of Electronics and IT](#src-dpdp).*

## Sources

<a id="src-erss"></a>
- **[Emergency Response Support System (ERSS)](https://www.mha.gov.in/emergency-response-support-system-erss)**, Ministry of Home Affairs, Government of India. 112 is the single national emergency number for all kinds of emergencies.
<a id="src-erss-pib"></a>
- **[Union Home Minister launches Emergency Response Support System](https://www.pib.gov.in/PressReleasePage.aspx?PRID=1554117)**, Press Information Bureau. The 112 centre is connected to Police (100), Fire (101), Health (108) and the women helpline (1090).
<a id="src-nh1033"></a>
- **[24x7 National Highway Helpline 1033](https://ihmcl.co.in/24x7-national-highways-helpline-1033/)**, Indian Highways Management Company Ltd (IHMCL), for NHAI. 1033 is a toll-free helpline for NHAI’s tolled stretches. It arranges an ambulance, a patrol vehicle and cranes for crashes, and takes road-condition and pothole complaints.
<a id="src-sja"></a>
- **[How to manage a traffic accident](https://www.sja.org.uk/first-aid-advice/traffic-collision/)**, St John Ambulance (UK first-aid charity), clinically reviewed 27 Apr 2025. Make the area safe first, call for help early with numbers and types of injury, assume neck or spine injury, and support the head and neck. UK page: only the general steps are used, not its local numbers.
<a id="src-good-samaritan"></a>
- **[Rules published for protection of Good Samaritans](https://www.pib.gov.in/PressReleasePage.aspx?PRID=1660551)**, Press Information Bureau (Ministry of Road Transport and Highways). Section 134A of the Motor Vehicles Act, added in 2019, says a Good Samaritan is not liable for civil or criminal action for injury or death that results from their negligence while giving emergency care.
<a id="src-rah-veer"></a>
- **[Rah-Veer: Save a Life Without Fear](https://www.pib.gov.in/PressReleaseIframePage.aspx?PRID=2211227)**, Press Information Bureau. A Good Samaritan who helps an accident victim cannot be forced into legal hassles, made to reveal personal details, or detained.
<a id="src-pm-rahat"></a>
- **[PM RAHAT: cashless treatment of road accident victims](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2228172)**, Press Information Bureau. Cashless treatment up to ₹1.5 lakh per victim, for up to 7 days from the accident, on any category of road.
<a id="src-dpdp"></a>
- **[The Digital Personal Data Protection Act, 2023](https://www.meity.gov.in/static/uploads/2024/06/2bf1f0e9f04e6fb4f8fef35e82c42aa5.pdf)**, Ministry of Electronics and IT (Gazette of India). Personal data may be kept only while the purpose is served, then erased. A person must be able to withdraw consent and ask for erasure. Children’s data needs a parent’s consent.
<a id="src-dpdp-rules"></a>
- **[DPDP Rules, 2025 notified](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2190655)**, Press Information Bureau. A data fiduciary must give a separate, clear consent notice.
<a id="src-nist"></a>
- **[NIST SP 800-63B-4, Authenticators](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/)**, NIST (US). A password used alone must be at least 15 characters. Accept up to at least 64. No composition rules. Reject blocklisted passwords. Rate-limit guessing.
<a id="src-owasp-password"></a>
- **[Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)**, OWASP. If Argon2id is unavailable, use scrypt with N of at least 2^17, r of at least 8 and p of 1.
<a id="src-owasp-session"></a>
- **[Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)**, OWASP. Session ids need at least 64 bits of entropy.

## What we did not verify

- **The first-aid page is British.** St John Ambulance is a UK charity. We took only its general scene-safety and casualty steps, not its local numbers, and it says nothing about helmets, so neither do we. Follow the 112 call-taker on helmets.
- **PM RAHAT details.** We read the Press Information Bureau releases for the headline terms (up to ₹1.5 lakh, up to 7 days, any category of road). We did not read the scheme's operating guidelines, so we do not say which hospitals are designated or what is excluded. The app tells riders to ask the hospital desk.
- **Section 134A.** We read the Press Information Bureau summary of the Act and rules, not the Gazette text. A second Press Information Bureau release (Rah-Veer) was read as a search excerpt only.
- **1033 coverage.** The helpline's own page says it serves NHAI’s tolled stretches. We have not tested a call. The app's fix-first list assumes a national highway is NHAI's; that is our assumption.
- **DPDP Act and Rules.** We read excerpts of the Act and the Press Information Bureau note on the 2025 Rules. We have not had the data notice reviewed by a lawyer, and RoadRelay has not been assessed against the Rules.
- **Password blocklist.** The built-in list is deliberately small. A production deployment should use a published breach list.

## Account and history: how it is stored

Signing in is optional. Riding, the hazard desk, the group relay and Live GPS all work as a guest.

| Item | What we do | Why |
|---|---|---|
| Password | Salted **scrypt**, N=2^17 (128 MiB), r=8, p=1 | OWASP Password Storage Cheat Sheet minimum when Argon2id is unavailable |
| Password rules | At least 15 characters, up to 128 accepted, no symbol/digit rules, small blocklist | NIST SP 800-63B-4 for a password used alone |
| Guessing | 8 failed tries per email and 40 per network address in 15 minutes, then a wait | NIST asks for rate limiting; counters are in memory and reset on restart |
| Session | 256 random bits in an HttpOnly, SameSite=Strict cookie (Secure over HTTPS); only a SHA-256 of it is stored; 14 days | OWASP Session Management Cheat Sheet asks for at least 64 bits |
| Cross-site writes | Refused by Origin and Sec-Fetch-Site checks plus JSON-only bodies | Defence in depth beside SameSite |
| Saved history | Four kinds only: trip score, evidence-pack digest, case status change, procedure review. Each checked against a fixed shape and size | Keeps the table to what the page shows |
| Not stored | GPS tracks, video, contacts, the evidence pack file, group codes, your network address | Data minimisation |
| Export and erasure | One button each on the Account page. Deleting the account needs the password and removes the user, sessions and history in one step | The DPDP Act expects withdrawal and erasure |
| Unsent saves | Wait in the phone's outbox while offline and are dropped on sign-out | A later sign-in on the same phone must not receive them |

### Running the server

- Serve over HTTPS (a reverse proxy is fine and should send `X-Forwarded-Proto: https`) so the session cookie gets `Secure`.
- Put `DATA_DIR` on a disk that survives restarts and back up `drills.db`; it now holds accounts and history as well as relay data.
- Password hashing takes about 128 MiB each and at most two run at once; others get a short "busy" reply. Size the host for that.
- There is no email verification, password reset, two-factor sign-in or officer role yet. See `docs/Known-Cons.md`.
