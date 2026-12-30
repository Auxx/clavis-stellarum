import { describe, expect, it } from 'vitest';
import type { Command } from '../commands';
import { FACTIONS } from '../faction';
import { type MissionState, tick } from '../mission';
import { isBlocked } from '../path/blocked-grid';
import { findPath } from '../path/find-path';
import { missionOn, runUntilStill } from '../testing/units';
import { isHijackable } from '../units/hijack';
import { checkMechs } from '../units/mech';
import { isRepairable } from '../units/repair';
import { createUnit } from '../units/unit';
import { VALUES } from '../values';
import { CONSTRUCTIBLE_TYPES } from './availability';
import { type Building, placeBuilding } from './building';
import { constructBuilding } from './construction';
import { checkDeploy } from './deploy';
import { canPlace, canPlaceLine, placeableTiles } from './placement';
import { isOnRuin } from './ruins';

// Every browser and Node have it, but its type is in the DOM types, which game
// logic leaves out (A-1.3).
declare function structuredClone<T>(value: T): T;

/** 32 by 16 tiles of open ground. */
const OPEN = ['B'.padEnd(32, '.'), ...Array<string>(15).fill('.'.repeat(32))];
/** The top-left tile of the head office, which takes 14 to 17 across and 5 to 8 down. */
const PLACE = { x: 14, y: 5 };

function withOffice(rows: readonly string[] = OPEN): { state: MissionState; office: Building } {
  const state = missionOn(...rows);
  const office = placeBuilding(state, 'headOffice', 'green', PLACE.x, PLACE.y, { finished: true });
  return { state, office };
}

/** The same, once it has been destroyed. */
function withRuin(rows?: readonly string[]): MissionState {
  const { state, office } = withOffice(rows);
  office.health = 0;
  tick(state);
  return state;
}

describe('the head office (AC-BLD-011.1)', () => {
  it('has the values in values.md, and needs no fuel', () => {
    expect(VALUES.buildings.headOffice).toEqual({
      substrate: 0,
      buildTime: 0,
      health: 3000,
      fuelProduced: 0,
      fuelNeeded: 0,
      size: { width: 4, height: 4 },
      vision: 10,
    });
  });

  it('is in no construction menu', () => {
    expect(CONSTRUCTIBLE_TYPES).not.toContain('headOffice');
  });

  it("can't be hijacked, and an order to changes nothing", () => {
    const { state, office } = withOffice();
    expect(isHijackable(office)).toBe(false);
    const bot = createUnit(state, 'repairBot', 'blue', 13.4, 6.5);
    tick(state, [{ type: 'hijack', faction: 'blue', unitIds: [bot.id], targetId: office.id }]);
    expect(bot.order).toBeNull();
    expect(office.faction).toBe('green');
  });

  it("isn't repaired, neither by order nor by a bot that looks for work", () => {
    const { state, office } = withOffice();
    office.health = 1000;
    expect(isRepairable(state, office)).toBe(false);
    const bot = createUnit(state, 'repairBot', 'green', 13.4, 6.5);
    const order: Command = {
      type: 'repair',
      faction: 'green',
      unitIds: [bot.id],
      targetId: office.id,
    };
    for (let i = 0; i < 60; i++) tick(state, i === 0 ? [order] : []);
    expect(office.health).toBe(1000);
    expect(bot.order).toBeNull();
  });
});

