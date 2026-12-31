import { describe, expect, it } from 'vitest';
import document from '../../../docs/product/dialogue/hartmann-valois-tutorial.md?raw';
import endOfShinsei from '../../../docs/product/dialogue/hartmann-valois-end-of-shinsei.md?raw';
import encirclement from '../../../docs/product/dialogue/hartmann-valois-encirclement.md?raw';
import lateWar from '../../../docs/product/dialogue/hartmann-valois-late-war.md?raw';
import war from '../../../docs/product/dialogue/hartmann-valois-war.md?raw';
import story from '../../i18n/en/story.json';
import { type CampaignMission, missionsAfter } from '../campaign/missions';
import { createMission, type MissionState } from '../mission';
import { SHOCK_TREATMENT } from '../scenarios/shock-treatment';
import {
  differences,
  gameScript,
  numbered,
  readDocument,
  textsByKey,
} from '../testing/dialogue-document';
import { VALUES } from '../values';
import {
  AFTER_CITY,
  briefingOf,
  CITY_RADIO,
  DAMAGE_TALK,
  DIALOGUE,
  EIGHTH_BANK_TALK,
  type Line,
  type MissionDialogue,
  NEW_MEANS,
  OPENINGS,
  type RadioEntry,
  radioIn,
  REBUILDING_TALK,
  roleKeyOf,
  type StoryMission,
} from './dialogue';
import { PEOPLE, type PersonId } from './people';
import { COUNTED_CHARGES, PLAIN_CHARGES } from './statement';
import { noFlareComing, noFlareUnderWay } from './triggers';

const missions = Object.values(DIALOGUE);
const tutorial = [DIALOGUE.arrivalFee, DIALOGUE.firstInstalment, DIALOGUE.foundation];
const TEXTS = textsByKey(story);
/** The keys of everything that is said on the radio, of every goal, and of the rest. */
const RADIO_KEYS = missions.flatMap(({ radio }) =>
  radio.flatMap(({ lines, harderFirst = [] }) => [...lines, ...harderFirst].map(({ key }) => key)),
);
const OPENING_KEYS = Object.values(OPENINGS).flatMap((lines = []) => lines.map(({ key }) => key));
const GOAL_KEYS = missions.flatMap(({ goals }) => goals.map(({ key }) => key));
const OTHER_KEYS = missions.flatMap(({ name, briefing, harderBriefing = [], hub }) => [
  name,
  ...[briefing, harderBriefing, ...Object.values(hub)].flat().map(({ key }) => key),
]);
const DAMAGE_KEYS = [...DAMAGE_TALK, ...REBUILDING_TALK, ...EIGHTH_BANK_TALK].map(({ key }) => key);

