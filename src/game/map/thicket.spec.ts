import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import { canPlace } from '../buildings/placement';
import { createMission, tick } from '../mission';
import { createUnit } from '../units/unit';
import { loadMap } from './load-map';
import { isPassableTerrain, tileAt, TileKind } from './map-data';

/** A wall in the middle with one gap, of rock (`#`) or thicket (`t`), and a tank on either side. */
function battle(wall: '#' | 't') {
  const rows = Array.from({ length: 16 }, (_, y) => {
    const row = '.'.repeat(24).split('');
    if (y === 0) row[0] = 'B';
    if (y !== 14) row[12] = wall;
    return row.join('');
  });
  const state = createMission({
    scenario: { name: 'x', map: { name: 'x', rows }, units: [] },
    seed: 1,
  });
  placeBuilding(state, 'campCentre', 'blue', 5, 5, { finished: true });
  createUnit(state, 'mainTank', 'blue', 10.5, 5.5);
  createUnit(state, 'mainTank', 'red', 14.5, 5.5);
  const walker = createUnit(state, 'scoutVehicle', 'blue', 9.5, 2.5);
  return { state, walker };
}

describe('thicket (AC-MAP-005.2)', () => {
  it('is a tile of its own, beside rock on the same map', () => {
    const map = loadMap({ name: 'x', rows: ['Bt#.'] }, 1);
    expect([1, 2].map((x) => tileAt(map, x, 0))).toEqual([TileKind.Thicket, TileKind.Rock]);
    expect([0, 1, 2, 3].map((x) => isPassableTerrain(map, x, 0))).toEqual([
      true,
      false,
      false,
      true,
    ]);
  });

  it('blocks units and construction, and not sight or shots, exactly as rock does', () => {
    const [rock, thicket] = (['#', 't'] as const).map((wall) => {
      const { state, walker } = battle(wall);
      const redTank = state.units[1];
      const move = {
        type: 'move',
        faction: 'blue',
        unitIds: [walker.id],
        x: 20.5,
        y: 2.5,
      } as const;
      tick(state, [move]);
      for (let i = 0; i < 600; i++) {
        tick(state);
        expect(Math.floor(walker.x) === 12 && Math.floor(walker.y) !== 14).toBe(false);
      }
      // Only now, because nothing can go where nobody has looked.
      const place = canPlace(state, 'blue', 'fuelPlant', 11, 5);
      const { map, ...rest } = state;
      return { place, redTank, walker, seen: rest.vision.blue.revealed, rest, map };
    });
    if (!rock || !thicket) throw new Error('nothing played');
    // It got there through the gap, and the tanks fought over the wall.
    expect(thicket.walker.x).toBeGreaterThan(18);
    expect(thicket.redTank?.health).toBeLessThan(100);
    expect(thicket.place).toEqual(rock.place);
    expect(thicket.place).toMatchObject({
      reason: 'occupied',
      blocked: [
        { x: 12, y: 5 },
        { x: 12, y: 6 },
      ],
    });
    expect(thicket.rest).toEqual(rock.rest);
  });
});
