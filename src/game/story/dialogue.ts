/**
 * Who speaks in the missions, when, and in what order. What they say is in the language's files, such
 * as `src/i18n/en/story.json`, under the key that each line has here (D-38.5). The master copy of both
 * is in docs/product/dialogue/ (D-32.4): change it there first. A test keeps them the same.
 */
import { groupAlone } from './asset-recovery';
import { campCentreStands } from './camps';
import { campInSight, patrolsGone, towerSilent, towerWeak } from './collateral';
import { chimeraGone, radarGone, shinseiFell } from './city-radio';
import { bothCampsStand } from './hot-edge';
import type { PersonId } from './people';
import { dispatchTowerWeak } from './run-on-the-bank';
import { campSendsUnits } from './shinsei-camp';
import { factoryGone, patrolsGone as supplyPatrolsGone } from './short-supply';
import { clinicLost, flareStopsTurrets, gardenWaits, guardsFallBack } from './through-the-gardens';
import {
  any,
  type Condition,
  happened,
  noFlareComing,
  noFlareUnderWay,
  noPackLeft,
  not,
  slabProvoked,
} from './triggers';

/** The missions with dialogue, which are those of the campaign that are in the game. */
export type StoryMission =
  | 'arrivalFee'
  | 'firstInstalment'
  | 'foundation'
  | 'hotEdge'
  | 'darkEdge'
  | 'collateral'
  | 'hostileTakeover'
  | 'runOnTheBank'
  | 'assetRecovery'
  | 'bigStrike'
  | 'shortSupply'
  | 'throughTheGardens';

/** The key of a text of a mission, such as `arrivalFee.radio.beaconReached.0`. */
export type StoryKey =
  | `${StoryMission}.name`
  | `${StoryMission}.briefing.${number}`
  | `${StoryMission}.harderBriefing.${number}`
  | `${StoryMission}.goals.${string}`
  | `${StoryMission}.radio.${string}.${number}`
  | `${StoryMission}.harderRadio.${string}.${number}`
  | `${StoryMission}.hub.${PersonId}.${number}`
  | `damage.${PersonId}.${number}`
  | `rebuilding.${PersonId}.${number}`
  | `byNumber.mission${number}.opening.${number}`
  | `byNumber.mission${number}.${StoryMission}.${PersonId}.${number}`
  | `byNumber.mission${number}.hub.${PersonId}.${number}`
  | `byNumber.mission${number}.radio.${string}.${number}`;

export interface Line {
  who: PersonId;
  /** The key of what they say. */
  key: StoryKey;
}

export interface GoalText {
  /** The goal's id in the mission script, which says what has happened once it is done. */
  id: string;
  key: StoryKey;
}

/** When a message is sent on the radio, and when it isn't. */
interface RadioTime {
  /**
   * The name of the goal or trigger of the mission script at which this is sent. A way to lose
   * the mission has a trigger too, so that the right message is found.
   */
  when: string;
  /** Drops the messages whose turn comes when this is true (AC-STO-002.5). Leave out for never. */
  tooLate?: Condition;
  /** Said when the mission is lost: shown with the result, and never sent on the radio. */
  onLoss?: true;
}

export interface RadioEntry extends RadioTime {
  /** Messages that belong together, sent one after another (AC-STO-002.3). */
  lines: readonly Line[];
  /** Said in place of as many of the first of them when the mission comes back harder. Leave out for the same. */
  harderFirst?: readonly Line[];
}

export interface MissionDialogue {
  /** The key of the mission's name. */
  name: StoryKey;
  /** Without what it opens with, which goes by the number of the mission: see `briefingOf`. */
  briefing: readonly Line[];
  /** The briefing when the mission comes back harder (AC-HUB-009.2), if it can. */
  harderBriefing?: readonly Line[];
  /** In the order in which they come. */
  goals: readonly GoalText[];
  radio: readonly RadioEntry[];
  /** What each person says in the hub after the mission. */
  hub: Readonly<Partial<Record<PersonId, readonly Line[]>>>;
}

/** The dialogue of a mission as it is written below: only who speaks each line, in order. */
interface Speakers {
  briefing: readonly PersonId[];
  harderBriefing?: readonly PersonId[];
  /** The ids of the goals. */
  goals: readonly string[];
  /** An entry with `lines` is already complete, because other missions have it too. */
  radio: readonly (
    | RadioEntry
    | (RadioTime & {
        who: readonly PersonId[];
        /** Who says something else in place of the first lines when the mission comes back harder. */
        harderFirst?: readonly PersonId[];
      })
  )[];
  hub: Readonly<Partial<Record<PersonId, readonly PersonId[]>>>;
}

/** Gives each line the key of its text, made from the mission, the part and its place in that. */
function dialogueOf(mission: StoryMission, speakers: Speakers): MissionDialogue {
  const { briefing, harderBriefing, goals, radio, hub } = speakers;
  const linesOf = (who: readonly PersonId[], keyOf: (index: number) => StoryKey): Line[] =>
    who.map((person, index) => ({ who: person, key: keyOf(index) }));
  const conversations = Object.entries(hub) as [PersonId, readonly PersonId[]][];
  return {
    name: `${mission}.name`,
    briefing: linesOf(briefing, (index) => `${mission}.briefing.${index}`),
    ...(harderBriefing && {
      harderBriefing: linesOf(harderBriefing, (index) => `${mission}.harderBriefing.${index}`),
    }),
    goals: goals.map((id) => ({ id, key: `${mission}.goals.${id}` })),
    radio: radio.map((entry) => {
      if ('lines' in entry) return entry;
      const { who, harderFirst, ...time } = entry;
      return {
        ...time,
        lines: linesOf(who, (index) => `${mission}.radio.${time.when}.${index}`),
        ...(harderFirst && {
          harderFirst: linesOf(
            harderFirst,
            (index) => `${mission}.harderRadio.${time.when}.${index}`,
          ),
        }),
      };
    }),
    hub: Object.fromEntries(
      conversations.map(([person, who]) => [
        person,
        linesOf(who, (index) => `${mission}.hub.${person}.${index}`),
      ]),
    ),
  };
}

