import { GestureRecogniser, type Intent } from './gesture-recogniser';
import type { PointerInput } from './pointer-tracker';
import { pointer } from './testing/pointer';

describe('GestureRecogniser', () => {
  let recogniser: GestureRecogniser;
  beforeEach(() => (recogniser = new GestureRecogniser()));

  /** The intents of events that all come within one frame. */
  const play = (...events: PointerInput[]): Intent[] => [
    ...events.flatMap((event) => recogniser.pointer(event)),
    ...recogniser.frame(),
  ];

  describe('one finger (AC-MAP-002.1)', () => {
    it('pans by the movement of the finger', () => {
      expect(
        play(
          pointer('down', 1, 100, 100),
          pointer('move', 1, 110, 95),
          pointer('move', 1, 130, 95),
          pointer('up', 1, 130, 95),
        ),
      ).toEqual([
        { type: 'pan', dx: 10, dy: -5 },
        { type: 'pan', dx: 20, dy: 0 },
      ]);
    });

    it('stops panning when the finger lifts or the browser takes it away', () => {
      play(pointer('down', 1, 0, 0), pointer('cancel', 1, 0, 0));
      expect(play(pointer('move', 1, 50, 50))).toEqual([]);
    });

    it('treats a pen like a finger', () => {
      const pen = { pointerType: 'pen' };
      expect(play(pointer('down', 1, 0, 0, pen), pointer('move', 1, 4, 0, pen))).toEqual([
        { type: 'pan', dx: 4, dy: 0 },
      ]);
    });
  });

  describe('two fingers (AC-MAP-002.2)', () => {
    beforeEach(() => play(pointer('down', 1, 100, 100), pointer('down', 2, 200, 100)));

    it('zooms around the midpoint by how much the fingers spread', () => {
      expect(play(pointer('move', 2, 300, 100))).toEqual([
        // The midpoint moves from 150 to 200, and the distance doubles.
        { type: 'pan', dx: 50, dy: 0 },
        { type: 'zoom', factor: 2, x: 200, y: 100 },
      ]);
    });

    it('zooms out when the fingers close', () => {
      expect(play(pointer('move', 1, 150, 100))).toContainEqual({
        type: 'zoom',
        factor: 0.5,
        x: 175,
        y: 100,
      });
    });

    it('measures the distance in both directions', () => {
      // From (200, 100) to (160, 180): 60 across and 80 down is 100 again.
      expect(play(pointer('move', 2, 160, 180))).toMatchObject([
        { type: 'pan', dx: -20, dy: 40 },
        { type: 'zoom', factor: 1 },
      ]);
    });

    it('pans with one finger again after either lifts, without a jump', () => {
      play(pointer('move', 2, 300, 200), pointer('up', 1, 100, 100));
      expect(play(pointer('move', 2, 303, 200))).toEqual([{ type: 'pan', dx: 3, dy: 0 }]);

      play(pointer('down', 3, 0, 0), pointer('move', 3, 20, 0), pointer('up', 3, 20, 0));
      expect(play(pointer('move', 2, 303, 205))).toEqual([{ type: 'pan', dx: 0, dy: 5 }]);
    });

    it('does nothing when a finger goes down or lifts', () => {
      expect(play(pointer('up', 1, 100, 100), pointer('down', 3, 400, 400))).toEqual([]);
    });

    it('takes the movement of both fingers in a frame together', () => {
      expect(play(pointer('move', 1, 130, 90), pointer('move', 2, 230, 90))).toEqual([
        { type: 'pan', dx: 30, dy: -10 },
        { type: 'zoom', factor: 1, x: 180, y: 90 },
      ]);
      expect(play()).toEqual([]);
    });

    it('does not lose the last movement before a finger lifts', () => {
      expect(play(pointer('move', 2, 300, 100), pointer('up', 2, 300, 100))).toEqual([
        { type: 'pan', dx: 50, dy: 0 },
        { type: 'zoom', factor: 2, x: 200, y: 100 },
      ]);
    });

    it('leaves a third finger out, until one of the first two lifts', () => {
      expect(play(pointer('down', 3, 500, 500), pointer('move', 3, 600, 500))).toEqual([]);
      expect(play(pointer('move', 1, 0, 100))).toContainEqual({
        type: 'zoom',
        factor: 2,
        x: 100,
        y: 100,
      });
      play(pointer('up', 1, 0, 100));
      expect(play(pointer('move', 3, 602, 500))).toMatchObject([
        { type: 'pan', dx: 1, dy: 0 },
        { type: 'zoom' },
      ]);
    });

    it('always zooms by a sane number, even when both fingers are at one point', () => {
      const zooms = [100, 101, 100, 200]
        .flatMap((x) => play(pointer('move', 2, x, 100)))
        .flatMap((intent) => (intent.type === 'zoom' ? [intent.factor] : []));
      expect(zooms).toHaveLength(4);
      for (const factor of zooms) {
        expect(factor).toBeGreaterThanOrEqual(0.1);
        expect(factor).toBeLessThanOrEqual(10);
      }
      // Back where they started, so is the zoom.
      expect(zooms.reduce((product, factor) => product * factor)).toBeCloseTo(1);
    });
  });

  describe('mouse', () => {
    const mouse = (button: number) => ({ pointerType: 'mouse', button });

    it('pans when dragging with the middle button (AC-MAP-002.1)', () => {
      expect(play(pointer('down', 1, 0, 0, mouse(1)), pointer('move', 1, 8, 6, mouse(-1)))).toEqual(
        [{ type: 'pan', dx: 8, dy: 6 }],
      );
      expect(play(pointer('up', 1, 8, 6, mouse(1)), pointer('move', 1, 50, 50, mouse(-1)))).toEqual(
        [],
      );
    });

    it.each([0, 2])('does not pan with button %d', (button) => {
      expect(
        play(pointer('down', 1, 0, 0, mouse(button)), pointer('move', 1, 80, 60, mouse(-1))),
      ).toEqual([]);
    });

    it('does not pinch together with a finger', () => {
      play(pointer('down', 1, 0, 0, mouse(1)), pointer('down', 2, 100, 0));
      expect(play(pointer('move', 2, 110, 0))).toEqual([{ type: 'pan', dx: 10, dy: 0 }]);
    });
  });

  describe('wheel (AC-MAP-002.2)', () => {
    const at = { x: 30, y: 40, deltaMode: 0, ctrlKey: false };

    /** The zoom factor of one wheel event. */
    function factorOf(deltaY: number, extra = {}) {
      const [intent] = recogniser.wheel({ ...at, deltaY, ...extra });
      if (intent?.type !== 'zoom') throw new Error('Expected a zoom');
      expect(intent).toMatchObject({ x: 30, y: 40 });
      return intent.factor;
    }

    it('zooms in at the pointer when rolled up, and out when rolled down', () => {
      expect(factorOf(-100)).toBeCloseTo(1.22, 2);
      expect(factorOf(100)).toBeCloseTo(1 / 1.22, 2);
    });

    it('zooms as far in many small steps as in one large one', () => {
      expect(factorOf(-10) ** 10).toBeCloseTo(factorOf(-100));
    });

    it('understands browsers that count in lines', () => {
      expect(factorOf(-3, { deltaMode: 1 })).toBeCloseTo(factorOf(-100));
    });

    it('zooms faster for a touchpad pinch, which has small steps', () => {
      expect(factorOf(-10, { ctrlKey: true })).toBeCloseTo(Math.exp(0.1));
    });

    it('keeps Ctrl with a real wheel from leaping', () => {
      expect(factorOf(-100, { ctrlKey: true })).toBeLessThan(1.3);
      expect(factorOf(100, { ctrlKey: true })).toBeGreaterThan(1 / 1.3);
    });

    it('ignores scrolling sideways', () => {
      expect(recogniser.wheel({ ...at, deltaY: 0 })).toEqual([]);
    });
  });
});
