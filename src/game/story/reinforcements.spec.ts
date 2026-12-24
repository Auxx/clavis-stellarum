import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { Faction } from '../faction';
import { type MissionState, tick } from '../mission';
import { blockRect, freeRect } from '../path/blocked-grid';
import { runTicks } from '../testing/run-ticks';
import { coveredMissionOn, deepestOverlap, isOnFreeTile } from '../testing/units';
import { createUnit, type Unit } from '../units/unit';
import { type UnitType, VALUES } from '../values';
import { isTileInSight, look } from '../vision';
import { type MapEdge, sendFromEdge } from './reinforcements';

const WIDTH = 40;
const HEIGHT = 30;

/** Open ground up to all four edges, blue's start in the middle, and no camp of red. */
const OPEN = Array.from({ length: HEIGHT }, (_, y) =>
  y === 15 ? '.'.repeat(20) + 'B' + '.'.repeat(19) : '.'.repeat(WIDTH),
);
const MIDDLE = { x: 20.5, y: 15.5 };
const EDGES: MapEdge[] = ['north', 'east', 'south', 'west'];
const PATROL: UnitType[] = ['mainTank', 'rifleInfantry', 'rifleInfantry'];

/** A low map: a squad near its west edge sees all of that edge. */
const LOW = ['............B...........', ...Array.from({ length: 6 }, () => '.'.repeat(24))];

const isAtEdge = ({ x, y }: Unit, edge: MapEdge, { map }: MissionState) =>
  ({
    north: Math.floor(y) === 0,
    south: Math.floor(y) === map.height - 1,
    west: Math.floor(x) === 0,
    east: Math.floor(x) === map.width - 1,
  })[edge];

/** Whether blue has the tile of a unit in sight, as it was when the unit appeared. */
const isWatched = (state: MissionState, { x, y }: Unit) =>
  isTileInSight(state, 'blue', Math.floor(x), Math.floor(y));

/** Runs one tick and returns the units that are new after it. */
function newcomers(state: MissionState): Unit[] {
  const before = new Set(state.units.map(({ id }) => id));
  tick(state);
  return state.units.filter(({ id }) => !before.has(id));
}

/** Puts a unit somewhere else, where it stays. */
function put(unit: Unit, x: number, y: number): void {
  unit.x = unit.prevX = unit.hold.x = x;
  unit.y = unit.prevY = unit.hold.y = y;
}

describe('units from the edge of the map (AC-TUT-001.6)', () => {
  it.each(
    EDGES.flatMap((edge) => (['red', 'blue'] as Faction[]).map((side) => [side, edge] as const)),
  )('lets a group of %s appear at the %s edge in the next tick', (faction, edge) => {
    const state = coveredMissionOn(...OPEN);
    sendFromEdge(state, { faction, units: PATROL, edge, to: MIDDLE });
    expect(state.units).toEqual([]);

    const group = newcomers(state);
    expect(group.map(({ type }) => type).sort()).toEqual([...PATROL].sort());
    for (const unit of group) {
      expect(unit.faction).toBe(faction);
      expect(isAtEdge(unit, edge, state)).toBe(true);
      expect(isOnFreeTile(state, unit)).toBe(true);
    }
    expect(deepestOverlap(group)).toBe(0);
    expect(newcomers(state)).toEqual([]);
  });

  it.each(EDGES)('has them face into the map at the %s edge', (edge) => {
    const state = coveredMissionOn(...OPEN);
    sendFromEdge(state, { faction: 'red', units: ['mainTank'], edge, to: MIDDLE });
    const [tank] = newcomers(state);
    if (!tank) throw new Error('no tank');
    const inwards = { north: [0, 1], east: [-1, 0], south: [0, -1], west: [1, 0] }[edge];
    for (const angle of [tank.hullAngle, tank.prevHullAngle, tank.turretAngle]) {
      expect(Math.cos(angle)).toBeCloseTo(inwards[0] as number);
      expect(Math.sin(angle)).toBeCloseTo(inwards[1] as number);
    }
  });

  it('has them go to the place, each to a spot of its own', () => {
    const state = coveredMissionOn(...OPEN);
    sendFromEdge(state, { faction: 'red', units: PATROL, edge: 'east', to: MIDDLE });
    runTicks(state, secondsToTicks(30));
    expect(state.units).toHaveLength(3);
    for (const { x, y } of state.units) {
      expect(Math.hypot(x - MIDDLE.x, y - MIDDLE.y)).toBeLessThan(2.5);
    }
  });

  it('has them go as near as they can to a place in the middle of a building', () => {
    const state = coveredMissionOn(...OPEN);
    placeBuilding(state, 'campCentre', 'blue', 19, 14, { finished: true });
    sendFromEdge(state, { faction: 'blue', units: ['rifleInfantry'], edge: 'west', to: MIDDLE });
    expect(newcomers(state)).toHaveLength(1);
    runTicks(state, secondsToTicks(30));
    const [squad] = state.units;
    expect(Math.hypot((squad?.x ?? NaN) - MIDDLE.x, (squad?.y ?? NaN) - MIDDLE.y)).toBeLessThan(
      3.5,
    );
  });

  it('has them come although the place they go to is closed off', () => {
    const state = coveredMissionOn(...OPEN);
    // A ring of buildings with free ground inside.
    blockRect(state.blocked, { x: 17, y: 12, width: 7, height: 7 });
    freeRect(state.blocked, { x: 18, y: 13, width: 5, height: 5 });
    sendFromEdge(state, { faction: 'red', units: ['mainTank'], edge: 'east', to: MIDDLE });
    expect(newcomers(state)).toHaveLength(1);
    runTicks(state, secondsToTicks(30));
    const [tank] = state.units;
    expect(Math.hypot((tank?.x ?? NaN) - MIDDLE.x, (tank?.y ?? NaN) - MIDDLE.y)).toBeLessThan(6);
  });

  it('is plain data while they are on their way', () => {
    const state = coveredMissionOn(...OPEN);
    sendFromEdge(state, { faction: 'red', units: PATROL, edge: 'east', to: MIDDLE });
    expect(JSON.parse(JSON.stringify(state.arrivals))).toEqual(state.arrivals);
    expect(state.arrivals).toHaveLength(1);
    tick(state);
    expect(state.arrivals).toEqual([]);
  });

  it('is not changed when the script changes its list afterwards', () => {
    const state = coveredMissionOn(...OPEN);
    const units: UnitType[] = ['mainTank'];
    const to = { ...MIDDLE };
    sendFromEdge(state, { faction: 'red', units, edge: 'east', to });
    units.push('mainTank');
    expect(newcomers(state)).toHaveLength(1);
  });
});

