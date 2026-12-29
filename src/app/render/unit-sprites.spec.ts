import { FACTIONS } from '../../game/faction';
import { hasTurret } from '../../game/combat/weapons';
import { harvesterLoadOf } from '../../game/bonuses';
import { TICK_RATE } from '../../game/clock';
import type { Harvest, HarvestPhase } from '../../game/economy/harvesting';
import type { Travel } from '../../game/units/unit';
import { type Mutation, MUTATIONS, UNIT_TYPES, VALUES } from '../../game/values';
import {
  BEAST_INK,
  FACTION_SHADES,
  MARK_INK,
  PALETTE,
  SHADOW_INK,
  SIDE_SHADES,
  UNIT_INK,
} from './palette';
import type { SpriteKey, SpriteLayer, SpritePart } from './sprite-cache';
import {
  ART_SCALE,
  bedPulse,
  DEPLOY_STEPS,
  deployStep,
  mechFrame,
  crystalsShown,
  drawUnitSprite,
  gearFrame,
  hullFrame,
  isBedPulsing,
  RISE_STEPS,
  riseStep,
  risingLegs,
  isSquad,
  LOAD_CRYSTALS,
  MARK_HEIGHT,
  mutationBits,
  MUZZLE,
  SHADE_OFFSET,
  soldierSlots,
  TOP_OFFSET,
  TREAD_FRAMES,
  UNIT_ART,
  unitParts,
  WALK_FRAMES,
} from './unit-sprites';

/** A context that remembers the colours and the corners of everything drawn. */
function record(key: SpriteKey) {
  const colours = new Set<string>();
  const points: [number, number][] = [];
  /** The colour and the corners of each shape. */
  const shapes: { colour: string; points: [number, number][] }[] = [];
  let start = 0;
  let fills = 0;
  const context = {
    fillStyle: '',
    beginPath: () => {
      start = points.length;
    },
    closePath: () => undefined,
    moveTo: (x: number, y: number) => points.push([x, y]),
    lineTo: (x: number, y: number) => points.push([x, y]),
    quadraticCurveTo: () => undefined,
    roundRect: (x: number, y: number, w: number, h: number) => {
      points.push([x, y], [x + w, y + h]);
    },
    arc: (x: number, y: number, r: number) => {
      points.push([x - r, y - r], [x + r, y + r]);
    },
    ellipse: (x: number, y: number, rx: number, ry: number) => {
      points.push([x - rx, y - ry], [x + rx, y + ry]);
    },
    fill: () => {
      fills++;
      colours.add(context.fillStyle);
      shapes.push({ colour: context.fillStyle, points: points.slice(start) });
    },
  };
  drawUnitSprite(context as unknown as CanvasRenderingContext2D, key);
  return { colours, points, shapes, fills };
}

function keyOf(
  type: SpriteKey['type'],
  layer: SpriteLayer,
  part: SpritePart = 'hull',
  soldiers = 0,
  faction: SpriteKey['faction'] = 'blue',
  frame = 0,
): SpriteKey {
  return { type, faction, soldiers, part, layer, frame, mutations: 0 };
}

/** The gear of a unit in a frame. */
function gearOf(type: SpriteKey['type'], frame: number, soldiers = isSquad(type) ? 1 : 0) {
  return record(keyOf(type, 'shade', 'gear', soldiers, 'blue', frame));
}

/** The left end of each shape, in tiles. */
const lefts = (shapes: { points: [number, number][] }[]) =>
  shapes.map(({ points }) => points[0]?.[0] ?? 0);

/**
 * How far the first tread of a vehicle goes back from one frame to the next, in tiles. In these
 * two frames none narrows at the end of its track or wheel, however far apart they are.
 */
function treadStep(type: SpriteKey['type']): number {
  const [before = 0, after = 0] = [4, 5].map((frame) => {
    const treads = gearOf(type, frame).shapes.filter(({ colour }) => colour === UNIT_INK.tread);
    const [[left = 0] = [], [right = 0] = []] = treads[0]?.points ?? [];
    expect(right - left, type).toBeCloseTo(ART_SCALE[type]);
    return left;
  });
  return before - after;
}

const BEASTS = ['tamedBeast', 'chimera'] as const;
/** What runs on tracks or wheels. A mech walks. */
const VEHICLES = UNIT_TYPES.filter((type) => !isSquad(type) && !isBeast(type) && type !== 'mech');
const SQUADS = UNIT_TYPES.filter(isSquad);

function isBeast(type: SpriteKey['type']): boolean {
  return BEASTS.some((beast) => beast === type);
}
const TURRETED = ['mainTank', 'scoutVehicle'] as const;

describe('soldierSlots', () => {
  it('has a place for each soldier, with no two in the same place', () => {
    for (const soldiers of [1, 2, 3, 4]) {
      const slots = soldierSlots(soldiers);
      expect(slots).toHaveLength(soldiers);
      expect(new Set(slots.map((slot) => `${slot.x},${slot.y}`)).size).toBe(soldiers);
    }
  });
});

