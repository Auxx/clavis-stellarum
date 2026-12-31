import type { Bonus } from '../bonuses';
import type { ConstructibleType } from '../buildings/availability';
import type { HubBuilding } from '../campaign/visit';
import type { Command } from '../commands';
import type { Resources } from '../economy/resources';
import type { Faction, Side } from '../faction';
import type { MapDefinition } from '../map/load-map';
import type { MissionState } from '../mission';
import type { BuildingType, Mutation, RaidForce, UnitType } from '../values';
import { ARRIVAL_FEE } from './arrival-fee';
import { ASSET_RECOVERY, ASSET_RECOVERY_HARDER } from './asset-recovery';
import { BIG_STRIKE } from './big-strike';
import { COLLATERAL, COLLATERAL_HARDER } from './collateral';
import { DARK_EDGE, DARK_EDGE_HARDER } from './dark-edge';
import { FIRST_INSTALMENT } from './first-instalment';
import { FOUNDATION } from './foundation';
import { HOSTILE_TAKEOVER, HOSTILE_TAKEOVER_HARDER } from './hostile-takeover';
import { HOT_EDGE, HOT_EDGE_HARDER } from './hot-edge';
import { RUN_ON_THE_BANK, RUN_ON_THE_BANK_HARDER } from './run-on-the-bank';
import { SHOCK_TREATMENT } from './shock-treatment';
import { SHORT_SUPPLY } from './short-supply';
import { TEST_MISSION } from './test-mission';
import { THROUGH_THE_GARDENS } from './through-the-gardens';

/**
 * Where a scenario measures the places of its units and buildings from: the start of
 * blue (`B`) or the opponent's camp (`R`), whichever faction that is.
 */
export type Anchor = 'blue' | 'red';

/** A unit a scenario starts with, a whole number of tiles from `B`, or from `R` if `from` says so. */
export interface ScenarioUnit {
  type: UnitType;
  faction: Side;
  dx: number;
  dy: number;
  /** What `dx` and `dy` are measured from. `B` if left out. */
  from?: Anchor;
  /**
   * The name of the guard group it belongs to, which makes it one of its guards, with its post
   * where it starts. It has to be of the group's faction.
   */
  guard?: string;
  /**
   * Makes it one that is only there to be seen, in `MissionState.bystanders`: it never does
   * anything, and nothing can happen to it.
   */
  bystander?: boolean;
  /** For a mech, that it is deployed already. Its tile has to be free. */
  deployed?: true;
  /** Which way it faces, as `Unit` angles are given. Right if not said. */
  angle?: number;
  /** For a living unit of Shinsei's, the mutations it starts with (AC-UNT-016.3). */
  mutations?: readonly Mutation[];
  /** The share of its full health that it starts with, above 0. All of it if left out. */
  health?: number;
}

/**
 * A group of an opponent's guards a scenario starts with. Its middle is a whole number of tiles from `B`,
 * or from `R` if `from` says so, in the middle of that tile.
 */
export interface ScenarioGuardGroup {
  /** What `ScenarioUnit.guard` calls it. */
  name: string;
  /** Whose guards they are. Red's if left out. */
  faction?: Faction;
  dx: number;
  dy: number;
  /** What `dx` and `dy` are measured from. `B` if left out. */
  from?: Anchor;
  /** How near the middle an enemy may come before its guards attack, in tiles. */
  alertRange: number;
  /** How far from the middle its guards chase, in tiles. Beyond the alert range. */
  chaseLimit: number;
  /**
   * Makes it a patrol: the places that its guards walk to, one after another and round again, measured as the
   * middle is. The middle is then only where it starts, and moves with it. Leave a straight way from each
   * to the next. Leave out for guards that stay at their posts.
   */
  way?: readonly { dx: number; dy: number }[];
}

/**
 * A building a scenario starts with. Its top-left tile is a whole number of tiles
 * from `B`, or from `R` if `from` says so.
 */
export interface ScenarioBuilding {
  type: BuildingType;
  faction: Faction;
  dx: number;
  dy: number;
  /** What `dx` and `dy` are measured from. `B` if left out. */
  from?: Anchor;
  /** For a building that is still rising, how much of it is built, above 0 and below 1. Leave out when it is finished. */
  built?: number;
  /** The share of its health that it starts with, above 0. All of it if left out. */
  health?: number;
  /** For a capacitor bank, how full it is at the start, from 0 to 1. Empty if left out. */
  charge?: number;
  /** The units a finished barracks or vehicle factory starts with in its queue. Leave out for none. */
  queue?: UnitType[];
}

