import { secondsToTicks } from '../../game/clock';
import type { Building } from '../../game/buildings/building';
import { fuelBalance } from '../../game/economy/fuel';
import { FACTIONS } from '../../game/faction';
import { BUILDING_TYPES, type BuildingType, VALUES } from '../../game/values';
import {
  BUILDING_ART,
  type BuildingKey,
  type BuildingPart,
  BUILDING_STEPS,
  BuildingSpriteCache,
  drawBankCharge,
  drawBuildingSprite,
  drawPumpWaves,
  drillAngle,
  FUEL_DIMMING,
  fuelLookOf,
  LIGHT_Y,
  lightOpacity,
  lightX,
  officeLookOf,
  rigLookOf,
  stepOf,
  WALL_OVERLAP,
} from './building-sprites';
import { BUILDING_INK, FACTION_SHADES, PLANT_LIGHT, SHADOW_INK } from './palette';
import { fakeCanvas } from './testing/fake-canvas';

/** What a recording context saw while a sprite was drawn. */
interface Recording {
  colours: Set<string>;
  points: [number, number][];
  fills: number;
  /** The rectangles the drawing was clipped to. */
  clips: { x: number; y: number; width: number; height: number }[];
  /** What was laid over the finished drawing, with the blend mode and opacity it had. */
  overlays: { colour: string; operation: string; alpha: number }[];
  /** Each shape as text, to tell drawings apart. */
  shapes: string[];
}

function record(key: BuildingKey): Recording {
  const out: Recording = {
    colours: new Set(),
    points: [],
    fills: 0,
    clips: [],
    overlays: [],
    shapes: [],
  };
  let start = 0;
  let pending: { x: number; y: number; width: number; height: number } | undefined;
  const context = {
    fillStyle: '',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save: () => undefined,
    restore: () => undefined,
    beginPath: () => {
      start = out.points.length;
    },
    closePath: () => undefined,
    moveTo: (x: number, y: number) => out.points.push([x, y]),
    lineTo: (x: number, y: number) => out.points.push([x, y]),
    rect: (x: number, y: number, width: number, height: number) => {
      pending = { x, y, width, height };
    },
    clip: () => {
      if (pending) out.clips.push(pending);
    },
    roundRect: (x: number, y: number, w: number, h: number) => {
      out.points.push([x, y], [x + w, y + h]);
    },
    ellipse: (x: number, y: number, rx: number, ry: number) => {
      out.points.push([x - rx, y - ry], [x + rx, y + ry]);
    },
    arc: (x: number, y: number, r: number) => {
      out.points.push([x - r, y - r], [x + r, y + r]);
    },
    fillRect: () => {
      out.overlays.push({
        colour: context.fillStyle,
        operation: context.globalCompositeOperation,
        alpha: context.globalAlpha,
      });
    },
    fill: () => {
      out.fills++;
      out.colours.add(context.fillStyle);
      out.shapes.push(
        `${context.fillStyle} ${out.points
          .slice(start)
          .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
          .join(' ')}`,
      );
    },
  };
  drawBuildingSprite(context as unknown as CanvasRenderingContext2D, key);
  return out;
}

function keyOf(
  type: BuildingType,
  part: BuildingPart = 'body',
  faction: BuildingKey['faction'] = 'blue',
  joins = 0,
): BuildingKey {
  return { type, faction, step: 10, look: 'full', part, joins };
}