describe('dialogue', () => {
  it('has the missions in the order of the campaign', () => {
    expect(Object.keys(DIALOGUE)).toEqual([
      'arrivalFee',
      'firstInstalment',
      'foundation',
      'hotEdge',
      'darkEdge',
      'collateral',
      'hostileTakeover',
      'runOnTheBank',
      'assetRecovery',
      'bigStrike',
      'shortSupply',
      'shockTreatment',
      'throughTheGardens',
    ]);
  });

  it('has another briefing for the harder version, where there is one (AC-HUB-009.2)', () => {
    for (const mission of [
      'hotEdge',
      'darkEdge',
      'collateral',
      'hostileTakeover',
      'runOnTheBank',
      'assetRecovery',
    ] as const) {
      const { briefing, harderBriefing } = DIALOGUE[mission];
      expect(harderBriefing).toBeDefined();
      expect(briefingOf(mission, false, 4)).toBe(briefing);
      expect(briefingOf(mission, true, 5)).toBe(harderBriefing);
    }
    const { foundation } = DIALOGUE;
    expect(briefingOf('foundation', true, 3)).toBe(foundation.briefing);
  });

  it('has other first messages at some times in the harder version, and the same after them', () => {
    const [normal, harder] = [false, true].map((isHarder) =>
      radioIn('hostileTakeover', isHarder).map(({ when, lines }) => [
        when,
        lines.map(({ key }) => key),
      ]),
    );
    const at = 'hostileTakeover';
    expect(Object.fromEntries(harder ?? [])).toEqual({
      ...Object.fromEntries(normal ?? []),
      beastSeen: [`${at}.harderRadio.beastSeen.0`, `${at}.radio.beastSeen.1`],
      healingSeen: [`${at}.harderRadio.healingSeen.0`],
      mutantSeen: [`${at}.harderRadio.mutantSeen.0`],
    });
    expect(normal).toContainEqual([
      'beastSeen',
      [`${at}.radio.beastSeen.0`, `${at}.radio.beastSeen.1`],
    ]);
  });

  it('replaces only the first of the three messages at the start of the harder Run on the bank', () => {
    const at = 'runOnTheBank';
    const started = radioIn(at, true).find(({ when }) => when === 'missionStarted');
    expect(started?.lines).toEqual([
      { who: 'brandt', key: `${at}.harderRadio.missionStarted.0` },
      { who: 'dietz', key: `${at}.radio.missionStarted.1` },
      { who: 'penrose', key: `${at}.radio.missionStarted.2` },
    ]);
  });

  it('replaces both messages about the first group in the harder Asset recovery', () => {
    const at = 'assetRecovery';
    const joined = radioIn(at, true).find(({ when }) => when === 'firstGroupJoined');
    expect(joined?.lines).toEqual([
      { who: 'marsh', key: `${at}.harderRadio.firstGroupJoined.0` },
      { who: 'dietz', key: `${at}.harderRadio.firstGroupJoined.1` },
    ]);
  });

  it('names each time for a radio message once in a mission', () => {
    for (const { radio } of missions) {
      const names = radio.map(({ when }) => when);
      expect(names).toEqual([...new Set(names)]);
      expect(radio.every(({ lines }) => lines.length > 0)).toBe(true);
    }
  });

  it('has the player promoted again in mission 6 (D-32.16)', () => {
    const { hostileTakeover, runOnTheBank, collateral } = DIALOGUE;
    const opening = OPENINGS[6] ?? [];
    const { harderBriefing = [] } = collateral;
    expect(harderBriefing.length).toBeGreaterThan(0);
    const only = [hostileTakeover, runOnTheBank].flatMap(({ briefing, hub }) => [
      briefing,
      hub.roux ?? [],
    ]);
    for (const lines of [...only, harderBriefing, opening]) {
      const own = lines.filter(({ who }) => who === 'you');
      expect([...new Set(own.map((line) => roleKeyOf(line)))]).toEqual(['people.you.fieldRole']);
    }
  });

  it('has the player in the new role after Collateral only if that was mission 6', () => {
    const [own] = (DIALOGUE.collateral.hub.roux ?? []).filter(({ who }) => who === 'you');
    const [roux] = DIALOGUE.collateral.hub.roux ?? [];
    expect(roleKeyOf(own as Line)).toBe('people.you.promotedRole');
    expect(roleKeyOf(own as Line, { sixthWon: true })).toBe('people.you.fieldRole');
    expect(roleKeyOf(roux as Line, { sixthWon: true })).toBe('people.roux.role');
  });

  it('has the player promoted from the briefing of mission 4 on, and nobody else', () => {
    const { foundation, hotEdge, darkEdge, collateral } = DIALOGUE;
    const roles = (lines: readonly Line[] = []) =>
      [...new Set(lines.map((line) => roleKeyOf(line)))].sort();
    expect(roles(foundation.hub.roux)).toEqual(['people.roux.role', 'people.you.role']);
    for (const { briefing, harderBriefing, hub } of [hotEdge, darkEdge]) {
      for (const lines of [briefing, harderBriefing]) {
        expect(roles(lines)).toEqual(['people.brandt.role', 'people.you.promotedRole']);
      }
      expect(roles(hub.roux)).toEqual(['people.roux.role', 'people.you.promotedRole']);
    }
    expect(roles(collateral.briefing)).toEqual(['people.brandt.role', 'people.you.promotedRole']);
  });

  it('names each goal once in a mission', () => {
    for (const { goals } of missions) {
      const ids = goals.map(({ id }) => id);
      expect(ids).toEqual([...new Set(ids)]);
    }
  });

  it('keeps what is said about losing off the radio', () => {
    const onLoss = missions.map(({ radio }) =>
      radio.filter((entry) => entry.onLoss).map(({ when }) => when),
    );
    expect(onLoss).toEqual([
      ['missionLost'],
      ['rigDestroyed', 'everyUnitLost'],
      ['campLost'],
      ['missionLost'],
      ['missionLost'],
      ['towerDestroyed', 'campLost'],
      ['missionLost'],
      ['towerDestroyed'],
      ['missionLost'],
      ['missionLost'],
      ['missionLost'],
      ['missionLost'],
      ['missionLost'],
    ]);
  });

  it('drops the announcement of a flare that has started (AC-STO-002.5)', () => {
    const dropped = missions.map(({ radio }) =>
      radio.filter(({ tooLate }) => tooLate === noFlareComing).map(({ when }) => when),
    );
    expect(dropped).toEqual([
      ['firstFlareAnnounced', 'secondFlareAnnounced'],
      [],
      ['firstFlareAnnounced'],
      ['firstFlareAnnounced'],
      ['firstFlareAnnounced'],
      [],
      ['firstFlareAnnounced'],
      ['firstFlareAnnounced'],
      ['firstFlareAnnounced'],
      ['firstFlareAnnounced'],
      ['firstFlareAnnounced'],
      // Also once the city has given up: see below.
      [],
      ['firstFlareAnnounced'],
    ]);
  });

  it('drops what is said about a flare that is over (AC-STO-002.5)', () => {
    const dropped = missions.map(({ radio }) =>
      radio.filter(({ tooLate }) => tooLate === noFlareUnderWay).map(({ when }) => when),
    );
    expect(dropped).toEqual([
      ['firstFlareStartedAllInShade', 'firstFlareStartedUnitInOpen'],
      [],
      ['turretsStopped'],
      ['firstFlareStartedUnitInOpen'],
      [],
      [],
      [],
      [],
      [],
      [],
      [],
      // The same.
      [],
      [],
    ]);
  });

  describe('drops in Shock treatment what no longer matters', () => {
    const { radio } = DIALOGUE.shockTreatment;
    /** A mission in which only this is known: whether the city has given up, the flare, and what has happened. */
    const stateWith = (more: object): MissionState =>
      ({
        ...createMission({ scenario: SHOCK_TREATMENT, seed: 1 }),
        ...more,
      }) as MissionState;
    const droppedIn = (state: MissionState) =>
      radio.filter(({ tooLate }) => tooLate?.(state)).map(({ when }) => when);

    it('is everything but what is said about it, once the city has given up', () => {
      const kept = ['headOfficeDestroyed', 'ruinsSearched', 'missionLost'];
      const others = radio.map(({ when }) => when).filter((when) => !kept.includes(when));
      expect(droppedIn(stateWith({ gaveUp: ['green'] }))).toEqual(others);
    });

    it('is what is said about a great flare that has started, or is over', () => {
      const coming = ['firstFlareAnnounced', 'firstFlareRaidSetOut', 'secondFlareAnnounced'];
      const flare = { startTick: 100, endTick: 200, strength: 'great', told: true };
      const before = droppedIn(stateWith({ tick: 50, flare }));
      for (const when of coming) expect(before).not.toContain(when);
      expect(before).toContain('firstFlareStarted');
      const during = droppedIn(stateWith({ tick: 150, flare }));
      expect(during).toEqual(expect.arrayContaining(coming));
      expect(during).not.toContain('firstFlareStarted');
    });
  });

  // A script records a goal that is done under the goal's id, so a message that is sent then
  // has to wait for that name.
  it('sends what is said when a goal is done under the name of the goal', () => {
    const shared = missions.map(({ goals, radio }) =>
      goals.map(({ id }) => id).filter((id) => radio.some(({ when }) => when === id)),
    );

    expect(shared).toEqual([
      ['beaconReached', 'teamFound', 'recorderDelivered'],
      ['depositFound', 'rigRepaired', 'readingDone', 'patrolDefeated', 'ridgeReached'],
      ['campDeployed', 'raidDefeated'],
      [
        'campDeployed',
        'barracksAndFactoryBuilt',
        'siteReached',
        'secondCampDeployed',
        'raidDefeated',
      ],
      ['campDeployed', 'iceCleared', 'pumpsBuilt', 'outpostDestroyed'],
      ['campDeployed', 'factoryBuilt', 'towerHijacked', 'towerHeld'],
      ['campDeployed', 'factoryBuilt', 'pumpsTaken', 'counterAttackBeaten'],
      ['cityPrepared', 'cityHeld'],
      ['campDeployed', 'settlementsFound', 'groupsBack', 'lastAttackBeaten'],
      ['campDeployed', 'rigBuilt', 'depositDrained', 'lastAttackBeaten'],
      ['campDeployed', 'suppliesCut'],
      ['campDeployed', 'headOfficeDestroyed', 'ruinsSearched'],
      ['campDeployed', 'gardensTaken', 'headOfficeDestroyed', 'ruinsSearched'],
    ]);
  });
});

