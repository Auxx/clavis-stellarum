import { TestBed } from '@angular/core/testing';
import { Texts } from '../i18n/texts';
import { CityBrush } from './city-brush';
import {
  buildingStatesOf,
  CITY_BUILDINGS,
  drawBuildingPicture,
  NO_BUILDINGS,
  sameBuildings,
} from './city-buildings';
import { cityTextOf } from './city-text';
import { project } from './perspective';
import { recordingContext } from './testing/recording-context';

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

describe('drawBuildingPicture', () => {
  it.each([
    ['clinic', 'CLINIC'],
    ['workshop', 'WORKSHOP'],
    ['market', 'MARKET'],
  ])('draws the finished %s in the middle, whole, at any size', (id, name) => {
    const building = CITY_BUILDINGS.find((other) => other.id === id);
    if (!building) throw new Error(`no ${id}`);
    const text = cityTextOf(TestBed.inject(Texts));
    for (const [width, height] of [
      [460, 230],
      [660, 240],
      [200, 400],
    ] as const) {
      const { context, steps, texts } = recordingContext();
      drawBuildingPicture(new CityBrush(context), building, text, width, height);
      expect(texts()).toEqual([name]);
      const [zoom, , , , left, top] = steps.find((step) => step.name === 'setTransform')
        ?.values as number[] as [number, number, number, number, number, number];
      const { x, z, w, h } = building;
      const onPicture = (at: readonly [number, number, number]) => {
        const point = project(...at);
        return { x: point.x * zoom + left, y: point.y * zoom + top };
      };
      const foot = onPicture([x, 0, z]);
      const roof = onPicture([x + w, h, z]);
      expect(foot.x).toBeGreaterThan(0);
      expect(foot.y).toBeLessThan(height);
      expect(roof.x).toBeLessThan(width);
      expect(roof.y).toBeGreaterThan(0);
      expect((foot.x + onPicture([x + w, 0, z]).x) / 2).toBeCloseTo(width / 2, 0);
    }
  });
});
