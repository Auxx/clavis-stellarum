import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../clock';
import { type Command } from '../commands';
import { fuelBalance } from '../economy/fuel';
import type { Faction } from '../faction';
import { type MissionState, tick } from '../mission';
import { blockRect, isBlocked } from '../path/blocked-grid';
import { missionOn } from '../testing/units';
import { createUnit } from '../units/unit';
import { type BuildingType, VALUES } from '../values';
import { availability, type ConstructibleType } from './availability';
import { placeBuilding } from './building';
import { checkConstruction, constructibleTiles, constructionOf } from './construction';
import { buildingAt, buildingsOf } from './queries';

const WIDE = Array.from({ length: 24 }, (_, y) =>
  y === 0 ? 'B' + '.'.repeat(39) : y === 23 ? '.'.repeat(39) + 'R' : '.'.repeat(40),
);

/** An open map with a finished camp centre at 10..12 × 8..10 and a fuel plant at 14..15 × 8..9. */
function setUp(rows: string[] = WIDE) {
  const state = missionOn(...rows);
  const centre = placeBuilding(state, 'campCentre', 'blue', 10, 8, { finished: true });
  placeBuilding(state, 'fuelPlant', 'blue', 14, 8, { finished: true });
  return { state, centre };
}

const construct = (
  type: ConstructibleType,
  x: number,
  y: number,
  faction: Faction = 'blue',
): Command => ({
  type: 'construct',
  faction,
  buildingType: type,
  x,
  y,
});
const cancel = (buildingId: number, faction: Faction = 'blue'): Command => ({
  type: 'cancelConstruction',
  faction,
  buildingId,
});

const substrate = (state: MissionState) => state.resources.blue.substrate;
const ticksOf = (state: MissionState, count: number) => {
  for (let i = 0; i < count; i++) tick(state);
};
const buildTicks = (type: BuildingType) => secondsToTicks(VALUES.buildings[type].buildTime);

describe('starting a building (AC-ECO-001.2, AC-BLD-002.5)', () => {
  it('takes the full cost at once and places an unfinished building', () => {
    const { state, centre } = setUp();
    tick(state, [construct('barracks', 14, 11)]);
    expect(substrate(state)).toBe(VALUES.start.substrate - VALUES.buildings.barracks.substrate);
    expect(state.resources.blue.water).toBe(VALUES.start.water);
    const barracks = buildingAt(state, { x: 14, y: 11 });
    expect(barracks).toMatchObject({
      type: 'barracks',
      faction: 'blue',
      x: 14,
      y: 11,
      finished: false,
      campId: centre.id,
      health: VALUES.buildings.barracks.health,
    });
    expect(isBlocked(state.blocked, 15, 12)).toBe(true);
    expect(isBlocked(state.blocked, 16, 12)).toBe(false);
  });

  it('is refused if the player cannot afford it, and nothing changes', () => {
    const { state } = setUp();
    state.resources.blue.substrate = VALUES.buildings.barracks.substrate - 1;
    const version = state.blocked.version;
    tick(state, [construct('barracks', 14, 11)]);
    expect(substrate(state)).toBe(VALUES.buildings.barracks.substrate - 1);
    expect(buildingsOf(state, 'blue', 'barracks')).toEqual([]);
    expect(state.blocked.version).toBe(version);
  });

  it('can be afforded with exactly the cost', () => {
    const { state } = setUp();
    state.resources.blue.substrate = VALUES.buildings.barracks.substrate;
    tick(state, [construct('barracks', 14, 11)]);
    expect(substrate(state)).toBe(0);
    expect(buildingsOf(state, 'blue', 'barracks')).toHaveLength(1);
  });

  it('is refused if the building is not available yet', () => {
    const { state } = setUp();
    tick(state, [construct('gunTurret', 14, 11), construct('vehicleFactory', 18, 11)]);
    expect(buildingsOf(state, 'blue').map(({ type }) => type)).toEqual(['campCentre', 'fuelPlant']);
    expect(substrate(state)).toBe(VALUES.start.substrate);
  });

  it('is refused if the place is not allowed', () => {
    const { state } = setUp();
    // Too far, on top of another building, and a pump away from ice.
    tick(state, [
      construct('barracks', 30, 11),
      construct('barracks', 14, 8),
      construct('waterPump', 14, 11),
    ]);
    expect(buildingsOf(state, 'blue')).toHaveLength(2);
    expect(substrate(state)).toBe(VALUES.start.substrate);
  });

  it('is refused for a camp centre, which only deploying makes', () => {
    const { state } = setUp();
    tick(state, [
      { ...construct('barracks', 14, 11), buildingType: 'campCentre' } as unknown as Command,
    ]);
    expect(buildingsOf(state, 'blue', 'campCentre')).toHaveLength(1);
  });

  it('moves units aside (AC-BLD-002.8)', () => {
    const { state } = setUp();
    const unit = createUnit(state, 'mainTank', 'red', 14.5, 11.5);
    tick(state, [construct('barracks', 14, 11)]);
    expect(buildingAt(state, { x: 14, y: 11 })).toBeDefined();
    const tile = { x: Math.floor(unit.x), y: Math.floor(unit.y) };
    expect(buildingAt(state, tile)).toBeUndefined();
  });

  it('is ignored for a faction without a camp centre', () => {
    const { state } = setUp();
    tick(state, [construct('fuelPlant', 14, 11, 'red')]);
    expect(buildingsOf(state, 'red')).toEqual([]);
    expect(state.resources.red.substrate).toBe(VALUES.start.substrate);
  });
});

