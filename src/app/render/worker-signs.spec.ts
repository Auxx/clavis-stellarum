import { describe, expect, it } from 'vitest';
import { secondsToTicks } from '../../game/clock';
import type { Faction } from '../../game/faction';
import { createMission } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { createUnit } from '../../game/units/unit';
import { VALUES } from '../../game/values';
import type { Camera } from './camera';
import { INTERFACE_INK, MARK_INK } from './palette';
import { fakeCanvas } from './testing/fake-canvas';
import { drawWorkerSigns } from './worker-signs';

const camera: Camera = {
  centre: { x: 24, y: 24 },
  zoom: 20,
  viewport: { width: 160, height: 120 },
};

/** Draws the sign of one group, some seconds into being taken. */
function draw(
  faction: Faction,
  { x = 24.5, seconds = 0, covered = false, fogHidden = false } = {},
) {
  const state = createMission({ scenario: { ...TEST_MISSION, uncovered: !covered }, seed: 1 });
  state.units = [];
  const unit = createUnit(state, 'workers', faction, x, 24.5);
  if (unit.workers) unit.workers.takenTicks = secondsToTicks(seconds);
  const screen = fakeCanvas();
  const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
  drawWorkerSigns(context, state, 'blue', camera, 0, 1, fogHidden);
  return screen;
}

describe('the sign over workers', () => {
  it('has a shape of its own for each side, not only a colour (AC-UNT-018.7)', () => {
    const steps = (faction: Faction) => draw(faction).shapes.map((shape) => shape.steps.join());
    const [disc, ...own] = steps('blue');
    const [otherDisc, ...other] = steps('green');
    expect(disc).toBe(otherDisc);
    expect(own).not.toEqual(other);
    expect(own.length * other.length).toBeGreaterThan(0);
  });

  it('shows how far a change of sides is, in the colour of the next side (AC-UNT-018.2)', () => {
    const { timeToGoOver } = VALUES.workers;
    for (const [faction, next] of [
      ['blue', 'green'],
      ['green', 'blue'],
    ] as const) {
      expect(draw(faction).shapeInks).not.toContain(INTERFACE_INK.workersTrack);
      const { shapeInks, shapes } = draw(faction, { seconds: timeToGoOver / 3 });
      expect(shapeInks.slice(-2)).toEqual([INTERFACE_INK.workersTrack, MARK_INK[next]]);
      const later = draw(faction, { seconds: (2 * timeToGoOver) / 3 }).shapes;
      expect(later.at(-1)?.steps).not.toEqual(shapes.at(-1)?.steps);
    }
  });

  it('is not shown out of sight, unless the fog is hidden', () => {
    expect(draw('green', { covered: true }).shapes).toEqual([]);
    expect(draw('green', { covered: true, fogHidden: true }).shapes).not.toEqual([]);
  });

  it('is not drawn for a group off the screen', () => {
    expect(draw('blue', { x: 40.5 }).shapes).toEqual([]);
  });
});