describe('drawBuildingSprite', () => {
  it('draws every building type, for every faction (AC-APP-005.1)', () => {
    for (const type of BUILDING_TYPES) {
      for (const faction of FACTIONS) {
        expect(record(keyOf(type, 'body', faction)).fills, `${faction} ${type}`).toBeGreaterThan(0);
        expect(record(keyOf(type, 'shadow', faction)).fills, `${faction} ${type}`).toBeGreaterThan(
          0,
        );
      }
    }
  });

  it("draws in the faction's shades, and never in those of another", () => {
    for (const faction of FACTIONS) {
      const others = FACTIONS.filter((f) => f !== faction).flatMap((f) => FACTION_SHADES[f]);
      for (const type of BUILDING_TYPES) {
        const colours = record(keyOf(type, 'body', faction)).colours;
        const [light, mid] = FACTION_SHADES[faction];
        expect(colours, `${faction} ${type}`).toContain(mid);
        expect(colours, `${faction} ${type}`).toContain(light);
        for (const shade of others) expect(colours).not.toContain(shade);
      }
      const gun = record(keyOf('gunTurret', 'gun', faction)).colours;
      expect(gun).toContain(FACTION_SHADES[faction][1]);
    }
  });

  it('draws each type differently, so that they can be told apart (AC-APP-005.2)', () => {
    const drawings = BUILDING_TYPES.map((type) => record(keyOf(type)).shapes.join('|'));
    expect(new Set(drawings).size).toBe(BUILDING_TYPES.length);
  });

  it('draws the shadow in one colour, apart from the building', () => {
    for (const type of BUILDING_TYPES) {
      expect([...record(keyOf(type, 'shadow')).colours], type).toEqual([SHADOW_INK]);
    }
  });

  it('gives only the gun turret a gun, the radar a dish and the two rigs a drill, as a sprite of its own that can turn', () => {
    for (const type of BUILDING_TYPES) {
      const gun = record(keyOf(type, 'gun'));
      if (type === 'gunTurret' || type === 'radar') {
        expect(gun.fills).toBeGreaterThan(0);
        expect(record(keyOf(type, 'gunShadow')).fills).toBeGreaterThan(0);
        // The base doesn't hold it, and it isn't there before the building is finished.
        expect(record(keyOf(type, 'body')).shapes).not.toEqual(gun.shapes);
        expect(record({ ...keyOf(type, 'gun'), step: 9 }).fills).toBe(0);
      } else if (type === 'surveyRig' || type === 'fuelRig') {
        expect(gun.fills).toBeGreaterThan(0);
        // It lies in the rig, so it throws no shadow.
        expect(record(keyOf(type, 'gunShadow')).fills).toBe(0);
      } else {
        expect(gun.fills, type).toBe(0);
        expect(record(keyOf(type, 'gunShadow')).fills, type).toBe(0);
      }
    }
  });

  it('draws a mark for enemies in the colour of the faction (AC-APP-005.3)', () => {
    const { fills, colours } = record(keyOf('barracks', 'mark', 'red'));
    expect(fills).toBeGreaterThan(0);
    expect(colours).toContain(FACTION_SHADES.red[1]);
  });

  it('keeps every sprite within its reach, so that none is cut off', () => {
    for (const type of BUILDING_TYPES) {
      for (const part of ['shadow', 'body', 'gun', 'gunShadow', 'mark'] as const) {
        const key = keyOf(type, part);
        const reach = BUILDING_ART.reach(key);
        for (const [x, y] of record(key).points) {
          expect(Math.abs(x), `${type} ${part}`).toBeLessThanOrEqual(reach);
          expect(Math.abs(y), `${type} ${part}`).toBeLessThanOrEqual(reach);
        }
      }
    }
  });
});

