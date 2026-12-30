import { describe, expect, it } from 'vitest';
import { footprintOf } from '../buildings/building';
import { harvesterLoadOf } from '../bonuses';
import { FACTIONS } from '../faction';
import { tilesOfRect } from '../map/map-checks';
import {
  MAP_OBJECT_KINDS,
  MAP_PROP_KINDS,
  objectTiles,
  propTiles,
  TileKind,
} from '../map/map-data';
import { isCalm, type Unit } from '../units/unit';
import {
  ALL_UNIT_TYPES,
  ANIMAL_TYPES,
  BUILDING_TYPES,
  CITY_BUILDING_TYPES,
  UNIT_TYPES,
} from '../values';
import { createArtwork, shownFactions } from './artwork';

/** The name below a unit. */
function nameOf(unit: Unit): string {
  if (unit.deployed) return 'deployedMech';
  return isCalm(unit) ? 'calmSlab' : unit.type;
}

describe.each(['wide', 'tall'] as const)('the artwork in a %s grid (REQ-APP-009)', (layout) => {
  const { state, labels } = createArtwork(layout, () => 3);
  const { map, units, buildings } = state;

  it('has every unit and finished building in all colours, and every animal', () => {
    const mechs = FACTIONS.map((faction) => `${faction} mech`);
    const expected = UNIT_TYPES.flatMap((type) =>
      shownFactions(type).map((faction) => `${faction} ${type}`),
    );
    const animals = ['wildlife nipper', 'wildlife slab', 'wildlife slab'];
    expect(units.map(({ faction, type }) => `${faction} ${type}`).sort()).toEqual(
      [...expected, ...mechs, ...animals].sort(),
    );
    expect(new Set(units.map(({ type }) => type))).toEqual(new Set(ALL_UNIT_TYPES));
    expect(buildings.map(({ faction, type }) => `${faction} ${type}`).sort()).toEqual(
      FACTIONS.flatMap((faction) =>
        BUILDING_TYPES.filter((type) => {
          if (type === 'headOffice') return faction === 'green';
          return faction === 'blue' || !CITY_BUILDING_TYPES.some((one) => one === type);
        }).map((type) => `${faction} ${type}`),
      ).sort(),
    );
    expect(buildings.every(({ finished }) => finished)).toBe(true);
  });

  it('has workers of those who can have them (AC-UNT-018.2)', () => {
    expect(shownFactions('workers')).toEqual(['blue', 'green']);
  });

  it('has a calm slab, and one that stands', () => {
    expect(units.filter(({ type }) => type === 'slab').map(isCalm)).toEqual([true, false]);
  });

  it('has a mech that walks and one that is deployed, in every colour (AC-UNT-011.8)', () => {
    const mechs = units.filter(({ type }) => type === 'mech');
    for (const deployed of [false, true]) {
      const some = mechs.filter((mech) => (mech.deployed !== undefined) === deployed);
      expect(some.map(({ faction }) => faction)).toEqual([...FACTIONS]);
    }
  });

  it('has harvesters that are full, and do nothing (AC-APP-009.4)', () => {
    const harvesters = units.filter(({ type }) => type === 'harvester');
    expect(harvesters).toHaveLength(FACTIONS.length);
    for (const { harvest, faction } of harvesters) {
      expect(harvest).toMatchObject({
        phase: 'stopped',
        load: harvesterLoadOf(state, faction),
      });
    }
  });

  it('has a nest, and every kind of object and prop', () => {
    expect(map.nests).toHaveLength(1);
    expect(map.objects.map(({ kind }) => kind)).toEqual([...MAP_OBJECT_KINDS]);
    expect(map.props.map(({ kind }) => kind)).toEqual([...MAP_PROP_KINDS]);
  });

  it('has the ruin of a head office beside the one that stands (AC-APP-009.2)', () => {
    const offices = buildings.filter(({ type }) => type === 'headOffice');
    expect(offices).toHaveLength(1);
    expect(state.ruins).toMatchObject([{ type: 'headOffice', faction: 'green', y: offices[0]?.y }]);
  });

  it('has only ground besides, up to its edge', () => {
    expect(map.openEdge).toBe(true);
    const thicket = map.tiles.filter((kind) => kind === TileKind.Thicket);
    expect(thicket.length).toBeGreaterThan(0);
    const others = map.tiles.filter(
      (kind) => kind !== TileKind.Ground && kind !== TileKind.Thicket,
    );
    expect(others).toHaveLength(map.nests.length + map.objects.flatMap(objectTiles).length);
  });

  it('puts no two things on the same tile', () => {
    const tiles = [
      ...units.map(({ x, y }) => ({ x: Math.floor(x), y: Math.floor(y) })),
      ...buildings.flatMap((building) => tilesOfRect(footprintOf(building))),
      ...state.ruins.flatMap((ruin) => tilesOfRect(footprintOf(ruin))),
      ...map.nests,
      ...map.objects.flatMap(objectTiles),
      ...map.props.flatMap(propTiles),
    ].map(({ x, y }) => `${x} ${y}`);
    expect(new Set(tiles).size).toBe(tiles.length);
  });

  it('names each thing once, below it (AC-APP-009.3)', () => {
    const names = labels.map(({ name }) => name);
    expect(new Set(names)).toEqual(
      new Set([
        ...UNIT_TYPES,
        ...ANIMAL_TYPES,
        'calmSlab',
        'deployedMech',
        'nest',
        'thicket',
        'ruin',
        ...BUILDING_TYPES,
        ...MAP_OBJECT_KINDS,
        ...MAP_PROP_KINDS,
      ]),
    );
    expect(new Set(names).size).toBe(names.length);
    const small = [
      ...units.map((unit) => ({ ...unit, type: nameOf(unit) })),
      ...map.nests.map(({ x, y }) => ({ type: 'nest', x: x + 0.5, y: y + 0.5 })),
      ...map.props.map((prop) => ({ ...prop, type: prop.kind })),
    ];
    for (const { name, x, y } of labels) {
      const same = small.filter(({ type }) => type === name);
      for (const one of same) expect(y - one.y).toBe(1.5);
      if (same.length > 0) {
        expect(same.reduce((sum, one) => sum + one.x, 0) / same.length).toBe(x);
      }
      const object = map.objects.find(({ kind }) => kind === name);
      if (object) {
        const tiles = objectTiles(object);
        expect(Math.max(...tiles.map((tile) => tile.y)) + 1).toBe(y);
        const xs = tiles.map((tile) => tile.x);
        expect((Math.min(...xs) + Math.max(...xs) + 1) / 2).toBe(x);
      }
      const pair = (
        name === 'ruin' ? state.ruins : buildings.filter(({ type }) => type === name)
      ).map(footprintOf);
      for (const { y: top, height } of pair) expect(top + height).toBe(y);
      if (pair.length === 0) continue;
      const left = Math.min(...pair.map((rect) => rect.x));
      const right = Math.max(...pair.map((rect) => rect.x + rect.width));
      expect((left + right) / 2).toBe(x);
    }
  });

  it('leaves room between the names of a row, and keeps them on the map', () => {
    for (const a of labels) {
      expect(a.x - a.width / 2).toBeGreaterThanOrEqual(0);
      expect(a.x + a.width / 2).toBeLessThanOrEqual(map.width);
      for (const b of labels) {
        if (a === b || a.y !== b.y) continue;
        expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual((a.width + b.width) / 2 - 1e-9);
      }
    }
  });
});
