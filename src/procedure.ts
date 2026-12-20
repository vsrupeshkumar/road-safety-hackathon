// Written procedures shown in the app and in docs/Procedure.md. Every step either cites
// sources from `sources` or says plainly that it is our own design choice. Nothing here is
// legal or medical advice. Each source was opened and read on the date in `checked`.
export const checked = '2026-12-20'

export type Source = {
  id: string
  title: string
  publisher: string
  url: string
  // What we took from it, in our words. Not a quotation.
  used: string
}

export const sources: Source[] = [
  {
    id: 'erss',
    title: 'Emergency Response Support System (ERSS)',
    publisher: 'Ministry of Home Affairs, Government of India',
    url: 'https://www.mha.gov.in/emergency-response-support-system-erss',
    used: '112 is the single national emergency number for all kinds of emergencies.',
  },
  {
    id: 'erss-pib',
    title: 'Union Home Minister launches Emergency Response Support System',
    publisher: 'Press Information Bureau',
    url: 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=1554117',
    used: 'The 112 centre is connected to Police (100), Fire (101), Health (108) and the women helpline (1090).',
  },
  {
    id: 'nh1033',
    title: '24x7 National Highway Helpline 1033',
    publisher: 'Indian Highways Management Company Ltd (IHMCL), for NHAI',
    url: 'https://ihmcl.co.in/24x7-national-highways-helpline-1033/',
    used: '1033 is a toll-free helpline for NHAI’s tolled stretches. It arranges an ambulance, a patrol vehicle and cranes for crashes, and takes road-condition and pothole complaints.',
  },
  {
    id: 'sja',
    title: 'How to manage a traffic accident',
    publisher: 'St John Ambulance (UK first-aid charity), clinically reviewed 27 Apr 2025',
    url: 'https://www.sja.org.uk/first-aid-advice/traffic-collision/',
    used: 'Make the area safe first, call for help early with numbers and types of injury, assume neck or spine injury, and support the head and neck. UK page: only the general steps are used, not its local numbers.',
  },
  {
    id: 'good-samaritan',
    title: 'Rules published for protection of Good Samaritans',
    publisher: 'Press Information Bureau (Ministry of Road Transport and Highways)',
    url: 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=1660551',
    used: 'Section 134A of the Motor Vehicles Act, added in 2019, says a Good Samaritan is not liable for civil or criminal action for injury or death that results from their negligence while giving emergency care.',
  },
  {
    id: 'rah-veer',
    title: 'Rah-Veer: Save a Life Without Fear',
    publisher: 'Press Information Bureau',
    url: 'https://www.pib.gov.in/PressReleaseIframePage.aspx?PRID=2211227',
    used: 'A Good Samaritan who helps an accident victim cannot be forced into legal hassles, made to reveal personal details, or detained.',
  },
  {
    id: 'pm-rahat',
    title: 'PM RAHAT: cashless treatment of road accident victims',
    publisher: 'Press Information Bureau',
    url: 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=2228172',
    used: 'Cashless treatment up to ₹1.5 lakh per victim, for up to 7 days from the accident, on any category of road.',
  },
  {
    id: 'dpdp',
    title: 'The Digital Personal Data Protection Act, 2023',
    publisher: 'Ministry of Electronics and IT (Gazette of India)',
    url: 'https://www.meity.gov.in/static/uploads/2024/06/2bf1f0e9f04e6fb4f8fef35e82c42aa5.pdf',
    used: 'Personal data may be kept only while the purpose is served, then erased. A person must be able to withdraw consent and ask for erasure. Children’s data needs a parent’s consent.',
  },
  {
    id: 'dpdp-rules',
    title: 'DPDP Rules, 2025 notified',
    publisher: 'Press Information Bureau',
    url: 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=2190655',
    used: 'A data fiduciary must give a separate, clear consent notice.',
  },
  {
    id: 'nist',
    title: 'NIST SP 800-63B-4, Authenticators',
    publisher: 'NIST (US)',
    url: 'https://pages.nist.gov/800-63-4/sp800-63b/authenticators/',
    used: 'A password used alone must be at least 15 characters. Accept up to at least 64. No composition rules. Reject blocklisted passwords. Rate-limit guessing.',
  },
  {
    id: 'owasp-password',
    title: 'Password Storage Cheat Sheet',
    publisher: 'OWASP',
    url: 'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html',
    used: 'If Argon2id is unavailable, use scrypt with N of at least 2^17, r of at least 8 and p of 1.',
  },
  {
    id: 'owasp-session',
    title: 'Session Management Cheat Sheet',
    publisher: 'OWASP',
    url: 'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html',
    used: 'Session ids need at least 64 bits of entropy.',
  },
]

export type Step = {
  id: string
  text: string
  // Why or how, in one or two sentences.
  detail: string
  // Source ids. Empty means the step is our own design choice and says so.
  from: string[]
}

export type Procedure = {
  id: string
  title: string
  who: string
  steps: Step[]
}