describe('one at a time (AC-BLD-002.6)', () => {
  it('refuses a second order near the same camp centre while the first rises', () => {
    const { state } = setUp();
    tick(state, [construct('barracks', 14, 11), construct('fuelPlant', 18, 8)]);
    expect(buildingsOf(state, 'blue', 'barracks')).toHaveLength(1);
    expect(buildingsOf(state, 'blue', 'fuelPlant')).toHaveLength(1);
    expect(substrate(state)).toBe(VALUES.start.substrate - VALUES.buildings.barracks.substrate);
  });

  it('allows the next one when the first is finished', () => {
    const { state } = setUp();
    tick(state, [construct('barracks', 14, 11)]);
    ticksOf(state, buildTicks('barracks'));
    expect(buildingsOf(state, 'blue', 'barracks')[0]?.finished).toBe(true);
    tick(state, [construct('substrateRefinery', 18, 8)]);
    expect(buildingsOf(state, 'blue', 'substrateRefinery')).toHaveLength(1);
  });

  it('allows the next one when the first is cancelled', () => {
    const { state } = setUp();
    tick(state, [construct('barracks', 14, 11)]);
    const [barracks] = buildingsOf(state, 'blue', 'barracks');
    tick(state, [cancel(barracks?.id ?? 0), construct('fuelPlant', 18, 8)]);
    expect(buildingsOf(state, 'blue', 'barracks')).toEqual([]);
    expect(buildingsOf(state, 'blue', 'fuelPlant')).toHaveLength(2);
  });

  it('lets each camp centre construct its own building', () => {
    const { state } = setUp();
    placeBuilding(state, 'campCentre', 'blue', 30, 8, { finished: true });
    tick(state, [construct('barracks', 14, 11), construct('barracks', 31, 12)]);
    expect(buildingsOf(state, 'blue', 'barracks')).toHaveLength(2);
    // A third near the first camp centre has to wait.
    tick(state, [construct('barracks', 18, 8)]);
    expect(buildingsOf(state, 'blue', 'barracks')).toHaveLength(2);
  });

  it("gives a building to the nearest camp centre whose area holds it, which is the one that's busy", () => {
    const { state, centre } = setUp();
    placeBuilding(state, 'campCentre', 'blue', 24, 8, { finished: true });
    // Held by both areas, but nearer to the first one.
    tick(state, [construct('barracks', 17, 11)]);
    const [barracks] = buildingsOf(state, 'blue', 'barracks');
    expect(barracks?.campId).toBe(centre.id);
    // Both could hold this too, but the nearest is busy, so it is refused although the other is free.
    tick(state, [construct('fuelPlant', 17, 8)]);
    expect(buildingsOf(state, 'blue', 'fuelPlant')).toHaveLength(1);
    // The second camp centre is free for something that is nearer to it.
    tick(state, [construct('fuelPlant', 21, 8)]);
    expect(buildingsOf(state, 'blue', 'fuelPlant')).toHaveLength(2);
    // The refused place was fine, and is allowed once the nearest is free again.
    tick(state, [cancel(barracks?.id ?? 0), construct('fuelPlant', 17, 8)]);
    expect(buildingAt(state, { x: 17, y: 8 })?.campId).toBe(centre.id);
  });

  it("doesn't count a stalled building of a lost camp centre", () => {
    const { state, centre } = setUp();
    tick(state, [construct('barracks', 14, 11)]);
    centre.health = 0;
    placeBuilding(state, 'campCentre', 'blue', 20, 12, { finished: true });
    ticksOf(state, 2);
    tick(state, [construct('fuelPlant', 22, 9)]);
    expect(buildingsOf(state, 'blue', 'fuelPlant')).toHaveLength(2);
  });
});

