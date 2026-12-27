import { TestBed } from '@angular/core/testing';
import { HUB_BUILDINGS } from '../../game/campaign/visit';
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

const EMPTY = { stage: 'empty', damaged: false };
const STARTED = { stage: 'underConstruction', damaged: false };
const FINISHED = { stage: 'finished', damaged: false };

describe('buildingStatesOf', () => {
  it('shows the building of this visit under construction, and those before it finished (AC-HUB-007.2, AC-HUB-011.1)', () => {
    expect(buildingStatesOf([], null)).toEqual({
      clinic: EMPTY,
      workshop: EMPTY,
      market: EMPTY,
      bar: EMPTY,
    });
    expect(buildingStatesOf(['market'], 'clinic')).toEqual({
      clinic: STARTED,
      workshop: EMPTY,
      market: FINISHED,
      bar: EMPTY,
    });
    expect(buildingStatesOf(['market', 'clinic', 'workshop'], 'bar')).toEqual({
      clinic: FINISHED,
      workshop: FINISHED,
      market: FINISHED,
      bar: STARTED,
    });
  });

  it('shows the upgrade of this visit under construction, and those before it finished (AC-HUB-010.5)', () => {
    const states = buildingStatesOf(['market', 'clinic', 'bar'], null, {
      upgrades: ['market'],
      upgrade: 'bar',
    });
    expect(states).toEqual({
      clinic: FINISHED,
      workshop: EMPTY,
      market: { stage: 'upgraded', damaged: false },
      bar: { stage: 'upgrading', damaged: false },
    });
  });

  it('shows what is damaged, with its upgrade (AC-HUB-012.4)', () => {
    const states = buildingStatesOf(['market', 'clinic'], 'bar', {
      upgrades: ['market'],
      damaged: ['clinic', 'market'],
    });
    expect(states.clinic).toEqual({ stage: 'finished', damaged: true });
    expect(states.market).toEqual({ stage: 'upgraded', damaged: true });
    expect(states.bar).toEqual(STARTED);
  });
});

describe('sameBuildings', () => {
  it('compares the state of every building', () => {
    expect(sameBuildings(NO_BUILDINGS, buildingStatesOf([], null))).toBe(true);
    for (const id of HUB_BUILDINGS) {
      const all = [
        buildingStatesOf([], null),
        buildingStatesOf([], id),
        buildingStatesOf([id], null),
        buildingStatesOf([id], null, { upgrade: id }),
        buildingStatesOf([id], null, { upgrades: [id] }),
        buildingStatesOf([id], null, { damaged: [id] }),
        buildingStatesOf([id], null, { upgrades: [id], damaged: [id] }),
      ];
      all.forEach((one, row) =>
        all.forEach((other, column) =>
          expect(sameBuildings(one, other), `${id}: ${row}, ${column}`).toBe(row === column),
        ),
      );
    }
  });
});

describe('drawBuildingPicture', () => {
  it.each([
    ['clinic', false, ['CLINIC']],
    ['workshop', false, ['WORKSHOP']],
    ['market', false, ['MARKET']],
    // Its sign has no words.
    ['bar', false, []],
    ['clinic', true, ['CLINIC']],
    ['workshop', true, ['WORKSHOP']],
    ['market', true, ['MARKET']],
    ['bar', true, []],
  ])('draws the %s in the middle, whole, at any size (upgraded: %s)', (id, upgraded, names) => {
    const building = CITY_BUILDINGS.find((other) => other.id === id);
    if (!building) throw new Error(`no ${id}`);
    const text = cityTextOf(TestBed.inject(Texts));
    for (const [width, height] of [
      [460, 230],
      [660, 240],
      [200, 400],
    ] as const) {
      const { context, steps, texts } = recordingContext();
      drawBuildingPicture(new CityBrush(context), building, upgraded, text, width, height);
      expect(texts()).toEqual(names);
      const [zoom, , , , left, top] = steps.find((step) => step.name === 'setTransform')
        ?.values as number[] as [number, number, number, number, number, number];
      const { x, z, w, h, part } = building;
      const onPicture = (at: readonly [number, number, number]) => {
        const point = project(...at);
        return { x: point.x * zoom + left, y: point.y * zoom + top };
      };
      const foot = onPicture([x, 0, z]);
      const roof = onPicture([x + w, h, z]);
      const added = upgraded ? onPicture([part.x + part.w, part.to, part.z]) : roof;
      expect(foot.x).toBeGreaterThan(0);
      expect(foot.y).toBeLessThan(height);
      for (const corner of [roof, added]) {
        expect(corner.x).toBeLessThan(width);
        expect(corner.y).toBeGreaterThan(0);
      }
      expect((foot.x + onPicture([x + w, 0, z]).x) / 2).toBeCloseTo(width / 2, 0);
    }
  });
  it('shows on the picture of an upgrade what is added (AC-HUB-010.4)', () => {
    const text = cityTextOf(TestBed.inject(Texts));
    for (const building of CITY_BUILDINGS) {
      const [plain, upgraded] = [false, true].map((isUpgraded) => {
        const { context, steps } = recordingContext();
        drawBuildingPicture(new CityBrush(context), building, isUpgraded, text, 460, 230);
        return steps.length;
      });
      expect(upgraded, building.id).toBeGreaterThan(plain ?? 0);
    }
  });
});
