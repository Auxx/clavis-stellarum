import { type Bonus, constructionTicksOf, fullHealthOf } from './bonuses';
import { type BuildingStore, placeBuilding } from './buildings/building';
import { riseBuildings } from './buildings/construction';
import { constructibleOn, type ConstructibleType } from './buildings/availability';
import { earliestNumberOf } from './campaign/missions';
import type { HubBuilding } from './campaign/visit';
import { removeDestroyedBuildings } from './buildings/destruction';
import type { Ruin } from './buildings/ruins';
import { PRODUCES, produceUnits } from './buildings/production';
import { attack } from './combat/attack';
import { advanceShields } from './combat/shields';
import { landShells, type Shell } from './combat/shells';
import { giveUp } from './enemy/gave-up';
import { createGuardCalls, type GuardCalls } from './enemy/guard-calls';
import { createPatrol, defend, type GuardGroup } from './enemy/guards';
import { type OpponentHarvesting, replaceHarvesters } from './enemy/replace-harvesters';
import { createRaidState, raid, type RaidState } from './enemy/raids';
import { removeDestroyedUnits } from './combat/destruction';
import { startingRanges, type WeaponRanges } from './combat/weapons';
import { applyCommands, type Command } from './commands';
import {
  advanceFlares,
  firstFlare,
  type FlareSchedule,
  hurtUnitsInTheOpen,
} from './economy/flares';
import { tellOfRandomFlares } from './economy/flare-warnings';
import { advanceOvercharges, explodeBanks, type Surge } from './economy/overcharge';
import { drainDeposit } from './economy/fuel-deposit';
import { harvest } from './economy/harvesting';
import { type Resources, startingResources } from './economy/resources';
import { pumpWater } from './economy/water';
import type { MissionEvent } from './events';
import type { Faction } from './faction';
import {
  countBegunFlares,
  countDestroyedUnits,
  createResultStore,
  noteDestroyedHubBuildings,
  decideResult,
  type ResultStore,
  startJudging,
} from './mission-result';
import { loadMap } from './map/load-map';
import { type MapData, redStartOf } from './map/map-data';
import { createBlockedGrid } from './path/blocked-grid';
import { createRandom, type RandomState } from './random';
import { canMakeOf, type Scenario } from './scenarios/scenario';
import { arrive, type Arrival } from './story/reinforcements';
import { advanceStory, startStory, type StoryState } from './story/script';
import { live, mutate } from './units/living';
import { moveUnits } from './units/movement';
import { standDeployed } from './units/mech';
import { hijack } from './units/hijack';
import { repair } from './units/repair';
import { createUnit, type Unit, type UnitStore } from './units/unit';
import { leadWorkers } from './units/workers';
import { hasShowpiece, isShowpiece } from './units/unit-traits';
import { type BuildingType, type UnitType, VALUES } from './values';
import { createVision, look, rememberBuildings, type VisionStore } from './vision';
import { createHarvestPacks, drawPacks, type HarvestPacks } from './wildlife/harvest-packs';
import { hunt, type Pack } from './wildlife/packs';
import { graze } from './wildlife/slabs';

/**
 * The whole state of a mission. Plain data, so it can be copied with
 * `structuredClone` and saved later (A-1.13).
 */
