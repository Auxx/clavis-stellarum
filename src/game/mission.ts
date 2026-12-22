import { type Resources, startingResources } from './economy/resources';
import type { Faction } from './faction';
import type { MapData } from './map/map-data';
import { createRandom, type RandomState } from './random';

/**
 * The whole state of a mission. Plain data, so it can be copied with
 * `structuredClone` and saved later (A-1.13).
 */
export interface MissionState {
  /** How many ticks have been run. The only measure of time in game logic (A-1.32). */
  tick: number;
  /** The one source of chance in the mission (A-1.14). */
  random: RandomState;
  map: MapData;
  /** Each faction's stored substrate and water. Each faction has its own object. */
  resources: Record<Faction, Resources>;
}

export interface MissionOptions {
  map: MapData;
  /** A 32-bit seed. The same seed repeats the mission exactly. */
  seed: number;
}

export function createMission({ map, seed }: MissionOptions): MissionState {
  return {
    tick: 0,
    random: createRandom(seed),
    // Harvesting changes these two, so the mission needs its own copies.
    map: { ...map, tiles: [...map.tiles], substrate: [...map.substrate] },
    resources: { blue: startingResources(), red: startingResources() },
  };
}

/** One part of the game logic. Changes the state in place. */
type System = (state: MissionState) => void;

/** Everything that happens in a tick, in this order. */
const SYSTEMS: readonly System[] = [];

/**
 * Advances the mission by one tick, in place. The count goes up first, so the
 * systems see the number of the tick they are running: the first tick is 1.
 */
export function tick(state: MissionState): void {
  state.tick++;
  for (const system of SYSTEMS) {
    system(state);
  }
}