/** Before the promotion, which the briefing of mission 4 tells of. */
const BEFORE_PROMOTION: readonly string[] = [
  'arrivalFee',
  'firstInstalment',
  'foundation',
] satisfies StoryMission[];

/** Between that promotion and the next, which whichever is mission 6 opens with. */
const BEFORE_FIELD_MANAGER: readonly string[] = [
  'hotEdge',
  'darkEdge',
  'collateral',
] satisfies StoryMission[];

/**
 * The key of what somebody is when they say a line. The player is promoted on the way (D-32.15, D-32.16).
 * What is said after Collateral is the same after mission 5 and 6, so for that it has to be told whether
 * mission 6 is won.
 */
export function roleKeyOf(
  { who, key }: Line,
  { sixthWon = false }: { sixthWon?: boolean } = {},
): `people.${PersonId}.role` | 'people.you.promotedRole' | 'people.you.fieldRole' {
  const [mission = '', part] = key.split('.');
  if (who !== 'you' || BEFORE_PROMOTION.includes(mission)) return `people.${who}.role`;
  // Collateral only comes back as mission 6.
  const comesBack = mission === 'collateral' && part === 'harderBriefing';
  const isManager = BEFORE_FIELD_MANAGER.includes(mission) && !comesBack;
  return isManager && !sixthWon ? 'people.you.promotedRole' : 'people.you.fieldRole';
}

/** What a briefing opens with, by the number of the mission. */
export type Openings = Readonly<Partial<Record<number, readonly Line[]>>>;

/**
 * What is new by the number of the mission and not by the mission, so that nobody hears it twice
 * (AC-WAR-005.4).
 */
export const OPENINGS: Openings = {
  6: openingOf(6, ['brandt', 'you', 'brandt', 'brandt', 'you', 'brandt']),
  7: openingOf(7, ['brandt', 'you', 'brandt', 'brandt']),
  8: openingOf(8, ['brandt', 'you', 'brandt', 'brandt']),
  9: openingOf(9, ['brandt', 'you', 'brandt', 'brandt', 'brandt']),
};

function openingOf(missionNumber: number, who: readonly PersonId[]): Line[] {
  return who.map((person, index) => ({
    who: person,
    key: `byNumber.mission${missionNumber}.opening.${index}`,
  }));
}

/**
 * What the radio says about what is new by the number, in every mission of the war with Shinsei. Which of
 * them happens is up to `newMeans`.
 */
export const NEW_MEANS: readonly RadioEntry[] = [
  {
    when: 'newMeansOffered',
    lines: (['penrose', 'dietz', 'penrose', 'brandt'] as const).map((who, index) => ({
      who,
      key: `byNumber.mission6.radio.newMeansOffered.${index}`,
    })),
  },
  {
    when: 'shieldCarrierOffered',
    lines: (['penrose', 'brandt'] as const).map((who, index) => ({
      who,
      key: `byNumber.mission7.radio.shieldCarrierOffered.${index}`,
    })),
  },
];

/** Once the city has given up, only what is found there still matters. */
const afterFall = (...conditions: Condition[]) => any(shinseiFell, ...conditions);

const inCity = (
  when: string,
  who: readonly PersonId[],
  tooLate: Condition = shinseiFell,
): RadioEntry => ({
  when,
  tooLate,
  lines: who.map((person, index) => ({
    who: person,
    key: `byNumber.mission9.radio.${when}.${index}`,
  })),
});
/** The same without a time at which it no longer matters. */
const inRuins = (when: string, who: readonly PersonId[]): RadioEntry => {
  const { lines } = inCity(when, who);
  return { when, lines };
};
/** What the radio says in both attacks on Shinsei's city (AC-WAR-011.9). Which of it happens is up to `cityTriggers`. */
export const CITY_RADIO: readonly RadioEntry[] = [
  inCity('citySeen', ['dietz']),
  inCity('radarSeen', ['dietz', 'penrose'], afterFall(radarGone)),
  inCity('radarLost', ['dietz']),
  inCity('chimeraSeen', ['dietz'], afterFall(chimeraGone)),
  inCity('officeWeak', ['seo']),
  inRuins('headOfficeDestroyed', ['dietz', 'seo', 'brandt']),
  inRuins('ruinsSearched', ['dietz', 'dietz', 'roux', 'roux', 'brandt', 'brandt']),
];

const afterCity = (person: PersonId, who: readonly PersonId[]): readonly Line[] =>
  who.map((one, index) => ({ who: one, key: `byNumber.mission9.hub.${person}.${index}` }));