describe('a wall (AC-BLD-006.1)', () => {
  const SHAPES = Array.from({ length: 16 }, (_, joins) => joins);
  const bodyOf = (joins: number, faction: BuildingKey['faction'] = 'blue') =>
    record(keyOf('wall', 'body', faction, joins));

  it.each(FACTIONS)('has 16 shapes that differ, in %s', (faction) => {
    for (const part of ['body', 'shadow'] as const) {
      const drawings = SHAPES.map((joins) =>
        record(keyOf('wall', part, faction, joins)).shapes.join('|'),
      );
      expect(new Set(drawings).size, part).toBe(16);
    }
  });

  it.each(FACTIONS)("shows its faction's mid and light shade in every shape, in %s", (faction) => {
    const others = FACTIONS.filter((f) => f !== faction).flatMap((f) => FACTION_SHADES[f]);
    const [light, mid] = FACTION_SHADES[faction];
    for (const joins of SHAPES) {
      const { colours } = bodyOf(joins, faction);
      expect(colours, `joins ${joins}`).toContain(mid);
      expect(colours, `joins ${joins}`).toContain(light);
      for (const shade of others) expect(colours).not.toContain(shade);
    }
  });

  it('has a stud on a straight run, and a post with a cap everywhere else', () => {
    const size = (joins: number) => {
      const xs = bodyOf(joins).points.map(([x]) => x);
      return Math.max(...xs) - Math.min(...xs);
    };
    // The post is 0.6 wide, so a line with a post across is wider than one of arms only.
    expect(size(0)).toBeCloseTo(0.6);
    expect(size(1 | 4)).toBeLessThan(0.4);
    expect(size(2 | 8)).toBeCloseTo(1 + 2 * WALL_OVERLAP);
    expect(size(1 | 2)).toBeGreaterThan(0.6);
  });

  it('stands on the ground without a pad', () => {
    for (const joins of SHAPES) {
      const { colours } = bodyOf(joins);
      expect(colours).not.toContain(BUILDING_INK.pad);
      expect(colours).not.toContain(BUILDING_INK.padEdge);
    }
  });

  it('ends every arm a hair beyond its tile on a side that joins, and its shadow at the edge plus the shadow offset', () => {
    // Sides: [bit, axis, sign].
    const sides = [
      [1, 1, -1],
      [2, 0, 1],
      [4, 1, 1],
      [8, 0, -1],
    ] as const;
    // The shadow of a wall falls by 0.8 of its length across and its length down.
    const length = 0.07;
    const offset = [length * 0.8, length];
    for (let joins = 0; joins < 16; joins++) {
      for (const [bit, axis, sign] of sides) {
        if ((joins & bit) === 0) continue;
        const reached = (part: 'body' | 'shadow') =>
          Math.max(
            ...record(keyOf('wall', part, 'blue', joins)).points.map(
              (point) => sign * (point[axis] as number),
            ),
          );
        expect(reached('body'), `joins ${joins} side ${bit}`).toBeCloseTo(0.5 + WALL_OVERLAP);
        // The shadow is the same arm moved by the offset, so that the shadows of two walls meet.
        expect(reached('shadow'), `joins ${joins} side ${bit} shadow`).toBeCloseTo(
          0.5 + sign * (offset[axis] as number),
        );
      }
    }
  });

  it('is drawn rising, with the frame, from the ground up, in each shape', () => {
    for (const joins of SHAPES) {
      const key = { ...keyOf('wall', 'body', 'blue', joins), step: 3 };
      const sprite = record(key);
      expect(sprite.clips).toHaveLength(1);
      expect(sprite.colours).toContain(BUILDING_INK.scaffold);
    }
  });
});

describe('the survey rig (AC-TUT-003.2)', () => {
  const FULL = VALUES.buildings.surveyRig.health;
  const drawing = (health: number) =>
    record({ ...keyOf('surveyRig'), look: rigLookOf({ health }) });

  it('has holes and no light below half its health', () => {
    const broken = drawing(FULL * VALUES.firstInstalment.rigHealth);
    const whole = drawing(FULL * 0.5);
    expect(broken.fills).toBeGreaterThan(whole.fills);
    expect(broken.colours).toContain(BUILDING_INK.lampOff);
    expect(whole.colours).toContain(BUILDING_INK.lamp);
    expect(whole.shapes).toEqual(drawing(FULL).shapes);
  });

  it('is not dimmed when broken, because it lacks no fuel', () => {
    expect(drawing(1).overlays).toEqual([]);
  });

  it('turns its drill by the time of the mission, and only while it drills', () => {
    const angles = [0, 5, 10].map((tick) => drillAngle({ drilling: true }, tick, 0));
    expect(angles[1]).toBeGreaterThan(angles[0] as number);
    expect(angles[2]).toBeGreaterThan(angles[1] as number);
    expect(drillAngle({ drilling: true }, 5, 0.5)).toBeGreaterThan(angles[1] as number);
    for (const building of [{}, { drilling: false }]) {
      expect(drillAngle(building, 5, 0)).toBe(drillAngle(building, 1000, 0.5));
    }
  });
});

