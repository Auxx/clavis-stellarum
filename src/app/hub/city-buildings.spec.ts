import { buildingStatesOf, NO_BUILDINGS, sameBuildings } from './city-buildings';

describe('buildingStatesOf', () => {
  it('shows the building of this visit under construction, and those before it finished (AC-HUB-007.2)', () => {
    expect(buildingStatesOf([], null)).toEqual({
      clinic: 'empty',
      workshop: 'empty',
      market: 'empty',
    });
    expect(buildingStatesOf(['market'], 'clinic')).toEqual({
      clinic: 'underConstruction',
      workshop: 'empty',
      market: 'finished',
    });
    expect(buildingStatesOf(['market', 'clinic', 'workshop'], null)).toEqual({
      clinic: 'finished',
      workshop: 'finished',
      market: 'finished',
    });
  });
});

describe('sameBuildings', () => {
  it('compares the state of every building', () => {
    expect(sameBuildings(NO_BUILDINGS, buildingStatesOf([], null))).toBe(true);
    for (const id of ['clinic', 'workshop', 'market'] as const) {
      expect(sameBuildings(NO_BUILDINGS, buildingStatesOf([], id))).toBe(false);
      expect(sameBuildings(buildingStatesOf([id], null), buildingStatesOf([], id))).toBe(false);
    }
  });
});
