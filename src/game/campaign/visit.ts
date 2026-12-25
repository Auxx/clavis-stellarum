/**
 * What the player can do in a visit to the hub, and what stays of it (REQ-HUB-005 to 008). A visit
 * is the time between winning one mission and winning the next. Everything here takes the campaign
 * as it is and gives it back changed, or as it was if the change isn't allowed.
 */
import type { Bonus } from '../bonuses';
import { type CampaignMission, missionsAfter, turnedDownBy } from './missions';

/** The buildings that the player can add to the city (AC-HUB-007.1). */
export const HUB_BUILDINGS = ['clinic', 'workshop', 'market'] as const;
export type HubBuilding = (typeof HUB_BUILDINGS)[number];

export type MiniGame = Extract<Bonus, 'supplyHack' | 'implantTuning' | 'gridRerouting'>;
export type Research = Exclude<Bonus, MiniGame>;

/** All research, with the building that each needs (D-5.11, D-5.12). */
export const RESEARCH: Readonly<Record<Research, HubBuilding | null>> = {
  flareProtection: null,
  strongerWalls: null,
  tougherInfantry: 'clinic',
  sharperInfantry: 'clinic',
  strongerTurrets: 'workshop',
  productivePlants: 'workshop',
  largerLoads: 'market',
  fasterPumps: 'market',
};

/** The mini games, with the building that each needs (D-6.3). Their boosts have the same names. */
export const MINI_GAMES: Readonly<Record<MiniGame, HubBuilding | null>> = {
  supplyHack: null,
  implantTuning: 'clinic',
  gridRerouting: 'workshop',
};

/** The first visit in which each is open. Visit 1 is the one after mission 1 (AC-HUB-005.1). */
const OPEN_FROM = { research: 2, building: 3, miniGame: 3 } as const;

/** What was done in this visit. It can still be changed, except for the mini game. */
export interface Visit {
  readonly research: Research | null;
  /** Under construction. */
  readonly building: HubBuilding | null;
  /** The one attempt, which counts from its start (AC-HUB-008.4). */
  readonly miniGame: { readonly game: MiniGame; readonly won: boolean } | null;
}

/** What the rules need to know about a campaign. */
export interface CampaignProgress {
  /** One for each mission that was won, in order. */
  readonly statements: readonly { readonly mission: CampaignMission }[];
  /** The mission that now comes back harder. */
  readonly turnedDown: CampaignMission | null;
  /** From the visits before this one, in order. */
  readonly research: readonly Research[];
  /** The finished ones, in the order in which they were chosen. */
  readonly buildings: readonly HubBuilding[];
  readonly visit: Visit;
}

export const NEW_VISIT: Visit = { research: null, building: null, miniGame: null };

/** A campaign before mission 1 is won. */
export const NEW_CAMPAIGN: CampaignProgress = {
  statements: [],
  turnedDown: null,
  research: [],
  buildings: [],
  visit: NEW_VISIT,
};

/** What can be chosen in this visit. What was chosen already is still there, to change it. */
export interface Offers {
  readonly research: readonly Research[];
  readonly buildings: readonly HubBuilding[];
  /** None once one was started. */
  readonly miniGames: readonly MiniGame[];
}

const NO_OFFERS: Offers = { research: [], buildings: [], miniGames: [] };

/** The names in a table of what needs which building that need none, or one that is finished. */
function unlocked<Name extends string>(
  needs: Readonly<Record<Name, HubBuilding | null>>,
  buildings: readonly HubBuilding[],
): Name[] {
  return (Object.keys(needs) as Name[]).filter((name) => {
    const building = needs[name];
    return building === null || buildings.includes(building);
  });
}

/** What this visit offers. Nothing while there is no next mission (AC-HUB-005.6). */
export function offersOf(progress: CampaignProgress): Offers {
  const { statements, turnedDown, research, buildings, visit } = progress;
  const number = statements.length;
  if (missionsAfter(number, turnedDown).length === 0) return NO_OFFERS;
  return {
    research:
      number >= OPEN_FROM.research
        ? unlocked(RESEARCH, buildings).filter((name) => !research.includes(name))
        : [],
    buildings:
      number >= OPEN_FROM.building
        ? HUB_BUILDINGS.filter((building) => !buildings.includes(building))
        : [],
    miniGames:
      number >= OPEN_FROM.miniGame && !visit.miniGame ? unlocked(MINI_GAMES, buildings) : [],
  };
}