describe('drawUnitSprite', () => {
  it('draws as many soldiers as the squad shows (AC-UNT-002.2)', () => {
    for (const type of SQUADS) {
      const [one, two, three, four] = [1, 2, 3, 4].map(
        (soldiers) => record(keyOf(type, 'body', 'hull', soldiers)).fills,
      ) as [number, number, number, number];
      expect(one).toBeGreaterThan(0);
      expect(two).toBe(one * 2);
      expect(three).toBe(one * 3);
      expect(four).toBe(one * 4);
    }
  });

  it('draws a squad as the same number of soldiers in every layer', () => {
    const count = (layer: SpriteLayer) =>
      record(keyOf('rifleInfantry', layer, 'hull', 3)).fills /
      record(keyOf('rifleInfantry', layer, 'hull', 1)).fills;
    expect([count('shadow'), count('shade'), count('body'), count('top')]).toEqual([3, 3, 3, 3]);
  });

  it('draws the shadow as one flat colour, so that overlaps are not darker', () => {
    for (const type of UNIT_TYPES) {
      const soldiers = isSquad(type) ? 4 : 0;
      for (const part of unitParts({ type })) {
        const { colours, fills } = record(keyOf(type, 'shadow', part, soldiers));
        expect(fills).toBeGreaterThan(0);
        expect([...colours]).toEqual([SHADOW_INK]);
      }
    }
  });

  it('uses all three shades of the faction, and none of the others', () => {
    for (const faction of FACTIONS) {
      const others = FACTIONS.filter((f) => f !== faction).flatMap((f) => FACTION_SHADES[f]);
      const used = new Set<string>();
      for (const type of UNIT_TYPES) {
        const soldiers = isSquad(type) ? 4 : 0;
        for (const part of unitParts({ type })) {
          for (const layer of ['shade', 'body', 'top'] as const) {
            for (const colour of record(keyOf(type, layer, part, soldiers, faction)).colours) {
              used.add(colour);
            }
          }
        }
      }
      for (const shade of FACTION_SHADES[faction]) expect(used).toContain(shade);
      for (const shade of others) expect(used).not.toContain(shade);
    }
  });

  it('keeps the darkest shade for the shade layer and the lightest for the top', () => {
    const [light, , dark] = FACTION_SHADES.red;
    const colours = (layer: SpriteLayer) =>
      record(keyOf('mainTank', layer, 'hull', 0, 'red')).colours;
    expect(colours('shade')).toContain(dark);
    expect(colours('body')).not.toContain(dark);
    expect(colours('body')).not.toContain(light);
    expect(colours('top')).toContain(light);
  });

  it('puts no light or shade on one side only, because it would turn with the unit (D-9.3)', () => {
    const [light, , dark] = FACTION_SHADES.blue;
    for (const type of UNIT_TYPES) {
      const soldiers = isSquad(type) ? 1 : 0;
      for (const part of unitParts({ type })) {
        for (const layer of ['shade', 'body', 'top'] as const) {
          for (const { colour, points } of record(keyOf(type, layer, part, soldiers)).shapes) {
            if (colour !== light && colour !== dark) continue;
            const ys = points.map(([, y]) => y);
            expect(Math.min(...ys) + Math.max(...ys), `${type} ${part} ${layer}`).toBeCloseTo(0);
          }
        }
      }
    }
  });

  it('puts the mark of an enemy clear of a vehicle, a mech or a beast that faces up or down', () => {
    // Layers are moved a little from the unit's place.
    const moved = Math.max(Math.abs(TOP_OFFSET.hull.y), SHADE_OFFSET.hull.y);
    const lowest = Math.max(...record(keyOf('mainTank', 'body', 'mark')).points.map(([, y]) => y));
    for (const type of [...VEHICLES, ...BEASTS, 'mech'] as const) {
      // The gun of artillery is in its top, and may reach under the mark, as a tank's does.
      const layers = ['shade', 'body', ...(type === 'artillery' ? [] : ['top' as const])] as const;
      const hull = layers.flatMap((layer) => [
        ...record(keyOf(type, layer)).points,
        ...gearOf(type, 0).points,
      ]);
      const length = Math.max(...hull.map(([x]) => Math.abs(x)));
      expect(MARK_HEIGHT[type] - lowest, type).toBeGreaterThanOrEqual(length + moved);
    }
  });

  it('gives only the tank, the scout vehicle and a deployed mech a gun and a turret, as separate sprites', () => {
    expect(unitParts({ type: 'mech', deployed: { readyTick: 0 } })).toEqual([
      'hull',
      'gun',
      'turret',
    ]);
    for (const type of UNIT_TYPES) {
      const parts = hasTurret({ type }) ? ['hull', 'gun', 'turret'] : ['hull'];
      expect(unitParts({ type }), type).toEqual(parts);
    }
  });

  it.each(TURRETED)('draws the gun of a %s apart from its turret (AC-APP-005.5)', (type) => {
    const colours = (part: SpritePart) => record(keyOf(type, 'body', part)).colours;
    expect(colours('gun')).toContain(UNIT_INK.muzzle);
    expect(colours('turret')).not.toContain(UNIT_INK.muzzle);
    expect(colours('turret')).not.toContain(UNIT_INK.stone);
  });

  it.each(TURRETED)('starts the shadow of the gun of a %s where its turret ends', (type) => {
    const xs = (layer: SpriteLayer, part: SpritePart) =>
      record(keyOf(type, layer, part)).points.map(([x]) => x);
    const turretFront = Math.max(...xs('shadow', 'turret'));
    expect(Math.min(...xs('shadow', 'gun'))).toBeCloseTo(turretFront);
    expect(Math.max(...xs('shadow', 'gun'))).toBeCloseTo(Math.max(...xs('body', 'gun')));
    // The gun itself starts under the turret, so that no gap shows between them.
    expect(Math.min(...xs('body', 'gun'))).toBeLessThan(turretFront);
  });

  it('says where the muzzle of each weapon is, as it is drawn', () => {
    const shooters = [
      ['mainTank', 'gun', 0],
      ['scoutVehicle', 'gun', 0],
      ['rifleInfantry', 'hull', 1],
      ['rocketInfantry', 'hull', 1],
      ['augmentedTrooper', 'hull', 1],
      ['mech', 'hull', 0],
    ] as const;
    for (const [type, part, soldiers] of shooters) {
      const { shapes } = record(keyOf(type, 'body', part, soldiers));
      const xs = (shape: (typeof shapes)[number]) => shape.points.map(([x]) => x);
      const ys = (shape: (typeof shapes)[number]) => shape.points.map(([, y]) => y);
      const front = Math.max(...shapes.flatMap(xs));
      expect(front, type).toBeCloseTo(MUZZLE[type].x);
      // The middle of what ends there. A mech has two guns, one on each side.
      const ends = shapes.filter((shape) => xs(shape).includes(front)).map(ys);
      const middles = ends.map((end) => (Math.min(...end) + Math.max(...end)) / 2);
      expect(Math.max(...middles), type).toBeCloseTo(MUZZLE[type].y);
    }
  });

  it('gives artillery a gun that is longer than that of a tank, and ends at its muzzle', () => {
    const front = Math.max(...record(keyOf('artillery', 'top')).points.map(([x]) => x));
    expect(front).toBeCloseTo(MUZZLE.artillery.x);
    expect(front).toBeGreaterThan(MUZZLE.mainTank.x);
  });

  it('draws a mark for enemies in the colour of the faction', () => {
    const { fills, colours } = record(keyOf('mainTank', 'body', 'mark', 0, 'red'));
    expect(fills).toBeGreaterThan(0);
    expect(colours).toContain(FACTION_SHADES.red[1]);
  });

  it('keeps every sprite within its reach, so that none is cut off', () => {
    for (const type of UNIT_TYPES) {
      const soldiers = isSquad(type) ? 4 : 0;
      for (const part of [...unitParts({ type }), 'mark'] as const) {
        for (const layer of ['shadow', 'shade', 'body', 'top'] as const) {
          const key = keyOf(type, layer, part, soldiers);
          const reach = UNIT_ART.reach(key);
          for (const [x, y] of record(key).points) {
            expect(Math.abs(x), `${type} ${part} ${layer}`).toBeLessThanOrEqual(reach);
            expect(Math.abs(y), `${type} ${part} ${layer}`).toBeLessThanOrEqual(reach);
          }
        }
      }
    }
  });
});

