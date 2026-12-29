/**
 * What the player can do in a visit to the hub, and what stays of it (REQ-HUB-005 to 008). A visit
 * is the time between winning one mission and winning the next. Everything here takes the campaign
 * as it is and gives it back changed, or as it was if the change isn't allowed.
 */
import type { Bonus } from '../bonuses';
import { VALUES } from '../values';
import { type CampaignMission, missionsAfter, turnedDownAfter } from './missions';

/** The buildings that give research, and advanced research once they are upgraded (AC-HUB-010.3). */
export const RESEARCH_BUILDINGS = ['clinic', 'workshop', 'market'] as const;
export type ResearchBuilding = (typeof RESEARCH_BUILDINGS)[number];

/** The buildings that the player can add to the city (AC-HUB-007.1, AC-HUB-011.1). */
export const HUB_BUILDINGS = [...RESEARCH_BUILDINGS, 'bar'] as const;
export type HubBuilding = (typeof HUB_BUILDINGS)[number];

/** How large the puzzles of the mini games are. */
export type PuzzleSize = 'small' | 'medium';

/** The size of the puzzles in the visit after so many missions were won (AC-HUB-008.5). */
export function puzzleSizeOf(won: number): PuzzleSize {
  // The visit is before the mission after those that were won.
  return won + 1 >= VALUES.puzzles.mediumFromMission ? 'medium' : 'small';
}

export type MiniGame = Extract<Bonus, 'supplyHack' | 'implantTuning' | 'gridRerouting'>;
/** The boosts of upgraded buildings, which a visit gives in place of the plain ones. */
type StrongerBoost = 'strongerSupplyHack' | 'strongerImplantTuning' | 'strongerGridRerouting';
/** What winning a mini game gives. */
export type Boost = MiniGame | StrongerBoost;
export type Research = Exclude<Bonus, MiniGame | StrongerBoost>;
export type AdvancedResearch = Extract<
  Research,
  | 'tougherVehicles'
  | 'fasterTraining'
  | 'tougherBuildings'
  | 'longerOvercharge'
  | 'betterRefining'
  | 'fasterHarvesters'
>;
export type BasicResearch = Exclude<Research, AdvancedResearch>;

/** All research that needs no upgrade, with the building that each needs (D-5.11, D-5.12). */
export const RESEARCH: Readonly<Record<BasicResearch, ResearchBuilding | null>> = {
  flareProtection: null,
  strongerWalls: null,
  tougherInfantry: 'clinic',
  sharperInfantry: 'clinic',
  strongerTurrets: 'workshop',
  productivePlants: 'workshop',
  largerLoads: 'market',
  fasterPumps: 'market',
};

/** Advanced research, with the building that has to be upgraded for each (D-5.21). */
export const ADVANCED_RESEARCH: Readonly<Record<AdvancedResearch, ResearchBuilding>> = {
  tougherVehicles: 'clinic',
  fasterTraining: 'clinic',
  tougherBuildings: 'workshop',
  longerOvercharge: 'workshop',
  betterRefining: 'market',
  fasterHarvesters: 'market',
};

/** The mini games, with the building that each needs (D-6.3). Their boosts have the same names. */
export const MINI_GAMES: Readonly<Record<MiniGame, ResearchBuilding | null>> = {
  supplyHack: null,
  implantTuning: 'clinic',
  gridRerouting: 'workshop',
};

/** The building whose upgrade makes the boost of each mini game stronger (AC-HUB-010.3). */
const STRONGER_BOOSTS: Readonly<
  Record<MiniGame, { building: ResearchBuilding; boost: StrongerBoost }>
> = {
  supplyHack: { building: 'market', boost: 'strongerSupplyHack' },
  implantTuning: { building: 'clinic', boost: 'strongerImplantTuning' },
  gridRerouting: { building: 'workshop', boost: 'strongerGridRerouting' },
};

