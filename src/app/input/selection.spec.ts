import type { Faction } from '../../game/faction';
import { type Camera, type Point, worldToScreen } from '../render/camera';
import { missionOn } from '../../game/testing/units';
import { placeBuilding } from '../../game/buildings/building';
import {
  boxSelect,
  buildingTarget,
  pickAt,
  selectSameType,
  type Selectable,
  Selection,
} from './selection';

const camera: Camera = {
  centre: { x: 32, y: 32 },
  zoom: 20,
  viewport: { width: 400, height: 300 },
};

let nextId = 1;

function unit(x: number, y: number, changes: Partial<Selectable> = {}): Selectable {
  return {
    kind: 'unit',
    id: nextId++,
    type: 'mainTank',
    faction: 'blue',
    x,
    y,
    width: 0.9,
    height: 0.9,
    ...changes,
  };
}

const building = (x: number, y: number, faction: Faction = 'blue') =>
  unit(x, y, { kind: 'building', type: 'refinery', faction, width: 3, height: 2 });

/** The screen position this many CSS pixels from a place on the map. */
function near(view: Camera, place: Point, dx: number, dy = 0): Point {
  const { x, y } = worldToScreen(view, place);
  return { x: x + dx, y: y + dy };
}

describe('pickAt', () => {
  // The farthest zoom on a phone, one in between, both starting zooms and the closest.
  describe.each([6, 24, 40, 44, 64])('at zoom %d', (zoom) => {
    const view = { ...camera, zoom };

    it('picks the unit under the point (AC-CTL-001.1)', () => {
      const tank = unit(33, 31);
      const edge = 0.44 * zoom;
      expect(pickAt([unit(30, 31), tank], 'blue', view, near(view, tank, edge, -edge))).toBe(tank);
    });

    it('picks a unit up to 22 CSS pixels away (AC-CTL-001.8)', () => {
      // Too small to be under the point at any zoom.
      const small = unit(33, 31, { width: 0.1, height: 0.1 });
      expect(pickAt([small], 'blue', view, near(view, small, 21.9))).toBe(small);
      expect(pickAt([small], 'blue', view, near(view, small, 0, -21.9))).toBe(small);
      expect(pickAt([small], 'blue', view, near(view, small, 22.1))).toBeUndefined();
      // Both ways at once is farther than either.
      expect(pickAt([small], 'blue', view, near(view, small, 17, 17))).toBeUndefined();
    });
  });

  it('picks the nearest unit, whichever comes first (AC-CTL-001.8)', () => {
    const left = unit(32, 32);
    const right = unit(33.5, 32);
    const point = near(camera, right, -14);
    expect(pickAt([left, right], 'blue', camera, point)).toBe(right);
    expect(pickAt([right, left], 'blue', camera, point)).toBe(right);
  });

  it('prefers what is under the point to something small whose middle is closer', () => {
    const camp = unit(32, 32, { width: 4, height: 4 });
    const squad = unit(34.5, 32, { width: 0.8, height: 0.8 });
    const point = near(camera, camp, 1.9 * camera.zoom);
    expect(pickAt([squad, camp], 'blue', camera, point)).toBe(camp);
    expect(pickAt([camp, squad], 'blue', camera, point)).toBe(camp);
  });

  it('picks the one whose middle is closer when two overlap under the point', () => {
    const own = unit(32, 32);
    const other = unit(32.4, 32);
    const enemy = { ...other, faction: 'red' as const };
    const point = near(camera, own, 0.1 * camera.zoom);
    expect(pickAt([own, other], 'blue', camera, point)).toBe(own);
    expect(pickAt([other, own], 'blue', camera, point)).toBe(own);
    expect(pickAt([own, enemy], 'blue', camera, point)).toBe(own);
    expect(pickAt([enemy, own], 'blue', camera, point)).toBe(own);
  });

  it('never picks an enemy', () => {
    const enemy = unit(32, 32, { faction: 'red' });
    expect(pickAt([enemy], 'blue', camera, near(camera, enemy, 0))).toBeUndefined();
    expect(pickAt([enemy], 'red', camera, near(camera, enemy, 0))).toBe(enemy);
  });

  it('picks nothing if an enemy is closer, so that it can be attacked (AC-CTL-001.8)', () => {
    const own = unit(32, 32);
    const enemy = unit(33, 32, { faction: 'red' });
    expect(pickAt([own, enemy], 'blue', camera, near(camera, enemy, -2))).toBeUndefined();
    expect(pickAt([own, enemy], 'blue', camera, near(camera, own, 2))).toBe(own);
  });

  it("picks the player's building under the point (AC-CTL-001.1)", () => {
    const refinery = building(32, 32);
    const corner = near(camera, refinery, 1.4 * camera.zoom, 0.9 * camera.zoom);
    expect(pickAt([refinery], 'blue', camera, corner)).toBe(refinery);
  });

  it('picks a building up to 8 CSS pixels from its edge, at any zoom (D-13.15)', () => {
    for (const zoom of [24, 40, 64]) {
      const view = { ...camera, zoom };
      const refinery = building(32, 32);
      // It is 3 by 2 tiles.
      expect(pickAt([refinery], 'blue', view, near(view, refinery, 0, zoom + 7.9))).toBe(refinery);
      expect(pickAt([refinery], 'blue', view, near(view, refinery, 0, zoom + 8.1))).toBeUndefined();
      expect(pickAt([refinery], 'blue', view, near(view, refinery, 1.5 * zoom + 7.9))).toBe(
        refinery,
      );
    }
  });

  it('reaches a unit only from its middle, however near its edge is (D-13.7)', () => {
    const view = { ...camera, zoom: 64 };
    const tank = unit(32, 32);
    // The edge is 28.8 pixels from the middle.
    expect(pickAt([tank], 'blue', view, near(view, tank, 28))).toBe(tank);
    expect(pickAt([tank], 'blue', view, near(view, tank, 30))).toBeUndefined();
  });

  it('picks a building that looks small up to 22 CSS pixels from its middle (AC-CTL-001.8)', () => {
    const view = { ...camera, zoom: 6 };
    const turret = unit(32, 32, { kind: 'building', type: 'gunTurret', width: 1, height: 1 });
    expect(pickAt([turret], 'blue', view, near(view, turret, 21.9))).toBe(turret);
    expect(pickAt([turret], 'blue', view, near(view, turret, 22.1))).toBeUndefined();
  });

  it('picks nothing just outside an enemy building, though the middle of an own unit is nearer', () => {
    const factory = unit(32, 32, { ...building(32, 32, 'red'), width: 3, height: 3 });
    const tank = unit(34.5, 32);
    // 3 pixels from the building, 33 from its middle, and 8 from the tank's edge.
    const point = near(camera, factory, 33);
    for (const targets of [
      [factory, tank],
      [tank, factory],
    ]) {
      expect(pickAt(targets, 'blue', camera, point)).toBeUndefined();
      expect(pickAt(targets, 'blue', camera, near(camera, tank, -10))).toBe(tank);
    }
  });
});