describe('the head office (AC-BLD-011.2, AC-BLD-011.3)', () => {
  const drawing = (healthLeft: number) =>
    record({ ...keyOf('headOffice', 'body', 'green'), look: officeLookOf(healthLeft) });

  it('is larger than every other building', () => {
    const area = (type: BuildingType) =>
      VALUES.buildings[type].size.width * VALUES.buildings[type].size.height;
    for (const type of BUILDING_TYPES) {
      if (type !== 'headOffice') expect(area('headOffice'), type).toBeGreaterThan(area(type));
    }
  });

  it('changes at two thirds and at one third of its health, and only there', () => {
    const [whole, damaged, wrecked] = [1, 0.66, 0.33].map((left) => drawing(left).shapes);
    expect(damaged).not.toEqual(whole);
    expect(wrecked).not.toEqual(damaged);
    expect(wrecked).not.toEqual(whole);
    expect(drawing(0.67).shapes).toEqual(whole);
    expect(drawing(0.34).shapes).toEqual(damaged);
    expect(drawing(0.01).shapes).toEqual(wrecked);
  });

  it('is not dimmed as one without fuel is, because it needs none', () => {
    expect(drawing(0.1).overlays).toEqual([]);
  });

  it('leaves a ruin that covers its tiles and no more, for any faction (AC-BLD-011.4)', () => {
    for (const faction of FACTIONS) {
      const { points, colours } = record(keyOf('headOffice', 'ruin', faction));
      for (const axis of [0, 1] as const) {
        const places = points.map((point) => point[axis]);
        expect([Math.min(...places), Math.max(...places)]).toEqual([-2, 2]);
      }
      for (const shade of FACTION_SHADES[faction]) expect(colours).toContain(shade);
    }
    expect(record(keyOf('barracks', 'ruin')).fills).toBe(0);
  });
});

describe('the light of a fuel plant (AC-APP-005.11)', () => {
  /** The rectangles that its sprite is made of, with the colours of their gradient. */
  function lightOf(type: BuildingType, faction: BuildingKey['faction']) {
    const rects: { x: number; y: number; w: number; h: number; stops: string[] }[] = [];
    const context = {
      fillStyle: { stops: [] as string[] },
      createLinearGradient: () => {
        const stops: string[] = [];
        return { stops, addColorStop: (_at: number, colour: string) => stops.push(colour) };
      },
      fillRect: (x: number, y: number, w: number, h: number) =>
        rects.push({ x, y, w, h, stops: context.fillStyle.stops }),
    };
    const key = keyOf(type, 'light', faction);
    drawBuildingSprite(context as unknown as CanvasRenderingContext2D, key);
    return rects;
  }

  it.each(FACTIONS)('fades out to both sides, in the light of %s', (faction) => {
    const [clear, bright] = PLANT_LIGHT[faction];
    expect(lightOf('fuelPlant', faction).map(({ stops }) => stops)).toEqual([
      [clear, bright, clear],
    ]);
    expect(lightOf('barracks', faction)).toEqual([]);
  });

  it('goes from left to right, never beyond the stripe, and shows at neither end', () => {
    const [light] = lightOf('fuelPlant', 'blue');
    if (!light) throw new Error('no light');
    // The stripe goes from -0.9 to 0.9, and from 0.18 to 0.38.
    expect(lightX(0) + light.x).toBeCloseTo(-0.9);
    expect(lightX(1) + light.x + light.w).toBeCloseTo(0.9);
    expect(lightX(0.5)).toBeCloseTo(0);
    expect(LIGHT_Y + light.y).toBeCloseTo(0.18);
    expect(LIGHT_Y + light.y + light.h).toBeCloseTo(0.38);
    expect(lightOpacity(0)).toBeCloseTo(0);
    expect(lightOpacity(1)).toBeCloseTo(0);
    expect(lightOpacity(0.5)).toBeGreaterThan(0.5);
    const reach = BUILDING_ART.reach(keyOf('fuelPlant', 'light'));
    expect(light.w / 2).toBeLessThanOrEqual(reach);
    expect(light.h / 2).toBeLessThanOrEqual(reach);
  });
});