/** What people say in the hub after either of them: about the report, and in place of a briefing until there is a mission 10. */
export const AFTER_CITY = {
  roux: afterCity('roux', ['roux', 'you', 'roux', 'roux', 'you', 'roux', 'roux']),
  brandt: afterCity('brandt', [
    'brandt',
    'you',
    'brandt',
    'you',
    'brandt',
    'you',
    'brandt',
    'brandt',
  ]),
} as const satisfies MissionDialogue['hub'];

/** Adds what people say after either attack on the city to what they say after this one. */
const withAfterCity = (dialogue: MissionDialogue): MissionDialogue => ({
  ...dialogue,
  hub: { ...dialogue.hub, ...AFTER_CITY },
});

/**
 * What is said before a mission, or before its harder version: first what is new by its number in the
 * campaign, and then what the mission is about.
 */
export function briefingOf(
  mission: StoryMission,
  harder: boolean,
  missionNumber: number | null,
  openings: Openings = OPENINGS,
): readonly Line[] {
  const { briefing, harderBriefing } = DIALOGUE[mission];
  const own = (harder && harderBriefing) || briefing;
  const opening = missionNumber === null ? undefined : openings[missionNumber];
  return opening ? [...opening, ...own] : own;
}

/** What people say on the radio in a mission, or in its harder version. */
export function radioIn(mission: StoryMission, harder: boolean): readonly RadioEntry[] {
  const { radio } = DIALOGUE[mission];
  if (!harder) return radio;
  return radio.map((entry) => {
    const { harderFirst, lines } = entry;
    return harderFirst
      ? { ...entry, lines: [...harderFirst, ...lines.slice(harderFirst.length)] }
      : entry;
  });
}