describe('what a briefing opens with (AC-WAR-005.4, D-58.2)', () => {
  const openingsIn = (lines: readonly Line[]) => [
    ...new Set(lines.map(({ key }) => /^byNumber\.(\w+)\./.exec(key)?.[1]).filter(Boolean)),
  ];

  function everyWay(won: readonly CampaignMission[] = []): (readonly CampaignMission[])[] {
    const offered = missionsAfter(won);
    if (offered.length === 0) return [won];
    return offered.flatMap(({ mission }) => everyWay([...won, mission]));
  }

  it('is one opening from mission 6 on, that of its number, on every way through the campaign', () => {
    const heard = new Set<string>();
    for (const way of everyWay()) {
      way.forEach((_, index) => {
        const number = index + 1;
        for (const { mission, harder } of missionsAfter(way.slice(0, index))) {
          if (!Object.hasOwn(DIALOGUE, mission)) continue;
          const lines = briefingOf(mission as StoryMission, harder, number);
          const name = `${mission} as ${number}`;
          expect(openingsIn(lines), name).toEqual(number < 6 ? [] : [`mission${number}`]);
          const opening = OPENINGS[number] ?? [];
          expect(lines.slice(0, opening.length), name).toEqual(opening);
          expect(lines.length, name).toBeGreaterThan(opening.length);
          heard.add(name);
        }
      });
    }
    expect([...heard]).toEqual(
      expect.arrayContaining([
        ...[6, 7, 8].map((number) => `runOnTheBank as ${number}`),
        ...[7, 8].map((number) => `assetRecovery as ${number}`),
        'bigStrike as 8',
        'shortSupply as 8',
        'shockTreatment as 9',
        'throughTheGardens as 9',
      ]),
    );
  });

  it('tells of the promotion and the victory bonus nowhere else', () => {
    const told = (word: string) => [...TEXTS].filter(([, text]) => text.includes(word));
    for (const word of ['promoted to field manager', 'victory bonus']) {
      const keys = told(word).map(([key]) => key);
      expect(keys, word).toHaveLength(1);
      expect(OPENING_KEYS, word).toEqual(expect.arrayContaining(keys));
    }
  });

  it('is what the player heard before mission 6 until now', () => {
    const { hostileTakeover } = story;
    const heard = briefingOf('hostileTakeover', false, 6).map(({ key }) => TEXTS.get(key));
    expect(heard).toHaveLength(11);
    expect(heard[0]).toMatch(/^Account 7741\. You have been promoted to field manager\./);
    expect(heard[5]).toBe('It is longer now.');
    expect(heard.slice(6)).toEqual(hostileTakeover.briefing);
  });

  it('is nothing outside the campaign', () => {
    expect(briefingOf('runOnTheBank', false, null)).toBe(DIALOGUE.runOnTheBank.briefing);
  });
});