describe('gearFrame (AC-APP-005.4)', () => {
  /** How far the treads of a vehicle are apart, in tiles, by going until the frames repeat. */
  const lap = (type: SpriteKey['type']) => {
    let distance = 0;
    while (gearFrame(type, distance, true) !== TREAD_FRAMES - 1) distance += 0.0005;
    while (gearFrame(type, distance, true) !== 0) distance += 0.0005;
    return distance;
  };

  it('goes through the frames of the treads with the distance, and starts again', () => {
    for (const type of VEHICLES) {
      const length = lap(type);
      const frames = Array.from({ length: TREAD_FRAMES * 2 }, (_, i) =>
        gearFrame(type, ((i + 0.5) / TREAD_FRAMES) * length, true),
      );
      const once = Array.from({ length: TREAD_FRAMES }, (_, i) => i);
      expect(frames, type).toEqual([...once, ...once]);
    }
  });

  it('runs the other way backwards', () => {
    for (const type of VEHICLES) {
      const length = lap(type);
      const frames = Array.from({ length: TREAD_FRAMES }, (_, i) =>
        gearFrame(type, (-(i + 0.5) / TREAD_FRAMES) * length, true),
      );
      expect(frames, type).toEqual(
        Array.from({ length: TREAD_FRAMES }, (_, i) => TREAD_FRAMES - 1 - i),
      );
    }
  });

  it('keeps the frame of a vehicle that stops', () => {
    for (const type of VEHICLES) {
      expect(gearFrame(type, 0.1, false)).toBe(gearFrame(type, 0.1, true));
    }
  });

  it('never passes half the way between two treads in a drawn frame, at 30 a second', () => {
    // With half of it they show no direction, and with more they seem to run backwards.
    for (const type of VEHICLES) {
      const step = VALUES.units[type].speed / 30;
      const start = lap(type) / TREAD_FRAMES / 4;
      for (let i = 0; i < 60; i++) {
        const [from, to] = [i, i + 1].map((n) => gearFrame(type, start + n * step, true)) as [
          number,
          number,
        ];
        const passed = (to - from + TREAD_FRAMES) % TREAD_FRAMES;
        expect(passed / TREAD_FRAMES, type).toBeLessThan(0.5);
      }
    }
  });

  it('turns the treads as fast as the vehicle goes', () => {
    for (const type of VEHICLES) {
      expect(lap(type), type).toBeCloseTo(treadStep(type) * TREAD_FRAMES, 2);
    }
  });

  it('takes two steps in the distance that the art set does', () => {
    const [start, walk] = [0.0001, 0.0001 + (Math.PI * 2 * 0.055) / 0.9];
    for (const share of [0, 0.3, 0.6]) {
      const ahead = share * (walk - start);
      const frame = gearFrame('rifleInfantry', start + ahead, true);
      expect(gearFrame('rifleInfantry', walk + ahead, true)).toBe(frame);
      expect(frame).toBe(1 + Math.floor(share * WALK_FRAMES));
    }
  });

  it('walks a squad through all frames of a step, and none of them is standing', () => {
    for (const type of SQUADS) {
      const walk = Array.from({ length: 200 }, (_, i) => gearFrame(type, (i - 100) * 0.01, true));
      expect(new Set(walk).size).toBe(WALK_FRAMES);
      const standing = gearFrame(type, 0.7, false);
      expect(walk).not.toContain(standing);
      expect(gearFrame(type, 0, false)).toBe(standing);
    }
  });
});

