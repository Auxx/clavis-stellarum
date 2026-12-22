import { describe, expect, it } from 'vitest';
import { queryRadius } from '../spatial-grid';
import { missionOn } from '../testing/units';
import { createUnit } from './unit';
import { indexUnits } from './unit-index';

describe('indexUnits', () => {
  it('finds units by id and by where they are now', () => {
    const state = missionOn('B.........', '.........R');
    const a = createUnit(state, 'mainTank', 'blue', 1.5, 0.5);
    const b = createUnit(state, 'mainTank', 'red', 8.5, 0.5);
    indexUnits(state);
    a.x = 7.5;
    state.units = [a];
    const index = indexUnits(state);
    const found: number[] = [];
    queryRadius(index.grid, 8, 0.5, 1, found);
    expect(found).toEqual([a.id]);
    expect(index.byId.get(a.id)).toBe(a);
    expect(index.byId.has(b.id)).toBe(false);
  });

  it('keeps missions apart and adds nothing to the mission state (A-1.9)', () => {
    const one = missionOn('B...', '...R');
    const other = missionOn('B...', '...R');
    const unit = createUnit(one, 'mainTank', 'blue', 1.5, 0.5);
    const keys = Object.keys(one);
    const index = indexUnits(one);
    expect(indexUnits(other).byId.size).toBe(0);
    expect(index.byId.get(unit.id)).toBe(unit);
    expect(Object.keys(one)).toEqual(keys);
  });
});
