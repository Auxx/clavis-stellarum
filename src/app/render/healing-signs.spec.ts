import { describe, expect, it } from 'vitest';
import { createMission } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { createUnit, type Unit } from '../../game/units/unit';
import { type Camera } from './camera';
import { drawHealingSigns } from './healing-signs';
import { INTERFACE_INK } from './palette';
import { fakeCanvas } from './testing/fake-canvas';

const camera: Camera = {
  centre: { x: 24, y: 24 },
  zoom: 20,
  viewport: { width: 160, height: 120 },
};

/** Draws the signs for green's beasts at these places, with red's and blue's sight as it is. */
function draw(
  places: { x: number; y: number; healing?: boolean }[],
  { covered = false, fogHidden = false, view = camera } = {},
) {
  const state = createMission({ scenario: { ...TEST_MISSION, uncovered: !covered }, seed: 1 });
  state.units = [];
  const units: Unit[] = places.map(({ x, y, healing = true }) => {
    const beast = createUnit(state, 'tamedBeast', 'green', x, y);
    if (beast.living) beast.living.healing = healing;
    return beast;
  });
  const screen = fakeCanvas();
  const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
  drawHealingSigns(context, state, 'blue', view, 0, 1, fogHidden);
  return { ...screen, units };
}

describe('the sign of a unit that is healing (AC-UNT-013.2)', () => {
  it('is a plus on a dark disc, over an enemy in sight', () => {
    const { shapes, shapeInks } = draw([{ x: 24.5, y: 24.5 }]);
    expect(shapeInks).toEqual([INTERFACE_INK.busyDisc, INTERFACE_INK.healing]);
    // Twelve corners: a shape of its own, not only a colour.
    expect(shapes[1]?.steps.filter((step) => step.startsWith('lineTo'))).toHaveLength(11);
  });

  it('is not shown over one that is not healing', () => {
    expect(draw([{ x: 24.5, y: 24.5, healing: false }]).shapes).toEqual([]);
  });

  it('is not shown out of sight, unless the fog is hidden', () => {
    // Blue sees nothing that far from its camp.
    const far = { x: 24.5, y: 24.5 };
    expect(draw([far], { covered: true }).shapes).toEqual([]);
    expect(draw([far], { covered: true, fogHidden: true }).shapes).toHaveLength(2);
  });

  it('is not drawn for a unit off the screen', () => {
    expect(draw([{ x: 40.5, y: 24.5 }]).shapes).toEqual([]);
  });
});
