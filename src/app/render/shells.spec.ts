import type { Shell } from '../../game/combat/shells';
import type { MissionState } from '../../game/mission';
import { coveredMissionOn, missionOn } from '../../game/testing/units';
import { SHELL_INK } from './palette';
import { drawShells, isShellShotShown, isShellShown } from './shells';
import { fakeCanvas } from './testing/fake-canvas';

const OPEN = ['B'.padEnd(20, '.'), ...Array<string>(19).fill('.'.repeat(20))];
// The middle of the screen is (10, 10), at 20 pixels per tile.
const camera = { centre: { x: 10, y: 10 }, zoom: 20, viewport: { width: 400, height: 300 } };

/** A shell on its way from (6, 10) to (14, 10), fired in tick 10 and landing in tick 30. */
const SHELL: Shell = {
  weapon: 'artillery',
  faction: 'red',
  shooterId: 1,
  targetId: 2,
  fromX: 6,
  fromY: 10,
  x: 14,
  y: 10,
  firedTick: 10,
  landTick: 30,
  damage: 96,
};

function stateAt(tick: number, state: MissionState = missionOn(...OPEN)): MissionState {
  state.tick = tick;
  state.shells = [SHELL];
  return state;
}

/** Everything drawn, with its colour. */
function draw(state: MissionState, { alpha = 0, fogHidden = false, view = camera } = {}) {
  const screen = fakeCanvas();
  const context = screen.canvas.getContext('2d') as CanvasRenderingContext2D;
  drawShells(context, state, 'blue', view, alpha, 1, fogHidden);
  const numbers = (kind: string, steps: readonly string[]) =>
    steps
      .filter((step) => step.startsWith(`${kind} `))
      .map((step) => step.split(' ').slice(1).map(Number));
  const all = (kind: string) => screen.shapes.map(({ steps }) => numbers(kind, steps));
  // The sign is stroked twice, a dark one under it, and the second is what is looked at.
  return { inks: screen.shapeInks, ovals: all('ellipse').flat(), arcs: all('arc')[1] ?? [] };
}

describe('drawShells (AC-UNT-012.6)', () => {
  it('draws a sign where the shell will land, as large as what it hits', () => {
    const { inks, arcs } = draw(stateAt(20));
    expect(inks.slice(0, 2)).toEqual([SHELL_INK.under, SHELL_INK.sign]);
    // Four arcs of a ring of 1.25 tiles round (14, 10), and a ring inside.
    expect(arcs).toHaveLength(5);
    for (const [x, y, radius] of arcs.slice(0, 4)) expect([x, y, radius]).toEqual([280, 150, 25]);
  });

  it('closes the inner ring as the shell comes down', () => {
    const inner = (tick: number) => draw(stateAt(tick)).arcs[4]?.[2];
    expect(inner(10)).toBe(25);
    expect(inner(20)).toBe(12.5);
    expect(inner(30)).toBe(0);
  });

  it('moves the shell over its shadow in an arc, from the vehicle to the place', () => {
    const places = (tick: number, alpha = 0) => {
      const [shadow, , shell] = draw(stateAt(tick), { alpha }).ovals;
      return { shadow: shadow?.slice(0, 2), shell: shell?.slice(0, 2) };
    };
    expect(places(10)).toEqual({ shadow: [120, 150], shell: [120, 150] });
    expect(places(29, 1)).toEqual({ shadow: [280, 150], shell: [280, 150] });
    const { shell = [], shadow = [] } = places(20);
    expect(shell[0]).toBe(200);
    // Up on the screen, with its shadow to the lower right.
    expect(shell[1]).toBeLessThan(130);
    expect(shadow[0]).toBeGreaterThan(200);
    expect(shadow[1]).toBeGreaterThan(150);
  });

  it('shows one only while the player sees the place, unless the fog is hidden', () => {
    const covered = stateAt(20, coveredMissionOn(...OPEN));
    expect(isShellShown(covered, 'blue', SHELL)).toBe(false);
    expect(draw(covered).inks).toEqual([]);
    expect(draw(covered, { fogHidden: true }).inks).not.toEqual([]);
  });

  it("shows the flash of the player's own always, and of others only with the place", () => {
    const covered = coveredMissionOn(...OPEN);
    const shown = (faction: 'blue' | 'red', fogHidden = false) =>
      isShellShotShown(covered, 'blue', { faction, toX: 14, toY: 10 }, fogHidden);
    expect(shown('blue')).toBe(true);
    expect(shown('red')).toBe(false);
    expect(shown('red', true)).toBe(true);
  });

  it('draws nothing that is off the screen', () => {
    const view = { ...camera, centre: { x: 60, y: 10 } };
    expect(draw(stateAt(20), { view }).inks).toEqual([]);
  });
});
