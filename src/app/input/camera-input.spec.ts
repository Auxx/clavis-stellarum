import { type Camera, screenToWorld } from '../render/camera';
import { CameraInput, type MissionIntent, type PlacingPointer } from './camera-input';
import { KEYBOARD_PAN_SPEED } from './keyboard-pan';

const map = { width: 64, height: 64 };

describe('CameraInput', () => {
  let camera: Camera;
  let element: HTMLElement;
  let capture: ReturnType<typeof vi.fn>;
  let input: CameraInput;

  beforeEach(() => {
    camera = { centre: { x: 32, y: 32 }, zoom: 20, viewport: { width: 400, height: 300 } };
    element = document.createElement('div');
    // jsdom doesn't have it.
    capture = vi.fn();
    element.setPointerCapture = capture as (id: number) => void;
    document.body.append(element);
    input = new CameraInput(element, map, (change) => (camera = change(camera)));
  });

  afterEach(() => {
    input.disconnect();
    element.remove();
  });

  function send(type: string, x: number, y: number, init: PointerEventInit = {}) {
    const event = new PointerEvent(type, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: x,
      clientY: y,
      button: type === 'pointermove' ? -1 : 0,
      bubbles: true,
      cancelable: true,
      ...init,
    });
    element.dispatchEvent(event);
    return event;
  }

  function wheel(deltaY: number, init: WheelEventInit = {}) {
    const event = new WheelEvent('wheel', { deltaY, cancelable: true, bubbles: true, ...init });
    element.dispatchEvent(event);
    return event;
  }

  const key = (type: 'keydown' | 'keyup', code: string, init: KeyboardEventInit = {}) =>
    window.dispatchEvent(new KeyboardEvent(type, { code, ...init }));

  it('takes no keys while they are ignored, but still notices one that goes up', () => {
    const before = camera;
    input.ignoreKeys = true;
    key('keydown', 'KeyD');
    input.update(50);
    expect(camera).toBe(before);
    input.ignoreKeys = false;
    input.update(50);
    expect(camera).toBe(before);
    key('keydown', 'KeyD');
    input.ignoreKeys = true;
    key('keyup', 'KeyD');
    input.ignoreKeys = false;
    input.update(50);
    expect(camera).toBe(before);
  });

  it('passes on what is not about the camera, and nothing else', () => {
    const passedOn: MissionIntent[] = [];
    input.disconnect();
    input = new CameraInput(
      element,
      map,
      (change) => (camera = change(camera)),
      (intent) => passedOn.push(intent),
    );
    const before = camera;
    send('pointerdown', 100, 100);
    send('pointerup', 100, 100);
    send('pointerdown', 50, 60, { pointerType: 'mouse', button: 2 });
    expect(camera).toBe(before);
    expect(passedOn).toEqual([
      { type: 'tap', x: 100, y: 100, pointerType: 'touch' },
      { type: 'order', x: 50, y: 60 },
    ]);
    send('pointerup', 50, 60, { pointerType: 'mouse', button: 2 });
    send('pointerdown', 200, 100);
    send('pointermove', 240, 80);
    send('pointerup', 240, 80);
    wheel(-100);
    expect(passedOn).toHaveLength(2);
  });

  it('moves the map along with a finger (AC-MAP-002.1)', () => {
    const grabbed = screenToWorld(camera, { x: 100, y: 100 });
    send('pointerdown', 100, 100);
    send('pointermove', 140, 80);
    expect(camera.centre).toEqual({ x: 30, y: 33 });
    expect(screenToWorld(camera, { x: 140, y: 80 })).toEqual(grabbed);
  });

  it('keeps following a pointer that leaves the canvas', () => {
    send('pointerdown', 100, 100, { pointerId: 5 });
    expect(capture).toHaveBeenCalledWith(5);
  });

  it('keeps both fingers of a pinch on their places on the map (AC-MAP-002.2)', () => {
    const left = { x: 100, y: 100 };
    const right = { x: 200, y: 150 };
    const underLeft = screenToWorld(camera, left);
    const underRight = screenToWorld(camera, right);
    send('pointerdown', left.x, left.y, { pointerId: 1 });
    send('pointerdown', right.x, right.y, { pointerId: 2 });
    // Twice as far apart, in the same direction, and moved.
    send('pointermove', 90, 60, { pointerId: 1 });
    send('pointermove', 290, 160, { pointerId: 2 });
    input.update(16);
    expect(camera.zoom).toBeCloseTo(40);
    const nowLeft = screenToWorld(camera, { x: 90, y: 60 });
    const nowRight = screenToWorld(camera, { x: 290, y: 160 });
    expect(nowLeft.x).toBeCloseTo(underLeft.x);
    expect(nowLeft.y).toBeCloseTo(underLeft.y);
    expect(nowRight.x).toBeCloseTo(underRight.x);
    expect(nowRight.y).toBeCloseTo(underRight.y);
  });

  it.each([
    ['closest', 64, -30],
    ['closest', 64, 30],
    ['farthest', 300 / 64, -30],
    ['farthest', 300 / 64, 30],
  ])('keeps the %s zoom (%d) when two fingers move together by %d', (_name, zoom, dx) => {
    camera = { ...camera, zoom };
    send('pointerdown', 150, 100, { pointerId: 1 });
    send('pointerdown', 250, 100, { pointerId: 2 });
    for (let i = 1; i <= 3; i++) {
      send('pointermove', 150 + i * dx, 100, { pointerId: 1 });
      send('pointermove', 250 + i * dx, 100, { pointerId: 2 });
      input.update(16);
    }
    expect(camera.zoom).toBeCloseTo(zoom);
  });

  it('zooms as far in a browser that counts in lines when asked for the unit first', () => {
    // Firefox: a notch is 3 lines, but fewer pixels than elsewhere.
    let askedForUnit = false;
    const event = new WheelEvent('wheel', { cancelable: true });
    Object.defineProperties(event, {
      deltaMode: {
        get: () => {
          askedForUnit = true;
          return 1;
        },
      },
      deltaY: { get: () => (askedForUnit ? -3 : -48) },
    });
    element.dispatchEvent(event);
    expect(camera.zoom).toBeCloseTo(20 * Math.exp(0.2));
  });

  it('zooms with the wheel at the pointer, and keeps the page still (AC-MAP-002.2)', () => {
    const at = { x: 330, y: 40 };
    const before = screenToWorld(camera, at);
    const event = wheel(-100, { clientX: at.x, clientY: at.y });
    expect(event.defaultPrevented).toBe(true);
    expect(camera.zoom).toBeGreaterThan(20);
    const after = screenToWorld(camera, at);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it('never leaves the map (AC-MAP-002.3)', () => {
    send('pointerdown', 0, 0);
    send('pointermove', 5000, 5000);
    expect(camera.centre).toEqual({ x: 10, y: 7.5 });
    for (let i = 0; i < 20; i++) wheel(100);
    // The whole map fits in the height of 300 pixels.
    expect(camera.zoom).toBe(300 / 64);
    expect(camera.centre).toEqual({ x: 32, y: 32 });
  });

  describe('once a zoom has settled', () => {
    const chunkPixels = () => camera.zoom * 16;

    it('rounds it, so that the terrain does not shimmer', () => {
      wheel(-37);
      const { zoom } = camera;
      expect(chunkPixels() % 1).not.toBeCloseTo(0);
      input.update(60);
      expect(camera.zoom).toBe(zoom);
      input.update(60);
      expect(chunkPixels() % 1).toBeCloseTo(0);
    });

    it('waits for the last of a series of small steps, and loses none of them', () => {
      for (let i = 0; i < 100; i++) {
        wheel(-1);
        input.update(60);
      }
      expect(camera.zoom).toBeCloseTo(20 * Math.exp(0.2));
    });

    it('stays on the map (AC-MAP-002.3)', () => {
      camera = { ...camera, viewport: { width: 401, height: 301 } };
      for (let i = 0; i < 20; i++) wheel(100);
      input.update(200);
      expect(camera.zoom).toBe(301 / 64);
    });
  });

  describe('gestures that do not move the map', () => {
    it('leaves the camera alone when a finger draws a box after a long press (AC-CTL-001.3)', () => {
      const pressed = send('pointerdown', 100, 100);
      const now = vi.spyOn(performance, 'now').mockReturnValue(pressed.timeStamp + 500);
      input.update(16);
      now.mockRestore();
      const before = camera;
      send('pointermove', 200, 200);
      expect(camera).toBe(before);
    });

    it('draws a box at once when box selection is on, and then turns it off (AC-CTL-001.3)', () => {
      expect(input.boxNext).toBe(false);
      input.boxNext = true;
      expect(input.boxNext).toBe(true);
      const before = camera;
      send('pointerdown', 100, 100);
      send('pointermove', 200, 200);
      expect(camera).toBe(before);
      send('pointerup', 200, 200);
      expect(input.boxNext).toBe(false);
    });

    it.each(['tap', 'right click'])('leaves the camera alone on a %s', (name) => {
      const before = camera;
      const button = name === 'tap' ? {} : { pointerType: 'mouse', button: 2 };
      send('pointerdown', 100, 100, button);
      send('pointerup', 100, 100, button);
      expect(camera).toBe(before);
    });

    it("stops the browser's context menu", () => {
      const menu = new MouseEvent('contextmenu', { cancelable: true, bubbles: true });
      element.dispatchEvent(menu);
      expect(menu.defaultPrevented).toBe(true);
    });
  });

  describe('mouse buttons', () => {
    const mouse = { pointerType: 'mouse' };

    it('moves the map with the middle one, without the browser scrolling (AC-MAP-002.1)', () => {
      send('pointerdown', 0, 0, { ...mouse, button: 1, buttons: 4 });
      send('pointermove', -20, 0, { ...mouse, buttons: 4 });
      expect(camera.centre).toEqual({ x: 33, y: 32 });

      const press = new MouseEvent('mousedown', { button: 1, cancelable: true });
      element.dispatchEvent(press);
      expect(press.defaultPrevented).toBe(true);
    });

    it('stops when the middle one is released while another is still held', () => {
      // The browser reports buttons after the first as moves.
      send('pointerdown', 0, 0, { ...mouse, button: 1, buttons: 4 });
      send('pointermove', 0, 0, { ...mouse, button: 0, buttons: 5 });
      send('pointermove', 0, 0, { ...mouse, button: 1, buttons: 1 });
      send('pointermove', 100, 0, { ...mouse, buttons: 1 });
      expect(camera.centre).toEqual({ x: 32, y: 32 });
    });
  });

  it.each(['pointerup', 'pointercancel', 'lostpointercapture'])('stops after %s', (type) => {
    send('pointerdown', 0, 0);
    send(type, 0, 0);
    send('pointermove', 100, 0);
    expect(camera.centre).toEqual({ x: 32, y: 32 });
  });

  describe('keyboard (AC-MAP-002.1)', () => {
    it.each([10, 40])('moves by the same screen distance at zoom %d', (zoom) => {
      camera = { ...camera, zoom };
      key('keydown', 'KeyD');
      input.update(50);
      expect((camera.centre.x - 32) * zoom).toBeCloseTo(KEYBOARD_PAN_SPEED / 20);
      key('keyup', 'KeyD');
      const { centre } = camera;
      input.update(50);
      expect(camera.centre).toEqual(centre);
    });

    it('stays on the map (AC-MAP-002.3)', () => {
      key('keydown', 'ArrowUp');
      for (let i = 0; i < 100; i++) input.update(50);
      expect(camera.centre.y).toBe(7.5);
    });

    it.each(['ctrlKey', 'metaKey', 'altKey'])('leaves shortcuts with %s alone', (modifier) => {
      key('keydown', 'KeyS', { [modifier]: true });
      input.update(50);
      expect(camera.centre.y).toBe(32);
    });

    it('moves the view also when the focused element keeps the key to itself', () => {
      const heading = document.body.appendChild(document.createElement('button'));
      for (const type of ['keydown', 'keyup'] as const) {
        heading.addEventListener(type, (event) => event.stopPropagation());
      }
      const send = (type: string) =>
        heading.dispatchEvent(new KeyboardEvent(type, { code: 'ArrowDown', bubbles: true }));
      send('keydown');
      input.update(50);
      const { y } = camera.centre;
      expect(y).toBeGreaterThan(32);
      send('keyup');
      input.update(50);
      expect(camera.centre.y).toBe(y);
      heading.remove();
    });

    it.each(['input', 'textarea'])('leaves the arrow keys of a focused %s to it', (tag) => {
      const field = document.body.appendChild(document.createElement(tag));
      const press = (type: string, code: string) =>
        field.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
      for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
        press('keydown', code);
        input.update(50);
        expect(camera.centre).toEqual({ x: 32, y: 32 });
        press('keyup', code);
      }
      press('keydown', 'KeyS');
      input.update(50);
      expect(camera.centre.y).toBeGreaterThan(32);
      field.remove();
    });

    it('lets go of an arrow key that goes up in a field', () => {
      const field = document.body.appendChild(document.createElement('input'));
      key('keydown', 'ArrowDown');
      field.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowDown', bubbles: true }));
      input.update(50);
      expect(camera.centre.y).toBe(32);
      field.remove();
    });

    it('moves the view by the arrow keys on a button, as elsewhere', () => {
      const button = document.body.appendChild(document.createElement('button'));
      button.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown', bubbles: true }));
      input.update(50);
      expect(camera.centre.y).toBeGreaterThan(32);
      button.remove();
    });

    it('lets go when the window loses focus, because the key up goes elsewhere', () => {
      key('keydown', 'KeyS');
      window.dispatchEvent(new Event('blur'));
      input.update(50);
      expect(camera.centre.y).toBe(32);
    });

    it('lets go after Command, because macOS hides key ups while it is held', () => {
      key('keydown', 'KeyS');
      key('keydown', 'MetaLeft', { metaKey: true });
      key('keyup', 'MetaLeft');
      input.update(50);
      expect(camera.centre.y).toBe(32);
    });
  });

  it('stops listening when it is disconnected', () => {
    key('keydown', 'KeyD');
    input.disconnect();
    input.update(50);
    key('keydown', 'KeyD');
    input.update(50);
    send('pointerdown', 0, 0);
    send('pointermove', 100, 0);
    expect(wheel(100).defaultPrevented).toBe(false);
    expect(camera).toMatchObject({ centre: { x: 32, y: 32 }, zoom: 20 });
  });
});