export const procedures: Procedure[] = [
  {
    id: 'crash',
    title: 'You see or have a crash',
    who: 'Anyone at the scene',
    steps: [
      {
        id: 'safe',
        text: 'Make the place safe before you help',
        detail:
          'Stop well short of the crash with hazard lights on. Ask other drivers to stop in each direction. Switch off engines. No smoking near spilt fuel.',
        from: ['sja'],
      },
      {
        id: 'call',
        text: 'Call 112. On a national highway also call 1033',
        detail:
          '112 reaches police, fire and ambulance (108). 1033 sends the highway ambulance, patrol vehicle and a crane on NHAI stretches. Say where you are, how many are hurt and what the injuries look like.',
        from: ['erss', 'erss-pib', 'nh1033', 'sja'],
      },
      {
        id: 'where',
        text: 'Say exactly where you are',
        detail:
          'Use the position box on this page, a kilometre stone or the nearest landmark. A precise place saves minutes.',
        from: [],
      },
      {
        id: 'spine',
        text: 'Do not move people unless there is danger. Support the head and neck',
        detail:
          'Assume any casualty may have a neck or spine injury. The source does not cover helmets, so do what the 112 call-taker tells you about the helmet.',
        from: ['sja'],
      },
      {
        id: 'fearless',
        text: 'You can help without fear of the law',
        detail:
          'Section 134A protects a Good Samaritan from civil and criminal action for harm that results from their negligence while helping, and you cannot be forced to give personal details.',
        from: ['good-samaritan', 'rah-veer'],
      },
      {
        id: 'cashless',
        text: 'Tell the hospital about cashless treatment',
        detail:
          'PM RAHAT covers up to ₹1.5 lakh per victim for up to 7 days from the crash, on any category of road. Ask the hospital desk about the scheme and whether it is a designated hospital.',
        from: ['pm-rahat'],
      },
    ],
  },
  {
    id: 'hazard',
    title: 'Get a road hazard fixed',
    who: 'A riding group and its coordinator',
    steps: [
      {
        id: 'confirm',
        text: 'Wait until three different riders confirm it',
        detail:
          'RoadRelay only calls a spot confirmed when three riders report the same hazard within 15 minutes, so one mistaken tap does not become a complaint.',
        from: [],
      },
      {
        id: 'rank',
        text: 'Work from the fix-first list, worst first',
        detail:
          'The list ranks by danger, night and wet-road weighting and how many riders were exposed. The weights are our assumptions, not a standard.',
        from: [],
      },
      {
        id: 'raise',
        text: 'On a national highway, raise it with 1033',
        detail:
          'The 1033 helpline takes road-condition and pothole complaints on NHAI stretches. For other roads, find who owns the road first. The app cannot tell you that yet.',
        from: ['nh1033'],
      },
      {
        id: 'proof',
        text: 'Keep the evidence pack with its digest',
        detail:
          'Build the pack on the Event log page. The SHA-256 digest shows the file was not edited afterwards. It does not prove the events happened.',
        from: [],
      },
      {
        id: 'verify',
        text: 'Close the case only after three clean passes',
        detail:
          'After the agency says it repaired the spot, three different riders must pass it with no report before the case shows Verified fixed.',
        from: [],
      },
    ],
  },
  {
    id: 'field',
    title: 'Run a field test with riders',
    who: 'A test lead',
    steps: [
      {
        id: 'notice',
        text: 'Give each rider a plain notice and ask for consent',
        detail:
          'Say what is collected, why, for how long and how to delete it. Keep the notice separate from other text. Riders under 18 need a parent’s consent.',
        from: ['dpdp', 'dpdp-rules'],
      },
      {
        id: 'park',
        text: 'Start and stop the app only while parked',
        detail:
          'Mount the phone before the ride. Nobody touches it while moving. Review bump suggestions at a stop.',
        from: [],
      },
      {
        id: 'speed',
        text: 'Ride at normal pace on a route the group knows',
        detail:
          'No staged crashes and no riding faster to trigger alerts. The aim is to see real false alarms, not to produce a good number.',
        from: [],
      },
      {
        id: 'log',
        text: 'Write down every result, including failures',
        detail:
          'Count false alerts per hour, missed bumps and cancelled alerts. Report them all before changing any threshold.',
        from: [],
      },
      {
        id: 'erase',
        text: 'Delete a rider’s data when they ask',
        detail:
          'Signed-in riders can export and erase everything from the Account page. Riders who never signed in have nothing on the server.',
        from: ['dpdp'],
      },
    ],
  },
]

export const emergencyNumbers = [
  { number: '112', label: 'Emergency (police, fire, ambulance)', from: ['erss', 'erss-pib'] },
  { number: '108', label: 'Ambulance (health)', from: ['erss-pib'] },
  { number: '1033', label: 'National highway helpline', from: ['nh1033'] },
] as const

export const sourceById = (id: string) => sources.find((s) => s.id === id)
