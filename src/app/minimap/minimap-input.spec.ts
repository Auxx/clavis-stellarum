import type { Point } from '../render/camera';
import { MinimapInput } from './minimap-input';

describe('MinimapInput (AC-RAD-003.4)', () => {
  let element: HTMLElement;
  let input: MinimapInput;
  let moves: Point[];
  let captured: number[];

  beforeEach(() => {
    moves = [];
    captured = [];
    element = document.createElement('div');
    element.setPointerCapture = (id) => captured.push(id);
    // A map of 100 by 50 tiles, 2 pixels each.
    element.getBoundingClientRect = () => new DOMRect(50, 400, 200, 100);
    input = new MinimapInput(element, { width: 100, height: 50 }, (place) => moves.push(place));
  });

  afterEach(() => input.disconnect());

  function send(type: string, x: number, y: number, init: PointerEventInit = {}) {
    const place = { clientX: x, clientY: y, pointerId: 1, pointerType: 'touch' };
    element.dispatchEvent(new PointerEvent(type, { ...place, cancelable: true, ...init }));
  }

  it.each(['touch', 'mouse'])('says where the player presses and drags by %s', (pointerType) => {
    send('pointerdown', 70, 440, { pointerType });
    expect(moves).toEqual([{ x: 10, y: 20 }]);
    send('pointermove', 150, 450, { pointerType, button: -1 });
    expect(moves).toEqual([
      { x: 10, y: 20 },
      { x: 50, y: 25 },
    ]);
  });

  it('goes on along the edge when a drag leaves it', () => {
    send('pointerdown', 70, 440);
    expect(captured).toEqual([1]);
    send('pointermove', 0, 420);
    send('pointermove', 900, 900);
    expect(moves.slice(1)).toEqual([
      { x: 0, y: 10 },
      { x: 100, y: 50 },
    ]);
  });

  it.each(['pointerup', 'pointercancel', 'lostpointercapture'])('ends with a %s', (type) => {
    send('pointermove', 100, 420);
    expect(moves).toEqual([]);
    send('pointerdown', 70, 440);
    send(type, 70, 440);
    send('pointermove', 100, 420);
    expect(moves).toHaveLength(1);
    send('pointerdown', 100, 420);
    expect(moves).toHaveLength(2);
  });

  it('follows only the first finger, until that is up', () => {
    send('pointerdown', 70, 440);
    send('pointerdown', 150, 450, { pointerId: 2 });
    send('pointermove', 160, 450, { pointerId: 2 });
    send('pointerup', 160, 450, { pointerId: 2 });
    send('pointermove', 72, 440);
    expect(moves).toEqual([
      { x: 10, y: 20 },
      { x: 11, y: 20 },
    ]);
  });

  it.each([1, 2])('does nothing with mouse button %s, and opens no menu', (button) => {
    send('pointerdown', 70, 440, { pointerType: 'mouse', button });
    send('pointermove', 80, 440, { pointerType: 'mouse', button: -1 });
    expect(moves).toEqual([]);
    const event = new MouseEvent('contextmenu', { cancelable: true });
    element.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('stops when it is disconnected', () => {
    input.disconnect();
    send('pointerdown', 70, 440);
    expect(moves).toEqual([]);
  });
});
