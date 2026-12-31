/** Which missions the campaign offers, and when (REQ-HUB-009, D-4.1, D-4.2, D-56.1). */

/** The missions of the campaign. */
export const CAMPAIGN_MISSIONS = [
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
] as const;
export type CampaignMission = (typeof CAMPAIGN_MISSIONS)[number];

/** The missions with a card in the choice, unlike those of the tutorial (AC-HUB-003.3). */
export type ChoiceMission = Exclude<
  CampaignMission,
  'arrivalFee' | 'firstInstalment' | 'foundation'
>;
const CHOICE_MISSIONS: Readonly<Record<ChoiceMission, true>> = {
  hotEdge: true,
  darkEdge: true,
  collateral: true,
  hostileTakeover: true,
  runOnTheBank: true,
  assetRecovery: true,
  bigStrike: true,
  shortSupply: true,
  shockTreatment: true,
  throughTheGardens: true,
};

export function isChoiceMission(mission: CampaignMission): mission is ChoiceMission {
  return Object.hasOwn(CHOICE_MISSIONS, mission);
}

/** A mission as it is offered. One that was turned down before is harder. */
export interface OfferedMission {
  mission: CampaignMission;
  harder: boolean;
}

/** Missions 1 to 3, one at a time. */
const TUTORIAL: readonly CampaignMission[] = ['arrivalFee', 'firstInstalment', 'foundation'];
/** Those of the choices, in the order in which they become new: that of the campaign outline. */
const NEW_MISSIONS: readonly CampaignMission[] = [
  'hotEdge',
  'darkEdge',
  'collateral',
  'hostileTakeover',
  'runOnTheBank',
  'assetRecovery',
  'bigStrike',
  'shortSupply',
];
/** The two ways to attack the city of Shinsei Biotech, always offered together (AC-HUB-009.8). */
const THEIR_CITY: readonly CampaignMission[] = ['shockTreatment', 'throughTheGardens'];
/** How many missions there are to choose from at a time. */
const CHOICE = 2;

/** The number of the mission with which the war with Shinsei Biotech begins, whichever it is. */
export const FIRST_OF_WAR = 6;
/** The number of the mission with which the shield carrier comes, whichever it is (D-58.2). */
export const FIRST_WITH_SHIELDS = 7;

/** Whether the next mission is one in which Shinsei are in the war. */
export function isAtWar(won: readonly CampaignMission[]): boolean {
  return won.length + 1 >= FIRST_OF_WAR;
}

/** The number of the last mission before the attack on the city of Shinsei Biotech, which ends the war. */
const LAST_BEFORE_THEIR_CITY = 8;

/** How many missions a player wins until the campaign ends, for now. */
const LAST_MISSION = 9;

/** Whether a mission that is turned down now never comes back, because its war is over by then. */
export const isTurnedDownForGood = (won: readonly CampaignMission[]): boolean =>
  won.length + 1 >= LAST_BEFORE_THEIR_CITY;

/** Whether the attack on that city is what comes next. */
export const isTheirCityNext = (won: readonly CampaignMission[]): boolean =>
  won.length === LAST_BEFORE_THEIR_CITY;

/** Whether the first of those is won, before which the player became a field manager (D-32.16). */
export const isFieldManager = (won: readonly CampaignMission[]): boolean =>
  won.length >= FIRST_OF_WAR;

/** Where a campaign is after some missions. */
interface Standing {
  readonly offered: readonly OfferedMission[];
  /** The mission that was turned down last and comes back now. */
  readonly turnedDown: CampaignMission | null;
}

/**
 * Goes through the campaign from its start, because what is new depends on what was offered before.
 * Undefined if one of the missions wasn't on offer when it was won.
 */
function standingAfter(won: readonly CampaignMission[]): Standing | undefined {
  let newSoFar = 0;
  /** What was turned down, and then as many new ones as are needed to make a choice. */
  const offer = (number: number, turnedDown: CampaignMission | null): OfferedMission[] => {
    if (number > LAST_MISSION) return [];
    if (number === LAST_BEFORE_THEIR_CITY + 1) {
      return THEIR_CITY.map((mission) => ({ mission, harder: false }));
    }
    const lesson = TUTORIAL[number - 1];
    if (lesson) return [{ mission: lesson, harder: false }];
    const from = newSoFar;
    newSoFar += turnedDown ? CHOICE - 1 : CHOICE;
    const offered = NEW_MISSIONS.slice(from, newSoFar).map((mission) => ({
      mission,
      harder: false,
    }));
    return turnedDown ? [...offered, { mission: turnedDown, harder: true }] : offered;
  };

  let turnedDown: CampaignMission | null = null;
  let offered = offer(1, null);
  for (const [index, mission] of won.entries()) {
    if (!offered.some((other) => other.mission === mission)) return undefined;
    // One that has come back already doesn't come back again.
    turnedDown = isTurnedDownForGood(won.slice(0, index))
      ? null
      : (offered.find((other) => other.mission !== mission && !other.harder)?.mission ?? null);
    offered = offer(index + 2, turnedDown);
  }
  return { offered, turnedDown };
}

/** The missions to choose from after winning these, in this order. None after the last one. */
export function missionsAfter(won: readonly CampaignMission[]): readonly OfferedMission[] {
  return standingAfter(won)?.offered ?? [];
}

/** The mission in which the player's city is attacked, and holds without them if they go elsewhere. */
export const CITY_ATTACK: CampaignMission = 'runOnTheBank';

/** Whether winning these turns down an attack on the city, which damages a building (AC-HUB-012.2). */
export function turnsDownCityAttack(won: readonly CampaignMission[]): boolean {
  return won.some(
    (mission, index) =>
      mission !== CITY_ATTACK &&
      standingAfter(won.slice(0, index))?.offered.some((other) => other.mission === CITY_ATTACK),
  );
}

/**
 * The missions to win to have this one on offer, by the shortest way. Of those of that length, it is
 * the first on which no attack on the city was turned down, where there is one (AC-APP-010.8).
 * Undefined if the campaign doesn't have the mission.
 */
export function wayTo(wanted: {
  mission: string | undefined;
  harder: boolean;
}): readonly CampaignMission[] | undefined {
  const ways: CampaignMission[][] = [[]];
  let shortest: CampaignMission[] | undefined;
  for (let won = ways.shift(); won; won = ways.shift()) {
    if (shortest && won.length > shortest.length) break;
    const offered = standingAfter(won)?.offered ?? [];
    if (offered.some((one) => one.mission === wanted.mission && one.harder === wanted.harder)) {
      if (!turnsDownCityAttack(won)) return won;
      shortest ??= won;
    }
    ways.push(...offered.map(({ mission }) => [...won, mission]));
  }
  return shortest;
}

/**
 * The lowest number that a mission can have, which it has outside the campaign (AC-WAR-005.6). Null for
 * what isn't a mission of the campaign, such as the practice battle.
 */
export function earliestNumberOf(mission: string | undefined, harder = false): number | null {
  const way = wayTo({ mission, harder });
  return way ? way.length + 1 : null;
}

/** The mission that was turned down by winning the last of these, if it is to come back harder. */
export function turnedDownAfter(won: readonly CampaignMission[]): CampaignMission | null {
  return standingAfter(won)?.turnedDown ?? null;
}
