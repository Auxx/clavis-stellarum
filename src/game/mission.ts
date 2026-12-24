import { type BuildingStore, placeBuilding } from './buildings/building';
import { riseBuildings } from './buildings/construction';
import { removeDestroyedBuildings } from './buildings/destruction';
import { produceUnits } from './buildings/production';
import { secondsToTicks } from './clock';
import { attack } from './combat/attack';
import { defend } from './enemy/guards';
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
import { harvest } from './economy/harvesting';
import { type Resources, startingResources } from './economy/resources';
import { pumpWater } from './economy/water';
import type { MissionEvent } from './events';
import type { Faction } from './faction';
import {
  countDestroyedUnits,
  createResultStore,
  decideResult,
  type ResultStore,
  startJudging,
} from './mission-result';
import { loadMap } from './map/load-map';
import type { MapData } from './map/map-data';
import { createBlockedGrid } from './path/blocked-grid';
import { createRandom, type RandomState } from './random';
import type { Scenario } from './scenarios/scenario';
import { advanceStory, startStory, type StoryState } from './story/script';
import { moveUnits } from './units/movement';
import { createUnit, type UnitStore } from './units/unit';
import { VALUES } from './values';
import { createVision, look, rememberBuildings, type VisionStore } from './vision';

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
  /**
   * The ids of the blue units that red's guards are after: those that came near red's
   * camp or damaged one of its buildings or guards, until they are destroyed or get away.
   */
  guardTargets: number[];
  /** Red's raids: what they head for, when the next one starts, and those on their way. */
  raids: RaidState;
  /** The flare that is under way, or else the next one (REQ-ECO-005). */
  flare: FlareSchedule;
  /** Whether a flare damages light units in the open, from the scenario (REQ-ECO-006). */
  flaresHurtUnits: boolean;
  /** How far each weapon reaches, for both sides. From `VALUES`, unless the debug tools change it. */
  ranges: WeaponRanges;
  /** The goals of the mission and what has happened in it, or null for one without a story. */
  story: StoryState | null;
  /** What happened in the last tick. */
  events: MissionEvent[];
}

export interface MissionOptions {
  scenario: Scenario;
  /** A 32-bit seed. The same seed repeats the mission exactly. */
  seed: number;
}

export function createMission({ scenario, seed }: MissionOptions): MissionState {
  const map = loadMap(scenario.map, VALUES.economy.substratePerFieldTile);
  const state: MissionState = {
    tick: 0,
    random: createRandom(seed),
    map,
    blocked: createBlockedGrid(map),
    resources: { blue: startingResources(), red: startingResources() },
    pumpedWater: { blue: 0, red: 0 },
    units: [],
    buildings: [],
    nextId: 1,
    guardTargets: [],
    raids: createRaidState(scenario.raidTargets),
    flare: firstFlare(),
    flaresHurtUnits: scenario.flaresHurtUnits ?? false,
    ranges: startingRanges(),
    story: null,
    events: [],
    ...createVision(map, scenario.uncovered),
    ...createResultStore(),
  };
  // Units stand in the middle of their tile.
  for (const { type, faction, dx, dy, from, guard, angle = 0 } of scenario.units) {
    const origin = from === 'red' ? map.redStart : map.blueStart;
    const x = origin.x + dx + 0.5;
    const y = origin.y + dy + 0.5;
    const unit = createUnit(state, type, faction, x, y);
    if (guard) unit.guardPost = { x, y };
    unit.hullAngle = unit.prevHullAngle = angle;
    unit.turretAngle = unit.prevTurretAngle = angle;
  }
  for (const { type, faction, dx, dy, from, built, queue } of scenario.buildings ?? []) {
    const origin = from === 'red' ? map.redStart : map.blueStart;
    const building = placeBuilding(state, type, faction, origin.x + dx, origin.y + dy, {
      finished: built === undefined,
    });
    if (built !== undefined) {
      building.builtTicks = Math.round(built * secondsToTicks(VALUES.buildings[type].buildTime));
    }
    if (queue) building.production = { queue: [...queue], progress: 0, rally: null };
  }
  startJudging(state);
  look(state);
  rememberBuildings(state);
  if (scenario.story !== undefined) startStory(state, scenario.story);
  return state;
}

/** One part of the game logic. Changes the state in place. */
type System = (state: MissionState) => void;

/** Everything that happens in a tick, in this order. */
const SYSTEMS: readonly System[] = [
  rememberPrevious,
  // Before everything that uses fuel, so that they all see the same flare in a tick.
  advanceFlares,
  moveUnits,
  // Before everything that asks who is in sight.
  look,
  // After movement, so that ranges are judged from where the units are now.
  attack,
  // After the shots, so that it sees who damaged red's guards and buildings.
  defend,
  // After the shots, so that raiders see who is in range now. Raiders made here move next tick.
  raid,
  riseBuildings,
  // Units made here start moving next tick.
  produceUnits,
  // After the shots, so that nothing destroyed delivers, and before what is gone is removed.
  harvest,
  // Before what is gone is removed, so a pump destroyed this tick adds nothing.
  pumpWater,
  // After all that fires, so that a flare and the shots of a tick add up.
  hurtUnitsInTheOpen,
  // After all that does damage, so that all of it in the tick counts before anything is removed.
  removeDestroyedUnits,
  removeDestroyedBuildings,
  // Last, so that a building destroyed in sight is not remembered.
  rememberBuildings,
  // After the removals, so that these count every unit that fell, and decide on how the tick ended.
  countDestroyedUnits,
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
