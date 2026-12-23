import { placeBuilding } from '../buildings/building';
import { createMission, type MissionState, tick } from '../mission';
import type { RaidTarget } from '../scenarios/scenario';
import type { Unit } from '../units/unit';

/** 60 x 24 open tiles. Blue starts on the left, red's camp is on the right, markers between. */
export const ROWS = Array.from({ length: 24 }, (_, y) =>
  Array.from({ length: 60 }, (_, x) => {
    if (x === 0 || y === 0 || x === 59 || y === 23) return '#';
    if (x === 2 && y === 12) return 'B';
    if (x === 50 && y === 12) return 'R';
    if (x === 30 && y === 3) return '1';
    if (x === 30 && y === 20) return '2';
    return '.';
  }).join(''),
);

interface SetupOptions {
  /** What raids head for. Any blue harvester or building if left out. */
  raidTargets?: RaidTarget[];
  /** Whether each faction sees only what its units and buildings can see. */
  covered?: boolean;
}

/** Red's camp centre, barracks and vehicle factory, all finished. */
export function setup({
  raidTargets = [{ unit: 'harvester' }, { building: 'any' }],
  covered = false,
}: SetupOptions = {}): MissionState {
  const state = createMission({
    scenario: {
      name: 'raids',
      map: { name: 'raids', rows: ROWS },
      units: [],
      uncovered: !covered,
      raidTargets,
    },
    seed: 1,
  });
  placeBuilding(state, 'campCentre', 'red', 50, 12, { finished: true });
  placeBuilding(state, 'barracks', 'red', 44, 6, { finished: true });
  placeBuilding(state, 'vehicleFactory', 'red', 44, 16, { finished: true });
  return state;
}

/**
 * Runs the tick in which raid number `sent + 1` starts, and returns the raiders it made.
 * There must be a target.
 */
export function startRaid(state: MissionState, sent: number): Unit[] {
  state.raids.sent = sent;
  state.raids.nextTick = state.tick + 1;
  const before = new Set(state.units.map(({ id }) => id));
  tick(state);
  return state.units.filter(({ id, faction }) => faction === 'red' && !before.has(id));
}

export const countOf = (units: Unit[], type: string) =>
  units.filter((unit) => unit.type === type).length;