export interface MissionState extends UnitStore, BuildingStore, VisionStore, ResultStore {
  /** How many ticks have been run. The only measure of time in game logic (A-1.32). */
  tick: number;
  /** The one source of chance in the mission (A-1.14). */
  random: RandomState;
  map: MapData;
  /** Each faction's stored substrate and water. Each faction has its own object. */
  resources: Record<Faction, Resources>;
  /** Water each faction has pumped that doesn't make a whole unit yet, from 0 to 1. */
  pumpedWater: Record<Faction, number>;
  /** The groups of guards, whose they are, and what each is after (AC-ENC-001.6). */
  guardGroups: GuardGroup[];
  /** Whether a radar has the guards of its faction help each other, or null where none does (REQ-RAD-005). */
  guardCalls: GuardCalls | null;
  /** The raids: what they head for, when the next one starts, and those on their way. */
  raids: RaidState;
  /** The packs of nippers that are still alive (REQ-WLD-002). */
  packs: Pack[];
  /** The packs that harvesting draws, or null where it draws none (REQ-WLD-005). */
  harvestPacks: HarvestPacks | null;
  /** The opponent whose harvesters are replaced, or null where none harvests (REQ-WAR-008). */
  opponentHarvesting: OpponentHarvesting | null;
  /**
   * The flare that is under way, or else the next one (REQ-ECO-005). Null while none is
   * planned, which only happens without random flares.
   */
  flare: FlareSchedule | null;
  /** Whether flares come by themselves, and not only when the script announces one. */
  randomFlares: boolean;
  /** How many announced flares wait for the one that is planned or under way to be over. */
  waitingFlares: number;
  /** Whether a flare damages light units in the open, from the scenario (REQ-ECO-006). */
  flaresHurtUnits: boolean;
  /** Whether workers that the player leaves alone go back to Shinsei by themselves (AC-UNT-018.6). */
  workersGoBack: boolean;
  /** The overcharge or blackout of each faction, or null (REQ-BLD-008). How full a bank is, it holds itself. */
  surges: Record<Faction, Surge | null>;
  /** The shells in the air, also those of units that are gone (AC-UNT-012.4). */
  shells: Shell[];
  /** The units that are still to come in from an edge of the map (AC-TUT-001.6). */
  arrivals: Arrival[];
  /**
   * Units that are only there to be seen, such as those of a camp that is out of reach. They are
   * not in `units`, so no system spends time on them, and nobody can select or attack them. They
   * are drawn where the player sees the ground they stand on.
   */
  bystanders: Unit[];
  /** The buildings and units that can be made in this mission (AC-TUT-001.2). */
  canMake: { buildings: ConstructibleType[]; units: UnitType[] };
  /** The types of enemy buildings that the player can't attack (AC-ENC-004.4). */
  spared: BuildingType[];
  /** How far each weapon reaches, for both sides. From `VALUES`, unless the debug tools change it. */
  ranges: WeaponRanges;
  /** Whether this is the harder version of its mission (AC-HUB-009.2). */
  harder: boolean;
  /**
   * Which mission of the campaign this is, from 1, because some of what is new goes by that and not by the
   * mission (D-58.2). Null outside the campaign, as in the practice battle.
   */
  missionNumber: number | null;
  /** The goals of the mission and what has happened in it, or null for one without a story. */
  story: StoryState | null;
  /** The factions whose city has given up, and so fight no more (AC-WAR-011.6). */
  gaveUp: Faction[];
  /** What destroyed head offices have left (AC-BLD-011.4). */
  ruins: Ruin[];
  /** What the player researched or won for this mission (REQ-HUB-006, REQ-HUB-008). */
  bonuses: readonly Bonus[];
  /** What happened in the last tick. */
  events: MissionEvent[];
}

export interface MissionOptions {
  scenario: Scenario;
  /** A 32-bit seed. The same seed repeats the mission exactly. */
  seed: number;
  /** The player's research and boosts. Those of the scenario if left out. */
  bonuses?: readonly Bonus[];
  /** The player's hub buildings that stand, for a mission in their city. None if left out. */
  hubBuildings?: readonly HubBuilding[];
  /** Which mission of the campaign it is. The earliest that it can be if left out (AC-WAR-005.6). */
  missionNumber?: number | null;
}