describe('the gear of a unit (AC-APP-005.4)', () => {
  it('is taken out of the hull, but stays in its shadow', () => {
    for (const type of UNIT_TYPES) {
      const soldiers = isSquad(type) ? 1 : 0;
      const hull = (['shade', 'body', 'top'] as const).reduce(
        (sum, layer) => sum + record(keyOf(type, layer, 'hull', soldiers)).fills,
        0,
      );
      const gear = gearOf(type, 0).fills;
      expect(gear, type).toBeGreaterThan(0);
      expect(record(keyOf(type, 'shadow', 'hull', soldiers)).fills, type).toBe(hull + gear);
    }
  });

  it('has only neutral colours, so that both factions share it', () => {
    for (const type of UNIT_TYPES) {
      for (const faction of FACTIONS) {
        const { colours } = record(keyOf(type, 'shade', 'gear', isSquad(type) ? 4 : 0, faction, 1));
        for (const shade of FACTION_SHADES[faction]) expect(colours, type).not.toContain(shade);
      }
    }
  });

  it('moves the treads back along a vehicle that goes forward, as if they held the ground', () => {
    for (const type of VEHICLES) {
      expect(treadStep(type), type).toBeGreaterThan(0);
    }
  });

  it('shows a tread on every track and wheel in every frame', () => {
    for (const type of VEHICLES) {
      for (let frame = 0; frame < TREAD_FRAMES; frame++) {
        const { shapes } = gearOf(type, frame);
        // Each track or wheel is drawn before its own treads.
        shapes.forEach(({ colour }, i) => {
          if (colour !== UNIT_INK.track) return;
          expect(shapes[i + 1]?.colour, `${type} ${frame}`).toBe(UNIT_INK.tread);
        });
      }
    }
  });

  it('keeps the tracks and wheels themselves still', () => {
    for (const type of VEHICLES) {
      const tracks = (frame: number) =>
        gearOf(type, frame).shapes.filter(({ colour }) => colour === UNIT_INK.track);
      expect(tracks(0).length).toBeGreaterThan(0);
      for (let frame = 1; frame < TREAD_FRAMES; frame++) expect(tracks(frame)).toEqual(tracks(0));
    }
  });

  it('keeps every tread on its track or wheel', () => {
    for (const type of VEHICLES) {
      for (let frame = 0; frame < TREAD_FRAMES; frame++) {
        const { shapes } = gearOf(type, frame);
        const grounds = shapes.filter(({ colour }) => colour === UNIT_INK.track);
        for (const { points } of shapes.filter(({ colour }) => colour === UNIT_INK.tread)) {
          const inside = grounds.some(({ points: [a = [0, 0], b = [0, 0]] }) =>
            points.every(([x, y]) => x >= a[0] && x <= b[0] && y >= a[1] && y <= b[1]),
          );
          expect(inside, `${type} ${frame}`).toBe(true);
        }
      }
    }
  });

  it('puts the feet of a standing soldier together', () => {
    const standing = gearFrame('rifleInfantry', 0, false);
    for (const soldiers of [1, 4]) {
      const xs = lefts(gearOf('rifleInfantry', standing, soldiers).shapes);
      expect(xs).toHaveLength(soldiers * 2);
      for (let i = 0; i < xs.length; i += 2) expect(xs[i]).toBeCloseTo(xs[i + 1] ?? NaN);
    }
  });

  it('swings the feet of a walking soldier against each other, both ways', () => {
    const [still = 0] = lefts(gearOf('rifleInfantry', 0).shapes);
    const swings: number[] = [];
    for (let i = 0; i < 100; i++) {
      const frame = gearFrame('rifleInfantry', i * 0.01, true);
      const [left = 0, right = 0] = lefts(gearOf('rifleInfantry', frame).shapes);
      expect(left - still).toBeCloseTo(still - right);
      swings.push(left - still);
    }
    expect(Math.max(...swings)).toBeGreaterThan(0.1);
    expect(Math.min(...swings)).toBeLessThan(-0.1);
  });

  it('has the soldiers of a squad at different points of the step', () => {
    const xs = lefts(gearOf('rifleInfantry', gearFrame('rifleInfantry', 0, true), 4).shapes);
    const apart = [0, 1, 2, 3].map((i) => ((xs[i * 2] ?? 0) - (xs[i * 2 + 1] ?? 0)).toFixed(3));
    expect(new Set(apart).size).toBe(4);
  });

  it('keeps every frame within its reach, so that none is cut off', () => {
    for (const type of UNIT_TYPES) {
      const soldiers = isSquad(type) ? 4 : 0;
      for (let frame = 0; frame <= Math.max(TREAD_FRAMES, WALK_FRAMES); frame++) {
        const reach = UNIT_ART.reach(keyOf(type, 'shade', 'gear', soldiers, 'blue', frame));
        for (const [x, y] of gearOf(type, frame, soldiers).points) {
          expect(Math.max(Math.abs(x), Math.abs(y)), type).toBeLessThanOrEqual(reach);
        }
      }
    }
  });
});

describe('the nipper (AC-WLD-001.4)', () => {
  const layers = ['shade', 'body', 'top'] as const;
  const legs = (frame: number) => gearOf('nipper', frame).points;

  it('is plum, with crystals of the substrate, and has no colour of a faction (D-33.2)', () => {
    const used = layers.flatMap((layer) => [
      ...record(keyOf('nipper', layer, 'hull', 0, 'wildlife')).colours,
    ]);
    for (const shade of SIDE_SHADES.wildlife) expect(used).toContain(shade);
    expect(used).toContain(PALETTE.crystal);
    for (const faction of FACTIONS) {
      for (const shade of FACTION_SHADES[faction]) expect(used).not.toContain(shade);
    }
  });

  it('has the mark of an enemy in a colour of its own', () => {
    const { colours } = record(keyOf('nipper', 'body', 'mark', 0, 'wildlife'));
    expect(colours).toContain(MARK_INK.wildlife);
    expect(new Set(Object.values(MARK_INK)).size).toBe(4);
  });

  it('is lit alike on both sides, because it turns (D-9.3)', () => {
    for (const layer of layers) {
      const { points } = record(keyOf('nipper', layer, 'hull', 0, 'wildlife'));
      const ys = points.map(([, y]) => y);
      expect(Math.min(...ys) + Math.max(...ys), layer).toBeCloseTo(0);
    }
  });

  it('runs on legs that move in every frame, and stand still when it does', () => {
    const run = Array.from({ length: 200 }, (_, i) => gearFrame('nipper', i * 0.01, true));
    expect(new Set(run).size).toBe(WALK_FRAMES);
    expect(run).not.toContain(gearFrame('nipper', 0.7, false));
    expect(gearFrame('nipper', 0.7, false)).toBe(gearFrame('nipper', 0, false));
    for (let frame = 1; frame < WALK_FRAMES; frame++) {
      expect(legs(frame)).not.toEqual(legs(frame + 1));
    }
  });

  it('is within its reach in every part and frame, so that nothing is cut off', () => {
    const inside = (key: SpriteKey) => {
      const reach = UNIT_ART.reach(key);
      for (const [x, y] of record(key).points) {
        expect(Math.max(Math.abs(x), Math.abs(y)), key.part).toBeLessThanOrEqual(reach);
      }
    };
    for (const layer of ['shadow', ...layers] as const) {
      inside(keyOf('nipper', layer, 'hull', 0, 'wildlife'));
    }
    for (let frame = 0; frame <= WALK_FRAMES; frame++) {
      inside(keyOf('nipper', 'shade', 'gear', 0, 'wildlife', frame));
    }
  });
});