describe('the charge of a capacitor bank (AC-BLD-008.3)', () => {
  function chargeAt(share: number) {
    const { canvas, shapes, rects, rectInks } = fakeCanvas();
    drawBankCharge(canvas.getContext('2d') as CanvasRenderingContext2D, share);
    // Without the frame, which is wider than a cell.
    const cells = rects.filter(
      ({ width }, i) => width < 0.5 && rectInks[i] === BUILDING_INK.charge,
    );
    const heights = cells.map(({ height }) => height);
    return { cells, heights, area: heights.reduce((a, b) => a + b, 0), marks: shapes.length };
  }

  it('fills the cells one after another, by how full it is', () => {
    expect(chargeAt(0).cells).toEqual([]);
    const whole = chargeAt(1).area;
    for (const share of [0.1, 0.25, 0.5, 0.9]) {
      expect(chargeAt(share).area).toBeCloseTo(whole * share);
    }
    expect(chargeAt(0.25).cells).toHaveLength(1);
    expect(chargeAt(0.6).cells).toHaveLength(3);
  });

  it('fills each from its lower edge', () => {
    const bottoms = [0.05, 0.2].map((share) => {
      const [cell] = chargeAt(share).cells;
      return (cell?.y ?? NaN) + (cell?.height ?? NaN);
    });
    expect(bottoms[0]).toBeCloseTo(bottoms[1] as number);
  });

  it('marks a full one with more than colour', () => {
    expect(chargeAt(0.999).marks).toBe(0);
    expect(chargeAt(1).marks).toBeGreaterThan(0);
  });
});

describe('the waves of a water pump (AC-APP-005.11)', () => {
  function wavesAt(turn: number) {
    const { canvas, shapes, shapeInks, shapeWidths } = fakeCanvas();
    drawPumpWaves(canvas.getContext('2d') as CanvasRenderingContext2D, turn);
    const points = (shapes[0]?.steps ?? []).map((step) => {
      const [name, x, y] = step.split(' ');
      return { name, x: Number(x), y: Number(y) };
    });
    return { points, inks: shapeInks, width: shapeWidths[0] ?? 0 };
  }

  it('are two lines that stay on the glass', () => {
    for (const turn of [0, 0.25, 0.5, 0.75]) {
      const { points, inks, width } = wavesAt(turn);
      expect(inks).toEqual([BUILDING_INK.wave]);
      expect(points.filter(({ name }) => name === 'moveTo')).toHaveLength(2);
      for (const { x, y } of points) {
        expect(Math.hypot(x, y + 0.12) + width / 2).toBeLessThan(0.5);
      }
    }
  });

  it('leave the ends of lines as they were for what is drawn next', () => {
    const context = fakeCanvas().canvas.getContext('2d') as CanvasRenderingContext2D;
    drawPumpWaves(context, 0);
    expect([context.lineCap, context.lineJoin]).toEqual(['butt', 'miter']);
  });

  it('move sideways, and are the same again after a round', () => {
    const [start, later, round] = [0, 0.25, 1].map((turn) => wavesAt(turn).points);
    expect(later?.map(({ x }) => x)).toEqual(start?.map(({ x }) => x));
    expect(later?.map(({ y }) => y)).not.toEqual(start?.map(({ y }) => y));
    round?.forEach(({ y }, i) => expect(y).toBeCloseTo(start?.[i]?.y ?? NaN));
  });
});