describe('the ruin of a head office (AC-BLD-011.4)', () => {
  it('is left where it stood, for any faction, and by no other building', () => {
    for (const faction of FACTIONS) {
      const state = missionOn(...OPEN);
      const office = placeBuilding(state, 'headOffice', faction, 14, 5, { finished: true });
      const barracks = placeBuilding(state, 'barracks', faction, 4, 5, { finished: true });
      expect(state.ruins).toEqual([]);
      office.health = 0;
      barracks.health = 0;
      tick(state);
      expect(state.buildings).toEqual([]);
      expect(state.ruins).toEqual([{ type: 'headOffice', faction, x: 14, y: 5 }]);
      for (let i = 0; i < 200; i++) tick(state);
      expect(state.ruins).toHaveLength(1);
      expect(structuredClone(state).ruins).toEqual(state.ruins);
    }
  });

  it('covers exactly the tiles of the building', () => {
    const state = withRuin();
    expect(isOnRuin(state, 14, 5)).toBe(true);
    expect(isOnRuin(state, 17, 8)).toBe(true);
    expect(isOnRuin(state, 13, 5)).toBe(false);
    expect(isOnRuin(state, 18, 8)).toBe(false);
    expect(isOnRuin(state, 17, 9)).toBe(false);
  });

  it('is open to walk through, where the building was in the way', () => {
    // The office fills the only gap in a wall of rock.
    const rows = OPEN.map((row, y) =>
      y >= 5 && y <= 8 ? row : `${row.slice(0, 15)}#${row.slice(16)}`,
    );
    const { state, office } = withOffice(rows);
    const [from, to] = [
      { x: 10, y: 6 },
      { x: 22, y: 6 },
    ];
    expect(findPath(state.blocked, from, to).at(-1)).not.toEqual(to);
    office.health = 0;
    tick(state);
    expect(findPath(state.blocked, from, to).at(-1)).toEqual(to);

    const tank = createUnit(state, 'mainTank', 'blue', 10.5, 6.5);
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [tank.id], x: 22.5, y: 6.5 }]);
    runUntilStill(state, 600);
    expect(tank.x).toBeCloseTo(22.5);
  });

  it('is refused for every building, and only on its own tiles', () => {
    const state = withRuin();
    placeBuilding(state, 'campCentre', 'blue', 9, 5, { finished: true });
    // Its right column is on the ruin.
    expect(canPlace(state, 'blue', 'fuelPlant', 13, 5)).toMatchObject({
      allowed: false,
      reason: 'terrain',
      blocked: [
        { x: 14, y: 5 },
        { x: 14, y: 6 },
      ],
    });
    expect(canPlace(state, 'blue', 'fuelPlant', 12, 5).allowed).toBe(true);
    for (const type of CONSTRUCTIBLE_TYPES) {
      expect(canPlace(state, 'blue', type, 15, 6).allowed, type).toBe(false);
    }
    state.resources.blue.substrate = 10_000;
    constructBuilding(state, 'blue', 'fuelPlant', 15, 6);
    expect(state.buildings).toHaveLength(1);
  });

  it('is left out of a line of walls, and of where a building could go', () => {
    const state = withRuin();
    placeBuilding(state, 'campCentre', 'blue', 9, 5, { finished: true });
    const line = canPlaceLine(state, 'blue', { x: 12, y: 6 }, { x: 19, y: 6 });
    expect(line.tiles.map(({ x }) => x)).toEqual([12, 13, 18, 19]);
    const places = placeableTiles(state, 'blue', 'gunTurret');
    expect(places.length).toBeGreaterThan(0);
    expect(places.filter(({ x, y }) => isOnRuin(state, x, y))).toEqual([]);
  });

  it('lets no mobile camp deploy on any part of it', () => {
    const state = withRuin();
    const camp = createUnit(state, 'mobileCamp', 'blue', 13.5, 6.5);
    expect(checkDeploy(state, camp.id)).toMatchObject({
      fits: false,
      blocked: [
        { x: 14, y: 5 },
        { x: 14, y: 6 },
        { x: 14, y: 7 },
      ],
    });
    tick(state, [{ type: 'deploy', faction: 'blue', unitIds: [camp.id] }]);
    expect(state.buildings).toEqual([]);
    camp.x = 12.5;
    expect(checkDeploy(state, camp.id)?.fits).toBe(true);
  });

  it('lets no mech deploy on it, but beside it', () => {
    const state = withRuin();
    const on = createUnit(state, 'mech', 'blue', 14.5, 6.5);
    const beside = createUnit(state, 'mech', 'blue', 12.5, 6.5);
    expect(checkMechs(state, [on, beside]).map(({ fits }) => fits)).toEqual([false, true]);
    tick(state, [{ type: 'deploy', faction: 'blue', unitIds: [on.id, beside.id] }]);
    expect(on.deployed).toBeUndefined();
    expect(beside.deployed).toBeDefined();
    expect(isBlocked(state.blocked, 14, 6)).toBe(false);
  });
});