describe('rising (AC-BLD-002.5)', () => {
  it('finishes after its build time, and not before', () => {
    const { state } = setUp();
    tick(state, [construct('barracks', 14, 11)]);
    const [barracks] = buildingsOf(state, 'blue', 'barracks');
    const total = buildTicks('barracks');
    // The tick that started it counted as the first.
    ticksOf(state, total - 2);
    expect(barracks?.finished).toBe(false);
    tick(state);
    expect(barracks?.finished).toBe(true);
    expect(barracks?.builtTicks).toBe(total);
  });

  it('can be damaged while it rises, and is destroyed at zero health', () => {
    const { state } = setUp();
    tick(state, [construct('barracks', 14, 11)]);
    const [barracks] = buildingsOf(state, 'blue', 'barracks');
    if (!barracks) throw new Error('no barracks');
    barracks.health -= 100;
    tick(state);
    expect(barracks.health).toBe(VALUES.buildings.barracks.health - 100);
    expect(barracks.finished).toBe(false);
    barracks.health = 0;
    tick(state);
    expect(buildingsOf(state, 'blue', 'barracks')).toEqual([]);
    expect(isBlocked(state.blocked, 14, 11)).toBe(false);
  });
});

describe('cancelling (AC-BLD-002.7, AC-BLD-001.3)', () => {
  it('removes an unfinished building, frees its tiles and returns its full cost', () => {
    const { state } = setUp();
    tick(state, [construct('barracks', 14, 11)]);
    const [barracks] = buildingsOf(state, 'blue', 'barracks');
    ticksOf(state, 5);
    tick(state, [cancel(barracks?.id ?? 0)]);
    expect(buildingsOf(state, 'blue', 'barracks')).toEqual([]);
    expect(substrate(state)).toBe(VALUES.start.substrate);
    expect(isBlocked(state.blocked, 14, 11)).toBe(false);
    expect(isBlocked(state.blocked, 15, 12)).toBe(false);
  });

  it('is refused for a finished building', () => {
    const { state } = setUp();
    const [plant] = buildingsOf(state, 'blue', 'fuelPlant');
    tick(state, [cancel(plant?.id ?? 0)]);
    expect(buildingsOf(state, 'blue', 'fuelPlant')).toHaveLength(1);
    expect(substrate(state)).toBe(VALUES.start.substrate);
  });

  it("is refused for another faction's building", () => {
    const { state } = setUp();
    tick(state, [construct('barracks', 14, 11)]);
    const [barracks] = buildingsOf(state, 'blue', 'barracks');
    tick(state, [cancel(barracks?.id ?? 0, 'red')]);
    expect(buildingsOf(state, 'blue', 'barracks')).toHaveLength(1);
  });

  it('is refused for a camp centre that is still deploying', () => {
    const state = missionOn(...WIDE);
    const camp = createUnit(state, 'mobileCamp', 'blue', 10.5, 8.5);
    tick(state, [{ type: 'deploy', faction: 'blue', unitIds: [camp.id] }]);
    const [centre] = buildingsOf(state, 'blue', 'campCentre');
    expect(centre?.finished).toBe(false);
    tick(state, [cancel(centre?.id ?? 0)]);
    expect(buildingsOf(state, 'blue', 'campCentre')).toHaveLength(1);
    expect(state.units.some(({ type }) => type === 'mobileCamp')).toBe(false);
  });

  it('ignores a building that is gone', () => {
    const { state } = setUp();
    tick(state, [cancel(9999)]);
    expect(substrate(state)).toBe(VALUES.start.substrate);
  });

  it('returns the cost once, even if asked twice', () => {
    const { state } = setUp();
    tick(state, [construct('barracks', 14, 11)]);
    const [barracks] = buildingsOf(state, 'blue', 'barracks');
    tick(state, [cancel(barracks?.id ?? 0), cancel(barracks?.id ?? 0)]);
    expect(substrate(state)).toBe(VALUES.start.substrate);
  });
});