/** The first visit in which each is open. Visit 1 is the one after mission 1 (AC-HUB-005.1). */
const OPEN_FROM = { research: 2, building: 3, miniGame: 3 } as const;

/** What was done in this visit. It can still be changed, except for the mini game. */
export interface Visit {
  readonly research: Research | null;
  /** Under construction. A visit builds one thing: this, an upgrade or a rebuild (AC-HUB-013.1). */
  readonly building: HubBuilding | null;
  /** The finished building that is being upgraded. */
  readonly upgrade: HubBuilding | null;
  /** The damaged building that is being rebuilt. It still counts as damaged (AC-HUB-013.3). */
  readonly rebuild: HubBuilding | null;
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
  /** The buildings with a finished upgrade, in the order in which those were chosen. */
  readonly upgrades: readonly HubBuilding[];
  /** The buildings that give nothing until they are rebuilt, in the order of `buildings`. */
  readonly damaged: readonly HubBuilding[];
  readonly visit: Visit;
}

export const NEW_VISIT: Visit = {
  research: null,
  building: null,
  upgrade: null,
  rebuild: null,
  miniGame: null,
};

/** A campaign before mission 1 is won. */
export const NEW_CAMPAIGN: CampaignProgress = {
  statements: [],
  turnedDown: null,
  research: [],
  buildings: [],
  upgrades: [],
  damaged: [],
  visit: NEW_VISIT,
};

/** What can be chosen in this visit. What was chosen already is still there, to change it. */
export interface Offers {
  readonly research: readonly Research[];
  readonly buildings: readonly HubBuilding[];
  /** The finished buildings that can be upgraded. */
  readonly upgrades: readonly HubBuilding[];
  /** The damaged buildings, which can be rebuilt. */
  readonly rebuilds: readonly HubBuilding[];
  /** None once one was started. */
  readonly miniGames: readonly MiniGame[];
}

export const NO_OFFERS: Offers = {
  research: [],
  buildings: [],
  upgrades: [],
  rebuilds: [],
  miniGames: [],
};

/** The names in a table of what needs which building that need none, or one of these. */
function unlocked<Name extends string>(
  needs: Readonly<Record<Name, HubBuilding | null>>,
  buildings: readonly HubBuilding[],
): Name[] {
  return (Object.keys(needs) as Name[]).filter((name) => {
    const building = needs[name];
    return building === null || buildings.includes(building);
  });
}

/** The missions that were won, in order. */
const wonMissions = ({ statements }: Pick<CampaignProgress, 'statements'>) =>
  statements.map(({ mission }) => mission);

/** What this visit offers. Nothing while there is no next mission (AC-HUB-005.6). */
export function offersOf(progress: CampaignProgress): Offers {
  const { statements, research, buildings, upgrades, damaged, visit } = progress;
  const number = statements.length;
  if (missionsAfter(wonMissions(progress)).length === 0) return NO_OFFERS;
  /** A damaged building gives nothing, and its upgrade doesn't count (AC-HUB-012.3). */
  const isWhole = (building: HubBuilding) => !damaged.includes(building);
  const working = buildings.filter(isWhole);
  const canBuild = number >= OPEN_FROM.building;
  return {
    research:
      number >= OPEN_FROM.research
        ? [
            ...unlocked(RESEARCH, working),
            ...unlocked(ADVANCED_RESEARCH, upgrades.filter(isWhole)),
          ].filter((name) => !research.includes(name))
        : [],
    buildings: canBuild ? HUB_BUILDINGS.filter((building) => !buildings.includes(building)) : [],
    upgrades: canBuild ? working.filter((building) => !upgrades.includes(building)) : [],
    rebuilds: canBuild ? damaged : [],
    miniGames: number >= OPEN_FROM.miniGame && !visit.miniGame ? unlocked(MINI_GAMES, working) : [],
  };
}

/** The finished hub buildings that aren't damaged, in the order in which they were chosen. */
export const standingBuildingsOf = ({
  buildings,
  damaged,
}: Pick<CampaignProgress, 'buildings' | 'damaged'>): readonly HubBuilding[] =>
  buildings.filter((building) => !damaged.includes(building));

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

