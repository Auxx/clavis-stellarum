import { placeBuilding } from '../../game/buildings/building';
import type { Faction } from '../../game/faction';
import { missionOn } from '../../game/testing/units';
import { createUnit } from '../../game/units/unit';
import { type BuildingType, VALUES } from '../../game/values';
import { drawOverchargeSigns } from './overcharge-signs';
import { INTERFACE_INK } from './palette';
import { unitBarRise, unitBarWidth } from './selection-marks';
import { fakeCanvas } from './testing/fake-canvas';

const MAP = [`B${'.'.repeat(39)}`, ...Array<string>(19).fill('.'.repeat(40))];

/** Where the signs are, in CSS pixels, with 20 to a tile and tile (10, 10) in the middle. */
function signs(
  type: BuildingType,
  { faction = 'blue' as Faction, finished = true, x = 8, endTick = 5, ratio = 1 } = {},
) {
  const state = missionOn(...MAP);
  placeBuilding(state, type, faction, x, 8, { finished });
  state.surges.blue = { kind: 'overcharge', endTick };
  const screen = fakeCanvas();
  const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
  const camera = { centre: { x: 10, y: 10 }, zoom: 20, viewport: { width: 200, height: 200 } };
  drawOverchargeSigns(context, state, 'blue', camera, 0, ratio);
  return screen.shapes
    .filter((_, i) => screen.shapeInks[i] === INTERFACE_INK.overcharge)
    .map(({ transform }) => ({ x: transform[4], y: transform[5] }));
}

describe('overcharge signs (AC-BLD-008.5)', () => {
  it('mark all that it helps, and nothing else', () => {
    for (const type of ['barracks', 'vehicleFactory', 'gunTurret'] as const) {
      expect(signs(type), type).toHaveLength(1);
    }
    for (const type of ['campCentre', 'radar', 'waterPump', 'capacitorBank'] as const) {
      expect(signs(type), type).toEqual([]);
    }
  });

  it('are in the upper left corner', () => {
    const [sign] = signs('barracks', { ratio: 2 });
    const { width } = VALUES.buildings.barracks.size;
    // The building starts at (60, 60).
    expect(sign?.x).toBeGreaterThan(120);
    expect(sign?.x).toBeLessThan(120 + width * 20);
    expect(sign?.y).toBe(sign?.x);
  });

  it('show only while it lasts, for the finished buildings of the player on the screen', () => {
    expect(signs('barracks', { endTick: 0 })).toEqual([]);
    expect(signs('barracks', { finished: false })).toEqual([]);
    expect(signs('barracks', { faction: 'red' })).toEqual([]);
    expect(signs('barracks', { x: 30 })).toEqual([]);
  });

  it('stand beside the health bar of each shield carrier of the player (AC-UNT-017.5)', () => {
    const state = missionOn(...MAP);
    createUnit(state, 'shieldCarrier', 'blue', 10, 10);
    createUnit(state, 'shieldCarrier', 'red', 12, 10);
    createUnit(state, 'shieldCarrier', 'blue', 30, 10);
    createUnit(state, 'mainTank', 'blue', 8, 10);
    const camera = { centre: { x: 10, y: 10 }, zoom: 20, viewport: { width: 200, height: 200 } };
    const found = () => {
      const screen = fakeCanvas();
      const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
      drawOverchargeSigns(context, state, 'blue', camera, 0, 1);
      return screen.shapes.filter((_, i) => screen.shapeInks[i] === INTERFACE_INK.overcharge);
    };
    expect(found()).toEqual([]);
    state.surges.blue = { kind: 'overcharge', endTick: 5 };
    const [sign, ...others] = found();
    expect(others).toEqual([]);
    const { zoom } = camera;
    expect(sign?.transform[4]).toBeGreaterThan(100 + unitBarWidth('shieldCarrier', zoom) / 2);
    expect(sign?.transform[5]).toBeCloseTo(100 - unitBarRise('shieldCarrier', zoom) + 2);
  });
});