export function createMission({
  scenario,
  seed,
  bonuses,
  hubBuildings = [],
  missionNumber = earliestNumberOf(scenario.story, scenario.harder),
}: MissionOptions): MissionState {
  const map = loadMap(scenario.map, VALUES.economy.substratePerFieldTile);
  const randomFlares = scenario.flares !== 'announced';
  const canMake = canMakeOf(scenario, missionNumber);
  const state: MissionState = {
    tick: 0,
    random: createRandom(seed),
    map,
    blocked: createBlockedGrid(map),
    resources: {
      blue: scenario.resources ? { ...scenario.resources } : startingResources(),
      red: startingResources(),
      green: startingResources(),
    },
    pumpedWater: { blue: 0, red: 0, green: 0 },
    units: [],
    buildings: [],
    nextId: 1,
    guardGroups: [],
    guardCalls: scenario.radarCallsGuards ? createGuardCalls(scenario.radarCallsGuards) : null,
    raids: createRaidState(scenario.raidTargets, scenario.raidFaction),
    packs: [],
    harvestPacks: scenario.harvestingDrawsPacks ? createHarvestPacks() : null,
    // Set once its harvesters are placed, which are counted.
    opponentHarvesting: null,
    flare: randomFlares ? firstFlare() : null,
    randomFlares,
    waitingFlares: 0,
    flaresHurtUnits: scenario.flaresHurtUnits ?? false,
    workersGoBack: scenario.workersGoBack ?? false,
    surges: { blue: null, red: null, green: null },
    shells: [],
    arrivals: [],
    bystanders: [],
    canMake: {
      buildings: [...(canMake?.buildings ?? constructibleOn(map))],
      units: [...(canMake?.units ?? Object.values(PRODUCES).flat())],
    },
    spared: [...(scenario.spares ?? [])],
    ranges: startingRanges(),
    harder: scenario.harder ?? false,
    missionNumber,
    story: null,
    gaveUp: [],
    ruins: [],
    bonuses: [...(bonuses ?? scenario.bonuses ?? [])],
    events: [],
    ...createVision(map, scenario.uncovered),
    ...createResultStore(),
  };
  // Raids are measured from the opponent's camp, so a map without one fails here and not later.
  if (state.raids.targets.length > 0) redStartOf(map);
  for (const placed of scenario.guardGroups ?? []) {
    const { name, faction = 'red', dx, dy, from, alertRange, chaseLimit, way } = placed;
    const origin = from === 'red' ? redStartOf(map) : map.blueStart;
    const x = origin.x + dx + 0.5;
    const y = origin.y + dy + 0.5;
    if (state.guardGroups.some((group) => group.name === name)) {
      throw new Error(`Scenario "${scenario.name}": there are two guard groups "${name}"`);
    }
    if (chaseLimit < alertRange) {
      throw new Error(
        `Scenario "${scenario.name}": guards "${name}" give up before they are alert`,
      );
    }
    if (way && way.length < 2) {
      throw new Error(`Scenario "${scenario.name}": the way of "${name}" needs two places`);
    }
    state.guardGroups.push({
      name,
      faction,
      x,
      y,
      alertRange,
      chaseLimit,
      targetIds: [],
      ...(way && {
        patrol: createPatrol(
          way.map((place) => ({ x: origin.x + place.dx + 0.5, y: origin.y + place.dy + 0.5 })),
          { x, y },
        ),
      }),
    });
  }
  // Units stand in the middle of their tile.
  for (const {
    type,
    faction,
    dx,
    dy,
    from,
    guard,
    bystander,
    deployed,
    angle = 0,
    mutations,
    health,
  } of scenario.units) {
    const origin = from === 'red' ? redStartOf(map) : map.blueStart;
    const x = origin.x + dx + 0.5;
    const y = origin.y + dy + 0.5;
    if (!bystander && isShowpiece(type) && hasShowpiece(state, faction)) {
      throw new Error(`Scenario "${scenario.name}": ${faction} has two showpieces`);
    }
    const unit = createUnit(state, type, faction, x, y);
    // Made like any other, so that its id is its own too.
    if (bystander) state.bystanders.push(...state.units.splice(-1));
    if (guard !== undefined) {
      const group = state.guardGroups.find(({ name }) => name === guard);
      if (!group)
        throw new Error(`Scenario "${scenario.name}": there is no guard group "${guard}"`);
      if (group.faction !== faction) {
        throw new Error(
          `Scenario "${scenario.name}": a guard of "${guard}" isn't of its faction, ${group.faction}`,
        );
      }
      // It would always be on its way back, and never defend anything.
      if (Math.hypot(x - group.x, y - group.y) > group.chaseLimit) {
        throw new Error(
          `Scenario "${scenario.name}": a post of "${guard}" is beyond its chase limit`,
        );
      }
      unit.guardPost = { x, y, group: guard };
    }
    if (deployed) {
      if (type !== 'mech' || !standDeployed(state, unit)) {
        throw new Error(`Scenario "${scenario.name}": a ${type} can't be deployed at ${dx}, ${dy}`);
      }
    }
    unit.hullAngle = unit.prevHullAngle = angle;
    unit.turretAngle = unit.prevTurretAngle = angle;
    for (const mutation of mutations ?? []) mutate(state, unit, mutation);
    if (health !== undefined) {
      unit.health = fullHealthOf(state, unit) * health;
      // It starts that way, which is no loss that counts.
      if (unit.living) unit.living.lastHealth = unit.health;
    }
  }
  state.opponentHarvesting = opponentHarvestingOf(state, scenario);
  for (const placed of scenario.buildings ?? []) {
    const { type, faction, dx, dy, from, built, health, charge, queue } = placed;
    const origin = from === 'red' ? redStartOf(map) : map.blueStart;
    const building = placeBuilding(state, type, faction, origin.x + dx, origin.y + dy, {
      finished: built === undefined,
    });
    if (built !== undefined) {
      building.builtTicks = Math.round(built * constructionTicksOf(state, type, faction));
    }
    if (health !== undefined) building.health *= health;
    if (charge !== undefined) building.charge = charge * VALUES.overcharge.capacity;
    if (queue) building.production = { queue: [...queue], progress: 0, rally: null };
  }
  for (const type of hubBuildings) {
    const place = scenario.hubBuildings?.[type];
    if (!place) continue;
    const { x, y } = map.blueStart;
    placeBuilding(state, type, 'blue', x + place.dx, y + place.dy, { finished: true });
  }
  startJudging(state);
  look(state);
  rememberBuildings(state);
  if (scenario.story !== undefined) startStory(state, scenario.story);
  return state;
}