describe('the keys of the text (AC-APP-007.1)', () => {
  it('are made from the mission, the part and the place in it', () => {
    const { arrivalFee } = DIALOGUE;
    const beacon = arrivalFee.radio.find(({ when }) => when === 'beaconReached');
    expect(arrivalFee.name).toBe('arrivalFee.name');
    expect(arrivalFee.briefing[2]).toEqual({ who: 'you', key: 'arrivalFee.briefing.2' });
    expect(arrivalFee.goals[1]).toEqual({ id: 'teamFound', key: 'arrivalFee.goals.teamFound' });
    expect(beacon?.lines[0]).toEqual({ who: 'dietz', key: 'arrivalFee.radio.beaconReached.0' });
    expect(arrivalFee.hub.roux?.[1]).toEqual({ who: 'roux', key: 'arrivalFee.hub.roux.1' });
  });

  it('are those that have an English text, no more and no fewer', () => {
    const people = Object.entries(PEOPLE).flatMap(([who, { name, inHub }]) => [
      ...(name === null ? [`people.${who}.name`] : []),
      `people.${who}.role`,
      ...(who === 'you' ? ['people.you.promotedRole', 'people.you.fieldRole'] : []),
      ...(inHub ? [`people.${who}.place`] : []),
    ]);
    const charges = [
      ...PLAIN_CHARGES.map((charge) => `charges.${charge}`),
      ...COUNTED_CHARGES.flatMap((charge) => [`charges.${charge}.one`, `charges.${charge}.other`]),
    ];
    const keys = [
      ...OPENING_KEYS,
      ...OTHER_KEYS,
      ...DAMAGE_KEYS,
      ...GOAL_KEYS,
      ...RADIO_KEYS,
      ...people,
      ...charges,
    ];

    // The missions of the war with Shinsei share what is new by their number.
    expect([...TEXTS.keys()].sort()).toEqual([...new Set(keys)].sort());
  });
});

/** Everybody in its table of people. The others come with later missions. */
const IN_THE_TUTORIAL = (Object.keys(PEOPLE) as PersonId[]).filter(
  (who) => !['broadcast', 'seo', 'vik', 'marsh'].includes(who),
);

/** What differs between a text of the document and the dialogue in the game. */
function compare(text: string, english: object = story): string[] {
  return differences(
    readDocument(text),
    gameScript(numbered(tutorial), english, { people: IN_THE_TUTORIAL }),
  );
}

/** What is said only when Collateral comes back, by when, which is in the document of mission 6. */
const COMES_BACK = ['patrolSeen', 'mechSeen', 'mechDestroyed'];
/** What is there once for all of mission 6. */
const isShared = (entry: RadioEntry) => NEW_MEANS.includes(entry);
const withoutShared = (mission: MissionDialogue): MissionDialogue => ({
  ...mission,
  radio: mission.radio.filter((entry) => !isShared(entry)),
});
/** What only the harder version has on the radio, by when, which is in the document of missions 7 and 8. */
const ONLY_HARDER = {
  hostileTakeover: ['firstClinicLost', 'campClinicLost'],
  runOnTheBank: ['sixthWaveSetOut', 'secondChimeraSeen'],
  assetRecovery: ['groupAlone', 'chimeraSeen'],
} as const;
/** A mission of the war as each of the two documents has it: the harder version is only what differs there. */
function versionsOf(mission: keyof typeof ONLY_HARDER) {
  const { harderBriefing = [], ...own } = DIALOGUE[mission];
  const isOnlyHarder = ({ when }: RadioEntry) => ONLY_HARDER[mission].some((one) => one === when);
  const harder: MissionDialogue = {
    ...own,
    briefing: harderBriefing,
    radio: radioIn(mission, true).flatMap((entry) =>
      isOnlyHarder(entry)
        ? [entry]
        : entry.harderFirst
          ? [{ ...entry, lines: entry.harderFirst }]
          : [],
    ),
  };
  return { normal: { ...own, radio: own.radio.filter((one) => !isOnlyHarder(one)) }, harder };
}
const { name, briefing, goals, radio, hub } = DIALOGUE.collateral;
const collateral = { name, briefing, goals, hub };
const inHarder = ({ when }: RadioEntry) => COMES_BACK.includes(when);

