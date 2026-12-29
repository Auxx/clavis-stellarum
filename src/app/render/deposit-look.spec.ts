import { loadMap } from '../../game/map/load-map';
import { tileIndex } from '../../game/map/map-data';
import { DEPOSIT_ROWS } from '../../game/scenarios/fuel-rig';
import { VALUES } from '../../game/values';
import { DEPOSIT_STEPS, depositStep, depositTiles, showsFuel } from './deposit-look';

const { fuel } = VALUES.fuelDeposit;

function setUp() {
  const map = loadMap({ name: 'x', rows: [...DEPOSIT_ROWS, 'B.....'] }, 0);
  /** The tiles that show fuel with this share of it left. */
  const shown = (share: number) => {
    map.fuelLeft = fuel * share;
    return map.tiles.flatMap((_, index) => (showsFuel(map, index) ? [index] : []));
  };
  return { map, shown };
}

describe('how the fuel deposit shrinks (AC-BLD-010.5)', () => {
  it('goes in even steps from full to empty, and shows fuel until the last bit is gone', () => {
    const steps = [1, 0.95, 0.5, 0.0001, 0].map((share) => depositStep({ fuelLeft: fuel * share }));
    expect(steps).toEqual([DEPOSIT_STEPS, DEPOSIT_STEPS, 5, 1, 0]);
    expect(depositStep({ fuelLeft: null })).toBe(0);
  });

  it('takes the same share of its tiles with each step, and never gives one back', () => {
    const { map, shown } = setUp();
    let before = shown(1);
    expect(before).toHaveLength(depositTiles(map).size);
    for (let step = DEPOSIT_STEPS - 1; step >= 0; step--) {
      const now = shown(step / DEPOSIT_STEPS);
      expect(before.length - now.length).toBe(27 / DEPOSIT_STEPS);
      expect(before).toEqual(expect.arrayContaining(now));
      before = now;
    }
    expect(before).toEqual([]);
  });

  it('leaves the middle of each part for last', () => {
    const { map, shown } = setUp();
    const middles = [
      [1, 1],
      [4, 3],
      [2, 6],
    ] as const;
    const last = shown(0.4);
    for (const [x, y] of middles) expect(last).toContain(tileIndex(map, x, y));
  });
});