const withVisit = <P extends CampaignProgress>(progress: P, changes: Partial<Visit>): P => ({
  ...progress,
  visit: { ...progress.visit, ...changes },
});

/** Chooses the research of this visit, in place of what was chosen before. */
export function withResearch<P extends CampaignProgress>(progress: P, research: Research): P {
  return offersOf(progress).research.includes(research)
    ? withVisit(progress, { research })
    : progress;
}

/** Chooses the building of this visit, in place of what was chosen before. */
export function withBuilding<P extends CampaignProgress>(progress: P, building: HubBuilding): P {
  return offersOf(progress).buildings.includes(building)
    ? withVisit(progress, { building })
    : progress;
}

/** Uses the one attempt of this visit. */
export function withMiniGameStarted<P extends CampaignProgress>(progress: P, game: MiniGame): P {
  return offersOf(progress).miniGames.includes(game)
    ? withVisit(progress, { miniGame: { game, won: false } })
    : progress;
}

/** Gives the boost of the mini game that was started. Losing it changes nothing. */
export function withMiniGameWon<P extends CampaignProgress>(progress: P): P {
  const { miniGame } = progress.visit;
  return miniGame ? withVisit(progress, { miniGame: { ...miniGame, won: true } }) : progress;
}

/**
 * Ends the visit by winning a mission: its choices are for good, and its boost is gone. The
 * mission's statement is still to be added.
 */
export function withMissionWon<P extends CampaignProgress>(
  progress: P,
  mission: CampaignMission,
): P {
  const { statements, research, buildings, visit } = progress;
  return {
    ...progress,
    turnedDown: turnedDownBy(mission, statements.length),
    research: visit.research ? [...research, visit.research] : research,
    buildings: visit.building ? [...buildings, visit.building] : buildings,
    visit: NEW_VISIT,
  };
}

/** What the next mission starts with (AC-HUB-006.3, AC-HUB-008.3). */
export function bonusesOf({ research, visit }: CampaignProgress): readonly Bonus[] {
  const bonuses: Bonus[] = [...research];
  if (visit.research) bonuses.push(visit.research);
  if (visit.miniGame?.won) bonuses.push(visit.miniGame.game);
  return bonuses;
}

/** Whether these missions can be won in this order, and leave this one turned down. */
function missionsArePossible({ statements, turnedDown }: CampaignProgress): boolean {
  let comesBack: CampaignMission | null = null;
  for (const [won, { mission }] of statements.entries()) {
    if (!missionsAfter(won, comesBack).some((offered) => offered.mission === mission)) return false;
    comesBack = turnedDownBy(mission, won);
  }
  return comesBack === turnedDown;
}

const hasTwice = (names: readonly string[]) => new Set(names).size < names.length;

/**
 * Whether a campaign can be like this by the rules of a visit. Visits in which nothing was chosen
 * leave no trace, so for each choice this looks at the last visit in which it can have been made.
 */
export function isPossible(progress: CampaignProgress): boolean {
  const { statements, research, buildings, visit } = progress;
  const number = statements.length;

  /** The first visit in which what needs a building is open, or never if it isn't finished. */
  const openFrom = (needs: HubBuilding | null, without: number) => {
    if (needs === null) return without;
    const place = buildings.indexOf(needs);
    // One building in each visit, and each is finished in the next.
    return place < 0 ? Infinity : OPEN_FROM.building + place + 1;
  };
  const researchFits = (name: Research, lastVisit: number) =>
    lastVisit >= openFrom(RESEARCH[name], OPEN_FROM.research);

  return (
    missionsArePossible(progress) &&
    research.every((name, index) => researchFits(name, number - research.length + index)) &&
    (!visit.research || researchFits(visit.research, number)) &&
    !hasTwice(visit.research ? [...research, visit.research] : research) &&
    (buildings.length === 0 || number - buildings.length >= OPEN_FROM.building) &&
    (!visit.building || number >= OPEN_FROM.building) &&
    !hasTwice(visit.building ? [...buildings, visit.building] : buildings) &&
    (!visit.miniGame || number >= openFrom(MINI_GAMES[visit.miniGame.game], OPEN_FROM.miniGame))
  );
}