describe('the slab (AC-WLD-003.2, 003.3)', () => {
  const layers = ['shade', 'body', 'top'] as const;
  const hull = (layer: SpriteLayer, step: number) =>
    record(keyOf('slab', layer, 'hull', 0, 'wildlife', step));
  const front = (step: number) => Math.max(...hull('shade', step).points.map(([x]) => x));
  const side = (frame: number) =>
    Math.max(0, ...gearOf('slab', frame).points.map(([, y]) => Math.abs(y)));
  const slab = (mood: 'calm' | 'provoked' | 'returning', changedTick: number | null) => ({
    grazing: {
      mood,
      changedTick,
      home: { x: 0, y: 0 },
      targetId: null,
      nearIds: [],
      shooters: [],
      retreating: false,
      unseenTicks: 0,
    },
  });

  it('is a boulder with no legs or head while it is calm, and an animal once it stands', () => {
    expect(gearOf('slab', risingLegs(0)).fills).toBe(0);
    expect(side(risingLegs(RISE_STEPS))).toBeGreaterThan(0.8);
    const eye = '#ffd257';
    expect(hull('body', 0).colours).not.toContain(eye);
    expect(hull('body', RISE_STEPS).colours).toContain(eye);
  });

  it('changes from one to the other step by step', () => {
    for (let step = 0; step < RISE_STEPS; step++) {
      expect(front(step + 1), `${step}`).toBeGreaterThanOrEqual(front(step));
      expect(side(risingLegs(step + 1)), `${step}`).toBeGreaterThan(side(risingLegs(step)));
    }
    expect(front(RISE_STEPS)).toBeGreaterThan(front(0) + 0.4);
  });

  it('stands up within half a second of being provoked, and lies down when it is calm', () => {
    const steps = (mood: 'calm' | 'provoked') =>
      Array.from({ length: 12 }, (_, i) => riseStep(slab(mood, 100), 100 + i));
    const up = steps('provoked');
    expect(up[0]).toBe(0);
    expect(up.at(-1)).toBe(RISE_STEPS);
    expect(up).toEqual([...up].sort((a, b) => a - b));
    expect(new Set(up).size).toBe(RISE_STEPS + 1);
    expect(steps('calm')).toEqual(up.map((step) => RISE_STEPS - step));
    // It walks back on its feet, and one that was never provoked lies.
    expect(riseStep(slab('returning', 100), 300)).toBe(RISE_STEPS);
    expect(riseStep(slab('calm', null), 0)).toBe(0);
    expect(riseStep({}, 100)).toBe(0);
  });

  it('is plum, with the crystals of the substrate, in both looks (D-33.2)', () => {
    for (const step of [0, RISE_STEPS]) {
      const used = layers.flatMap((layer) => [...hull(layer, step).colours]);
      for (const shade of SIDE_SHADES.wildlife) expect(used).toContain(shade);
      expect(used).toContain(PALETTE.crystal);
      for (const faction of FACTIONS) {
        for (const shade of FACTION_SHADES[faction]) expect(used).not.toContain(shade);
      }
    }
  });

  it('walks on legs that move in every frame, and stand still when it does', () => {
    for (let frame = 1; frame < WALK_FRAMES; frame++) {
      expect(gearOf('slab', frame).points).not.toEqual(gearOf('slab', frame + 1).points);
    }
    expect(gearFrame('slab', 0.7, false)).toBe(0);
    expect(gearOf('slab', 0).points).toEqual(gearOf('slab', risingLegs(RISE_STEPS)).points);
  });

  it('is within its reach in every part and frame, so that nothing is cut off', () => {
    const inside = (key: SpriteKey) => {
      const reach = UNIT_ART.reach(key);
      for (const [x, y] of record(key).points) {
        expect(Math.max(Math.abs(x), Math.abs(y)), key.part).toBeLessThanOrEqual(reach);
      }
    };
    for (const layer of ['shadow', ...layers] as const) {
      for (let step = 0; step <= RISE_STEPS; step++) {
        inside(keyOf('slab', layer, 'hull', 0, 'wildlife', step));
      }
    }
    for (let frame = 0; frame <= risingLegs(RISE_STEPS); frame++) {
      inside(keyOf('slab', 'shade', 'gear', 0, 'wildlife', frame));
    }
  });
});

describe('the augmented trooper (REQ-UNT-014)', () => {
  it('has implants that glow, in more places than a head', () => {
    const { shapes } = record(keyOf('augmentedTrooper', 'top', 'hull', 1, 'green'));
    expect(shapes.filter(({ colour }) => colour === BEAST_INK.implant)).toHaveLength(3);
    const rifle = record(keyOf('rifleInfantry', 'top', 'hull', 1, 'green'));
    expect(rifle.colours).not.toContain(BEAST_INK.implant);
  });

  it('is broader than other soldiers, so that it differs in shape too', () => {
    const [trooper, rifle, rocket] = (
      ['augmentedTrooper', 'rifleInfantry', 'rocketInfantry'] as const
    ).map((type) =>
      Math.max(...record(keyOf(type, 'shade', 'hull', 1)).points.map(([, y]) => y)),
    ) as [number, number, number];
    expect(trooper).toBeGreaterThan(1.2 * Math.max(rifle, rocket));
  });
});

describe('the beasts of Shinsei (AC-UNT-015.4, 016.4)', () => {
  const layers = ['shade', 'body', 'top'] as const;
  const sizeOf = (type: SpriteKey['type'], faction: SpriteKey['faction']) => {
    const soldiers = isSquad(type) ? 4 : 0;
    // The slab on its feet, when it is largest.
    const step = type === 'slab' ? RISE_STEPS : 0;
    const points = [
      ...layers.flatMap(
        (layer) => record(keyOf(type, layer, 'hull', soldiers, faction, step)).points,
      ),
      ...gearOf(type, 0, soldiers).points,
    ];
    const span = (values: number[]) => Math.max(...values) - Math.min(...values);
    return span(points.map(([x]) => x)) * span(points.map(([, y]) => y));
  };

  it.each(BEASTS)('gives a %s its faction, a number, a light and no plum of wildlife', (type) => {
    for (const faction of FACTIONS) {
      const used = layers.flatMap((layer) => [
        ...record(keyOf(type, layer, 'hull', 0, faction)).colours,
      ]);
      for (const shade of FACTION_SHADES[faction]) expect(used).toContain(shade);
      for (const shade of SIDE_SHADES.wildlife) expect(used).not.toContain(shade);
      expect(used).not.toContain(PALETTE.crystal);
      expect(used).toContain(BEAST_INK.implant);
      // The plate and the strokes of its number.
      expect(used).toContain(UNIT_INK.light);
      expect(used).toContain(UNIT_INK.markUnder);
    }
  });

  it.each(BEASTS)('has a %s walk on legs that move in every frame, and stand still', (type) => {
    const walk = Array.from({ length: 200 }, (_, i) => gearFrame(type, i * 0.02, true));
    expect(new Set(walk).size).toBe(WALK_FRAMES);
    expect(gearFrame(type, 0.7, false)).toBe(0);
    for (let frame = 1; frame < WALK_FRAMES; frame++) {
      expect(gearOf(type, frame).points).not.toEqual(gearOf(type, frame + 1).points);
    }
  });

  it('makes a tamed beast larger than a nipper and smaller than a slab', () => {
    expect(sizeOf('tamedBeast', 'green')).toBeGreaterThan(1.3 * sizeOf('nipper', 'wildlife'));
    expect(sizeOf('tamedBeast', 'green')).toBeLessThan(0.5 * sizeOf('slab', 'wildlife'));
  });

  it('makes a chimera by far the largest unit', () => {
    const others = UNIT_TYPES.filter((type) => type !== 'chimera');
    const largest = Math.max(...others.map((type) => sizeOf(type, 'green')));
    expect(sizeOf('chimera', 'green')).toBeGreaterThan(2 * largest);
    expect(sizeOf('chimera', 'green')).toBeGreaterThan(1.3 * sizeOf('slab', 'wildlife'));
  });
});

