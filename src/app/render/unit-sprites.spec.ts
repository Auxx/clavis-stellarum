import { FACTIONS } from '../../game/faction';
import { UNIT_TYPES } from '../../game/values';
import { FACTION_SHADES, SHADOW_INK } from './palette';
import type { SpriteKey, SpriteLayer, SpritePart } from './sprite-cache';
import {
  drawUnitSprite,
  MARK_HEIGHT,
  SHADE_OFFSET,
  soldierSlots,
  TOP_OFFSET,
  UNIT_ART,
  unitParts,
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
): SpriteKey {
  return { type, faction, soldiers, part, layer };
}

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
    for (const type of ['rifleInfantry', 'rocketInfantry'] as const) {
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
      const soldiers = type.endsWith('Infantry') ? 4 : 0;
      for (const part of unitParts(type)) {
        const { colours, fills } = record(keyOf(type, 'shadow', part, soldiers));
        expect(fills).toBeGreaterThan(0);
        expect([...colours]).toEqual([SHADOW_INK]);
      }
    }
  });

  it('uses all three shades of the faction, and none of the other', () => {
    for (const faction of FACTIONS) {
      const other = FACTIONS.find((f) => f !== faction) as (typeof FACTIONS)[number];
      const used = new Set<string>();
      for (const type of UNIT_TYPES) {
        const soldiers = type.endsWith('Infantry') ? 4 : 0;
        for (const part of unitParts(type)) {
          for (const layer of ['shade', 'body', 'top'] as const) {
            for (const colour of record(keyOf(type, layer, part, soldiers, faction)).colours) {
              used.add(colour);
            }
          }
        }
      }
      for (const shade of FACTION_SHADES[faction]) expect(used).toContain(shade);
      for (const shade of FACTION_SHADES[other]) expect(used).not.toContain(shade);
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
      const soldiers = type.endsWith('Infantry') ? 1 : 0;
      for (const part of unitParts(type)) {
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

  it('puts the mark of an enemy clear of a vehicle that faces up or down', () => {
    // Layers are moved a little from the unit's place.
    const moved = Math.max(Math.abs(TOP_OFFSET.hull.y), SHADE_OFFSET.hull.y);
    const lowest = Math.max(...record(keyOf('mainTank', 'body', 'mark')).points.map(([, y]) => y));
    for (const type of ['mainTank', 'harvester', 'mobileCamp'] as const) {
      const hull = (['shade', 'body', 'top'] as const).flatMap(
        (layer) => record(keyOf(type, layer)).points,
      );
      const length = Math.max(...hull.map(([x]) => Math.abs(x)));
      expect(MARK_HEIGHT[type] - lowest, type).toBeGreaterThanOrEqual(length + moved);
    }
  });

  it('gives only the tank a turret, as a separate sprite', () => {
    expect(unitParts('mainTank')).toEqual(['hull', 'turret']);
    for (const type of UNIT_TYPES.filter((type) => type !== 'mainTank')) {
      expect(unitParts(type)).toEqual(['hull']);
    }
  });

  it('draws a mark for enemies in the colour of the faction', () => {
    const { fills, colours } = record(keyOf('mainTank', 'body', 'mark', 0, 'red'));
    expect(fills).toBeGreaterThan(0);
    expect(colours).toContain(FACTION_SHADES.red[1]);
  });

  it('keeps every sprite within its reach, so that none is cut off', () => {
    for (const type of UNIT_TYPES) {
      const soldiers = type.endsWith('Infantry') ? 4 : 0;
      for (const part of [...unitParts(type), 'mark'] as const) {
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
