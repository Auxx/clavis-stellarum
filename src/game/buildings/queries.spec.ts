import { describe, expect, it } from 'vitest';
import type { Faction } from '../faction';
import type { MissionState } from '../mission';
import { missionOn } from '../testing/units';
import type { BuildingType } from '../values';
import { type Building, placeBuilding } from './building';
import { buildingAt, buildingsOf, nearestBuilding } from './queries';

function mission(): MissionState {
  return missionOn(
    'B...................',
    ...Array<string>(8).fill('.'.repeat(20)),
    '.R..................',
  );
}

function place(
  state: MissionState,
  type: BuildingType,
  x: number,
  y: number,
  faction: Faction = 'blue',
): Building {
  return placeBuilding(state, type, faction, x, y, { finished: true });
}

describe('buildingAt', () => {
  it('finds a building of either faction on each of its tiles, and nothing beside them', () => {
    const state = mission();
    const refinery = place(state, 'substrateRefinery', 4, 3);
    const turret = place(state, 'gunTurret', 7, 3, 'red');
    const found: string[] = [];
    for (let y = 0; y < state.map.height; y++) {
      for (let x = 0; x < state.map.width; x++) {
        const building = buildingAt(state, { x, y });
        if (building === refinery) found.push(`refinery ${x},${y}`);
        else if (building === turret) found.push(`turret ${x},${y}`);
        else expect(building).toBeUndefined();
      }
    }
    expect(found).toEqual([
      'refinery 4,3',
      'refinery 5,3',
      'refinery 6,3',
      'turret 7,3',
      'refinery 4,4',
      'refinery 5,4',
      'refinery 6,4',
    ]);
  });
});

describe('buildingsOf', () => {
  it("gives one faction's buildings, all of them or those of one type", () => {
    const state = mission();
    const first = place(state, 'gunTurret', 2, 2);
    const barracks = place(state, 'barracks', 5, 2);
    const red = place(state, 'gunTurret', 8, 2, 'red');
    const second = place(state, 'gunTurret', 10, 2);
    expect(buildingsOf(state, 'blue')).toEqual([first, barracks, second]);
    expect(buildingsOf(state, 'blue', 'gunTurret')).toEqual([first, second]);
    expect(buildingsOf(state, 'red', 'gunTurret')).toEqual([red]);
    expect(buildingsOf(state, 'red', 'barracks')).toEqual([]);
  });
});

describe('nearestBuilding', () => {
  it('gives the nearest of a type, whichever was placed first', () => {
    const state = mission();
    const left = place(state, 'substrateRefinery', 1, 4);
    const right = place(state, 'substrateRefinery', 14, 4);
    place(state, 'barracks', 5, 4);
    const refineries = buildingsOf(state, 'blue', 'substrateRefinery');
    expect(nearestBuilding(refineries, { x: 6, y: 5 })).toBe(left);
    expect(nearestBuilding(refineries, { x: 12, y: 5 })).toBe(right);
  });

  it('measures to the edge, so a large building can be nearer than a small one', () => {
    const state = mission();
    place(state, 'gunTurret', 2, 4);
    const factory = place(state, 'vehicleFactory', 7, 3);
    // 2.2 tiles from the edge of the turret and 1.8 from the factory's, but nearer to the
    // turret's middle than to the factory's.
    expect(nearestBuilding(state.buildings, { x: 5.2, y: 4.5 })).toBe(factory);
  });

  it('gives the older of two that are equally near', () => {
    const state = mission();
    const first = place(state, 'gunTurret', 10, 4);
    place(state, 'gunTurret', 4, 4);
    expect(nearestBuilding(state.buildings, { x: 7.5, y: 4.5 })).toBe(first);
  });

  it('gives nothing if there are none', () => {
    expect(nearestBuilding([], { x: 1, y: 1 })).toBeUndefined();
  });
});