describe('the refinery (AC-BLD-002.9)', () => {
  it('comes with one harvester, next to it, when it is finished', () => {
    const { state } = setUp();
    tick(state, [construct('substrateRefinery', 14, 11)]);
    expect(state.units.filter(({ type }) => type === 'harvester')).toEqual([]);
    ticksOf(state, buildTicks('substrateRefinery'));
    const harvesters = state.units.filter(({ type }) => type === 'harvester');
    expect(harvesters).toHaveLength(1);
    const [harvester] = harvesters;
    expect(harvester?.faction).toBe('blue');
    const tile = { x: Math.floor(harvester?.x ?? 0), y: Math.floor(harvester?.y ?? 0) };
    expect(buildingAt(state, tile)).toBeUndefined();
    // A refinery takes 3 × 2 tiles at 14..16 × 11..12.
    expect(tile.x).toBeGreaterThanOrEqual(13);
    expect(tile.x).toBeLessThanOrEqual(17);
    expect(tile.y).toBeGreaterThanOrEqual(10);
    expect(tile.y).toBeLessThanOrEqual(13);
  });

  it('comes only once, and not for other buildings', () => {
    const { state } = setUp();
    tick(state, [construct('substrateRefinery', 14, 11)]);
    ticksOf(state, buildTicks('substrateRefinery') + 20);
    expect(state.units.filter(({ type }) => type === 'harvester')).toHaveLength(1);
    tick(state, [construct('barracks', 18, 8)]);
    ticksOf(state, buildTicks('barracks'));
    expect(state.units.filter(({ type }) => type === 'harvester')).toHaveLength(1);
  });

  it('stands on a free tile when other buildings are next to the refinery', () => {
    const { state } = setUp();
    placeBuilding(state, 'barracks', 'red', 13, 13, { finished: true });
    placeBuilding(state, 'barracks', 'red', 17, 11, { finished: true });
    tick(state, [construct('substrateRefinery', 14, 11)]);
    ticksOf(state, buildTicks('substrateRefinery'));
    const harvester = state.units.find(({ type }) => type === 'harvester');
    expect(harvester).toBeDefined();
    const tile = { x: Math.floor(harvester?.x ?? 0), y: Math.floor(harvester?.y ?? 0) };
    expect(isBlocked(state.blocked, tile.x, tile.y)).toBe(false);
  });

  it('never leaves the harvester in a pocket that the refinery cuts off', () => {
    // A pocket of 3 × 2 tiles at 14..16 × 13..14, open only at the top.
    const rows = WIDE.map((row, y) => {
      if (y === 13 || y === 14) return row.slice(0, 13) + '#...#' + row.slice(18);
      return y === 15 ? row.slice(0, 13) + '#####' + row.slice(18) : row;
    });
    const { state } = setUp(rows);
    tick(state, [construct('substrateRefinery', 14, 11)]);
    ticksOf(state, buildTicks('substrateRefinery'));
    const harvester = state.units.find(({ type }) => type === 'harvester');
    if (!harvester) throw new Error('no harvester');
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [harvester.id], x: 30.5, y: 12.5 }]);
    ticksOf(state, 1200);
    expect(Math.hypot(harvester.x - 30.5, harvester.y - 12.5)).toBeLessThan(1);
  });

  it('puts the harvester further away when everything next to the refinery is taken', () => {
    const { state } = setUp();
    placeBuilding(state, 'substrateRefinery', 'blue', 14, 11, { finished: false });
    // Nothing is free within 5 tiles of it.
    for (let y = 6; y <= 17; y++) {
      for (let x = 9; x <= 21; x++) {
        if (!isBlocked(state.blocked, x, y)) {
          blockRect(state.blocked, { x, y, width: 1, height: 1 });
        }
      }
    }
    ticksOf(state, buildTicks('substrateRefinery'));
    expect(state.units.filter(({ type }) => type === 'harvester')).toHaveLength(1);
  });

  it('gives no harvester if it is destroyed on the tick it would finish', () => {
    const { state } = setUp();
    tick(state, [construct('substrateRefinery', 14, 11)]);
    const [refinery] = buildingsOf(state, 'blue', 'substrateRefinery');
    if (!refinery) throw new Error('no refinery');
    ticksOf(state, buildTicks('substrateRefinery') - 2);
    refinery.health = 0;
    tick(state);
    expect(state.units).toEqual([]);
  });
});