describe('units with a target', () => {
  it('go for it as one raid, and attack what they meet on the way', () => {
    const state = coveredMissionOn(...OPEN);
    const target = placeBuilding(state, 'barracks', 'blue', 5, 15, { finished: true });
    const met = createUnit(state, 'harvester', 'blue', 25.5, 15.5);
    met.health = 50;
    sendFromEdge(state, {
      faction: 'red',
      units: PATROL,
      edge: 'east',
      to: { x: 6, y: 16 },
      target: target.id,
    });
    const group = newcomers(state).map(({ id }) => id);
    expect(state.raids.active).toMatchObject([{ targetId: target.id, unitIds: group }]);
    runTicks(state, secondsToTicks(30));
    expect(state.units).not.toContain(met);
    expect(target.health).toBeLessThan(VALUES.buildings.barracks.health);
    for (const unit of state.units.filter(({ id }) => group.includes(id))) {
      expect(unit.x).toBeLessThan(15);
    }
  });

  it('are in the same raid when some of them come later', () => {
    // One way in, a tile wide.
    const state = coveredMissionOn(...OPEN.map((row, y) => (y === 15 ? row : row.slice(1) + '#')));
    const target = placeBuilding(state, 'barracks', 'blue', 5, 15, { finished: true });
    const to = { x: 6, y: 16 };
    sendFromEdge(state, { faction: 'red', units: PATROL, edge: 'east', to, target: target.id });
    expect(newcomers(state)).toHaveLength(1);
    runTicks(state, secondsToTicks(8));
    const red = state.units.filter(({ faction }) => faction === 'red').map(({ id }) => id);
    expect(red).toHaveLength(3);
    expect(state.raids.active.map(({ unitIds }) => [...unitIds].sort())).toEqual([red.sort()]);
  });
});

