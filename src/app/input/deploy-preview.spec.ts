import { placeBuilding } from '../../game/buildings/building';
import { missionOn } from '../../game/testing/units';
import { createUnit } from '../../game/units/unit';
import { deployPreviewOf } from './deploy-preview';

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