describe('CameraInput while a building is placed', () => {
  let element: HTMLElement;
  let input: CameraInput;
  let camera: Camera;
  let passedOn: MissionIntent[];
  let placing: PlacingPointer & { followed: unknown[]; touches: number };
  let active: boolean;

  beforeEach(() => {
    camera = { centre: { x: 32, y: 32 }, zoom: 20, viewport: { width: 400, height: 300 } };
    element = document.createElement('div');
    element.setPointerCapture = () => undefined;
    passedOn = [];
    active = true;
    placing = {
      followed: [],
      touches: 0,
      get active() {
        return active;
      },
      grabs: ({ x }) => active && x < 100,
      follow({ x, y }) {
        this.followed.push({ x, y });
      },
      touch() {
        this.touches++;
      },
    };
    input = new CameraInput(
      element,
      map,
      (change) => (camera = change(camera)),
      (intent) => passedOn.push(intent),
      placing,
    );
  });

  afterEach(() => input.disconnect());

  const send = (type: string, x: number, y: number, init: PointerEventInit = {}) =>
    element.dispatchEvent(
      new PointerEvent(type, {
        pointerId: 1,
        pointerType: 'touch',
        clientX: x,
        clientY: y,
        button: type === 'pointermove' ? -1 : 0,
        ...init,
      }),
    );

  it('tells where the mouse is as it moves, without a button held', () => {
    send('pointermove', 40, 50, { pointerType: 'mouse' });
    send('pointermove', 60, 70);
    expect(placing.followed).toEqual([{ x: 40, y: 50 }]);
  });

  it('tells when a finger goes down, and not when a mouse button does', () => {
    send('pointerdown', 200, 100, { pointerType: 'mouse' });
    send('pointerup', 200, 100, { pointerType: 'mouse' });
    expect(placing.touches).toBe(0);
    send('pointerdown', 200, 100);
    expect(placing.touches).toBe(1);
  });

  it('drags the building and not the map', () => {
    const before = camera;
    send('pointerdown', 50, 50);
    send('pointermove', 90, 80);
    send('pointerup', 90, 80);
    expect(camera).toEqual(before);
    expect(passedOn.map(({ type }) => type)).toEqual(['grab', 'drag', 'drop']);
  });

  it('moves the map by a drag elsewhere, also after a long hold, which draws no box', () => {
    send('pointerdown', 200, 100);
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 2000);
    input.boxNext = true;
    input.update(16);
    send('pointermove', 240, 100);
    expect(camera.centre.x).toBeLessThan(32);
    expect(passedOn).toEqual([]);
    vi.restoreAllMocks();
  });

  it('draws boxes again once placing has ended', () => {
    active = false;
    send('pointerdown', 200, 100);
    input.boxNext = true;
    send('pointermove', 240, 100);
    expect(passedOn.map(({ type }) => type)).toEqual(['box']);
  });
});
