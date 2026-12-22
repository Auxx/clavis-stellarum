import { KEYBOARD_PAN_SPEED, KeyboardPan } from './keyboard-pan';

describe('KeyboardPan (AC-MAP-002.1)', () => {
  let keys: KeyboardPan;
  beforeEach(() => (keys = new KeyboardPan()));

  const step = KEYBOARD_PAN_SPEED / 20; // In 50 ms.

  it.each([
    ['ArrowLeft', -step, 0],
    ['ArrowRight', step, 0],
    ['ArrowUp', 0, -step],
    ['ArrowDown', 0, step],
    ['KeyA', -step, 0],
    ['KeyD', step, 0],
    ['KeyW', 0, -step],
    ['KeyS', 0, step],
  ])('moves the view with %s', (code, dx, dy) => {
    keys.press(code);
    const moved = keys.distance(50);
    expect(moved?.dx).toBeCloseTo(dx);
    expect(moved?.dy).toBeCloseTo(dy);
  });

  it('moves for as long as the key is held', () => {
    keys.press('KeyD');
    expect(keys.distance(10)?.dx).toBeCloseTo(KEYBOARD_PAN_SPEED / 100);
    expect(keys.distance(20)?.dx).toBeCloseTo(KEYBOARD_PAN_SPEED / 50);
    keys.release('KeyD');
    expect(keys.distance(10)).toBeUndefined();
  });

  it('is as fast diagonally as straight', () => {
    keys.press('KeyD');
    keys.press('ArrowDown');
    const { dx, dy } = keys.distance(50) ?? { dx: 0, dy: 0 };
    expect(dx).toBeCloseTo(dy);
    expect(Math.hypot(dx, dy)).toBeCloseTo(step);
  });

  it('stands still when opposite keys are held', () => {
    keys.press('KeyA');
    keys.press('KeyD');
    expect(keys.distance(50)).toBeUndefined();
  });

  it('is no faster with both keys for one direction, and needs both released', () => {
    keys.press('KeyD');
    keys.press('ArrowRight');
    expect(keys.distance(50)?.dx).toBeCloseTo(step);
    keys.release('KeyD');
    expect(keys.distance(50)?.dx).toBeCloseTo(step);
  });

  it('ignores other keys', () => {
    keys.press('KeyQ');
    expect(keys.distance(50)).toBeUndefined();
  });

  it('can let go of everything', () => {
    keys.press('KeyA');
    keys.press('KeyW');
    keys.releaseAll();
    expect(keys.distance(50)).toBeUndefined();
  });

  it('does not leap after a frame that took long', () => {
    keys.press('KeyD');
    expect(keys.distance(60_000)?.dx).toBeCloseTo(KEYBOARD_PAN_SPEED / 10);
  });
});
