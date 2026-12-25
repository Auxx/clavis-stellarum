/**
 * Who speaks in the tutorial, when, and in what order. What they say is in the language's files, such
 * as `src/i18n/en/story.json`, under the key that each line has here (D-38.5). The master copy of both
 * is docs/product/dialogue/hartmann-valois-tutorial.md (D-32.4): change it there first. A test keeps
 * them the same.
 */
import type { PersonId } from './people';
import {
  type Condition,
  happened,
  noFlareComing,
  noFlareUnderWay,
  noPackLeft,
  not,
  slabProvoked,
} from './triggers';

/** The missions of the tutorial. */
export type TutorialMission = 'arrivalFee' | 'firstInstalment' | 'foundation';

/** The key of a text of a mission, such as `arrivalFee.radio.beaconReached.0`. */
export type StoryKey =
  | `${TutorialMission}.name`
  | `${TutorialMission}.briefing.${number}`
  | `${TutorialMission}.goals.${string}`
  | `${TutorialMission}.radio.${string}.${number}`
  | `${TutorialMission}.hub.${PersonId}.${number}`;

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
}

export interface MissionDialogue {
  /** The key of the mission's name. */
  name: StoryKey;
  briefing: readonly Line[];
  /** In the order in which they come. */
  goals: readonly GoalText[];
  radio: readonly RadioEntry[];
  /** What each person says in the hub after the mission. */
  hub: Readonly<Partial<Record<PersonId, readonly Line[]>>>;
}

/** The dialogue of a mission as it is written below: only who speaks each line, in order. */
interface Speakers {
  briefing: readonly PersonId[];
  /** The ids of the goals. */
  goals: readonly string[];
  radio: readonly (RadioTime & { who: readonly PersonId[] })[];
  hub: Readonly<Partial<Record<PersonId, readonly PersonId[]>>>;
}

/** Gives each line the key of its text, made from the mission, the part and its place in that. */
function dialogueOf(mission: TutorialMission, speakers: Speakers): MissionDialogue {
  const { briefing, goals, radio, hub } = speakers;
  const linesOf = (who: readonly PersonId[], keyOf: (index: number) => StoryKey): Line[] =>
    who.map((person, index) => ({ who: person, key: keyOf(index) }));
  const conversations = Object.entries(hub) as [PersonId, readonly PersonId[]][];
  return {
    name: `${mission}.name`,
    briefing: linesOf(briefing, (index) => `${mission}.briefing.${index}`),
    goals: goals.map((id) => ({ id, key: `${mission}.goals.${id}` })),
    radio: radio.map(({ who, ...time }) => ({
      ...time,
      lines: linesOf(who, (index) => `${mission}.radio.${time.when}.${index}`),
    })),
    hub: Object.fromEntries(
      conversations.map(([person, who]) => [
        person,
        linesOf(who, (index) => `${mission}.hub.${person}.${index}`),
      ]),
    ),
  };
}

/** The dialogue of the missions, in the order in which they are played. */
export const DIALOGUE: Readonly<Record<TutorialMission, MissionDialogue>> = {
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
      brandt: ['brandt', 'brandt'],
    },
  }),
};
