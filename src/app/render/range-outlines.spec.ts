import { type Building, placeBuilding } from '../../game/buildings/building';
import type { Faction } from '../../game/faction';
import { createMission } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { startingRanges, type WeaponRanges } from '../../game/combat/weapons';
import type { Unit } from '../../game/units/unit';
import { type BuildingType, type UnitType, VALUES } from '../../game/values';
import { type Camera, MAX_ZOOM } from './camera';
import { INTERFACE_INK, RANGE_INK } from './palette';
import { drawRangeOutlines, drawSupportReach } from './range-outlines';
import { fakeCanvas } from './testing/fake-canvas';

// The middle of the screen is tile (24, 24), 20 pixels to a tile.
const camera = { centre: { x: 24, y: 24 }, zoom: 20, viewport: { width: 160, height: 120 } };
const FULL = Math.PI * 2;

function unitsAt(...places: { type: UnitType; x: number; y: number }[]): Unit[] {
  const mission = createMission({ scenario: TEST_MISSION, seed: 1 });
  const [template] = mission.units;
  if (!template) throw new Error('no unit');
  return places.map(({ type, x, y }, i) => ({
    ...template,
    id: i + 1,
    type,
    x,
    y,
    prevX: x,
    prevY: y,
  }));
}

interface Scene {
  units?: Unit[];
  buildings?: Building[];
  selected?: number[];
  view?: Camera;
  alpha?: number;
  pixelRatio?: number;
  ranges?: WeaponRanges;
}

/** The outlines of everything given, unless `selected` names only some of it. */
function draw(scene: Scene) {
  const { units = [], buildings = [], view = camera, alpha = 0, pixelRatio = 1 } = scene;
  const { ranges = startingRanges() } = scene;
  const selected = scene.selected ?? [...units, ...buildings].map(({ id }) => id);
  const screen = fakeCanvas();
  const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
  /** The colour and width of each line, as it was stroked. */
  const lines: { ink: unknown; width: number; steps: string[]; transform: number[] }[] = [];
  const stroke = context.stroke.bind(context);
  context.stroke = () => {
    stroke();
    const shape = screen.shapes.at(-1);
    if (!shape) throw new Error('no shape');
    lines.push({ ink: context.strokeStyle, width: context.lineWidth, ...shape });
  };
  drawRangeOutlines(context, units, buildings, new Set(selected), ranges, view, alpha, pixelRatio);
  return { ...screen, lines };
}

const circle = (x: number, y: number, radius: number) => [`arc ${x} ${y} ${radius} 0 ${FULL}`];

describe('range outlines of units (AC-APP-006.3)', () => {
  const { vision } = VALUES.units.mainTank;
  const { range } = VALUES.weapons.mainTank;

  it('draws a green circle for the vision and a red one for the weapon, 2 pixels less', () => {
    const { lines } = draw({ units: unitsAt({ type: 'mainTank', x: 25, y: 23 }) });
    expect(lines).toMatchObject([
      { ink: RANGE_INK.sight, steps: circle(100, 40, vision * 20) },
      { ink: RANGE_INK.reach, steps: circle(100, 40, range * 20 - 2) },
    ]);
  });

  it('draws a second red circle for how near artillery can fire (AC-UNT-012.2)', () => {
    const { lines } = draw({ units: unitsAt({ type: 'artillery', x: 24, y: 24 }) });
    expect(lines).toMatchObject([
      { ink: RANGE_INK.sight, steps: circle(80, 60, 100) },
      { ink: RANGE_INK.reach, steps: circle(80, 60, 198) },
      { ink: RANGE_INK.reach, steps: circle(80, 60, 60) },
    ]);
  });

  it('draws them for each selected unit, and for no other', () => {
    const units = unitsAt(
      { type: 'mainTank', x: 24, y: 24 },
      { type: 'rifleInfantry', x: 25, y: 24 },
      { type: 'rocketInfantry', x: 22, y: 24 },
    );
    const { lines } = draw({ units, selected: [1, 3] });
    expect(lines.map(({ steps }) => steps)).toEqual([
      circle(80, 60, vision * 20),
      circle(80, 60, range * 20 - 2),
      circle(40, 60, VALUES.units.rocketInfantry.vision * 20),
      circle(40, 60, VALUES.weapons.rocketInfantry.range * 20 - 2),
    ]);
    expect(draw({ units, selected: [] }).lines).toEqual([]);
  });

  it('puts the circles where the unit is drawn between two ticks', () => {
    const [unit] = unitsAt({ type: 'mainTank', x: 25, y: 23 });
    if (!unit) throw new Error('no unit');
    unit.prevX = 24;
    unit.prevY = 24;
    const { lines } = draw({ units: [unit], alpha: 0.5 });
    expect(lines.map(({ steps }) => steps)).toEqual([
      circle(90, 50, vision * 20),
      circle(90, 50, range * 20 - 2),
    ]);
  });

  it.each(['harvester', 'mobileCamp'] as const)('draws only the green one for a %s', (type) => {
    const { lines } = draw({ units: unitsAt({ type, x: 24, y: 24 }) });
    expect(lines).toMatchObject([
      { ink: RANGE_INK.sight, steps: circle(80, 60, VALUES.units[type].vision * 20) },
    ]);
  });
});