describe('losing the camp centre (AC-BLD-004.3)', () => {
  it('allows nothing new in its area, unless another camp centre covers it', () => {
    const { state, centre } = setUp();
    placeBuilding(state, 'campCentre', 'blue', 20, 8, { finished: true });
    centre.health = 0;
    tick(state);
    expect(buildingsOf(state, 'blue', 'campCentre')).toHaveLength(1);
    // Covered by no camp centre now.
    tick(state, [construct('barracks', 3, 8)]);
    expect(buildingsOf(state, 'blue', 'barracks')).toEqual([]);
    // Covered by the other one.
    tick(state, [construct('barracks', 24, 8)]);
    expect(buildingsOf(state, 'blue', 'barracks')).toHaveLength(1);
  });

  it('lets the finished buildings keep working', () => {
    const { state, centre } = setUp();
    centre.health = 0;
    tick(state);
    expect(buildingsOf(state, 'blue', 'campCentre')).toEqual([]);
    const { production } = fuelBalance(state, buildingsOf(state, 'blue'), 1);
    expect(production).toBe(VALUES.buildings.fuelPlant.fuelProduced);
    expect(availability(state, 'blue', 'barracks').available).toBe(true);
  });

  it("doesn't finish a building on the tick its camp centre is destroyed", () => {
    const { state, centre } = setUp();
    tick(state, [construct('barracks', 14, 11)]);
    const [barracks] = buildingsOf(state, 'blue', 'barracks');
    ticksOf(state, buildTicks('barracks') - 2);
    centre.health = 0;
    tick(state);
    expect(barracks?.finished).toBe(false);
  });

  it('makes a building that was rising for it stop rising, and stay unfinished', () => {
    const { state, centre } = setUp();
    tick(state, [construct('barracks', 14, 11)]);
    const [barracks] = buildingsOf(state, 'blue', 'barracks');
    ticksOf(state, 10);
    centre.health = 0;
    tick(state);
    const built = barracks?.builtTicks;
    ticksOf(state, buildTicks('barracks'));
    expect(barracks?.builtTicks).toBe(built);
    expect(barracks?.finished).toBe(false);
    expect(buildingsOf(state, 'blue', 'barracks')).toContain(barracks);
  });

  it('can still cancel a stalled building', () => {
    const { state, centre } = setUp();
    tick(state, [construct('barracks', 14, 11)]);
    const [barracks] = buildingsOf(state, 'blue', 'barracks');
    centre.health = 0;
    tick(state);
    tick(state, [cancel(barracks?.id ?? 0)]);
    expect(substrate(state)).toBe(VALUES.start.substrate);
  });
});