describe('out of sight', () => {
  it('never lets one appear where the player sees, wherever the player stands at the edge', () => {
    for (let y = 0; y < HEIGHT; y++) {
      const state = coveredMissionOn(...OPEN);
      createUnit(state, 'rifleInfantry', 'blue', 2.5, y + 0.5);
      sendFromEdge(state, { faction: 'red', units: PATROL, edge: 'west', to: MIDDLE });
      const group = newcomers(state);
      expect(group).toHaveLength(3);
      for (const unit of group) expect(isWatched(state, unit)).toBe(false);
    }
  });

  it('goes by what is in sight now, not by what was ever seen', () => {
    const state = coveredMissionOn(...LOW);
    const watcher = createUnit(state, 'rifleInfantry', 'blue', 1.5, 3.5);
    tick(state);
    put(watcher, 20.5, 3.5);
    sendFromEdge(state, { faction: 'red', units: ['mainTank'], edge: 'west', to: MIDDLE });
    expect(newcomers(state)).toHaveLength(1);
  });

  it('waits while all of the edge is in sight, and comes in the tick it is not', () => {
    const state = coveredMissionOn(...LOW);
    const watcher = createUnit(state, 'rifleInfantry', 'blue', 1.5, 3.5);
    sendFromEdge(state, { faction: 'blue', units: PATROL, edge: 'west', to: { x: 12.5, y: 3.5 } });
    for (let i = 0; i < 100; i++) expect(newcomers(state)).toEqual([]);

    put(watcher, 20.5, 3.5);
    expect(newcomers(state)).toHaveLength(3);
  });

  it.each(['red', 'blue'] as Faction[])(
    'comes in sight after 15 seconds, if the player goes on watching all of the edge: %s',
    (faction) => {
      const state = coveredMissionOn(...LOW);
      const watcher = createUnit(state, 'rifleInfantry', 'blue', 1.5, 3.5);
      // They would fight otherwise.
      watcher.nextShotTick = Infinity;
      expect(VALUES.story.arrivalPatience).toBe(15);
      const units: UnitType[] = ['harvester'];
      sendFromEdge(state, { faction, units, edge: 'west', to: { x: 12.5, y: 3.5 } });
      for (let i = 0; i < secondsToTicks(15); i++) expect(newcomers(state)).toEqual([]);
      const [unit] = newcomers(state);
      expect(unit?.type).toBe('harvester');
      expect(isAtEdge(unit as Unit, 'west', state)).toBe(true);
    },
  );

  it.each([
    ['before', ['blue', 'red']],
    ['after', ['red', 'blue']],
  ] as [string, Faction[]][])(
    "keeps enemies out of sight of the player's units that were sent %s them to the same edge",
    (_, order) => {
      const state = coveredMissionOn(...OPEN);
      for (const faction of order) {
        sendFromEdge(state, { faction, units: PATROL, edge: 'east', to: MIDDLE });
      }
      const seen: number[] = [];
      for (let i = 0; i < 10 && state.units.length < 6; i++) {
        for (const unit of newcomers(state)) {
          if (unit.faction !== 'red') continue;
          // Now that every unit has looked.
          look(state);
          if (isWatched(state, unit)) seen.push(unit.id);
        }
      }
      expect(state.units).toHaveLength(6);
      expect(seen).toEqual([]);
    },
  );

  it("brings the player's own group together, although the first of them sees the rest", () => {
    const state = coveredMissionOn(...OPEN);
    const units: UnitType[] = Array.from({ length: 8 }, () => 'rocketInfantry');
    sendFromEdge(state, { faction: 'blue', units, edge: 'west', to: MIDDLE });
    expect(newcomers(state)).toHaveLength(8);
  });
});

describe('where there is room', () => {
  it('uses no rock, no building and no place that is walled off', () => {
    const rows = OPEN.map((row, y) => {
      if (y < 10) return '#' + row.slice(1);
      // Free tiles at the edge with rock round them, nearest to where the units go.
      if (y === 13 || y === 18) return '###' + row.slice(3);
      if (y > 13 && y < 18) return '..#' + row.slice(3);
      return row;
    });
    const state = coveredMissionOn(...rows);
    placeBuilding(state, 'barracks', 'red', 0, 20, { finished: true });
    blockRect(state.blocked, { x: 0, y: 24, width: 1, height: 6 });
    sendFromEdge(state, { faction: 'red', units: PATROL, edge: 'west', to: MIDDLE });
    const group = newcomers(state);
    expect(group).toHaveLength(3);
    for (const { x, y } of group) {
      expect(Math.floor(x)).toBe(0);
      expect([10, 11, 12, 19, 22, 23]).toContain(Math.floor(y));
    }
  });

  it('lets those that find no room come later, and loses none', () => {
    const rows = OPEN.map((row, y) => (y === 15 || y === 16 ? row : '#' + row.slice(1)));
    const state = coveredMissionOn(...rows);
    const units: UnitType[] = Array.from({ length: 5 }, () => 'mainTank');
    sendFromEdge(state, { faction: 'red', units, edge: 'west', to: MIDDLE });
    const first = newcomers(state).length;
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(5);
    for (let i = 0; i < secondsToTicks(20); i++) {
      const group = newcomers(state);
      for (const unit of group) expect(isAtEdge(unit, 'west', state)).toBe(true);
    }
    expect(state.units).toHaveLength(5);
    expect(state.arrivals).toEqual([]);
  });

  it('comes once a way in is opened', () => {
    const state = coveredMissionOn(...OPEN);
    const wall = { x: 1, y: 0, width: 1, height: HEIGHT };
    blockRect(state.blocked, wall);
    sendFromEdge(state, { faction: 'red', units: ['mainTank'], edge: 'west', to: MIDDLE });
    runTicks(state, 50);
    expect(state.units).toEqual([]);
    freeRect(state.blocked, wall);
    runTicks(state, secondsToTicks(1));
    expect(state.units).toHaveLength(1);
  });

  it('keeps several groups apart', () => {
    const state = coveredMissionOn(...OPEN);
    sendFromEdge(state, { faction: 'red', units: PATROL, edge: 'east', to: MIDDLE });
    sendFromEdge(state, { faction: 'blue', units: PATROL, edge: 'west', to: MIDDLE });
    sendFromEdge(state, { faction: 'red', units: PATROL, edge: 'east', to: { x: 30.5, y: 15.5 } });
    // The enemies wait a tick for what the player's new units see.
    const group = [...newcomers(state), ...newcomers(state)];
    expect(group).toHaveLength(9);
    expect(deepestOverlap(group)).toBe(0);
  });
});