describe('the repair bot (REQ-UNT-008)', () => {
  const layers = ['shade', 'body', 'top'] as const;

  it('has an arm out in front of its hull in the amber of its tool box', () => {
    const { shapes } = record(keyOf('repairBot', 'top'));
    const arm = shapes.filter(({ colour }) => colour === UNIT_INK.amber);
    expect(arm.length).toBeGreaterThan(0);
    const front = Math.max(...arm.flatMap(({ points }) => points.map(([x]) => x)));
    const hull = Math.max(...record(keyOf('repairBot', 'body')).points.map(([x]) => x));
    expect(front).toBeGreaterThan(hull * 0.9);
    expect(front).toBeGreaterThan(0.4);
  });

  it('has no gun, no turret and no muzzle', () => {
    expect(unitParts({ type: 'repairBot' })).toEqual(['hull']);
    expect('repairBot' in MUZZLE).toBe(false);
    for (const layer of layers) {
      expect(record(keyOf('repairBot', layer)).colours).not.toContain(UNIT_INK.muzzle);
    }
  });

  it('runs on tracks, in both colours of a faction', () => {
    expect(gearOf('repairBot', 0).shapes.some(({ colour }) => colour === UNIT_INK.tread)).toBe(
      true,
    );
    for (const faction of FACTIONS) {
      const used = layers.flatMap((layer) => [
        ...record(keyOf('repairBot', layer, 'hull', 0, faction)).colours,
      ]);
      expect(used).toContain(FACTION_SHADES[faction][1]);
      expect(used).toContain(FACTION_SHADES[faction][2]);
    }
  });
});

describe('the arc bot (REQ-UNT-009)', () => {
  const charged = { type: 'arcBot', faction: 'blue', nextShotTick: 0 } as const;
  const frameAt = (unit: Parameters<typeof hullFrame>[1]) =>
    hullFrame({ tick: 10, bonuses: [] }, unit, 'top');

  /** How bright a colour like #a1b2c3 is, from 0 to 1. */
  function brightness(colour: string): number {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }

  /** The top of its hull, where the coil is. */
  const top = (frame: number) => record(keyOf('arcBot', 'top', 'hull', 0, 'blue', frame));

  it('has another hull while it recharges (AC-UNT-009.1)', () => {
    const full = frameAt(charged);
    const empty = frameAt({ ...charged, nextShotTick: 11 });
    expect(full).not.toBe(empty);
    expect(frameAt({ ...charged, nextShotTick: 11, burstShotsLeft: 2 })).toBe(full);
    expect(frameAt({ ...charged, nextShotTick: 10 })).toBe(full);
  });

  it('shows its charge by shape and brightness, and not only by colour', () => {
    const full = top(frameAt(charged));
    const empty = top(frameAt({ ...charged, nextShotTick: 11 }));
    const width = ({ points }: typeof full) =>
      Math.max(...points.map(([x]) => x)) - Math.min(...points.map(([x]) => x));
    expect(width(full)).toBeGreaterThan(1.5 * width(empty));
    const darkest = Math.min(...[...full.colours].map(brightness));
    const brightest = Math.max(...[...empty.colours].map(brightness));
    expect(darkest - brightest).toBeGreaterThan(0.3);
  });

  it('casts the same shadow charged or not', () => {
    const shadow = (frame: number) =>
      record(keyOf('arcBot', 'shadow', 'hull', 0, 'blue', frame)).points;
    expect(shadow(1)).toEqual(shadow(0));
  });

  it('has the hull of any other unit be the same whether its weapon is loaded', () => {
    expect(frameAt({ type: 'mainTank', faction: 'blue', nextShotTick: 11 })).toBe(0);
  });
});

describe('the shield carrier (AC-UNT-017.8)', () => {
  const up = { type: 'shieldCarrier', faction: 'blue', nextShotTick: 0 } as const;
  const shield = { strength: 1, hitTick: null, darkUntil: null };
  const frameOf = (darkUntil: number | null, layer: SpriteLayer = 'top') =>
    hullFrame({ tick: 10, bonuses: [] }, { ...up, shield: { ...shield, darkUntil } }, layer);
  const partOf = (layer: SpriteLayer, darkUntil: number | null) =>
    record(keyOf('shieldCarrier', layer, 'hull', 0, 'blue', frameOf(darkUntil, layer)));
  const across = ({ points }: ReturnType<typeof record>) =>
    Math.max(...points.map(([, y]) => y)) - Math.min(...points.map(([, y]) => y));

  it('spreads its arms while the shield is up, and folds them while it is dark', () => {
    expect(across(partOf('top', null))).toBeGreaterThan(1.5 * across(partOf('top', 20)));
  });

  it('has a shadow with the same arms', () => {
    expect(partOf('shadow', null).points).not.toEqual(partOf('shadow', 20).points);
  });

  it('has one hull under them, so that there are few sprites', () => {
    for (const layer of ['shade', 'body'] as const) {
      expect(frameOf(20, layer), layer).toBe(frameOf(null, layer));
    }
  });
});