/** The opponent of a scenario that harvests, with as many harvesters as are on the map now. */
function opponentHarvestingOf(
  { map, units }: MissionState,
  { name, opponentHarvests }: Scenario,
): OpponentHarvesting | null {
  if (!opponentHarvests) return null;
  const { faction, refuge } = opponentHarvests;
  const most = units.filter((unit) => unit.type === 'harvester' && unit.faction === faction).length;
  if (most === 0) {
    throw new Error(`Scenario "${name}": ${faction} harvests, but starts without a harvester`);
  }
  const origin = refuge?.from === 'red' ? redStartOf(map) : map.blueStart;
  return {
    faction,
    most,
    refuge: refuge ? { x: origin.x + refuge.dx + 0.5, y: origin.y + refuge.dy + 0.5 } : null,
    due: [],
  };
}

/** One part of the game logic. Changes the state in place. */
type System = (state: MissionState) => void;

/** Everything that happens in a tick, in this order. */
const SYSTEMS: readonly System[] = [
  rememberPrevious,
  // Before everything that uses fuel, so that they all see the same flare in a tick.
  advanceFlares,
  // Right after the flares, one of which makes a blackout of an overcharge.
  advanceOvercharges,
  // After the overcharges, which put shields up and out, and before all that fires, so that a shield
  // that is back stops the shots of its tick.
  advanceShields,
  moveUnits,
  // After movement, so that distances are judged from where the units are now, and before `look`,
  // because workers see for whoever has them.
  leadWorkers,
  // Before everything that asks who is in sight.
  look,
  // After movement, so that ranges are judged from where the units are now.
  attack,
  // Right after the shots, so that whoever it hits still fires in this tick, and so that all that
  // looks at who was hit sees it too.
  landShells,
  // After the shots, so that it sees who damaged guards and their buildings.
  defend,
  // After the shots, so that raiders see who is in range now. Raiders made here move next tick.
  raid,
  // After the shots too, so that packs see who attacked them.
  hunt,
  // After the shots too, so that slabs see who hit them.
  graze,
  // After `look`, so that nobody appears in sight. Units that arrive here move next tick.
  arrive,
  riseBuildings,
  // Units made here start moving next tick.
  produceUnits,
  // After the shots, so that what they destroyed in this tick counts. New ones move next tick.
  replaceHarvesters,
  // After the shots, so that nothing destroyed delivers, and before what is gone is removed.
  harvest,
  // After what was unloaded in this tick. Animals that appear here move next tick.
  drawPacks,
  // Before what is gone is removed, so a pump destroyed this tick adds nothing.
  pumpWater,
  // The same goes for a fuel rig.
  drainDeposit,
  // After all that fires, so that a flare and the shots of a tick add up.
  hurtUnitsInTheOpen,
  // After all other damage, which decides which banks fall.
  explodeBanks,
  // After all that does damage, so that it sees every hit of the tick, and before what is gone
  // is removed, so that nobody who fell heals.
  live,
  // After all that does damage, so that a unit or building that falls in this tick isn't saved,
  // and before what is destroyed is removed.
  repair,
  // The same goes for a bot that is about to take over a building, and for the building.
  hijack,
  // After all that does damage, so that all of it in the tick counts before anything is removed.
  removeDestroyedUnits,
  removeDestroyedBuildings,
  // Right after the removals, which tell of a head office that fell.
  giveUp,
  // Last, so that a building destroyed in sight is not remembered.
  rememberBuildings,
  // After the removals, so that these count every unit that fell, and decide on how the tick ended.
  countDestroyedUnits,
  noteDestroyedHubBuildings,
  countBegunFlares,
  // After the removals too, so that a radar destroyed in this tick warns of nothing.
  tellOfRandomFlares,
  // Before the result, so that the last goal comes before a loss in the same tick.
  advanceStory,
  decideResult,
];

/**
 * Keeps where each unit was before this tick, so the renderer can blend from
 * there to where it is now (A-1.10). Must run before anything moves a unit.
 */
function rememberPrevious(state: MissionState): void {
  for (const unit of state.units) {
    unit.prevX = unit.x;
    unit.prevY = unit.y;
    unit.prevHullAngle = unit.hullAngle;
    unit.prevTurretAngle = unit.turretAngle;
  }
}

/**
 * Advances the mission by one tick, in place. The count goes up first, so the
 * systems see the number of the tick they are running: the first tick is 1. The
 * commands sent since the last tick are applied before anything else (A-1.31).
 */
export function tick(state: MissionState, commands: readonly Command[] = []): void {
  // Decided once: nothing advances after that, and there is nothing new to show.
  if (state.result) {
    state.events = [];
    return;
  }
  state.tick++;
  // Before the commands, so that they can record events too.
  state.events = [];
  applyCommands(state, commands);
  for (const system of SYSTEMS) {
    system(state);
  }
}