/**
 * What an opponent's raids head for: the player's finished buildings or units of a type, or of
 * any type (AC-MIS-002.3).
 */
export type RaidTarget = { building: BuildingType | 'any' } | { unit: UnitType | 'any' };

/** The names under which the app looks up the text of a scenario's goal (D-38.5). */
export type GoalName = 'practiceBattle';

/** The buildings and units that the player can make. */
export interface CanMake {
  readonly buildings: readonly ConstructibleType[];
  readonly units: readonly UnitType[];
}

/** How a mission starts: the map and who is on it. */
export interface Scenario {
  name: string;
  /**
   * The goal that the player is told when the mission opens (AC-MIS-001.4). The mission is paused
   * until they have read it. A mission with dialogue shows its first goal instead (AC-STO-003.6).
   * Leave out for a development scenario that should run at once.
   */
  goal?: GoalName;
  map: MapDefinition;
  units: ScenarioUnit[];
  /** Leave out for none. */
  buildings?: ScenarioBuilding[];
  /**
   * Where the player's hub buildings stand, measured as buildings are. Which of them there are comes
   * with the start of the mission (AC-WAR-003.4). Leave out for a mission away from the city.
   */
  hubBuildings?: Readonly<Record<HubBuilding, { dx: number; dy: number }>>;
  /** What the player starts with. As in `VALUES.start` if left out. */
  resources?: Resources;
  /** The groups of guards. Leave out for none. */
  guardGroups?: readonly ScenarioGuardGroup[];
  /**
   * Whose working radar has its groups of guards help each other (REQ-RAD-005). Leave out for none.
   */
  radarCallsGuards?: Faction;
  /**
   * What the raids that come by a timer head for: whatever matches one of these. Raids only come while the
   * player has such a target (AC-MIS-002.6). Leave out for no raids.
   */
  raidTargets?: readonly RaidTarget[];
  /** Whose raids those are. They leave its buildings, and `R` is its camp. Red's if left out. */
  raidFaction?: Faction;
  /**
   * The name of the script in `SCRIPTS` with the mission's goals and how it is lost. Leave out
   * for a mission without a story, which is decided by the camps (REQ-MIS-003). What people say
   * on the radio is found in `DIALOGUE` by the same name.
   */
  story?: string;
  /**
   * Makes it the harder version of the mission of its story, for when that was turned down and
   * comes back (AC-HUB-009.2).
   */
  harder?: true;
  /**
   * The text of each goal by its id, for a development scenario, whose story has no dialogue. The
   * goals of the game's missions have theirs in `DIALOGUE`.
   */
  goalTexts?: Readonly<Record<string, string>>;
  /**
   * Lets every faction see the whole map all the time, for a development scenario that
   * shows how things look, and for tests.
   */
  uncovered?: boolean;
  /**
   * Makes flares damage light units in the open (REQ-ECO-006). Leave out for flares that
   * only cut fuel, as in the practice battle (AC-TUT-005.3).
   */
  flaresHurtUnits?: boolean;
  /**
   * Has workers that the player leaves alone go back to Shinsei by themselves (AC-UNT-018.6). Leave
   * out for workers who stay with the player until somebody takes them.
   */
  workersGoBack?: true;
  /**
   * `'announced'` for a mission with only the flares that its script announces
   * (AC-TUT-001.7). Random ones if left out (AC-ECO-005.1).
   */
  flares?: 'random' | 'announced';
  /**
   * Has packs of nippers come for the player's harvesters, the more the more substrate is brought
   * in (REQ-WLD-005). The map needs a nest. Leave out for none.
   */
  harvestingDrawsPacks?: boolean;
  /**
   * The opponent whose harvesters are replaced, up to as many as the scenario starts it with, which has to be
   * at least one (AC-WAR-008.4). When its last refinery is gone, they flee to `refuge`, measured as units are
   * (AC-WAR-008.5), or wait where they are without one. Leave out for no opponent that harvests.
   */
  opponentHarvests?: {
    faction: Exclude<Faction, 'blue'>;
    refuge?: { dx: number; dy: number; from?: Anchor };
  };
  /**
   * The buildings and units that the player can make (AC-TUT-001.2). Commands for others are
   * refused, for its opponents too (D-34.12). A function where it depends on the number of the mission
   * in the campaign, which is null outside it (D-58.2). Leave out for everything there is.
   */
  canMake?: CanMake | ((missionNumber: number | null) => CanMake);
  /**
   * Enemy buildings that the player's units and turrets never fire at. An order to is refused
   * (AC-ENC-004.4). Leave out for none.
   */
  spares?: readonly BuildingType[];
  /**
   * What the opponent sends while the mission is played, for the informant, who can't know it from
   * the script (AC-HUB-011.4). Take the numbers from `VALUES`, as the script does. Leave out for a
   * mission that no informant tells of.
   */
  sends?: {
    /** What each raid sends. Leave out for no raids. */
    readonly raid?: RaidForce;
    /** Whether raids get smaller or larger as the mission goes on. `raid` is then the largest. */
    readonly raidVaries?: true;
    /**
     * For a mission whose flares are all great ones, which its script sets off (REQ-ECO-007): the raid that comes once before
     * the first, if any, and the one that comes with each. Such a mission has `flaresHurtUnits` too.
     */
    readonly greatFlares?: { readonly before?: RaidForce; readonly each: RaidForce };
    /** Who comes for each building that the player hijacks. Leave out for nobody. */
    readonly takeBack?: RaidForce;
    /** Who comes for each group of workers that joins the player. Leave out for nobody. */
    readonly forGroup?: RaidForce;
    /**
     * What comes each time a share of the fuel deposit is drained: attacks, each with what it sends,
     * and whether packs come for the fuel rigs too. Leave out for a mission without a deposit.
     */
    readonly drained?: { readonly attacks: readonly RaidForce[]; readonly drawsPacks: boolean };
    /** The sizes of the packs that come for each garden in turn once it is taken. Leave out for none. */
    readonly gardenPacks?: readonly (readonly number[])[];
    /** The waves that end the mission, each with what it sends. Leave out for none. */
    readonly waves?: readonly RaidForce[];
  };
  /**
   * Research and boosts for a development scenario, for a mission that is given none.
   */
  bonuses?: readonly Bonus[];
  /**
   * Keeps a development scenario going. Called before the first tick and after every
   * one. It may add units or hold something in a state to look at, and returns the
   * commands for the next tick. It works only from the state, so that the mission can
   * still be repeated (D-10.6).
   */
  script?: (state: MissionState) => readonly Command[];
}