describe('BuildingSpriteCache', () => {
  function setUp() {
    const drawn: { key: BuildingKey; width: number }[] = [];
    const canvases: ReturnType<typeof fakeCanvas>[] = [];
    const cache = new BuildingSpriteCache(
      (width, height) => {
        const made = fakeCanvas(width, height);
        canvases.push(made);
        return made.canvas;
      },
      {
        reach: () => 0.5,
        draw: (context, key) => drawn.push({ key: { ...key }, width: context.canvas.width }),
      },
    );
    return { cache, drawn, canvases };
  }

  it('draws a sprite once and reuses it (A-1.12)', () => {
    const { cache, drawn } = setUp();
    const first = cache.get(100, 'barracks', 'blue', 10, 'full', 'body');
    expect(cache.get(100, 'barracks', 'blue', 10, 'full', 'body')).toBe(first);
    expect(drawn).toHaveLength(1);
  });

  it('draws one for each type, faction and part', () => {
    const { cache, drawn } = setUp();
    const sprites = new Set<unknown>();
    for (const type of BUILDING_TYPES) {
      for (const faction of FACTIONS) {
        for (const part of ['shadow', 'body', 'gun'] as const) {
          sprites.add(cache.get(100, type, faction, 10, 'full', part));
        }
      }
    }
    expect(sprites.size).toBe(BUILDING_TYPES.length * FACTIONS.length * 3);
    expect(drawn).toHaveLength(sprites.size);
  });

  it('draws a wall once for each way it joins up, and passes the joins on', () => {
    const { cache, drawn } = setUp();
    const sprites = new Set<unknown>();
    for (let joins = 0; joins < 16; joins++) {
      for (const faction of FACTIONS) {
        const sprite = cache.get(100, 'wall', faction, 10, 'full', 'body', joins);
        expect(cache.get(100, 'wall', faction, 10, 'full', 'body', joins)).toBe(sprite);
        sprites.add(sprite);
      }
    }
    expect(sprites.size).toBe(16 * FACTIONS.length);
    expect(drawn.map(({ key }) => key.joins)).toEqual(
      Array.from({ length: 16 }, (_, joins) => FACTIONS.map(() => joins)).flat(),
    );
    // Without joins, as for every other building, it is the one with none.
    expect(cache.get(100, 'wall', 'blue', 10, 'full', 'body')).toBe(
      cache.get(100, 'wall', 'blue', 10, 'full', 'body', 0),
    );
  });

  it('makes a canvas that holds the sprite at the zoom level', () => {
    const { cache } = setUp();
    const canvas = cache.get(100, 'waterPump', 'red', 10, 'full', 'body');
    expect([canvas.width, canvas.height]).toEqual([100, 100]);
  });

  it('drops the old sprites when the zoom level changes', () => {
    const { cache, drawn, canvases } = setUp();
    const old = cache.get(100, 'barracks', 'blue', 10, 'full', 'body');
    const fresh = cache.get(150, 'barracks', 'blue', 10, 'full', 'body');
    expect(fresh).not.toBe(old);
    expect(drawn).toHaveLength(2);
    expect(canvases[0]?.canvas.width).toBe(0);
  });
});

describe('a building that rises (AC-BLD-002.5)', () => {
  const rising = (type: BuildingType, step: number, part: BuildingPart = 'body'): BuildingKey => ({
    ...keyOf(type, part),
    step,
  });

  function building(type: BuildingType, share: number, finished = false): Building {
    const ticks = secondsToTicks(VALUES.buildings[type].buildTime);
    return {
      id: 1,
      type,
      faction: 'blue',
      x: 0,
      y: 0,
      health: 1,
      builtTicks: Math.round(share * ticks),
      nextShotTick: 0,
      nextAlertTick: 0,
      finished,
    };
  }

  it('is drawn filling in from the ground, a little more at each step', () => {
    for (const type of BUILDING_TYPES) {
      const { height } = VALUES.buildings[type].size;
      const heights = Array.from({ length: BUILDING_STEPS }, (_, step) => {
        const [clip] = record(rising(type, step)).clips;
        expect(clip, `${type} step ${step}`).toBeDefined();
        // Grows from the bottom edge of its footprint.
        expect((clip?.y ?? 0) + (clip?.height ?? 0)).toBeCloseTo(height / 2);
        return clip?.height ?? 0;
      });
      for (let i = 1; i < heights.length; i++) {
        expect(heights[i], `${type} step ${i}`).toBeGreaterThan(heights[i - 1] ?? 0);
      }
      expect(heights.at(-1)).toBeLessThan(height);
      expect(heights[0]).toBeGreaterThan(0);
    }
  });

  it('shows a frame around its place, which a finished building has no use for', () => {
    for (const type of BUILDING_TYPES) {
      const finished = record(rising(type, BUILDING_STEPS));
      const started = record(rising(type, 0));
      expect(finished.clips, type).toEqual([]);
      expect(started.colours, type).toContain(BUILDING_INK.scaffold);
      expect(finished.colours, type).not.toContain(BUILDING_INK.scaffold);
    }
  });

  it('draws the shadow of only the part that has risen', () => {
    const low = record(rising('vehicleFactory', 1, 'shadow')).clips[0];
    const high = record(rising('vehicleFactory', 8, 'shadow')).clips[0];
    expect(high?.height).toBeGreaterThan(low?.height ?? 0);
  });

  it('puts no gun on a turret that is still rising', () => {
    expect(record(rising('gunTurret', 4, 'gun')).fills).toBe(0);
    expect(record(rising('gunTurret', BUILDING_STEPS, 'gun')).fills).toBeGreaterThan(0);
  });

  it('turns build progress into a step, rounded down so that few sprites are made', () => {
    const type = 'fuelPlant';
    expect(stepOf({ bonuses: [] }, building(type, 0))).toBe(0);
    expect(stepOf({ bonuses: [] }, building(type, 0.05))).toBe(0);
    expect(stepOf({ bonuses: [] }, building(type, 0.5))).toBe(5);
    expect(stepOf({ bonuses: [] }, building(type, 0.54))).toBe(5);
    expect(stepOf({ bonuses: [] }, building(type, 0.99))).toBe(BUILDING_STEPS - 1);
    // Whatever the ticks say, a finished building is whole, and an unfinished one never is.
    expect(stepOf({ bonuses: [] }, building(type, 1, true))).toBe(BUILDING_STEPS);
    expect(stepOf({ bonuses: [] }, building(type, 1))).toBe(BUILDING_STEPS - 1);
  });

  it('rises by the shorter time with grid rerouting, for the player only (REQ-HUB-008)', () => {
    const bonuses = ['gridRerouting'] as const;
    // Half of the 160 ticks that it takes then, and of the 200 that it takes otherwise.
    const plant = { type: 'fuelPlant', builtTicks: 80, finished: false } as const;
    expect(stepOf({ bonuses }, { ...plant, faction: 'blue' })).toBe(5);
    expect(stepOf({ bonuses }, { ...plant, faction: 'red' })).toBe(4);
    expect(stepOf({ bonuses: [] }, { ...plant, faction: 'blue' })).toBe(4);
  });

  it('draws a new sprite for each step, and none for a change within a step', () => {
    const { cache, drawn } = setUpCache();
    const get = (step: number) => cache.get(100, 'barracks', 'blue', step, 'full', 'body');
    const steps = Array.from({ length: BUILDING_STEPS + 1 }, (_, step) => get(step));
    expect(new Set(steps).size).toBe(BUILDING_STEPS + 1);
    for (let step = 0; step <= BUILDING_STEPS; step++) get(step);
    expect(drawn).toHaveLength(BUILDING_STEPS + 1);
  });
});