/** Chooses the new building of this visit, in place of any other build. */
export function withBuilding<P extends CampaignProgress>(progress: P, building: HubBuilding): P {
  return offersOf(progress).buildings.includes(building)
    ? withVisit(progress, { building, upgrade: null, rebuild: null })
    : progress;
}

/** Upgrades a finished building in this visit, in place of any other build. */
export function withUpgrade<P extends CampaignProgress>(progress: P, upgrade: HubBuilding): P {
  return offersOf(progress).upgrades.includes(upgrade)
    ? withVisit(progress, { building: null, upgrade, rebuild: null })
    : progress;
}

/** Rebuilds a damaged building in this visit, in place of any other build (D-5.26). */
export function withRebuild<P extends CampaignProgress>(progress: P, rebuild: HubBuilding): P {
  return offersOf(progress).rebuilds.includes(rebuild)
    ? withVisit(progress, { building: null, upgrade: null, rebuild })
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

/** The mission in which the player's city is attacked, and holds without them if they go elsewhere. */
const CITY_ATTACK: CampaignMission = 'runOnTheBank';

/**
 * The building that is damaged if the player turns down an attack on the city now: the one finished first
 * of those that aren't damaged already (AC-HUB-012.2, D-5.27). Null if none stands.
 */
export const buildingAtRiskOf = (
  progress: Pick<CampaignProgress, 'buildings' | 'damaged'>,
): HubBuilding | null => standingBuildingsOf(progress)[0] ?? null;

/**
 * The buildings that are damaged by winning a mission: those that were destroyed in an attack on the
 * city, or the first one if the player turned that down (AC-HUB-012.1, 012.2). Only what stands can be:
 * not what is under construction, and not what is damaged already, also while it is rebuilt (D-5.27).
 */
function damagedBy(
  progress: CampaignProgress,
  mission: CampaignMission,
  destroyed: readonly HubBuilding[],
): readonly HubBuilding[] {
  if (mission === CITY_ATTACK) {
    return standingBuildingsOf(progress).filter((building) => destroyed.includes(building));
  }
  const offered = missionsAfter(wonMissions(progress));
  const atRisk = buildingAtRiskOf(progress);
  return atRisk && offered.some((other) => other.mission === CITY_ATTACK) ? [atRisk] : [];
}

/**
 * Ends the visit by winning a mission, in which these hub buildings were destroyed: its choices are for
 * good, and its boost is gone. The mission's statement is still to be added.
 */
export function withMissionWon<P extends CampaignProgress>(
  progress: P,
  mission: CampaignMission,
  destroyed: readonly HubBuilding[] = [],
): P {
  const { research, buildings, upgrades, damaged, visit } = progress;
  const newlyDamaged = damagedBy(progress, mission, destroyed);
  return {
    ...progress,
    turnedDown: turnedDownAfter([...wonMissions(progress), mission]),
    research: visit.research ? [...research, visit.research] : research,
    buildings: visit.building ? [...buildings, visit.building] : buildings,
    upgrades: visit.upgrade ? [...upgrades, visit.upgrade] : upgrades,
    damaged: buildings.filter(
      (building) =>
        newlyDamaged.includes(building) ||
        (damaged.includes(building) && building !== visit.rebuild),
    ),
    visit: NEW_VISIT,
  };
}

/** Whether somebody at the bar tells of the missions on offer (AC-HUB-011.4, 012.3). */
export function hasInformant({
  upgrades,
  damaged,
}: Pick<CampaignProgress, 'upgrades' | 'damaged'>): boolean {
  return upgrades.includes('bar') && !damaged.includes('bar');
}

/** The boost that each mini game gives now, by the upgrades that count (AC-HUB-010.3, 012.3). */
export function boostsOf({
  upgrades,
  damaged,
}: Pick<CampaignProgress, 'upgrades' | 'damaged'>): Readonly<Record<MiniGame, Boost>> {
  const boostOf = (game: MiniGame): Boost => {
    const { building, boost } = STRONGER_BOOSTS[game];
    return upgrades.includes(building) && !damaged.includes(building) ? boost : game;
  };
  return {
    supplyHack: boostOf('supplyHack'),
    implantTuning: boostOf('implantTuning'),
    gridRerouting: boostOf('gridRerouting'),
  };
}

/**
 * What the next mission starts with (AC-HUB-006.3, AC-HUB-008.3). Upgrades and damage change only
 * when a mission is won, which ends the visit, so a boost is as strong as when it was won.
 */
export function bonusesOf(progress: CampaignProgress): readonly Bonus[] {
  const { research, visit } = progress;
  const bonuses: Bonus[] = [...research];
  if (visit.research) bonuses.push(visit.research);
  if (visit.miniGame?.won) bonuses.push(boostsOf(progress)[visit.miniGame.game]);
  return bonuses;
}

const isSameList = (one: readonly string[], other: readonly string[]) =>
  one.length === other.length && one.every((name, index) => name === other[index]);

/** Whether the choices of the last visit can be made in this new one, and lead to the goal. */
function isReachedBy(progress: CampaignProgress, goal: CampaignProgress): boolean {
  const { research, building, upgrade, rebuild, miniGame } = goal.visit;
  let now = progress;
  if (research) now = withResearch(now, research);
  if (building) now = withBuilding(now, building);
  if (upgrade) now = withUpgrade(now, upgrade);
  if (rebuild) now = withRebuild(now, rebuild);
  if (miniGame) now = withMiniGameStarted(now, miniGame.game);
  if (miniGame?.won) now = withMiniGameWon(now);
  const { visit } = now;
  return (
    now.turnedDown === goal.turnedDown &&
    isSameList(now.research, goal.research) &&
    isSameList(now.buildings, goal.buildings) &&
    isSameList(now.upgrades, goal.upgrades) &&
    isSameList(now.damaged, goal.damaged) &&
    visit.research === research &&
    visit.building === building &&
    visit.upgrade === upgrade &&
    visit.rebuild === rebuild &&
    visit.miniGame?.game === miniGame?.game &&
    visit.miniGame?.won === miniGame?.won
  );
}

/** Whether the campaign can go on from here, at the start of a visit, to the goal. */
function canBecome(progress: CampaignProgress, goal: CampaignProgress): boolean {
  const next = goal.statements[progress.statements.length];
  if (!next) return isReachedBy(progress, goal);
  const { mission } = next;
  const offered = missionsAfter(wonMissions(progress));
  if (!offered.some((other) => other.mission === mission)) return false;

  // As soon as it is open, because it is still open later, and nothing waits for it.
  const research = goal.research[progress.research.length];
  const now = research ? withResearch(progress, research) : progress;
  // When something was built matters: for its research, its upgrade and its damage. So try each way.
  // A rebuilt building leaves no trace but the build that it took, so any damage may have been rebuilt.
  const building = goal.buildings[progress.buildings.length];
  const upgrade = goal.upgrades[progress.upgrades.length];
  const visits = new Set([now]);
  if (building) visits.add(withBuilding(now, building));
  if (upgrade) visits.add(withUpgrade(now, upgrade));
  for (const damaged of now.damaged) visits.add(withRebuild(now, damaged));
  return [...visits].some((visit) => {
    // What else was destroyed would only have to be rebuilt.
    const won = withMissionWon(visit, mission, goal.damaged);
    return canBecome({ ...won, statements: [...won.statements, { mission }] }, goal);
  });
}

/**
 * Whether a campaign can be like this. Visits in which nothing was chosen leave no trace, so this
 * plays the campaign from its start by the rules above, in every way that can lead to it.
 */
export function isPossible(progress: CampaignProgress): boolean {
  return canBecome(NEW_CAMPAIGN, progress);
}