const ENCIRCLEMENT = [
  ['The hot edge', DIALOGUE.hotEdge],
  ['The dark edge', DIALOGUE.darkEdge],
  [
    'Collateral',
    { ...collateral, radio: radio.filter((entry) => !inHarder(entry) && !isShared(entry)) },
  ],
] as const;
const AT_THE_BAR = /, Jonna Vik$/;

/** The same for the document of missions 4 and 5, with what is in the game of them. */
function compareEncirclement(text: string): string[] {
  const document = readDocument(text, {
    known: Object.entries(PEOPLE).map(
      ([who, { name }]) => name ?? TEXTS.get(`people.${who}.name`) ?? '',
    ),
    notYet: ['mission 5'],
  });
  const { you, broadcast } = story.people;
  expect(document[0]).toEqual([
    'People',
    [
      `You | ${you.promotedRole} | not in the hub`,
      `${broadcast.name} | ${broadcast.role} | not in the hub`,
    ],
  ]);
  return differences(
    document.filter(([part]) => part !== 'People'),
    // The bar is in the document of mission 6.
    gameScript(ENCIRCLEMENT, story).filter(([part]) => !AT_THE_BAR.test(part)),
  );
}

/** What is told by the number of the mission: its opening, and what is new on the radio, if anything. */
function newByNumber(number: number, offered?: string): [string, string[]][] {
  const own = {
    ...DIALOGUE.collateral,
    briefing: OPENINGS[number] ?? [],
    radio: NEW_MEANS.filter(({ when }) => when === offered),
  };
  const label = `Mission ${number}`;
  return gameScript([[label, own]], story).flatMap(([part, lines]): [string, string[]][] =>
    part === `${label}, briefing`
      ? [[`${label}, opening`, lines]]
      : part === `${label}, radio` && offered
        ? [[part, lines]]
        : [],
  );
}

/** The lines of a conversation as the document has them. */
const spokenIn = (lines: readonly Line[]) =>
  lines.map(({ who, key }) => `${PEOPLE[who].name ?? story.people.you.name}: ${TEXTS.get(key)}`);

/** The same for the document of mission 6, with what is in the game of it: also the bar, and what is said about damage. */
function compareWar(text: string): string[] {
  const { vik, seo } = story.people;
  const document = readDocument(text, {
    known: Object.entries(PEOPLE).map(
      ([who, { name }]) => name ?? TEXTS.get(`people.${who}.name`) ?? '',
    ),
    notYet: ['Hub after mission 6'],
  });
  expect(document[0]?.[1]).toContain(`${PEOPLE.vik.name} | ${vik.role} | ${vik.place}`);
  expect(document[0]?.[1]).toContain(`${PEOPLE.seo.name} | ${seo.role} | not in the hub`);
  const harder = { ...DIALOGUE.collateral, radio: radio.filter(inHarder) };
  const comesBack = gameScript([['Collateral', harder]], story).flatMap(([part, lines]) =>
    part === 'Collateral, harder briefing'
      ? [[part, lines] as [string, string[]]]
      : part === 'Collateral, radio'
        ? [['Collateral, harder radio', lines] as [string, string[]]]
        : [],
  );
  const ofSixth = gameScript(
    [
      ['Hostile takeover', withoutShared(versionsOf('hostileTakeover').normal)],
      ['Run on the bank', withoutShared(versionsOf('runOnTheBank').normal)],
    ],
    story,
  );
  return differences(
    document.filter(([part]) => part !== 'People'),
    [
      ...newByNumber(6, 'newMeansOffered'),
      ...ofSixth.filter(([part]) => !AT_THE_BAR.test(part)),
      ...comesBack,
      ...gameScript(ENCIRCLEMENT, story).filter(([part]) => AT_THE_BAR.test(part)),
      ...ofSixth.filter(([part]) => AT_THE_BAR.test(part)),
      ['Damage, Tobiah Penrose', spokenIn(DAMAGE_TALK)],
    ],
  );
}