describe("a harvester's load (AC-APP-005.9)", () => {
  const { harvesterLoad } = VALUES.economy;
  const sixth = harvesterLoad / 6;

  it.each([
    [0, 0],
    [sixth - 0.01, 0],
    [sixth, 1],
    [2 * sixth - 0.01, 1],
    [harvesterLoad / 2, 3],
    [harvesterLoad - 0.01, 5],
    [harvesterLoad, 6],
  ])('shows for a load of %f a number of crystals of %i', (load, crystals) => {
    expect(crystalsShown(load, harvesterLoad)).toBe(crystals);
  });

  const harvester = (load: number, faction: 'blue' | 'red' = 'blue') => ({
    type: 'harvester' as const,
    faction,
    nextShotTick: 0,
    harvest: { load } as Harvest,
  });

  it('is full only with all that research lets it carry', () => {
    const researched = { tick: 0, bonuses: ['largerLoads'] as const };
    const larger = harvesterLoadOf(researched, 'blue');
    expect(larger).toBeGreaterThan(harvesterLoad);
    expect(hullFrame(researched, harvester(harvesterLoad), 'top')).toBeLessThan(LOAD_CRYSTALS);
    expect(hullFrame(researched, harvester(larger), 'top')).toBe(LOAD_CRYSTALS);
    // Research is the player's.
    expect(hullFrame(researched, harvester(harvesterLoad, 'red'), 'top')).toBe(LOAD_CRYSTALS);
  });

  it('has one frame of the layers without crystals, and none before it has worked', () => {
    const state = { tick: 0, bonuses: [] };
    for (const layer of ['shadow', 'shade', 'body', 'glow'] as const) {
      expect(hullFrame(state, harvester(harvesterLoad), layer), layer).toBe(0);
    }
    expect(hullFrame(state, { type: 'harvester', faction: 'blue', nextShotTick: 0 }, 'top')).toBe(
      0,
    );
  });

  /** The crystals drawn in a frame. */
  const crystals = (frame: number, layer: SpriteLayer = 'top') =>
    record(keyOf('harvester', layer, 'hull', 0, 'blue', frame)).shapes.filter(
      ({ colour }) => colour === UNIT_INK.loadLight,
    );

  it('draws one more crystal in each frame, from the back to the cab', () => {
    const all = crystals(LOAD_CRYSTALS);
    expect(all).toHaveLength(6);
    for (let frame = 0; frame <= LOAD_CRYSTALS; frame++) {
      expect(crystals(frame)).toEqual(all.slice(0, frame));
    }
    const xs = lefts(all);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });

  it('draws the crystals apart from each other, and inside the bed', () => {
    const bed = record(keyOf('harvester', 'glow')).shapes;
    expect(bed).toHaveLength(1);
    const [[left = 0, top = 0] = [], [right = 0, bottom = 0] = []] = bed[0]?.points ?? [];
    const boxes = crystals(LOAD_CRYSTALS).map(({ points }) => {
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] as const;
    });
    boxes.forEach(([x0, x1, y0, y1], i) => {
      expect(x0).toBeGreaterThan(left);
      expect(x1).toBeLessThan(right);
      expect(y0).toBeGreaterThan(top);
      expect(y1).toBeLessThan(bottom);
      for (const [a0, a1, b0, b1] of boxes.slice(i + 1)) {
        expect(x1 < a0 || a1 < x0 || y1 < b0 || b1 < y0).toBe(true);
      }
    });
  });
});

describe("the pulse of a harvester's bed (AC-APP-005.10)", () => {
  const at = (phase: HarvestPhase) => ({
    order: null,
    travel: null,
    harvest: { phase } as Harvest,
  });

  it('is there only while it gathers or unloads', () => {
    expect(isBedPulsing(at('gathering'))).toBe(true);
    expect(isBedPulsing(at('unloading'))).toBe(true);
    for (const phase of ['looking', 'goingToField', 'returning', 'waiting', 'stopped'] as const) {
      expect(isBedPulsing(at(phase)), phase).toBe(false);
    }
  });

  it('is not there with an order, on the way back after a push, or before it has worked', () => {
    const order = { type: 'move', x: 1, y: 1 } as const;
    expect(isBedPulsing({ ...at('gathering'), order })).toBe(false);
    expect(isBedPulsing({ ...at('unloading'), travel: {} as Travel })).toBe(false);
    expect(isBedPulsing({ order: null, travel: null })).toBe(false);
  });

  it('gets lighter and darker again once a second, in the time of the mission', () => {
    expect(bedPulse(0, 0)).toBeCloseTo(0);
    expect(bedPulse(TICK_RATE / 2, 0)).toBeCloseTo(1);
    expect(bedPulse(TICK_RATE, 0)).toBeCloseTo(0);
    expect(bedPulse(TICK_RATE / 4 - 1, 1)).toBeCloseTo(0.5);
  });
});

describe('a mech', () => {
  const STEPS = Array.from({ length: DEPLOY_STEPS + 1 }, (_, step) => step);
  const LAYERS = ['shadow', 'shade', 'body', 'top'] as const;
  const PARTS = ['gear', 'hull', 'gun', 'turret'] as const;
  const draw = (step: number, part: (typeof PARTS)[number], layer: SpriteLayer) =>
    record(keyOf('mech', layer, part, 0, 'blue', mechFrame(step, part, layer)));

  it('walks on legs that move in every frame, and stand still when it does', () => {
    const legs = (frame: number) => JSON.stringify(gearOf('mech', frame).points);
    const frames = Array.from({ length: WALK_FRAMES }, (_, i) => legs(i + 1));
    expect(new Set(frames).size).toBeGreaterThan(WALK_FRAMES / 2);
    expect(gearFrame('mech', 1.3, false)).toBe(0);
    expect(gearFrame('mech', 1.3, true)).toBeGreaterThan(0);
  });

  it('deploys over the 4 seconds that it takes, and is a turret at the end', () => {
    const ticks = VALUES.mech.deployTime * TICK_RATE;
    const deployed = { readyTick: 100 + ticks };
    expect(deployStep({}, 100)).toBe(0);
    expect(deployStep({ deployed }, 100)).toBe(1);
    expect(deployStep({ deployed }, 100 + ticks / 2)).toBe(DEPLOY_STEPS / 2);
    expect(deployStep({ deployed }, 100 + ticks)).toBe(DEPLOY_STEPS);
    expect(deployStep({ deployed: { readyTick: 0 } }, 1000)).toBe(DEPLOY_STEPS);
  });

  it('changes in every step, one part after the other', () => {
    const looks = STEPS.map((step) =>
      JSON.stringify(
        PARTS.map((part) => draw(step, part, part === 'gear' ? 'shade' : 'body').points),
      ),
    );
    expect(new Set(looks).size).toBe(STEPS.length);
    // Its gun comes out last.
    expect(draw(DEPLOY_STEPS / 2, 'gun', 'body').fills).toBe(0);
    expect(draw(DEPLOY_STEPS, 'gun', 'body').fills).toBeGreaterThan(0);
  });

  it('stands on four spread legs when it is deployed, with one long gun (AC-UNT-011.8)', () => {
    const feet = draw(DEPLOY_STEPS, 'gear', 'shade').points;
    const [xs, ys] = [feet.map(([x]) => x), feet.map(([, y]) => y)];
    for (const side of [xs, ys]) {
      expect(Math.max(...side)).toBeGreaterThan(0.4);
      expect(Math.min(...side)).toBeLessThan(-0.4);
    }
    const front = (step: number, part: 'hull' | 'gun') =>
      Math.max(...draw(step, part, 'body').points.map(([x]) => x));
    expect(front(DEPLOY_STEPS, 'gun')).toBeCloseTo(MUZZLE.deployedMech.x);
    expect(MUZZLE.deployedMech.x).toBeGreaterThan(1.5 * front(0, 'hull'));
  });

  it('has nothing in its colours under the turret, which would show once it turns', () => {
    const { colours } = draw(DEPLOY_STEPS, 'hull', 'body');
    for (const shade of FACTION_SHADES.blue) expect(colours).not.toContain(shade);
    expect(draw(DEPLOY_STEPS, 'turret', 'body').colours).toContain(FACTION_SHADES.blue[1]);
  });

  it('is within its reach in every part and step, so that nothing is cut off', () => {
    for (const step of STEPS) {
      for (const part of PARTS) {
        for (const layer of LAYERS) {
          const key = keyOf('mech', layer, part, 0, 'blue', mechFrame(step, part, layer));
          const reach = UNIT_ART.reach(key);
          for (const point of record(key).points) {
            for (const place of point) expect(Math.abs(place)).toBeLessThanOrEqual(reach);
          }
        }
      }
    }
  });
});