describe('checking a construction before it is ordered', () => {
  const refusalAt = (state: MissionState, type: ConstructibleType, x: number, y: number) =>
    checkConstruction(state, 'blue', type, x, y).refusal;

  it('refuses nothing where the command would start the building, and changes nothing', () => {
    const { state, centre } = setUp();
    const before = JSON.stringify(state);
    const { refusal, place } = checkConstruction(state, 'blue', 'barracks', 14, 11);
    expect(refusal).toBeNull();
    expect(place).toMatchObject({ allowed: true, campId: centre.id });
    expect(JSON.stringify(state)).toBe(before);
  });

  it('says why a building would be refused', () => {
    const { state } = setUp();
    expect(refusalAt(state, 'gunTurret', 14, 11)).toBe('unavailable');
    expect(refusalAt(state, 'barracks', 14, 8)).toBe('occupied');
    expect(refusalAt(state, 'barracks', 35, 18)).toBe('outOfArea');
    state.resources.blue.substrate = 0;
    expect(refusalAt(state, 'barracks', 14, 11)).toBe('cost');
    tick(state);
    state.resources.blue.substrate = 1000;
    tick(state, [construct('barracks', 14, 11)]);
    expect(refusalAt(state, 'barracks', 17, 11)).toBe('busy');
  });
});

describe('what a camp centre is constructing (AC-BLD-002.11)', () => {
  it('is the unfinished building that belongs to it, or nothing', () => {
    const { state, centre } = setUp();
    expect(constructionOf(state, centre.id)).toBeUndefined();
    tick(state, [construct('barracks', 14, 11)]);
    const [barracks] = buildingsOf(state, 'blue', 'barracks');
    expect(constructionOf(state, centre.id)).toBe(barracks);
  });

  it('is nothing for another camp centre', () => {
    const { state } = setUp();
    const other = placeBuilding(state, 'campCentre', 'blue', 30, 8, { finished: true });
    tick(state, [construct('barracks', 14, 11)]);
    expect(constructionOf(state, other.id)).toBeUndefined();
  });

  it('is nothing once the building is finished, cancelled or destroyed', () => {
    const { state, centre } = setUp();
    tick(state, [construct('barracks', 14, 11)]);
    const [barracks] = buildingsOf(state, 'blue', 'barracks');
    if (!barracks) throw new Error('no barracks');
    barracks.health = 0;
    expect(constructionOf(state, centre.id)).toBeUndefined();
    barracks.health = 1;
    tick(state, [cancel(barracks.id)]);
    expect(constructionOf(state, centre.id)).toBeUndefined();
    tick(state, [construct('fuelPlant', 18, 8)]);
    ticksOf(state, buildTicks('fuelPlant'));
    expect(constructionOf(state, centre.id)).toBeUndefined();
  });

  it('agrees with the refusal that the camp centre is busy, also with two camp centres', () => {
    const { state, centre } = setUp();
    const other = placeBuilding(state, 'campCentre', 'blue', 30, 8, { finished: true });
    tick(state, [construct('barracks', 14, 11)]);
    expect(constructionOf(state, centre.id)).toBeDefined();
    expect(checkConstruction(state, 'blue', 'fuelPlant', 18, 8).refusal).toBe('busy');
    expect(constructionOf(state, other.id)).toBeUndefined();
    expect(checkConstruction(state, 'blue', 'fuelPlant', 31, 12).refusal).toBeNull();
  });
});