/** What the player can make in a scenario as this mission of the campaign. Undefined for everything. */
export function canMakeOf(
  { canMake }: Pick<Scenario, 'canMake'>,
  missionNumber: number | null,
): CanMake | undefined {
  return typeof canMake === 'function' ? canMake(missionNumber) : canMake;
}

/**
 * The scenarios of the game, by name: the practice battle and the missions of the campaign, which
 * are found by their `story`. Those only for development are in `dev-scenarios.ts`.
 */
export const SCENARIOS: Record<string, Scenario> = {
  [TEST_MISSION.name]: TEST_MISSION,
  [ARRIVAL_FEE.name]: ARRIVAL_FEE,
  [FIRST_INSTALMENT.name]: FIRST_INSTALMENT,
  [FOUNDATION.name]: FOUNDATION,
  [HOT_EDGE.name]: HOT_EDGE,
  [HOT_EDGE_HARDER.name]: HOT_EDGE_HARDER,
  [DARK_EDGE.name]: DARK_EDGE,
  [DARK_EDGE_HARDER.name]: DARK_EDGE_HARDER,
  [COLLATERAL.name]: COLLATERAL,
  [COLLATERAL_HARDER.name]: COLLATERAL_HARDER,
  [HOSTILE_TAKEOVER.name]: HOSTILE_TAKEOVER,
  [HOSTILE_TAKEOVER_HARDER.name]: HOSTILE_TAKEOVER_HARDER,
  [RUN_ON_THE_BANK.name]: RUN_ON_THE_BANK,
  [RUN_ON_THE_BANK_HARDER.name]: RUN_ON_THE_BANK_HARDER,
  [ASSET_RECOVERY.name]: ASSET_RECOVERY,
  [ASSET_RECOVERY_HARDER.name]: ASSET_RECOVERY_HARDER,
  [BIG_STRIKE.name]: BIG_STRIKE,
  [SHORT_SUPPLY.name]: SHORT_SUPPLY,
  [SHOCK_TREATMENT.name]: SHOCK_TREATMENT,
  [THROUGH_THE_GARDENS.name]: THROUGH_THE_GARDENS,
};
