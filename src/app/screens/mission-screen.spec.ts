import { TestBed } from '@angular/core/testing';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { DEBUG_MODE } from '../hud/debug-overlay';
import type { FrameInput, Renderer } from '../render/renderer';
import { MissionScreen, RENDERER_FACTORY } from './mission-screen';

describe('MissionScreen', () => {
  let resizeTo: (width: number, height: number) => void;
  let observing: boolean;
  /** Waiting callbacks by handle. Angular may ask for frames of its own. */
  let frames: Map<number, FrameRequestCallback>;
  let lastHandle: number;
  let rendered: FrameInput[];
  let sizes: number[][];

  beforeEach(() => {
    frames = new Map();
    lastHandle = 0;
    rendered = [];
    sizes = [];
    observing = false;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: (entries: unknown[]) => void) {
          resizeTo = (width, height) => callback([{ contentRect: { width, height } }]);
        }
        observe() {
          observing = true;
        }
        disconnect() {
          observing = false;
        }
      },
    );
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.set(++lastHandle, callback);
      return lastHandle;
    });
    vi.stubGlobal('cancelAnimationFrame', (handle: number) => frames.delete(handle));
    vi.stubGlobal('devicePixelRatio', 2);
    const renderer: Renderer = {
      resize: (...size) => sizes.push(size),
      render: (frame) => rendered.push({ ...frame }),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: RENDERER_FACTORY, useValue: () => renderer }],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function open() {
    const fixture = TestBed.createComponent(MissionScreen);
    await fixture.whenStable();
    return fixture;
  }

  function nextFrame(timeMs: number) {
    const due = [...frames.values()];
    frames.clear();
    due.forEach((callback) => callback(timeMs));
  }

  const lastCamera = () => rendered.at(-1)?.camera;

  it("starts centred on blue's start, closer on a phone (AC-MAP-002.4)", async () => {
    await open();
    resizeTo(400, 800);
    // `B` is at tile (8, 32).
    expect(lastCamera()).toMatchObject({ centre: { x: 8.5, y: 32.5 }, zoom: 40 });
  });

  it("starts as near blue's start as the map's edge allows (AC-MAP-002.4)", async () => {
    await open();
    resizeTo(1200, 720);
    expect(lastCamera()).toMatchObject({ centre: { x: 25, y: 32.5 }, zoom: 24 });
  });

  describe('the scenario', () => {
    afterEach(() => history.replaceState(null, '', '/'));

    async function unitsFor(search: string) {
      history.replaceState(null, '', `/${search}`);
      await open();
      resizeTo(400, 800);
      return rendered.at(-1)?.state.units.length;
    }

    it('is the test mission, unless the address names another', async () => {
      expect(await unitsFor('')).toBe(4);
    });

    it('can be a development scenario, named in the address', async () => {
      expect(await unitsFor('?scenario=unit-gallery')).toBe(10);
    });

    it('is the test mission when the name is not known', async () => {
      expect(await unitsFor('?scenario=nothing')).toBe(4);
      expect(await unitsFor('?scenario=constructor')).toBe(4);
    });
  });

  it('waits for the canvas to have a size', async () => {
    await open();
    resizeTo(0, 0);
    expect(rendered).toEqual([]);
    resizeTo(1200, 720);
    expect(lastCamera()?.zoom).toBe(24);
  });

  it('keeps the mission and the view when the size changes (AC-APP-003.1)', async () => {
    await open();
    resizeTo(400, 800);
    nextFrame(0);
    nextFrame(100);
    resizeTo(800, 400);
    expect(sizes).toEqual([
      [400, 800, 2],
      [800, 400, 2],
    ]);
    expect(rendered.at(-1)?.state.tick).toBe(2);
    // Clamped: 10 tiles from the left edge, now that 20 tiles fit across.
    expect(lastCamera()).toMatchObject({
      centre: { x: 10, y: 32.5 },
      zoom: 40,
      viewport: { width: 800, height: 400 },
    });
  });

  it('follows a change of pixel ratio, as when the window moves to another screen', async () => {
    await open();
    resizeTo(400, 800);
    nextFrame(0);
    vi.stubGlobal('devicePixelRatio', 1);
    nextFrame(16);
    expect(sizes.at(-1)).toEqual([400, 800, 1]);
  });

  it('moves the view while a key is held, until it is destroyed (AC-MAP-002.1)', async () => {
    const fixture = await open();
    const press = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
    // Before there is a view to move.
    press();
    nextFrame(0);
    resizeTo(400, 800);
    nextFrame(50);
    // 900 pixels per second at 40 pixels per tile.
    expect(lastCamera()?.centre.x).toBeCloseTo(8.5 + 45 / 40);
    fixture.destroy();
    press();
    const count = rendered.length;
    nextFrame(100);
    expect(rendered).toHaveLength(count);
  });

  it('zooms with the wheel over the canvas (AC-MAP-002.2)', async () => {
    const fixture = await open();
    resizeTo(400, 800);
    const canvas = (fixture.nativeElement as HTMLElement).querySelector('canvas');
    canvas?.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: 200, clientY: 400 }));
    nextFrame(0);
    expect(lastCamera()?.zoom).toBeGreaterThan(40);
  });

  describe('orders', () => {
    async function openMission() {
      const fixture = await open();
      resizeTo(400, 800);
      nextFrame(0);
      const canvas = (fixture.nativeElement as HTMLElement).querySelector('canvas');
      if (!canvas) throw new Error('no canvas');
      // jsdom doesn't have it.
      canvas.setPointerCapture = () => undefined;
      const send = (type: string, x: number, y: number) => {
        const event = new PointerEvent(type, {
          pointerId: 1,
          pointerType: 'touch',
          clientX: x,
          clientY: y,
          button: type === 'pointermove' ? -1 : 0,
        });
        canvas.dispatchEvent(event);
        return event;
      };
      return { send };
    }

    it('move the unit that was tapped, with a mark in the next frame (AC-CTL-002.4)', async () => {
      const { send } = await openMission();
      const tap = (x: number, y: number) => ['pointerdown', 'pointerup'].map((t) => send(t, x, y));
      const tank = rendered.at(-1)?.state.units.find(({ type }) => type === 'mainTank');
      // The middle of the screen is (8.5, 32.5), and the tank two tiles below it.
      tap(200, 480);
      nextFrame(10);
      expect(rendered.at(-1)?.marks).toEqual([]);
      tap(320, 600);
      nextFrame(20);
      expect(rendered.at(-1)?.marks).toMatchObject([{ kind: 'move', x: 11.5, y: 37.5 }]);
      // The next tick isn't due yet.
      expect(tank?.order).toBeNull();
      nextFrame(60);
      expect(tank?.order).toEqual({ type: 'move', x: 11.5, y: 37.5 });
    });

    it('show the selection box while it is drawn (AC-CTL-001.3)', async () => {
      const { send } = await openMission();
      const { timeStamp } = send('pointerdown', 100, 100);
      vi.spyOn(performance, 'now').mockReturnValue(timeStamp + 600);
      nextFrame(10);
      send('pointermove', 150, 160);
      nextFrame(20);
      expect(rendered.at(-1)?.box).toEqual({ from: { x: 100, y: 100 }, to: { x: 150, y: 160 } });
      send('pointerup', 150, 160);
      nextFrame(30);
      expect(rendered.at(-1)?.box).toBeUndefined();
    });
  });

  it('rounds the zoom for the pixel ratio, so that the terrain does not shimmer', async () => {
    vi.stubGlobal('devicePixelRatio', 1.1);
    await open();
    resizeTo(1200, 720);
    const pixels = (lastCamera()?.zoom ?? 0) * 16 * 1.1;
    expect(pixels).toBeCloseTo(422, 9);
  });

  const overlay = (fixture: { nativeElement: HTMLElement }) =>
    fixture.nativeElement.querySelector('.interface-layer app-debug-overlay');

  it('has no debug overlay without ?debug (AC-APP-004.3)', async () => {
    const fixture = await open();
    expect(overlay(fixture)).toBeNull();
  });

  it('shows the debug overlay in the interface layer with ?debug (AC-APP-004.3)', async () => {
    TestBed.overrideProvider(DEBUG_MODE, { useValue: true });
    const fixture = await open();
    expect(overlay(fixture)).not.toBeNull();
  });

  it('measures the mission for the debug overlay', async () => {
    TestBed.overrideProvider(DEBUG_MODE, { useValue: true });
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const fixture = await open();
    resizeTo(400, 800);
    for (now = 0; now <= 200; now += 20) nextFrame(now);
    vi.advanceTimersByTime(250);
    fixture.detectChanges();
    const fps = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="debug-fps"]');
    expect(fps?.textContent).toBe('50.0');
    const units = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="debug-units"]',
    );
    expect(units?.textContent).toBe(String(TEST_MISSION.units.length));
    fixture.destroy();
  });

  it('stops when it is destroyed', async () => {
    const fixture = await open();
    resizeTo(400, 800);
    nextFrame(0);
    fixture.destroy();
    const count = rendered.length;
    nextFrame(100);
    expect(rendered).toHaveLength(count);
    expect(observing).toBe(false);
  });
});
