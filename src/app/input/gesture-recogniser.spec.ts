import { GestureRecogniser, type Intent } from './gesture-recogniser';
import type { PointerInput } from './pointer-tracker';
import { pointer } from './testing/pointer';

describe('GestureRecogniser', () => {
  let recogniser: GestureRecogniser;
  beforeEach(() => (recogniser = new GestureRecogniser()));

  /** The intents of events that all come within one frame. */
  const play = (...events: PointerInput[]): Intent[] => [
    ...events.flatMap((event) => recogniser.pointer(event)),
    ...recogniser.frame(events.at(-1)?.timeMs ?? 0),
  ];

  describe('one finger (AC-MAP-002.1)', () => {
    it('pans by the movement of the finger', () => {
      expect(
        play(
          pointer('down', 1, 100, 100),
          pointer('move', 1, 120, 95),
          pointer('move', 1, 140, 95),
          pointer('up', 1, 140, 95),
        ),
      ).toEqual([
        { type: 'pan', dx: 20, dy: -5 },
        { type: 'pan', dx: 20, dy: 0 },
      ]);
    });

    it('stops panning when the finger lifts or the browser takes it away', () => {
      play(pointer('down', 1, 0, 0), pointer('cancel', 1, 0, 0));
      expect(play(pointer('move', 1, 50, 50))).toEqual([]);
    });

    it('treats a pen like a finger', () => {
      const pen = { pointerType: 'pen' };
      expect(play(pointer('down', 1, 0, 0, pen), pointer('move', 1, 14, 0, pen))).toEqual([
        { type: 'pan', dx: 14, dy: 0 },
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
      const intents = play(
        pointer('down', 1, 0, 0, mouse(button)),
        pointer('move', 1, 80, 60, mouse(-1)),
      );
      expect(intents.filter(({ type }) => type === 'pan')).toEqual([]);
    });

    it('does not pinch together with a finger', () => {
      play(pointer('down', 1, 0, 0, mouse(1)), pointer('down', 2, 100, 0));
      expect(play(pointer('move', 2, 120, 0))).toEqual([{ type: 'pan', dx: 20, dy: 0 }]);
    });
  });

  /** Lets time pass without any event. */
  const wait = (untilMs: number) => recogniser.frame(untilMs);
  const at = (timeMs: number) => ({ timeMs });
  const typesOf = (intents: Intent[]) => intents.map(({ type }) => type);

  describe('tap (AC-CTL-001.1)', () => {
    it('is a finger that lifts soon, close to where it went down', () => {
      expect(play(pointer('down', 1, 100, 100))).toEqual([]);
      expect(play(pointer('move', 1, 106, 108, at(50)))).toEqual([]);
      expect(play(pointer('up', 1, 106, 108, at(100)))).toEqual([
        { type: 'tap', x: 100, y: 100, pointerType: 'touch' },
      ]);
    });

    it('is not a finger that was taken away by the browser', () => {
      play(pointer('down', 1, 100, 100));
      expect(play(pointer('cancel', 1, 100, 100, at(100)))).toEqual([]);
    });

    it('is not a finger that lifts too far away, even if no move was reported', () => {
      play(pointer('down', 1, 100, 100));
      expect(play(pointer('up', 1, 130, 100, at(100)))).toEqual([{ type: 'pan', dx: 30, dy: 0 }]);
    });

    it('is not one of two fingers', () => {
      expect(
        play(
          pointer('down', 1, 100, 100),
          pointer('down', 2, 200, 100, at(10)),
          pointer('up', 2, 200, 100, at(50)),
          pointer('up', 1, 100, 100, at(60)),
        ),
      ).toEqual([]);
    });
  });

  describe('double tap (AC-CTL-001.5)', () => {
    const tapAt = (x: number, y: number, timeMs: number, extra: Partial<PointerInput> = {}) =>
      typesOf(
        play(
          pointer('down', 1, x, y, { timeMs, ...extra }),
          pointer('up', 1, x, y, { timeMs: timeMs + 50, ...extra }),
        ),
      );

    it('is a second tap within 300 ms and 20 pixels', () => {
      expect(tapAt(100, 100, 0)).toEqual(['tap']);
      expect(tapAt(112, 116, 350)).toEqual(['doubleTap']);
    });

    it('is two taps when the second comes later', () => {
      tapAt(100, 100, 0);
      expect(tapAt(100, 100, 351)).toEqual(['tap']);
    });

    it('is two taps when the second is farther away', () => {
      tapAt(100, 100, 0);
      expect(tapAt(121, 100, 100)).toEqual(['tap']);
    });

    it('starts over after two taps', () => {
      const taps = [0, 100, 200, 300].flatMap((timeMs) => tapAt(100, 100, timeMs));
      expect(taps).toEqual(['tap', 'doubleTap', 'tap', 'doubleTap']);
    });

    it('is not two taps with something else in between', () => {
      tapAt(100, 100, 0);
      play(
        pointer('down', 1, 100, 100, at(60)),
        pointer('move', 1, 150, 100, at(70)),
        pointer('up', 1, 150, 100, at(80)),
      );
      expect(tapAt(100, 100, 100)).toEqual(['tap']);
    });

    it('works with the left mouse button', () => {
      const mouse = { pointerType: 'mouse' };
      expect(tapAt(100, 100, 0, mouse)).toEqual(['tap']);
      expect(tapAt(100, 100, 100, mouse)).toEqual(['doubleTap']);
    });

    it('is not a finger and a mouse together', () => {
      tapAt(100, 100, 0);
      expect(tapAt(100, 100, 100, { pointerType: 'mouse' })).toEqual(['tap']);
    });
  });

  describe('moving the map (AC-CTL-003.1)', () => {
    it('starts past 10 pixels, with the map catching up with the finger', () => {
      play(pointer('down', 1, 100, 100));
      expect(play(pointer('move', 1, 110, 100))).toEqual([]);
      expect(play(pointer('move', 1, 111, 100))).toEqual([{ type: 'pan', dx: 11, dy: 0 }]);
    });

    it('goes on until the finger lifts, wherever it goes and however long it rests', () => {
      play(pointer('down', 1, 100, 100), pointer('move', 1, 130, 100, at(100)));
      expect(wait(5000)).toEqual([]);
      expect(
        typesOf(play(pointer('move', 1, 100, 100, at(5000)), pointer('up', 1, 100, 100, at(5010)))),
      ).toEqual(['pan']);
    });
  });

  describe('box on touch (AC-CTL-001.3)', () => {
    const from = { x: 100, y: 100 };

    it('starts after holding still for 500 ms, and follows the finger until it lifts', () => {
      play(pointer('down', 1, 100, 100, at(1000)), pointer('move', 1, 103, 100, at(1100)));
      expect(wait(1499)).toEqual([]);
      expect(wait(1500)).toEqual([{ type: 'box', from, to: { x: 103, y: 100 } }]);
      expect(wait(1600)).toEqual([]);
      expect(play(pointer('move', 1, 60, 180, at(1700)))).toEqual([
        { type: 'box', from, to: { x: 60, y: 180 } },
      ]);
      expect(play(pointer('up', 1, 60, 180, at(1800)))).toEqual([
        { type: 'boxEnd', from, to: { x: 60, y: 180 } },
      ]);
      expect(play(pointer('move', 1, 0, 0, at(1900)))).toEqual([]);
    });

    it('does not start for a drag that a stalled page reports late (AC-CTL-003.1)', () => {
      play(pointer('down', 1, 100, 100));
      expect(typesOf(play(pointer('move', 1, 250, 100, at(520))))).toEqual(['pan']);
    });

    it('is not a tap when a stalled page reports a long press late', () => {
      play(pointer('down', 1, 100, 100));
      expect(typesOf(play(pointer('up', 1, 100, 100, at(520))))).toEqual(['box', 'boxCancel']);
    });

    it.each([
      ['lifts without drawing one', 'up', 105],
      ['is taken away by the browser', 'cancel', 200],
    ] as const)('is cancelled when the finger %s', (_name, kind, x) => {
      play(pointer('down', 1, 100, 100));
      wait(500);
      play(pointer('move', 1, x, 100, at(600)));
      expect(play(pointer(kind, 1, x, 100, at(700)))).toEqual([{ type: 'boxCancel' }]);
    });

    describe('after the box selection button', () => {
      beforeEach(() => (recogniser.boxNext = true));

      it('starts with the next drag, and only that one', () => {
        play(pointer('down', 1, 100, 100));
        expect(play(pointer('move', 1, 150, 130))).toEqual([
          { type: 'box', from, to: { x: 150, y: 130 } },
        ]);
        play(pointer('up', 1, 150, 130));
        expect(recogniser.boxNext).toBe(false);

        play(pointer('down', 1, 100, 100));
        expect(typesOf(play(pointer('move', 1, 150, 130)))).toEqual(['pan']);
      });

      it('stays on when a second finger cancels the box', () => {
        play(pointer('down', 1, 100, 100), pointer('move', 1, 150, 130));
        play(pointer('down', 2, 300, 100), pointer('up', 2, 300, 100), pointer('up', 1, 150, 130));
        play(pointer('down', 1, 100, 100));
        expect(typesOf(play(pointer('move', 1, 150, 130)))).toEqual(['box']);
      });

      it('leaves taps and pinches alone, and waits for a drag', () => {
        expect(typesOf(play(pointer('down', 1, 0, 0), pointer('up', 1, 0, 0)))).toEqual(['tap']);
        play(pointer('down', 1, 0, 0), pointer('down', 2, 100, 0));
        expect(typesOf(play(pointer('move', 2, 150, 0)))).toEqual(['pan', 'zoom']);
        play(pointer('up', 1, 0, 0), pointer('up', 2, 150, 0));
        expect(recogniser.boxNext).toBe(true);
      });
    });
  });

  describe('a second finger (AC-CTL-003.2)', () => {
    it('cancels a box and starts a pinch', () => {
      play(pointer('down', 1, 100, 100));
      wait(500);
      play(pointer('move', 1, 200, 100, at(600)));
      expect(play(pointer('down', 2, 300, 100, at(700)))).toEqual([{ type: 'boxCancel' }]);
      expect(play(pointer('move', 2, 400, 100, at(800)))).toEqual([
        { type: 'pan', dx: 50, dy: 0 },
        { type: 'zoom', factor: 2, x: 300, y: 100 },
      ]);
    });

    it('stops a long press, also once it has lifted', () => {
      play(pointer('down', 1, 100, 100), pointer('down', 2, 300, 100, at(100)));
      expect(wait(600)).toEqual([]);
      play(pointer('up', 2, 300, 100, at(700)));
      expect(wait(1300)).toEqual([]);
      expect(play(pointer('up', 1, 100, 100, at(1400)))).toEqual([]);
    });
  });

  describe('mouse clicks and boxes', () => {
    const left = (timeMs = 0) => ({ pointerType: 'mouse', timeMs });
    const right = { pointerType: 'mouse', button: 2 };

    it('taps with the left button, however long it is held (AC-CTL-001.1)', () => {
      play(pointer('down', 1, 100, 100, left()));
      expect(wait(2000)).toEqual([]);
      expect(play(pointer('up', 1, 104, 100, left(2000)))).toEqual([
        { type: 'tap', x: 100, y: 100, pointerType: 'mouse' },
      ]);
    });

    it('draws a box with the left button past 4 pixels (AC-CTL-001.2)', () => {
      const from = { x: 100, y: 100 };
      play(pointer('down', 1, 100, 100, left()));
      expect(play(pointer('move', 1, 104, 100, left()))).toEqual([]);
      expect(play(pointer('move', 1, 100, 95, left()))).toEqual([
        { type: 'box', from, to: { x: 100, y: 95 } },
      ]);
      expect(play(pointer('up', 1, 40, 30, left()))).toEqual([
        { type: 'box', from, to: { x: 40, y: 30 } },
        { type: 'boxEnd', from, to: { x: 40, y: 30 } },
      ]);
    });

    it('still taps when the mouse slips by up to 10 pixels (AC-CTL-001.1)', () => {
      play(pointer('down', 1, 100, 100, left()), pointer('move', 1, 110, 100, left()));
      expect(play(pointer('up', 1, 110, 100, left()))).toEqual([
        { type: 'boxCancel' },
        { type: 'tap', x: 100, y: 100, pointerType: 'mouse' },
      ]);
    });

    it('does nothing when a box is dragged back to its start', () => {
      play(pointer('down', 1, 100, 100, left()), pointer('move', 1, 200, 200, left()));
      play(pointer('move', 1, 102, 100, left()));
      expect(play(pointer('up', 1, 102, 100, left()))).toEqual([{ type: 'boxCancel' }]);
    });

    it('does not order while a finger is down', () => {
      play(pointer('down', 2, 200, 200), pointer('move', 2, 300, 200));
      expect(play(pointer('down', 1, 0, 0, right), pointer('up', 1, 0, 0, right))).toEqual([]);
      play(pointer('down', 3, 0, 0));
      expect(play(pointer('down', 1, 0, 0, right))).toEqual([]);
    });

    it('orders with the right button, once, as soon as it goes down (AC-CTL-002.1)', () => {
      expect(
        play(
          pointer('down', 1, 30, 40, right),
          pointer('move', 1, 90, 90, { ...right, button: -1 }),
          pointer('up', 1, 90, 90, right),
        ),
      ).toEqual([{ type: 'order', x: 30, y: 40 }]);
    });

    it('does not order while a box is being drawn', () => {
      play(pointer('down', 1, 0, 0, left()), pointer('move', 1, 50, 50, left()));
      expect(play(pointer('down', 1, 50, 50, right), pointer('up', 1, 50, 50, right))).toEqual([]);
      expect(typesOf(play(pointer('up', 1, 50, 50, left())))).toEqual(['boxEnd']);
    });

    it('never draws two boxes at once with a finger', () => {
      play(pointer('down', 1, 0, 0, left()), pointer('move', 1, 50, 50, left()));
      expect(play(pointer('down', 2, 200, 200))).toEqual([{ type: 'boxCancel' }]);
      expect(play(pointer('move', 1, 60, 60, left()), pointer('up', 1, 60, 60, left()))).toEqual(
        [],
      );
      expect(typesOf(play(pointer('up', 2, 200, 200)))).toEqual(['tap']);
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

describe('GestureRecogniser with something to drag', () => {
  let recogniser: GestureRecogniser;

  beforeEach(() => {
    recogniser = new GestureRecogniser();
    recogniser.grabs = ({ x }) => x < 100;
  });

  const play = (...events: PointerInput[]): Intent[] =>
    events.flatMap((event) => recogniser.pointer(event));
  const types = (intents: Intent[]) => intents.map(({ type }) => type);

  it('drags what a finger goes down on, at once and instead of the map', () => {
    expect(
      play(pointer('down', 1, 50, 50), pointer('move', 1, 53, 50), pointer('move', 1, 90, 70)),
    ).toEqual([
      { type: 'grab', x: 50, y: 50 },
      { type: 'drag', x: 53, y: 50 },
      { type: 'drag', x: 90, y: 70 },
    ]);
    // No tap, however short.
    expect(play(pointer('up', 1, 90, 70))).toEqual([{ type: 'drop' }]);
    expect(play(pointer('down', 1, 50, 50), pointer('up', 1, 50, 50))).toEqual([
      { type: 'grab', x: 50, y: 50 },
      { type: 'drop' },
    ]);
  });

  it('pans by a finger that goes down elsewhere', () => {
    expect(types(play(pointer('down', 1, 200, 50), pointer('move', 1, 240, 50)))).toEqual(['pan']);
  });

  it('does not let a mouse drag', () => {
    const mouse = { pointerType: 'mouse' };
    expect(types(play(pointer('down', 1, 50, 50, mouse), pointer('up', 1, 50, 50, mouse)))).toEqual(
      ['tap'],
    );
  });

  it('lets go when the browser takes the finger away', () => {
    play(pointer('down', 1, 50, 50));
    expect(play(pointer('cancel', 1, 0, 0))).toEqual([{ type: 'drop' }]);
    expect(play(pointer('move', 1, 60, 60))).toEqual([]);
  });

  it('lets go for a pinch, and moves the map with the finger that is left', () => {
    play(pointer('down', 1, 50, 50));
    expect(play(pointer('down', 2, 250, 50))).toEqual([{ type: 'drop' }]);
    expect(types(play(pointer('move', 2, 350, 50)))).toEqual([]);
    expect(types(recogniser.frame(0))).toEqual(['pan', 'zoom']);
    play(pointer('up', 2, 350, 50));
    expect(types(play(pointer('move', 1, 60, 50)))).toEqual(['pan']);
  });
});
