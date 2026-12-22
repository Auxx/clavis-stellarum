import { PointerTracker } from './pointer-tracker';
import { pointer } from './testing/pointer';

describe('PointerTracker', () => {
  let tracker: PointerTracker;
  beforeEach(() => (tracker = new PointerTracker()));

  const ids = () => [...tracker.active].map(({ id }) => id);

  it('follows several pointers by id, in the order they went down', () => {
    tracker.handle(pointer('down', 7, 10, 20, { timeMs: 100 }));
    tracker.handle(pointer('down', 3, 50, 60, { timeMs: 200 }));
    expect(ids()).toEqual([7, 3]);

    tracker.handle(pointer('move', 7, 15, 25, { timeMs: 300 }));
    expect([...tracker.active]).toMatchObject([
      { id: 7, start: { x: 10, y: 20, timeMs: 100 }, previous: { x: 10, y: 20 }, x: 15, y: 25 },
      { id: 3, start: { x: 50, y: 60, timeMs: 200 }, previous: { x: 50, y: 60 }, x: 50, y: 60 },
    ]);
  });

  it('remembers where a pointer started and where it was one event ago', () => {
    tracker.handle(pointer('down', 1, 0, 0));
    tracker.handle(pointer('move', 1, 10, 0));
    const moved = tracker.handle(pointer('move', 1, 30, 5));
    expect(moved).toMatchObject({
      start: { x: 0, y: 0 },
      previous: { x: 10, y: 0 },
      x: 30,
      y: 5,
    });
  });

  it('only counts the time a pointer went down as its start', () => {
    tracker.handle(pointer('down', 1, 0, 0, { timeMs: 100 }));
    const moved = tracker.handle(pointer('move', 1, 1, 0, { timeMs: 900 }));
    expect(moved?.start.timeMs).toBe(100);
  });

  it.each(['up', 'cancel'] as const)('forgets a pointer after %s', (kind) => {
    tracker.handle(pointer('down', 1, 0, 0));
    tracker.handle(pointer('down', 2, 5, 5));
    expect(tracker.handle(pointer(kind, 1, 0, 0))?.id).toBe(1);
    expect(ids()).toEqual([2]);
    expect(tracker.handle(pointer('move', 1, 9, 9))).toBeUndefined();
    expect(ids()).toEqual([2]);
  });

  it('ignores a pointer that is not down, such as a hovering mouse', () => {
    expect(tracker.handle(pointer('move', 1, 5, 5, { pointerType: 'mouse' }))).toBeUndefined();
    expect(tracker.handle(pointer('up', 1, 5, 5))).toBeUndefined();
    expect(ids()).toEqual([]);
  });

  it("follows a mouse's first button until that button is released", () => {
    const mouse = (button: number) => ({ pointerType: 'mouse', button });
    tracker.handle(pointer('down', 1, 0, 0, mouse(1)));
    // The left button is pressed and released while the middle one is held.
    expect(tracker.handle(pointer('down', 1, 5, 0, mouse(0)))).toBeUndefined();
    expect(tracker.handle(pointer('up', 1, 5, 0, mouse(0)))).toBeUndefined();
    expect([...tracker.active]).toMatchObject([{ button: 1, start: { x: 0, y: 0 } }]);

    tracker.handle(pointer('up', 1, 5, 0, mouse(1)));
    expect(ids()).toEqual([]);
  });

  it('forgets a cancelled mouse whichever button the event names', () => {
    tracker.handle(pointer('down', 1, 0, 0, { pointerType: 'mouse', button: 1 }));
    tracker.handle(pointer('cancel', 1, 0, 0, { pointerType: 'mouse', button: -1 }));
    expect(ids()).toEqual([]);
  });
});
