import { placeBuilding } from '../../game/buildings/building';
import { missionOn } from '../../game/testing/units';
import { createUnit } from '../../game/units/unit';
import { deployPreviewOf, mechPreviewOf } from './deploy-preview';

const OPEN = ['B'.padEnd(40, '.'), ...Array<string>(38).fill('.'.repeat(40)), '.'.repeat(39) + 'R'];

describe('deployPreviewOf', () => {
  function setUp(x: number, y: number) {
    const state = missionOn(...OPEN);
    const camp = createUnit(state, 'mobileCamp', 'blue', x, y);
    return { state, camp };
  }

  it('shows the 3 × 3 tiles and the area 8 tiles round them (AC-BLD-001.1)', () => {
    const { state, camp } = setUp(20.5, 20.5);
    const preview = deployPreviewOf(state, camp.id);
    expect(preview?.fits).toBe(true);
    expect(preview?.overlay.tiles).toHaveLength(9);
    expect(preview?.overlay.tiles.every(({ allowed }) => allowed)).toBe(true);
    expect(preview?.overlay.tiles[0]).toEqual({ x: 19, y: 19, allowed: true });
    expect(preview?.overlay.area).toEqual({ x: 11, y: 11, width: 19, height: 19 });
  });

  it('marks the tiles that are in the way (AC-BLD-001.2)', () => {
    const { state, camp } = setUp(20.5, 20.5);
    placeBuilding(state, 'gunTurret', 'red', 21, 19, { finished: false });
    const preview = deployPreviewOf(state, camp.id);
    expect(preview?.fits).toBe(false);
    expect(preview?.overlay.tiles.filter(({ allowed }) => !allowed)).toEqual([
      { x: 21, y: 19, allowed: false },
    ]);
  });

  it('marks only the tiles of ice in the way, and allows them again once the camp is off them (D-18.8)', () => {
    const state = missionOn(
      ...OPEN.map((row, y) =>
        y === 19
          ? row.slice(0, 19) + 'i' + row.slice(20)
          : y === 20
            ? row.slice(0, 20) + 'i' + row.slice(21)
            : row,
      ),
    );
    const camp = createUnit(state, 'mobileCamp', 'blue', 20.5, 20.5);
    const preview = deployPreviewOf(state, camp.id);
    expect(preview?.fits).toBe(false);
    expect(preview?.overlay.tiles.filter(({ allowed }) => !allowed)).toEqual([
      { x: 19, y: 19, allowed: false },
      { x: 20, y: 20, allowed: false },
    ]);
    expect(preview?.overlay.tiles.filter(({ allowed }) => allowed)).toHaveLength(7);

    camp.x = 30.5;
    camp.y = 30.5;
    expect(deployPreviewOf(state, camp.id)).toMatchObject({ fits: true });
    expect(deployPreviewOf(state, camp.id)?.overlay.tiles.every(({ allowed }) => allowed)).toBe(
      true,
    );
  });

  it('marks every tile where the camp centre would cut the map in two (AC-BLD-002.10)', () => {
    // The only way between the two halves is 3 tiles wide.
    const wall = '#'.repeat(18) + '...' + '#'.repeat(19);
    const state = missionOn(...OPEN.map((row, y) => (y === 20 ? wall : row)));
    const camp = createUnit(state, 'mobileCamp', 'blue', 19.5, 20.5);
    const preview = deployPreviewOf(state, camp.id);
    expect(preview?.fits).toBe(false);
    expect(preview?.overlay.tiles).toHaveLength(9);
    expect(preview?.overlay.tiles.some(({ allowed }) => allowed)).toBe(false);
  });

  it('marks tiles off the map, and keeps the area on it', () => {
    const { state, camp } = setUp(0.5, 0.5);
    const preview = deployPreviewOf(state, camp.id);
    expect(preview?.fits).toBe(false);
    expect(preview?.overlay.tiles.filter(({ allowed }) => !allowed)).toHaveLength(5);
    expect(preview?.overlay.area).toEqual({ x: 0, y: 0, width: 10, height: 10 });
  });

  it('is nothing for a unit that is gone or no camp', () => {
    const { state } = setUp(20.5, 20.5);
    const tank = createUnit(state, 'mainTank', 'blue', 5.5, 5.5);
    expect(deployPreviewOf(state, tank.id)).toBeUndefined();
    expect(deployPreviewOf(state, 999)).toBeUndefined();
  });
});

describe('mechPreviewOf (AC-UNT-011.2, 011.3)', () => {
  it('shows the tile of each mech, with a border of its own, and no area', () => {
    const state = missionOn(...OPEN);
    const mechs = [20.2, 25.9].map((x) => createUnit(state, 'mech', 'blue', x, 20.5));
    expect(mechPreviewOf(state, mechs)).toEqual({
      overlay: {
        tiles: [
          { x: 20, y: 20, allowed: true },
          { x: 25, y: 20, allowed: true },
        ],
        area: undefined,
        apart: true,
      },
      fits: true,
    });
  });

  it('marks those that cannot, and fits as long as one can', () => {
    const state = missionOn(
      ...OPEN.map((row, y) => (y === 20 ? row.slice(0, 20) + 'i'.repeat(19) + '.' : row)),
    );
    const onIce = createUnit(state, 'mech', 'blue', 25.5, 20.5);
    const free = createUnit(state, 'mech', 'blue', 10.5, 20.5);
    const both = mechPreviewOf(state, [onIce, free]);
    expect(both.overlay.tiles.map(({ allowed }) => allowed)).toEqual([false, true]);
    expect(both.fits).toBe(true);
    expect(mechPreviewOf(state, [onIce]).fits).toBe(false);
  });
});