describe('the tiles where a building can be constructed now (AC-BLD-002.13, D-22.9)', () => {
  /** Two camp centres whose areas overlap at columns 14..20, and a barracks for the turret. */
  function twoCamps() {
    const { state, centre } = setUp();
    const second = placeBuilding(state, 'campCentre', 'blue', 22, 8, { finished: true });
    placeBuilding(state, 'barracks', 'blue', 4, 8, { finished: true });
    state.resources.blue.substrate = 10_000;
    return { state, centre, second };
  }
  /** A gun turret takes one tile, so its places are the tiles themselves. */
  const placesFor = (state: MissionState) =>
    state.map.tiles
      .map((_, index) => ({ x: index % state.map.width, y: Math.floor(index / state.map.width) }))
      .filter(({ x, y }) => checkConstruction(state, 'blue', 'gunTurret', x, y).refusal === null);

  it('leave out the places that belong to a busy camp centre, also where areas overlap', () => {
    const { state } = twoCamps();
    tick(state, [construct('barracks', 7, 12)]);
    const tiles = constructibleTiles(state, 'blue', 'gunTurret');
    // In both areas: 15 is nearer to the busy camp centre, and 19 to the other one.
    expect(tiles).not.toContainEqual({ x: 15, y: 12 });
    expect(tiles).toContainEqual({ x: 19, y: 12 });
    expect(tiles).toEqual(placesFor(state));
  });

  it('leave out those of a camp centre that the caller knows to be busy', () => {
    const { state, second } = twoCamps();
    const tiles = constructibleTiles(state, 'blue', 'gunTurret', [second.id]);
    expect(tiles).toContainEqual({ x: 15, y: 12 });
    expect(tiles).not.toContainEqual({ x: 19, y: 12 });
  });

  it("don't depend on the price", () => {
    const { state } = twoCamps();
    const before = constructibleTiles(state, 'blue', 'gunTurret');
    expect(before).toEqual(placesFor(state));
    state.resources.blue.substrate = 0;
    expect(constructibleTiles(state, 'blue', 'gunTurret')).toEqual(before);
  });
});

describe('a building that the mission does not offer (AC-TUT-001.2)', () => {
  it('is not constructed, and one that is offered is', () => {
    const { state } = setUp();
    state.canMake.buildings = ['fuelPlant'];
    const before = state.buildings.length;
    const paid = substrate(state);
    expect(checkConstruction(state, 'blue', 'barracks', 14, 11).refusal).toBe('unavailable');
    tick(state, [construct('barracks', 14, 11)]);
    expect(state.buildings).toHaveLength(before);
    expect(substrate(state)).toBe(paid);

    expect(checkConstruction(state, 'blue', 'fuelPlant', 14, 11).refusal).toBeNull();
    tick(state, [construct('fuelPlant', 14, 11)]);
    expect(state.buildings).toHaveLength(before + 1);
  });
});

describe('telling that construction began (AC-SND-001.1)', () => {
  const began = (state: MissionState) =>
    state.events.filter(({ type }) => type === 'constructionBegan');

  it('says so once, in the tick in which it begins, with the middle of the building', () => {
    const { state } = setUp();
    tick(state, [construct('barracks', 14, 11)]);
    const { width, height } = VALUES.buildings.barracks.size;
    expect(began(state)).toEqual([
      {
        type: 'constructionBegan',
        buildingType: 'barracks',
        faction: 'blue',
        x: 14 + width / 2,
        y: 11 + height / 2,
      },
    ]);
    for (let i = 0; i <= buildTicks('barracks'); i++) {
      tick(state);
      expect(began(state)).toEqual([]);
    }
    expect(buildingAt(state, { x: 14, y: 11 })?.finished).toBe(true);
  });

  it('says nothing if the place is refused', () => {
    const { state } = setUp();
    // On the camp centre.
    tick(state, [construct('barracks', 10, 8)]);
    expect(began(state)).toEqual([]);
  });
});