describe('boxSelect', () => {
  const inside = [unit(30, 30), unit(33, 31, { type: 'rifleInfantry' })];
  const all = [
    ...inside,
    unit(27, 30),
    unit(30, 35),
    unit(31, 31, { faction: 'red' }),
    building(31, 30),
  ];
  const topLeft = worldToScreen(camera, { x: 29, y: 29 });
  const bottomRight = worldToScreen(camera, { x: 34, y: 32 });
  const topRight = { x: bottomRight.x, y: topLeft.y };
  const bottomLeft = { x: topLeft.x, y: bottomRight.y };

  it.each([
    ['down and right', topLeft, bottomRight],
    ['up and left', bottomRight, topLeft],
    ['down and left', topRight, bottomLeft],
    ['up and right', bottomLeft, topRight],
  ])(
    "selects only the player's units when drawn %s (AC-CTL-001.2, 001.4)",
    (_direction, from, to) => {
      expect(boxSelect(all, 'blue', camera, from, to)).toEqual(inside);
    },
  );

  it('selects a unit once its middle is inside', () => {
    const tank = unit(32, 32);
    const from = near(camera, tank, -50, -50);
    expect(boxSelect([tank], 'blue', camera, from, near(camera, tank, -1, 50))).toEqual([]);
    expect(boxSelect([tank], 'blue', camera, from, near(camera, tank, 1, 50))).toEqual([tank]);
  });

  it('follows the zoom', () => {
    const tank = unit(35, 32);
    const from = { x: 190, y: 140 };
    const to = { x: 250, y: 160 };
    expect(boxSelect([tank], 'blue', { ...camera, zoom: 10 }, from, to)).toEqual([tank]);
    expect(boxSelect([tank], 'blue', { ...camera, zoom: 40 }, from, to)).toEqual([]);
  });
});