/** The dialogue of the missions, in the order in which they are played. */
export const DIALOGUE: Readonly<Record<StoryMission, MissionDialogue>> = {
  arrivalFee: dialogueOf('arrivalFee', {
    briefing: ['brandt', 'brandt', 'you', 'brandt', 'brandt', 'brandt', 'brandt', 'you', 'brandt'],
    goals: ['beaconReached', 'teamFound', 'recorderDelivered'],
    radio: [
      { when: 'missionStarted', who: ['brandt'] },
      { when: 'scoutAdvised', who: ['dietz'] },
      { when: 'firstFlareAnnounced', who: ['brandt'], tooLate: noFlareComing },
      { when: 'firstFlareStartedAllInShade', who: ['dietz'], tooLate: noFlareUnderWay },
      { when: 'firstFlareStartedUnitInOpen', who: ['dietz'], tooLate: noFlareUnderWay },
      { when: 'firstFlareEnded', who: ['brandt'] },
      { when: 'beaconReached', who: ['dietz', 'brandt'] },
      { when: 'roverSeen', who: ['dietz', 'roux'] },
      { when: 'secondFlareAnnounced', who: ['brandt'], tooLate: noFlareComing },
      { when: 'teamFound', who: ['dietz', 'dietz', 'brandt', 'dietz'] },
      { when: 'halfwayToPickup', who: ['roux'] },
      { when: 'recorderDelivered', who: ['brandt'] },
      { when: 'missionLost', who: ['brandt'], onLoss: true },
    ],
    hub: {
      dietz: ['dietz', 'you', 'dietz', 'dietz', 'you', 'dietz', 'dietz'],
      penrose: ['penrose', 'you', 'penrose', 'penrose', 'you', 'penrose', 'penrose'],
      roux: ['roux', 'roux', 'you', 'roux', 'roux', 'you', 'roux'],
    },
  }),
  firstInstalment: dialogueOf('firstInstalment', {
    briefing: ['brandt', 'brandt', 'you', 'brandt', 'brandt', 'you', 'brandt'],
    goals: ['depositFound', 'rigRepaired', 'readingDone', 'patrolDefeated', 'ridgeReached'],
    radio: [
      { when: 'missionStarted', who: ['brandt'] },
      { when: 'slabSeen', who: ['dietz'], tooLate: happened('slabProvoked') },
      { when: 'slabProvoked', who: ['dietz'], tooLate: not(slabProvoked) },
      { when: 'firstPackSeen', who: ['dietz'], tooLate: noPackLeft },
      { when: 'firstPackDead', who: ['roux'] },
      { when: 'depositFound', who: ['dietz'] },
      { when: 'rigRepaired', who: ['brandt'] },
      { when: 'secondPackSeen', who: ['dietz'], tooLate: noPackLeft },
      { when: 'readingHalfway', who: ['roux'], tooLate: happened('readingDone') },
      { when: 'readingDone', who: ['brandt', 'brandt'] },
      { when: 'patrolSeen', who: ['mandato', 'dietz'], tooLate: happened('patrolDefeated') },
      { when: 'patrolDefeated', who: ['brandt'], tooLate: happened('ridgeReached') },
      { when: 'ridgeReached', who: ['dietz', 'dietz', 'brandt'] },
      { when: 'rigDestroyed', who: ['brandt'], onLoss: true },
      { when: 'everyUnitLost', who: ['brandt'], onLoss: true },
    ],
    hub: {
      dietz: ['dietz', 'you', 'dietz', 'dietz', 'you', 'dietz'],
      penrose: ['penrose', 'you', 'penrose', 'penrose', 'you', 'penrose'],
      roux: ['roux', 'you', 'roux', 'roux', 'you', 'roux'],
    },
  }),
  foundation: dialogueOf('foundation', {
    briefing: ['brandt', 'brandt', 'you', 'brandt', 'brandt', 'brandt'],
    goals: [
      'campDeployed',
      'plantAndRefineryBuilt',
      'pumpAndBarracksBuilt',
      'turretsBuilt',
      'flareSurvived',
      'raidDefeated',
    ],
    radio: [
      { when: 'missionStarted', who: ['brandt'] },
      { when: 'campDeployed', who: ['penrose'] },
      { when: 'refineryFinished', who: ['roux'] },
      { when: 'firstPackSeen', who: ['dietz'] },
      { when: 'thirdPackSeen', who: ['dietz'] },
      { when: 'firstFlareAnnounced', who: ['brandt'], tooLate: noFlareComing },
      { when: 'turretsStopped', who: ['dietz'], tooLate: noFlareUnderWay },
      { when: 'flareEndedTurretsRunning', who: ['dietz'] },
      { when: 'firstWaveSetOut', who: ['brandt'] },
      { when: 'firstWaveSeen', who: ['mandato'] },
      { when: 'secondWaveSetOut', who: ['brandt'] },
      { when: 'onlyHarvesterLost', who: ['penrose'] },
      { when: 'raidDefeated', who: ['dietz', 'roux', 'brandt'] },
      { when: 'campLost', who: ['brandt'], onLoss: true },
    ],
    hub: {
      dietz: ['dietz', 'you', 'dietz', 'dietz', 'dietz'],
      penrose: ['penrose', 'you', 'penrose', 'penrose', 'you', 'penrose'],
      roux: ['roux', 'you', 'roux', 'roux'],
    },
  }),
  hotEdge: dialogueOf('hotEdge', {
    briefing: ['brandt', 'you', 'brandt', 'brandt', 'brandt', 'you', 'brandt', 'brandt'],
    harderBriefing: ['brandt', 'brandt', 'you', 'brandt', 'brandt', 'you', 'brandt'],
    goals: [
      'campDeployed',
      'barracksAndFactoryBuilt',
      'siteReached',
      'secondCampDeployed',
      'raidDefeated',
    ],
    radio: [
      { when: 'missionStarted', who: ['brandt'] },
      { when: 'campDeployed', who: ['penrose'] },
      { when: 'barracksAndFactoryBuilt', who: ['brandt', 'dietz'] },
      { when: 'firstFlareAnnounced', who: ['brandt'], tooLate: noFlareComing },
      { when: 'firstFlareStartedUnitInOpen', who: ['dietz'], tooLate: noFlareUnderWay },
      { when: 'firstFlareEnded', who: ['roux'], tooLate: happened('siteReached') },
      { when: 'outpostSeen', who: ['dietz'], tooLate: happened('outpostFought') },
      { when: 'outpostFought', who: ['mandato'] },
      { when: 'outpostGuardsDestroyed', who: ['dietz'] },
      { when: 'heldShelterSeen', who: ['dietz'], tooLate: happened('heldSheltersTaken') },
      { when: 'heldSheltersTaken', who: ['brandt'] },
      { when: 'secondCampLost', who: ['penrose'] },
      { when: 'siteReached', who: ['roux'] },
      { when: 'secondCampDeployed', who: ['brandt', 'dietz'] },
      { when: 'firstWaveSetOut', who: ['brandt'] },
      { when: 'firstWaveSeen', who: ['mandato'] },
      { when: 'campCentreLost', who: ['penrose'], tooLate: bothCampsStand },
      { when: 'raidDefeated', who: ['dietz', 'roux', 'brandt'] },
      { when: 'missionLost', who: ['brandt'], onLoss: true },
    ],
    hub: {
      dietz: ['dietz', 'you', 'dietz', 'you', 'dietz', 'dietz'],
      penrose: ['penrose', 'you', 'penrose', 'you', 'penrose', 'penrose'],
      roux: ['roux', 'you', 'roux', 'you', 'roux', 'roux'],
      vik: ['vik', 'you', 'vik', 'vik', 'you', 'vik'],
    },
  }),
  darkEdge: dialogueOf('darkEdge', {
    briefing: ['brandt', 'you', 'brandt', 'brandt', 'brandt', 'you', 'brandt', 'brandt'],
    harderBriefing: ['brandt', 'brandt', 'you', 'brandt', 'brandt', 'brandt'],
    goals: ['campDeployed', 'iceCleared', 'pumpsBuilt', 'outpostDestroyed'],
    radio: [
      { when: 'missionStarted', who: ['brandt', 'brandt', 'dietz'] },
      { when: 'campTooFar', who: ['penrose'], tooLate: happened('campDeployed') },
      { when: 'campDeployed', who: ['penrose'] },
      { when: 'slabSeen', who: ['dietz'], tooLate: happened('slabProvoked') },
      { when: 'slabProvoked', who: ['dietz'], tooLate: not(slabProvoked) },
      { when: 'enemyPumpSeen', who: ['dietz'], tooLate: happened('pumpHijacked') },
      { when: 'pumpHijacked', who: ['penrose'] },
      { when: 'iceCleared', who: ['brandt'], tooLate: happened('pumpsBuilt') },
      { when: 'firstPumpFinished', who: ['roux'] },
      { when: 'pumpPackSeen', who: ['dietz'], tooLate: noPackLeft },
      { when: 'pumpLost', who: ['penrose'], tooLate: happened('pumpsBuilt') },
      { when: 'pumpsBuilt', who: ['brandt'], tooLate: happened('outpostDestroyed') },
      { when: 'firstFlareAnnounced', who: ['brandt'], tooLate: noFlareComing },
      { when: 'firstRaidSetOut', who: ['brandt'] },
      { when: 'outpostSeen', who: ['dietz'], tooLate: happened('outpostAttacked') },
      { when: 'outpostAttacked', who: ['mandato'] },
      { when: 'outpostCentreDestroyed', who: ['dietz'], tooLate: happened('outpostDestroyed') },
      { when: 'outpostDestroyed', who: ['brandt', 'roux', 'brandt'] },
      { when: 'missionLost', who: ['brandt'], onLoss: true },
    ],
    hub: {
      dietz: ['dietz', 'you', 'dietz', 'you', 'dietz', 'dietz'],
      penrose: ['penrose', 'you', 'penrose', 'you', 'penrose', 'penrose'],
      roux: ['roux', 'you', 'roux', 'roux', 'you', 'roux'],
      vik: ['vik', 'you', 'vik', 'vik', 'you', 'vik'],
    },
  }),
  collateral: dialogueOf('collateral', {
    briefing: ['brandt', 'you', 'brandt', 'brandt', 'you', 'brandt', 'brandt', 'you', 'brandt'],
    harderBriefing: ['brandt', 'brandt', 'you', 'brandt', 'you', 'brandt'],
    goals: ['campDeployed', 'factoryBuilt', 'towerHijacked', 'towerHeld'],
    radio: [
      { when: 'missionStarted', who: ['brandt', 'broadcast'] },
      { when: 'campDeployed', who: ['dietz'], tooLate: not(campInSight) },
      { when: 'firstRaidSetOut', who: ['brandt'], tooLate: happened('towerHijacked') },
      { when: 'factoryBuilt', who: ['penrose'], tooLate: happened('towerHijacked') },
      ...NEW_MEANS,
      { when: 'patrolSeen', who: ['dietz'], tooLate: patrolsGone },
      { when: 'mechSeen', who: ['dietz'], tooLate: happened('mechDestroyed') },
      { when: 'mechDestroyed', who: ['mandato'], tooLate: happened('towerHeld') },
      { when: 'towerSeen', who: ['dietz', 'broadcast'], tooLate: happened('towerHijacked') },
      { when: 'guardLostAtTower', who: ['dietz'], tooLate: towerSilent },
      { when: 'lastBotLost', who: ['penrose'], tooLate: happened('towerHijacked') },
      { when: 'hijackStarted', who: ['dietz'], tooLate: happened('towerHijacked') },
      { when: 'towerHijacked', who: ['broadcast', 'brandt'], tooLate: happened('towerHeld') },
      { when: 'firstWaveSeen', who: ['dietz'], tooLate: happened('towerHeld') },
      { when: 'secondWaveSeen', who: ['mandato'], tooLate: happened('towerHeld') },
      { when: 'holdHalfway', who: ['roux'], tooLate: happened('towerHeld') },
      { when: 'towerWeak', who: ['dietz'], tooLate: any(not(towerWeak), happened('towerHeld')) },
      { when: 'thirdWaveSeen', who: ['brandt'], tooLate: happened('towerHeld') },
      { when: 'towerHeld', who: ['brandt', 'dietz', 'brandt'] },
      { when: 'towerDestroyed', who: ['brandt'], onLoss: true },
      { when: 'campLost', who: ['brandt'], onLoss: true },
    ],
    hub: {
      dietz: ['dietz', 'you', 'dietz', 'you', 'dietz', 'dietz'],
      penrose: ['penrose', 'you', 'penrose', 'penrose', 'you', 'penrose'],
      roux: ['roux', 'you', 'roux', 'roux', 'you', 'roux'],
      vik: ['vik', 'you', 'vik', 'vik', 'you', 'vik'],
    },
  }),
  hostileTakeover: dialogueOf('hostileTakeover', {
    briefing: ['brandt', 'brandt', 'you', 'brandt', 'brandt'],
    harderBriefing: ['brandt', 'brandt', 'you', 'brandt', 'you', 'brandt', 'you', 'brandt'],
    goals: ['campDeployed', 'factoryBuilt', 'pumpsTaken', 'counterAttackBeaten'],
    radio: [
      { when: 'missionStarted', who: ['brandt', 'seo'] },
      { when: 'campDeployed', who: ['dietz'] },
      { when: 'firstPackSeen', who: ['dietz'], tooLate: noPackLeft },
      { when: 'factoryBuilt', who: ['penrose'] },
      ...NEW_MEANS,
      { when: 'firstRaidSetOut', who: ['brandt'] },
      {
        when: 'beastSeen',
        who: ['dietz', 'roux'],
        harderFirst: ['dietz'],
        tooLate: happened('counterAttackBeaten'),
      },
      {
        when: 'healingSeen',
        who: ['dietz'],
        harderFirst: ['dietz'],
        tooLate: happened('counterAttackBeaten'),
      },
      { when: 'clinicSeen', who: ['roux'], tooLate: happened('clinicLost') },
      {
        when: 'mutantSeen',
        who: ['roux'],
        harderFirst: ['roux'],
        tooLate: happened('clinicLost'),
      },
      // Only the harder version has more than one.
      { when: 'firstClinicLost', who: ['seo'], tooLate: happened('clinicLost') },
      {
        when: 'campClinicLost',
        who: ['roux'],
        tooLate: any(not(campSendsUnits), happened('counterAttackBeaten')),
      },
      { when: 'clinicLost', who: ['seo'] },
      { when: 'firstPumpHijacked', who: ['penrose', 'seo'], tooLate: happened('pumpsTaken') },
      { when: 'pumpLost', who: ['penrose'], tooLate: happened('pumpsTaken') },
      { when: 'lastBotLost', who: ['penrose'], tooLate: happened('pumpsTaken') },
      { when: 'shinseiCentreDestroyed', who: ['dietz'], tooLate: not(campSendsUnits) },
      { when: 'firstFlareAnnounced', who: ['brandt'], tooLate: noFlareComing },
      { when: 'pumpsTaken', who: ['brandt', 'dietz'], tooLate: happened('counterAttackBeaten') },
      { when: 'firstWaveSeen', who: ['seo'], tooLate: happened('counterAttackBeaten') },
      { when: 'secondWaveSetOut', who: ['brandt'], tooLate: happened('counterAttackBeaten') },
      {
        when: 'campCentreLost',
        who: ['penrose'],
        tooLate: any(campCentreStands, happened('counterAttackBeaten')),
      },
      { when: 'counterAttackBeaten', who: ['dietz', 'roux', 'brandt'] },
      { when: 'missionLost', who: ['brandt'], onLoss: true },
    ],
    hub: {
      dietz: ['dietz', 'you', 'dietz', 'you', 'dietz', 'dietz'],
      penrose: ['penrose', 'you', 'penrose', 'penrose', 'you', 'penrose'],
      roux: ['roux', 'you', 'roux', 'you', 'roux', 'roux'],
      vik: ['vik', 'you', 'vik', 'you', 'vik', 'vik'],
    },
  }),
  runOnTheBank: dialogueOf('runOnTheBank', {
    briefing: ['brandt', 'brandt', 'you', 'brandt', 'you', 'brandt'],
    harderBriefing: ['brandt', 'you', 'brandt', 'brandt', 'you', 'brandt'],
    goals: ['cityPrepared', 'cityHeld'],
    radio: [
      // Or it would hold up the news of the first wave when the player ends the countdown early.
      {
        when: 'missionStarted',
        who: ['brandt', 'dietz', 'penrose'],
        harderFirst: ['brandt'],
        tooLate: happened('cityPrepared'),
      },
      ...NEW_MEANS,
      { when: 'cityPrepared', who: ['brandt', 'seo'] },
      { when: 'beastSeen', who: ['dietz'], harderFirst: ['dietz'], tooLate: happened('cityHeld') },
      { when: 'secondWaveSetOut', who: ['brandt'], tooLate: happened('cityHeld') },
      {
        when: 'healingSeen',
        who: ['dietz'],
        harderFirst: ['dietz'],
        tooLate: happened('cityHeld'),
      },
      {
        when: 'thirdWaveSetOut',
        who: ['brandt'],
        harderFirst: ['brandt'],
        tooLate: happened('cityHeld'),
      },
      {
        when: 'fourthWaveSetOut',
        who: ['brandt'],
        harderFirst: ['brandt'],
        tooLate: happened('cityHeld'),
      },
      { when: 'firstFlareAnnounced', who: ['brandt'], tooLate: noFlareComing },
      {
        when: 'fifthWaveSetOut',
        who: ['brandt'],
        harderFirst: ['brandt'],
        tooLate: happened('cityHeld'),
      },
      // Only the harder version has a sixth wave and a second chimera.
      { when: 'sixthWaveSetOut', who: ['brandt'], tooLate: happened('cityHeld') },
      { when: 'chimeraSeen', who: ['dietz', 'roux'], tooLate: happened('cityHeld') },
      { when: 'secondChimeraSeen', who: ['dietz'], tooLate: happened('cityHeld') },
      { when: 'hubBuildingLost', who: ['penrose'] },
      {
        when: 'campCentreLost',
        who: ['penrose'],
        tooLate: any(campCentreStands, happened('cityHeld')),
      },
      {
        when: 'towerWeak',
        who: ['brandt'],
        tooLate: any(not(dispatchTowerWeak), happened('cityHeld')),
      },
      { when: 'cityHeld', who: ['dietz', 'seo', 'brandt'] },
      { when: 'towerDestroyed', who: ['brandt'], onLoss: true },
    ],
    hub: {
      dietz: ['dietz', 'you', 'dietz', 'dietz', 'you', 'dietz'],
      penrose: ['penrose', 'you', 'penrose', 'penrose', 'you', 'penrose'],
      roux: ['roux', 'you', 'roux', 'you', 'roux', 'you', 'roux'],
      vik: ['vik', 'you', 'vik', 'you', 'vik', 'vik'],
    },
  }),
  assetRecovery: dialogueOf('assetRecovery', {
    briefing: ['brandt', 'you', 'brandt', 'brandt', 'brandt', 'you', 'brandt', 'you', 'brandt'],
    harderBriefing: ['brandt', 'brandt', 'you', 'brandt', 'you', 'brandt'],
    goals: ['campDeployed', 'settlementsFound', 'groupsBack', 'lastAttackBeaten'],
    radio: [
      { when: 'missionStarted', who: ['brandt', 'seo'] },
      { when: 'campDeployed', who: ['dietz'], tooLate: happened('settlementsFound') },
      ...NEW_MEANS,
      { when: 'firstPackSeen', who: ['dietz'], tooLate: noPackLeft },
      {
        when: 'firstSettlementSeen',
        who: ['dietz', 'marsh'],
        tooLate: happened('firstGroupJoined'),
      },
      { when: 'settlementsTraced', who: ['brandt'], tooLate: happened('settlementsFound') },
      { when: 'firstRaidSetOut', who: ['brandt'], tooLate: happened('groupsBack') },
      { when: 'firstFlareAnnounced', who: ['brandt'], tooLate: noFlareComing },
      { when: 'settlementsFound', who: ['brandt'], tooLate: happened('groupsBack') },
      {
        when: 'firstGroupJoined',
        who: ['marsh', 'brandt'],
        harderFirst: ['marsh', 'dietz'],
        tooLate: happened('groupsBack'),
      },
      // Only in the harder version do they turn round by themselves.
      { when: 'groupAlone', who: ['dietz'], tooLate: not(groupAlone) },
      { when: 'pursuersSetOut', who: ['dietz'], tooLate: happened('groupsBack') },
      {
        when: 'groupTakenBack',
        who: ['dietz'],
        harderFirst: ['dietz'],
        tooLate: happened('groupsBack'),
      },
      { when: 'firstGroupSafe', who: ['penrose', 'marsh'], tooLate: happened('groupsBack') },
      { when: 'secondGroupSafe', who: ['dietz'], tooLate: happened('groupsBack') },
      { when: 'barracksLost', who: ['dietz'], tooLate: happened('groupsBack') },
      {
        when: 'centreLostBringingBack',
        who: ['penrose'],
        tooLate: any(campCentreStands, happened('groupsBack')),
      },
      { when: 'groupsBack', who: ['brandt', 'dietz'], tooLate: happened('lastAttackSeen') },
      { when: 'lastAttackSeen', who: ['seo'], tooLate: happened('lastAttackBeaten') },
      // Only the harder version has one.
      { when: 'chimeraSeen', who: ['dietz'], tooLate: happened('lastAttackBeaten') },
      {
        when: 'centreLostDefending',
        who: ['penrose'],
        tooLate: any(campCentreStands, happened('lastAttackBeaten')),
      },
      { when: 'lastAttackBeaten', who: ['dietz', 'marsh', 'brandt'] },
      { when: 'missionLost', who: ['brandt'], onLoss: true },
    ],
    hub: {
      dietz: ['dietz', 'you', 'dietz', 'you', 'dietz', 'dietz'],
      penrose: ['penrose', 'you', 'penrose', 'you', 'penrose', 'penrose'],
      roux: ['roux', 'you', 'roux', 'you', 'roux', 'roux'],
      vik: ['vik', 'you', 'vik', 'vik', 'you', 'vik'],
    },
  }),
  bigStrike: dialogueOf('bigStrike', {
    briefing: ['brandt', 'brandt', 'brandt', 'you', 'brandt', 'brandt', 'you', 'brandt'],
    goals: ['campDeployed', 'rigBuilt', 'depositDrained', 'lastAttackBeaten'],
    radio: [
      { when: 'missionStarted', who: ['brandt'] },
      { when: 'depositSeen', who: ['dietz'], tooLate: happened('rigBuilt') },
      { when: 'campDeployed', who: ['penrose'], tooLate: happened('rigBuilt') },
      { when: 'firstFlareAnnounced', who: ['brandt'], tooLate: noFlareComing },
      { when: 'rigBuilt', who: ['penrose', 'roux'], tooLate: happened('depositDrained') },
      { when: 'firstAttackSetOut', who: ['brandt', 'seo'], tooLate: happened('depositDrained') },
      { when: 'firstRigPackSeen', who: ['dietz'], tooLate: noPackLeft },
      { when: 'secondAttackSetOut', who: ['brandt'], tooLate: happened('depositDrained') },
      { when: 'wildlifeFought', who: ['dietz'], tooLate: noPackLeft },
      { when: 'secondRigPackSeen', who: ['roux'], tooLate: noPackLeft },
      { when: 'thirdAttackSetOut', who: ['brandt'], tooLate: happened('depositDrained') },
      { when: 'fourthAttackSetOut', who: ['brandt'], tooLate: happened('depositDrained') },
      { when: 'lastRigPacksSeen', who: ['roux'], tooLate: noPackLeft },
      { when: 'rigLost', who: ['penrose'], tooLate: happened('depositDrained') },
      {
        when: 'campCentreLost',
        who: ['penrose'],
        tooLate: any(campCentreStands, happened('lastAttackBeaten')),
      },
      { when: 'depositDrained', who: ['brandt', 'dietz'], tooLate: happened('lastAttackBeaten') },
      { when: 'chimeraSeen', who: ['dietz'], tooLate: happened('lastAttackBeaten') },
      { when: 'lastAttackBeaten', who: ['dietz', 'roux', 'brandt'] },
      { when: 'missionLost', who: ['brandt'], onLoss: true },
    ],
    hub: {
      dietz: ['dietz', 'you', 'dietz', 'you', 'dietz', 'dietz'],
      penrose: ['penrose', 'you', 'penrose', 'you', 'penrose', 'penrose'],
      roux: ['roux', 'you', 'roux', 'you', 'roux', 'roux'],
      vik: ['vik', 'you', 'vik', 'you', 'vik', 'vik'],
    },
  }),
  shortSupply: dialogueOf('shortSupply', {
    briefing: ['brandt', 'brandt', 'you', 'brandt', 'brandt', 'you', 'brandt'],
    goals: ['campDeployed', 'refineriesLost', 'suppliesCut'],
    radio: [
      { when: 'missionStarted', who: ['brandt', 'seo'] },
      { when: 'campDeployed', who: ['dietz'], tooLate: happened('refineriesLost') },
      { when: 'firstPackSeen', who: ['dietz'], tooLate: noPackLeft },
      { when: 'firstRaidSetOut', who: ['brandt'], tooLate: happened('refineriesLost') },
      { when: 'firstFlareAnnounced', who: ['brandt'], tooLate: noFlareComing },
      { when: 'patrolSeen', who: ['dietz'], tooLate: supplyPatrolsGone },
      {
        when: 'harvesterLost',
        who: ['penrose'],
        tooLate: any(factoryGone, happened('refineriesLost')),
      },
      { when: 'refineryDestroyed', who: ['brandt'], tooLate: happened('refineriesLost') },
      { when: 'refineryHijacked', who: ['penrose'], tooLate: happened('suppliesCut') },
      { when: 'smallerRaidSetOut', who: ['brandt'], tooLate: happened('refineriesLost') },
      { when: 'factoryLost', who: ['penrose'], tooLate: happened('refineriesLost') },
      { when: 'harvestersFled', who: ['brandt', 'dietz'], tooLate: happened('suppliesCut') },
      { when: 'onlyFactoryLeft', who: ['brandt'], tooLate: happened('suppliesCut') },
      { when: 'campSeen', who: ['dietz'], tooLate: factoryGone },
      {
        when: 'campCentreLost',
        who: ['penrose'],
        tooLate: any(campCentreStands, happened('suppliesCut')),
      },
      { when: 'suppliesCut', who: ['dietz', 'seo', 'brandt'] },
      { when: 'missionLost', who: ['brandt'], onLoss: true },
    ],
    hub: {
      dietz: ['dietz', 'you', 'dietz', 'dietz', 'you', 'dietz'],
      penrose: ['penrose', 'you', 'penrose', 'you', 'penrose', 'penrose'],
      roux: ['roux', 'you', 'roux', 'you', 'roux', 'roux'],
      vik: ['vik', 'you', 'vik', 'you', 'vik', 'vik'],
    },
  }),
  throughTheGardens: withAfterCity(
    dialogueOf('throughTheGardens', {
      briefing: ['brandt', 'you', 'brandt', 'brandt', 'you', 'brandt', 'brandt', 'you', 'brandt'],
      goals: ['campDeployed', 'gardensTaken', 'headOfficeDestroyed', 'ruinsSearched'],
      radio: [
        { when: 'missionStarted', who: ['brandt', 'seo'], tooLate: shinseiFell },
        { when: 'campDeployed', who: ['penrose'], tooLate: afterFall(happened('gardensTaken')) },
        { when: 'firstPackSeen', who: ['dietz'], tooLate: afterFall(noPackLeft) },
        { when: 'slabSeen', who: ['dietz'], tooLate: afterFall(slabProvoked) },
        { when: 'gardenSeen', who: ['dietz'], tooLate: afterFall(clinicLost) },
        { when: 'firstRaidSetOut', who: ['brandt'], tooLate: afterFall(happened('barracksLost')) },
        { when: 'firstFlareAnnounced', who: ['brandt'], tooLate: noFlareComing },
        {
          when: 'guardsFellBack',
          who: ['dietz', 'roux'],
          tooLate: afterFall(not(guardsFallBack)),
        },
        { when: 'clinicLostFirst', who: ['brandt'], tooLate: afterFall(not(gardenWaits)) },
        {
          when: 'oneGardenTaken',
          who: ['brandt', 'seo'],
          tooLate: afterFall(happened('twoGardensTaken')),
        },
        { when: 'twoGardensTaken', who: ['roux'], tooLate: afterFall(happened('gardensTaken')) },
        { when: 'barracksLost', who: ['dietz'], tooLate: shinseiFell },
        { when: 'gardensTaken', who: ['brandt', 'seo'], tooLate: shinseiFell },
        { when: 'plantLost', who: ['penrose'], tooLate: afterFall(flareStopsTurrets) },
        {
          when: 'campCentreLost',
          who: ['penrose'],
          tooLate: afterFall(not(campCentreStands)),
        },
        ...CITY_RADIO,
        { when: 'missionLost', who: ['brandt'], onLoss: true },
      ],
      hub: {
        dietz: ['dietz', 'you', 'dietz', 'you', 'dietz', 'dietz'],
        penrose: ['penrose', 'you', 'penrose', 'you', 'penrose', 'penrose'],
        vik: ['vik', 'you', 'vik', 'you', 'vik', 'vik'],
      },
    }),
  ),
};

/** What Penrose says before anything else while a building of the city is damaged (AC-HUB-012.4). */
export const DAMAGE_TALK: readonly Line[] = (
  ['penrose', 'you', 'penrose', 'penrose', 'you', 'penrose'] as const
).map((who, index) => ({ who, key: `damage.penrose.${index}` }));

/** What he says in its place once one of them is rebuilt, also if another is damaged (AC-HUB-013.6). */
export const REBUILDING_TALK: readonly Line[] = (
  ['penrose', 'you', 'penrose', 'you', 'penrose', 'penrose'] as const
).map((who, index) => ({ who, key: `rebuilding.penrose.${index}` }));

/** What Vik says in place of the usual after Run on the bank as mission 8, when nobody is waiting to leave any more. */
export const EIGHTH_BANK_TALK: readonly Line[] = (
  ['vik', 'you', 'vik', 'vik', 'you', 'vik'] as const
).map((who, index) => ({ who, key: `byNumber.mission8.runOnTheBank.vik.${index}` }));