describe('the red outline with ranges set in the debug panel (AC-APP-006.7)', () => {
  const reach = (ranges: WeaponRanges, scene: Scene) =>
    draw({ ...scene, ranges })
      .lines.filter(({ ink }) => ink === RANGE_INK.reach)
      .map(({ steps }) => steps);

  it('is as far as the range it is given, for units and gun turrets', () => {
    const ranges = { ...startingRanges(), mainTank: 9, gunTurret: 3 };
    const units = unitsAt(
      { type: 'mainTank', x: 24, y: 24 },
      { type: 'rifleInfantry', x: 25, y: 24 },
    );
    expect(reach(ranges, { units })).toEqual([
      circle(80, 60, 9 * 20 - 2),
      circle(100, 60, VALUES.weapons.rifleInfantry.range * 20 - 2),
    ]);
    const mission = createMission({ scenario: TEST_MISSION, seed: 1 });
    mission.buildings = [];
    const turret = placeBuilding(mission, 'gunTurret', 'blue', 25, 23, { finished: true });
    expect(reach(ranges, { buildings: [turret] })).toEqual([circle(110, 50, 3 * 20 - 2)]);
  });
});

describe('the red outline inside the green one (AC-APP-006.3)', () => {
  const ranges = { ...startingRanges(), mainTank: VALUES.units.mainTank.vision };

  /** The smallest zoom shows the whole of a 64 tile map on the smallest phone. */
  const zooms = [360 / 64, MAX_ZOOM];

  it.each(zooms.flatMap((zoom) => [1, 3].map((pixelRatio) => ({ zoom, pixelRatio }))))(
    'is 2 CSS pixels smaller at zoom $zoom and pixel ratio $pixelRatio',
    ({ zoom, pixelRatio }) => {
      const { lines } = draw({
        units: unitsAt({ type: 'mainTank', x: 24, y: 24 }),
        view: { ...camera, zoom },
        pixelRatio,
        ranges,
      });
      const [green, red] = lines.map(({ steps, transform: [scale = 0] }) => {
        const [, , , radius] = (steps[0] ?? '').split(' ');
        // In device pixels.
        return Number(radius) * scale;
      });
      expect(green).toBeCloseTo(VALUES.units.mainTank.vision * zoom * pixelRatio, 9);
      expect((green ?? 0) - (red ?? 0)).toBeCloseTo(2 * pixelRatio, 9);
      // Thin enough to leave a gap, and nothing under them that would fill it.
      expect(lines.map(({ width }) => width)).toEqual([1.5, 1.5]);
    },
  );

  it('draws no circle of a negative radius', () => {
    const { lines } = draw({
      units: unitsAt({ type: 'mainTank', x: 24, y: 24 }),
      view: { ...camera, zoom: 0.1 },
    });
    expect(lines[1]?.steps).toEqual(circle(80, 60, 0));
  });
});

describe('range outlines of buildings (AC-APP-006.3)', () => {
  function building(type: BuildingType, x: number, y: number, finished = true): Building {
    const mission = createMission({ scenario: TEST_MISSION, seed: 1 });
    mission.buildings = [];
    return placeBuilding(mission, type, 'blue', x, y, { finished });
  }

  it('draws the footprint grown by the vision, with round corners', () => {
    const { vision } = VALUES.buildings.substrateRefinery;
    // 3 × 2 tiles from (25, 23), which is at (100, 40) on the screen.
    const { lines } = draw({ buildings: [building('substrateRefinery', 25, 23)] });
    const grown = vision * 20;
    expect(lines).toMatchObject([
      {
        ink: RANGE_INK.sight,
        width: 1.5,
        steps: [
          `roundRect ${100 - grown} ${40 - grown} ${60 + grown * 2} ${40 + grown * 2} ${grown}`,
        ],
      },
    ]);
  });

  it('draws a red circle round the middle of a gun turret too, 2 pixels less', () => {
    const grown = VALUES.buildings.gunTurret.vision * 20;
    const { lines } = draw({ buildings: [building('gunTurret', 25, 23)] });
    expect(lines).toMatchObject([
      {
        ink: RANGE_INK.sight,
        steps: [
          `roundRect ${100 - grown} ${40 - grown} ${20 + grown * 2} ${20 + grown * 2} ${grown}`,
        ],
      },
      { ink: RANGE_INK.reach, steps: circle(110, 50, VALUES.weapons.gunTurret.range * 20 - 2) },
    ]);
  });

  it('draws only the green one for a turret that is still rising (D-27.2)', () => {
    const { lines } = draw({ buildings: [building('gunTurret', 25, 23, false)] });
    expect(lines).toMatchObject([{ ink: RANGE_INK.sight }]);
    expect(lines).toHaveLength(1);
  });

  it('draws none round a building that is not selected', () => {
    expect(draw({ buildings: [building('gunTurret', 25, 23)], selected: [] }).lines).toEqual([]);
  });
});