describe('mutated units (AC-UNT-013.6)', () => {
  const LIVING = [
    'rifleInfantry',
    'rocketInfantry',
    'augmentedTrooper',
    'tamedBeast',
    'chimera',
  ] as const;

  /** The outlines of everything a unit of green's is drawn with, standing. Colours don't count. */
  function outlines(type: SpriteKey['type'], ...mutations: Mutation[]): string[] {
    const bits = mutationBits({ living: living(mutations) });
    const soldiers = isSquad(type) ? 1 : 0;
    return (
      [
        ['gear', 'shade'],
        ['hull', 'shade'],
        ['hull', 'body'],
        ['hull', 'top'],
      ] as const
    ).flatMap(([part, layer]) =>
      record({ ...keyOf(type, layer, part, soldiers, 'green'), mutations: bits }).shapes.map(
        ({ points }) =>
          points.map(([x, y]) => `${Math.round(x * 500)} ${Math.round(y * 500)}`).join(),
      ),
    );
  }

  /** How far to the back, the front and the sides anything of it reaches, in tiles. */
  function extent(type: SpriteKey['type'], ...mutations: Mutation[]) {
    const points = outlines(type, ...mutations).flatMap((shape) =>
      shape.split(',').map((point) => point.split(' ').map((n) => Number(n) / 500)),
    );
    const xs = points.map(([x = 0]) => x);
    return {
      length: Math.max(...xs) - Math.min(...xs),
      half: Math.max(...points.map(([, y = 0]) => Math.abs(y))),
    };
  }

  it.each(LIVING)('gives a %s another shape for each mutation', (type) => {
    const looks = [[], ...MUTATIONS.map((mutation) => [mutation])].map((mutations) =>
      outlines(type, ...mutations).join('|'),
    );
    expect(new Set(looks).size).toBe(looks.length);
  });

  it.each(LIVING)('gives a %s another shape for each two mutations (AC-UNT-013.5)', (type) => {
    const sets = MUTATIONS.flatMap((first, i) => [
      [first],
      ...MUTATIONS.slice(i + 1).map((second) => [first, second]),
    ]);
    const looks = [[], ...sets].map((mutations) => outlines(type, ...mutations).join('|'));
    expect(new Set(looks).size).toBe(1 + 4 + 6);
  });

  it.each(LIVING)('gives a %s longer legs for quick legs', (type) => {
    expect(extent(type, 'quickLegs').length).toBeGreaterThan(extent(type).length + 0.1);
  });

  it.each(LIVING)('makes a %s broader with the plates of thick skin', (type) => {
    expect(extent(type, 'thickSkin').half).toBeGreaterThan(extent(type).half + 0.03);
  });

  it.each(LIVING)('gives a %s one more node that glows for fast healing', (type) => {
    const nodes = (...mutations: Mutation[]) => {
      const mutated = mutationBits({ living: living(mutations) });
      const key = keyOf(type, 'top', 'hull', isSquad(type) ? 1 : 0, 'green');
      return record({ ...key, mutations: mutated }).shapes.filter(
        ({ colour }) => colour === BEAST_INK.implant,
      ).length;
    };
    expect(nodes('fastHealing')).toBeGreaterThan(nodes());
  });

  it.each(LIVING)('keeps what a mutated %s is drawn with within its sprites', (type) => {
    for (const first of MUTATIONS) {
      for (const second of MUTATIONS) {
        const mutations = first === second ? [first] : [first, second];
        const bits = mutationBits({ living: living(mutations) });
        for (const part of ['gear', 'hull'] as const) {
          for (const layer of ['shadow', 'shade', 'body', 'top'] as const) {
            for (let frame = 0; frame <= (part === 'gear' ? WALK_FRAMES : 0); frame++) {
              const key = {
                ...keyOf(type, layer, part, isSquad(type) ? 4 : 0, 'green', frame),
                mutations: bits,
              };
              const reach = UNIT_ART.reach(key);
              for (const [x, y] of record(key).points) {
                expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(reach);
              }
            }
          }
        }
      }
    }
  });

  it('numbers the mutations of a unit whatever order it got them in, and 0 without', () => {
    expect(mutationBits({})).toBe(0);
    expect(mutationBits({ living: living([]) })).toBe(0);
    const bits = mutationBits({ living: living(['quickLegs', 'thickSkin']) });
    expect(mutationBits({ living: living(['thickSkin', 'quickLegs']) })).toBe(bits);
    const all = MUTATIONS.map((mutation) => mutationBits({ living: living([mutation]) }));
    expect(new Set(all).size).toBe(MUTATIONS.length);
  });
});

/** A living unit's state with these mutations. */
function living(mutations: readonly Mutation[]) {
  return {
    mutations: [...mutations],
    earned: 0,
    lostHealth: 0,
    lastHealth: 0,
    foughtTick: null,
    healing: false,
  };
}