/** The same for the document of missions 7 and 8. */
function compareLateWar(text: string): string[] {
  const { marsh } = story.people;
  const document = readDocument(text, {
    known: Object.entries(PEOPLE)
      .filter(([who]) => who !== 'marsh')
      .map(([who, { name }]) => name ?? TEXTS.get(`people.${who}.name`) ?? ''),
  });
  expect(document[0]).toEqual([
    'People',
    [`${PEOPLE.marsh.name} | ${marsh.role} | not in the hub`],
  ]);
  /** What a mission has when it comes back. */
  const comesBack = (name: string, mission: keyof typeof ONLY_HARDER) =>
    gameScript([[name, versionsOf(mission).harder]], story).flatMap(
      ([part, lines]): [string, string[]][] => {
        const kind = /, (briefing|radio)$/.exec(part)?.[1];
        return kind ? [[`${name}, harder ${kind}`, lines]] : [];
      },
    );
  // Both versions are in one chapter, each part of the harder one after the same of the normal one.
  const again = comesBack('Asset recovery', 'assetRecovery');
  const inOneVersion = gameScript(
    [
      ['Asset recovery', withoutShared(versionsOf('assetRecovery').normal)],
      ['The big strike', DIALOGUE.bigStrike],
      ['Short supply', DIALOGUE.shortSupply],
    ],
    story,
  ).flatMap(([part, lines]) => [
    [part, lines] as [string, string[]],
    ...again.filter(([other]) => other.replace('harder ', '') === part),
  ]);
  return differences(
    document.filter(([part]) => part !== 'People'),
    [
      ...newByNumber(7, 'shieldCarrierOffered'),
      ...newByNumber(8),
      ...inOneVersion.filter(([part]) => !AT_THE_BAR.test(part)),
      ...comesBack('Hostile takeover', 'hostileTakeover'),
      ...comesBack('Run on the bank', 'runOnTheBank'),
      ...inOneVersion.filter(([part]) => AT_THE_BAR.test(part)),
      ['Run on the bank as mission 8, after it, Jonna Vik', spokenIn(EIGHTH_BANK_TALK)],
      ['Rebuilding, Tobiah Penrose', spokenIn(REBUILDING_TALK)],
    ],
  );
}

/** The same for the document of mission 9. */
function compareEndOfShinsei(text: string): string[] {
  const document = readDocument(text, {
    known: Object.entries(PEOPLE).map(
      ([who, { name }]) => name ?? TEXTS.get(`people.${who}.name`) ?? '',
    ),
  });
  const { shockTreatment, throughTheGardens } = DIALOGUE;
  const ownOf = (mission: MissionDialogue): MissionDialogue => ({
    ...mission,
    radio: mission.radio.filter((entry) => !CITY_RADIO.includes(entry)),
    hub: Object.fromEntries(Object.entries(mission.hub).filter(([who]) => !(who in AFTER_CITY))),
  });
  // What both missions share is a mission of its own in the document.
  const shared = { ...shockTreatment, briefing: OPENINGS[9] ?? [], radio: CITY_RADIO };
  const script = gameScript(
    [
      ['Mission 9', { ...shared, hub: AFTER_CITY }],
      ['Shock treatment', ownOf(shockTreatment)],
      ['Through the gardens', ownOf(throughTheGardens)],
    ],
    story,
  )
    .filter(([part]) => !/^Mission 9, (name|goals)$/.test(part))
    .map(([part, lines]): [string, string[]] => [
      part.replace('Mission 9, briefing', 'Mission 9, opening'),
      lines,
    ]);
  const isAfter = ([part]: [string, string[]]) => part.includes('after it');
  const isInBar = ([part]: [string, string[]]) => part.endsWith('Jonna Vik');
  return differences(document, [
    ...script.filter((part) => !isAfter(part)),
    ...script.filter((part) => isAfter(part) && !isInBar(part)),
    ...script.filter(isInBar),
  ]);
}

/** The document with one place changed. Fails if the place isn't there, or is there twice. */
function altered(from: string, to: string): string {
  expect(document.split(from)).toHaveLength(2);
  return document.replace(from, () => to);
}