function setUpCache() {
  const drawn: BuildingKey[] = [];
  const cache = new BuildingSpriteCache((width, height) => fakeCanvas(width, height).canvas, {
    reach: () => 0.5,
    draw: (_context, key) => drawn.push({ ...key }),
  });
  return { cache, drawn };
}

describe('a building that gets too little fuel (AC-ECO-004.5)', () => {
  const fuelled = (type: BuildingType, look: BuildingKey['look']): BuildingKey => ({
    ...keyOf(type),
    look,
  });
  const plants = (count: number) =>
    Array.from(
      { length: count },
      () => ({ type: 'fuelPlant', faction: 'blue', finished: true }) as const,
    );
  const consumers = [
    { type: 'substrateRefinery', faction: 'blue', finished: true },
    { type: 'waterPump', faction: 'blue', finished: true },
    { type: 'barracks', faction: 'blue', finished: true },
    { type: 'vehicleFactory', faction: 'blue', finished: true },
    { type: 'gunTurret', faction: 'blue', finished: true },
  ] as const;
  // They need 130 fuel, and one plant makes 100.
  const need = fuelBalance({ bonuses: [] }, [...plants(0), ...consumers], 1);

  it('looks normal at full fuel, whatever the building', () => {
    const balance = fuelBalance({ bonuses: [] }, [...plants(2), ...consumers], 1);
    for (const type of BUILDING_TYPES) expect(fuelLookOf(type, balance), type).toBe('full');
  });

  it('looks dimmer when slowed, taking the look from the fuel balance', () => {
    const balance = fuelBalance({ bonuses: [] }, [...plants(1), ...consumers], 1);
    expect(balance.efficiency).toBeCloseTo(100 / 130);
    for (const type of ['substrateRefinery', 'waterPump', 'barracks', 'vehicleFactory'] as const) {
      expect(fuelLookOf(type, balance), type).toBe('slowed');
    }
  });

  it('has a radar go dark with any lack of fuel, because it has stopped (D-50.4, D-50.5)', () => {
    const balance = fuelBalance({ bonuses: [] }, [...plants(1), ...consumers], 1);
    expect(balance.efficiency).toBeGreaterThan(0.5);
    expect(fuelLookOf('radar', balance)).toBe('dark');
    expect(fuelLookOf('radar', need)).toBe('dark');
  });

  it('looks dark when stopped', () => {
    expect(need.efficiency).toBe(0);
    for (const type of ['substrateRefinery', 'waterPump', 'barracks', 'vehicleFactory'] as const) {
      expect(fuelLookOf(type, need), type).toBe('dark');
    }
  });

  it.each(['gunTurret', 'broadcastTower', 'geneClinic'] as const)(
    'keeps a %s normal until it stops working, which is below half the need',
    (type) => {
      const factories = (count: number) =>
        Array.from(
          { length: count },
          () => ({ type: 'vehicleFactory', faction: 'blue', finished: true }) as const,
        );
      // One plant makes 100, and each factory needs 40: 5 of them need exactly twice that.
      const exactlyHalf = fuelBalance({ bonuses: [] }, [...plants(1), ...factories(5)], 1);
      expect(exactlyHalf.production * 2).toBe(exactlyHalf.need);
      expect(fuelLookOf(type, exactlyHalf)).toBe('full');
      expect(
        fuelLookOf(type, fuelBalance({ bonuses: [] }, [...plants(1), ...factories(6)], 1)),
      ).toBe('dark');
      expect(fuelLookOf(type, need)).toBe('dark');
      // Factories slow down in the same balance, as they should.
      expect(fuelLookOf('vehicleFactory', exactlyHalf)).toBe('slowed');
    },
  );

  it('looks normal for what needs no fuel, even with none', () => {
    expect(fuelLookOf('fuelPlant', need)).toBe('full');
    expect(fuelLookOf('campCentre', need)).toBe('full');
  });

  it('lays a dimming over the drawing, darker when stopped', () => {
    const overlay = (look: BuildingKey['look']) => record(fuelled('barracks', look)).overlays;
    expect(overlay('full')).toEqual([]);
    const [slowed] = overlay('slowed');
    const [dark] = overlay('dark');
    expect(slowed).toMatchObject({ colour: BUILDING_INK.dim, operation: 'source-atop' });
    expect(dark).toMatchObject({ colour: BUILDING_INK.dim, operation: 'source-atop' });
    expect(slowed?.alpha).toBe(FUEL_DIMMING.slowed);
    expect(dark?.alpha).toBe(FUEL_DIMMING.dark);
    expect(FUEL_DIMMING.slowed).toBeGreaterThan(0);
    expect(FUEL_DIMMING.dark).toBeGreaterThan(FUEL_DIMMING.slowed);
  });

  it('dims the lights too, and puts them out when stopped', () => {
    const lamps = (look: BuildingKey['look']) => record(fuelled('vehicleFactory', look)).colours;
    expect(lamps('full')).toContain(BUILDING_INK.lamp);
    expect(lamps('slowed')).toContain(BUILDING_INK.lampDim);
    expect(lamps('slowed')).not.toContain(BUILDING_INK.lamp);
    expect(lamps('dark')).toContain(BUILDING_INK.lampOff);
    expect(lamps('dark')).not.toContain(BUILDING_INK.lampDim);
  });

  it('does not dim a shadow or a mark, and draws a sprite for each look', () => {
    for (const part of ['shadow', 'mark'] as const) {
      expect(record({ ...fuelled('barracks', 'dark'), part }).overlays).toEqual([]);
    }
    const { cache, drawn } = setUpCache();
    for (const look of ['full', 'slowed', 'dark'] as const) {
      cache.get(100, 'barracks', 'blue', BUILDING_STEPS, look, 'body');
    }
    expect(drawn.map((key) => key.look)).toEqual(['full', 'slowed', 'dark']);
  });

  it.each(['gunTurret', 'radar'] as const)(
    'dims what turns on a %s as well as its base',
    (type) => {
      expect(record({ ...fuelled(type, 'dark'), part: 'gun' }).overlays).toHaveLength(1);
      expect(record(fuelled(type, 'dark')).overlays).toHaveLength(1);
    },
  );
});