describe('buildingTarget', () => {
  const state = missionOn('B.....', '......', '......', '.....R');
  const refinery = placeBuilding(state, 'substrateRefinery', 'blue', 1, 1, { finished: true });
  const target = buildingTarget(refinery);

  it('is where the building stands, so a tap on any of its tiles picks it (AC-CTL-001.1)', () => {
    expect(target).toEqual({
      kind: 'building',
      id: refinery.id,
      type: 'substrateRefinery',
      faction: 'blue',
      x: 2.5,
      y: 2,
      width: 3,
      height: 2,
    });
    const corner = worldToScreen(camera, { x: 3.9, y: 2.9 });
    expect(pickAt([target], 'blue', camera, corner)).toBe(target);
    expect(pickAt([target], 'red', camera, corner)).toBeUndefined();
  });

  it('is left out of a box round it (AC-CTL-001.4)', () => {
    const from = worldToScreen(camera, { x: 0, y: 0 });
    const to = worldToScreen(camera, { x: 6, y: 4 });
    expect(boxSelect([target], 'blue', camera, from, to)).toEqual([]);
  });
});

describe('selectSameType', () => {
  // The view covers 22 to 42 across and 24.5 to 39.5 down.
  it("selects the player's units of the type on the screen (AC-CTL-001.5)", () => {
    const tapped = unit(32, 32);
    const same = unit(40, 26);
    const others = [
      unit(33, 32, { type: 'harvester' }),
      unit(34, 32, { faction: 'red' }),
      unit(50, 32),
      unit(32, 20),
    ];
    expect(selectSameType([...others, tapped, same], 'blue', camera, tapped)).toEqual([
      tapped,
      same,
    ]);
  });

  it('counts a unit that is only partly on the screen', () => {
    const tapped = unit(32, 32);
    const partly = [unit(21.6, 32), unit(42.4, 32), unit(32, 24.1), unit(32, 39.9)];
    const outside = [unit(21.5, 32), unit(42.5, 32), unit(32, 24), unit(32, 40)];
    const all = [tapped, ...partly, ...outside];
    expect(selectSameType(all, 'blue', camera, tapped)).toEqual([tapped, ...partly]);
  });

  it('always includes the tapped unit, which can be just off the screen', () => {
    const tapped = unit(21, 32);
    expect(pickAt([tapped], 'blue', camera, { x: 1, y: 150 })).toBe(tapped);
    expect(selectSameType([tapped], 'blue', camera, tapped)).toEqual([tapped]);
  });

  it('selects nothing for a building', () => {
    const tapped = building(32, 32);
    expect(selectSameType([tapped, building(36, 32)], 'blue', camera, tapped)).toEqual([]);
  });
});

describe('Selection', () => {
  const units = [unit(1, 1), unit(2, 2), unit(3, 3)] as const;
  const ids = units.map(({ id }) => id);

  it('starts empty and holds the ids it was last given', () => {
    const selection = new Selection();
    expect([...selection.ids()]).toEqual([]);
    selection.replace(units);
    expect([...selection.ids()]).toEqual(ids);
    selection.replace([units[1]]);
    expect([...selection.ids()]).toEqual([units[1].id]);
    selection.clear();
    expect([...selection.ids()]).toEqual([]);
  });

  it('drops units that no longer exist', () => {
    const selection = new Selection();
    selection.replace(units);
    selection.dropMissing([units[2], unit(4, 4), units[0]]);
    expect(selection.ids()).toEqual(new Set([units[0].id, units[2].id]));
    selection.dropMissing([]);
    expect([...selection.ids()]).toEqual([]);
  });

  it('keeps the same set while nothing is dropped, so that readers are not woken', () => {
    const selection = new Selection();
    selection.replace(units);
    const before = selection.ids();
    selection.dropMissing([...units, unit(4, 4)]);
    expect(selection.ids()).toBe(before);
  });
});