describe('range outlines at the edge of the screen', () => {
  const vision = VALUES.units.mainTank.vision;

  it('shows the part of an outline that reaches in from a unit off the screen', () => {
    // The screen ends at x = 28, and the tank is 6 tiles past it: too far for its other marks.
    const units = unitsAt({ type: 'mainTank', x: 34, y: 24 });
    expect(draw({ units }).lines.map(({ steps }) => steps)).toEqual([circle(280, 60, vision * 20)]);
  });

  it('shows the outline of a building off the screen that reaches in', () => {
    const mission = createMission({ scenario: TEST_MISSION, seed: 1 });
    mission.buildings = [];
    const turret = placeBuilding(mission, 'gunTurret', 'blue', 34, 23, { finished: true });
    // The red one reaches 7 tiles from x = 34.5, which is just inside.
    expect(draw({ buildings: [turret] }).lines.map(({ ink }) => ink)).toEqual([
      RANGE_INK.sight,
      RANGE_INK.reach,
    ]);
  });

  it('draws nothing for what is too far off to reach the screen', () => {
    const mission = createMission({ scenario: TEST_MISSION, seed: 1 });
    mission.buildings = [];
    const turret = placeBuilding(mission, 'gunTurret', 'blue', 40, 23, { finished: true });
    const units = unitsAt({ type: 'mainTank', x: 24, y: 40 });
    expect(draw({ units, buildings: [turret], selected: [1, turret.id] }).lines).toEqual([]);
  });
});

describe('how far a broadcast tower helps red (AC-BLD-007.2)', () => {
  /** The outlines of a tower on (25, 23), with fuel unless told otherwise. */
  function reachOf({
    type = 'broadcastTower' as BuildingType,
    faction = 'red' as Faction,
    production = 100,
    isSelected = true,
    finished = true,
    x = 25,
  } = {}) {
    const mission = createMission({ scenario: TEST_MISSION, seed: 1 });
    mission.buildings = [];
    const tower = placeBuilding(mission, type, faction, x, 23, { finished });
    const balance = { production, need: 20, efficiency: Math.min(production / 20, 1) };
    const screen = fakeCanvas();
    const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
    const inks: unknown[] = [];
    const stroke = context.stroke.bind(context);
    context.stroke = () => {
      stroke();
      inks.push(context.strokeStyle);
    };
    const selected = new Set(isSelected ? [tower.id] : []);
    const fuel = { red: balance, blue: balance, green: balance };
    drawSupportReach(context, [tower], selected, fuel, camera, 1);
    return { inks, steps: screen.shapes.map((shape) => shape.steps) };
  }

  it('is the footprint grown by the range, light over dark', () => {
    const { inks, steps } = reachOf();
    const grown = VALUES.broadcastTower.range * 20;
    const outline = [
      `roundRect ${100 - grown} ${40 - grown} ${40 + grown * 2} ${40 + grown * 2} ${grown}`,
    ];
    expect(inks).toEqual([INTERFACE_INK.under, INTERFACE_INK.towerReach]);
    expect(steps).toEqual([outline, outline]);
  });

  it('is shown for a tower off the screen that reaches in, and not beyond', () => {
    expect(reachOf({ x: 34 }).steps).toHaveLength(2);
    expect(reachOf({ x: 37 }).steps).toEqual([]);
  });

  it.each([
    ["the player's tower (AC-BLD-007.4)", { faction: 'blue' }],
    ['a tower without fuel (AC-BLD-007.3)', { production: 9 }],
    ['a tower that is rising', { finished: false }],
    ['a tower that is not selected', { isSelected: false }],
    ['any other building', { type: 'barracks' }],
  ] as const)('is not shown for %s', (_, options) => {
    expect(reachOf(options).steps).toEqual([]);
  });

  it('is shown while just half of the need is covered', () => {
    expect(reachOf({ production: 10 }).steps).toHaveLength(2);
  });

  describe("and green's gene clinic its living units (AC-BLD-009.5)", () => {
    const clinic = { type: 'geneClinic', faction: 'green' } as const;

    it('as the footprint grown by the reach', () => {
      const grown = VALUES.geneClinic.reach * 20;
      const outline = [
        `roundRect ${100 - grown} ${40 - grown} ${40 + grown * 2} ${40 + grown * 2} ${grown}`,
      ];
      const { inks, steps } = reachOf(clinic);
      expect(inks).toEqual([INTERFACE_INK.under, INTERFACE_INK.clinicReach]);
      expect(steps).toEqual([outline, outline]);
    });

    it.each([
      ['a hijacked clinic (AC-BLD-009.4)', { faction: 'blue' }],
      ['a clinic without fuel (AC-BLD-009.3)', { production: 9 }],
      ['a clinic that is rising', { finished: false }],
      ['a clinic that is not selected', { isSelected: false }],
    ] as const)('but not of %s', (_, options) => {
      expect(reachOf({ ...clinic, ...options }).steps).toEqual([]);
    });
  });
});