describe('the dialogue and its document (D-32.4)', () => {
  it('has the same people, lines, speakers and order', () => {
    expect(compare(document)).toEqual([]);
  });

  it('has the same in the document of missions 4 and 5', () => {
    expect(compareEncirclement(encirclement)).toEqual([]);
  });

  it('has the same in the document of mission 6, also at the bar and about damage', () => {
    expect(compareWar(war)).toEqual([]);
  });

  it('has the same in the document of missions 7 and 8, as far as they are in the game', () => {
    expect(compareLateWar(lateWar)).toEqual([]);
  });

  it('has the same in the document of mission 9, as far as it is in the game', () => {
    expect(compareEndOfShinsei(endOfShinsei)).toEqual([]);
  });

  it.each([
    ['the opening', 'Both sides that are left.', 'Both.', /^Mission 9, opening, line 3/],
    ['its radio', 'Nobody. The file is closed.', 'Closed.', /^Mission 9, radio, line 14/],
    ['its briefing', "What's great about it?", 'Why?', /^Shock treatment, briefing, line 2/],
    ['a goal', '2. Get ready for the great flare', '2. Wait', /^Shock treatment, goals, line 2/],
    ['its own radio', 'The star has been notified.', '', /^Shock treatment, radio, line 1/],
    ['Roux', 'And Shinsei knew.', 'Did they?', /^Mission 9, after it, Dr Amélie Roux, line 5/],
    ['Brandt', 'I gave it to you.', 'I did.', /^Mission 9, after it, Ilse Brandt, line 2/],
    ['Penrose', 'Does it owe us money?', 'Why?', /^Shock treatment, after it, Tobiah Penrose/],
    ['the bar', 'For three tanks?', 'Why?', /^Shock treatment, after it, Jonna Vik, line 5/],
    ['a briefing', "That's four camps.", 'Four.', /^Through the gardens, briefing, line 5/],
    ['its radio', 'It is the weakest.', 'It is weak.', /^Through the gardens, radio, line 1/],
    ['its goals', '2. Take the three gardens', '2. Take them', /^Through the gardens, goals/],
    ['the bar', 'You could turn it off.', 'Off?', /^Through the gardens, after it, Jonna Vik/],
  ])('notices a change to %s there', (_, from, to, message) => {
    expect(endOfShinsei.split(from)).toHaveLength(2);
    expect(compareEndOfShinsei(endOfShinsei.replace(from, to))).toEqual([
      expect.stringMatching(message),
    ]);
  });

  it.each([
    ['the bar', 'What did they order?', 'What was it?', /^Asset recovery, after it, Jonna Vik/],
    ['rebuilding', 'Who signed?', 'Who?', /^Rebuilding, Tobiah Penrose, line 2/],
    ['a goal', '2. Find the three settlements', '2. Find them', /^Asset recovery, goals, line 2/],
    ['the harder recovery', 'reports of singing', 'songs', /^Asset recovery, harder briefing/],
    ['its radio', 'They mean it, boss.', 'Boss.', /^Asset recovery, harder radio, line 2/],
    ['The big strike', 'Which visitors?', 'Who?', /^The big strike, briefing, line 4/],
    ['its radio', 'Do not slow down.', 'Go on.', /^The big strike, radio, line/],
    ['Short supply', 'You would be doing', 'You do', /^Short supply, briefing, line 4/],
    ['the harder takeover', 'It has beds.', 'It has a bed.', /^Hostile takeover, harder briefing/],
    ['its radio', 'at the usual times.', 'as usual.', /^Hostile takeover, harder radio, line 4/],
    ['the harder bank', 'So why am I needed?', 'Why me?', /^Run on the bank, harder briefing/],
    ['its radio', 'I am in the tower. Again.', 'Again.', /^Run on the bank, harder radio, line 7/],
    ['the bar in mission 8', 'I put out some water.', 'I hid.', /^Run on the bank as mission 8/],
  ])('notices a change to %s there', (_, from, to, message) => {
    expect(lateWar.split(from)).toHaveLength(2);
    expect(compareLateWar(lateWar.replace(from, to))).toEqual([expect.stringMatching(message)]);
  });

  it.each([
    ['the bar', "What's in it?", 'What is it?', /^The hot edge, after it, Jonna Vik, line 2/],
    ['the opening of mission 6', 'It is longer now.', 'It is long.', /^Mission 6, opening, line 6/],
    ['its new means', 'The mech is new.', 'A mech.', /^Mission 6, radio, line 1/],
    ['a briefing', 'No. There is a copy.', 'No.', /^Run on the bank, briefing, line/],
    [
      'the harder Collateral',
      'How well is it guarded?',
      'Guarded?',
      /^Collateral, harder briefing/,
    ],
    [
      'its radio',
      'They always walk the same way round.',
      'They walk.',
      /^Collateral, harder radio/,
    ],
    ['damage', 'Was anyone hurt?', 'Anyone hurt?', /^Damage, Tobiah Penrose, line 2/],
  ])('notices a change to %s there', (_, from, to, message) => {
    expect(war.split(from)).toHaveLength(2);
    expect(compareWar(war.replace(from, to))).toEqual([expect.stringMatching(message)]);
  });

  it.each([
    ['a briefing', 'So the shade shoots back.', 'The shade shoots.', /^The hot edge, harder br/],
    ['a goal', '4. Deploy the second camp there', '4. Deploy it', /^The hot edge, goals, line 4/],
    ['a message', 'They had a kettle on.', 'They had tea.', /^The hot edge, radio, line 1\d/],
    ['a conversation', 'Counting what?', 'Counting?', /^The hot edge, after it, Anselm Dietz/],
  ])('notices a change to %s there', (_, from, to, message) => {
    expect(encirclement.split(from)).toHaveLength(2);
    expect(compareEncirclement(encirclement.replace(from, to))).toEqual([
      expect.stringMatching(message),
    ]);
  });

  it('refuses a chapter there that it does not know', () => {
    const changed = encirclement.replace('## Collateral\n', '## The other edge\n');
    expect(() => compareEncirclement(changed)).toThrow(/unknown heading/);
  });

  it('reads a document with Windows line ends', () => {
    expect(compare(document.replace(/\r?\n/g, '\r\n'))).toEqual([]);
  });

  it('keeps the messages that are sent right after another with it', () => {
    const rover = DIALOGUE.arrivalFee.radio.find(({ when }) => when === 'roverSeen');

    expect(rover?.lines.map(({ who }) => who)).toEqual(['dietz', 'roux']);
  });

  it('says which line has a changed word', () => {
    expect(compare(altered('Then be quick.', 'Then be fast.'))).toEqual([
      'Mission 1, briefing, line 9: the document has "Ilse Brandt: Then be fast.", ' +
        'the game has "Ilse Brandt: Then be quick."',
    ]);
  });

  it('says which line has a changed word in the English file', () => {
    const { arrivalFee } = story;
    const briefing = arrivalFee.briefing.with(8, 'Then be fast.');
    const changed = { ...story, arrivalFee: { ...arrivalFee, briefing } };

    expect(compare(document, changed)).toEqual([
      'Mission 1, briefing, line 9: the document has "Ilse Brandt: Then be quick.", ' +
        'the game has "Ilse Brandt: Then be fast."',
    ]);
  });

  it('says which radio message has another speaker', () => {
    const changed = altered("| Anselm Dietz      | It's up!", "| Ilse Brandt       | It's up!");

    expect(compare(changed)).toEqual([
      expect.stringMatching(/^Mission 2, radio, line 3: .*"slabProvoked \| Ilse Brandt/),
    ]);
  });

  it('notices two lines that have changed places', () => {
    const first = '- **Dr Amélie Roux:** I think we took something, and they noticed.\n';
    const second = '- **Dr Amélie Roux:** Officially, I think it is an excellent field.\n';
    const text = document.replace(/\r\n/g, '\n');

    expect(text).toContain(first + second);
    expect(compare(text.replace(first + second, second + first))).toEqual([
      expect.stringMatching(/^Mission 3, after it, Dr Amélie Roux, line 3: /),
      expect.stringMatching(/^Mission 3, after it, Dr Amélie Roux, line 4: /),
    ]);
  });

  it('notices a line that is only in the game', () => {
    expect(compare(altered('- **You:** What did it record?', ''))).toContainEqual(
      expect.stringMatching(
        /^Mission 1, after it, Dr Amélie Roux, line 7: the document has nothing/,
      ),
    );
  });

  it('notices a line that is only in the document', () => {
    const changed = altered('2. Find the survey team', '2. Find the survey team\n3. Wave').replace(
      '3. Take the recorder',
      '4. Take the recorder',
    );

    expect(compare(changed)).toContainEqual(
      expect.stringMatching(/^Mission 1, goals, line 4: .*the game has nothing$/),
    );
  });

  it.each([
    ['a person', '| Airlock 4         |', '| Airlock 5         |', /^People, line 4: /],
    ['a mission name', '## Mission 3: Foundation', '## Mission 3: Cellar', /^Mission 3, name/],
    ['the time of a message', '| 12 seconds later ', '| Right after      ', /radio, line 2: /],
  ])('notices a change to %s', (_, from, to, message) => {
    expect(compare(altered(from, to))).toContainEqual(expect.stringMatching(message));
  });

  it('notices a conversation that is missing', () => {
    const from = document.indexOf('### Dr Amélie Roux, after mission 3');

    expect(compare(document.slice(0, from))).toContainEqual(
      expect.stringContaining('Mission 3, after it, Dr Amélie Roux'),
    );
  });

  it.each([
    ['an unknown heading', '### Goals of mission 1', '### Aims of mission 1'],
    ['a line that is none of its forms', '- **You:** And the bad news?', '**You:** And then?'],
    ['an unknown speaker', '- **You:** And the bad news?', '- **Nobody:** And the bad news?'],
    ['an unknown time for a message', '| A unit sees the slab ', '| A unit hears the slab'],
    ['a goal out of its number', '2. Find the survey team', '5. Find the survey team'],
  ])('refuses %s', (_, from, to) => {
    expect(() => readDocument(altered(from, to))).toThrow(/line \d+/);
  });
});

describe('lengths', () => {
  const tooLong = (keys: readonly string[], most: number) =>
    keys.filter((key) => (TEXTS.get(key)?.length ?? Infinity) > most);

  it('has at most 90 characters in a radio message (AC-STO-002.1)', () => {
    expect(VALUES.story.maxRadioLength).toBe(90);
    expect(tooLong(RADIO_KEYS, VALUES.story.maxRadioLength)).toEqual([]);
  });

  it('has at most 40 characters in a goal (AC-STO-003.1)', () => {
    expect(VALUES.story.maxGoalLength).toBe(40);
    expect(tooLong(GOAL_KEYS, VALUES.story.maxGoalLength)).toEqual([]);
  });
});
