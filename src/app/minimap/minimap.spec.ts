import { TestBed } from '@angular/core/testing';
import { placeBuilding } from '../../game/buildings/building';
import { bringFlareForward } from '../../game/economy/flares';
import { missionOn } from '../../game/testing/units';
import { type FakeCanvas, fakeCanvas } from '../render/testing/fake-canvas';
import { Minimap } from './minimap';
import type { MinimapFrame } from './minimap-painter';
import { MinimapRings } from './minimap-view';

const ROWS = Array.from({ length: 10 }, (_, y) =>
  y === 0 ? `B${'.'.repeat(39)}` : '.'.repeat(40),
);

describe('Minimap (REQ-RAD-002)', () => {
  let resizeTo: (width: number, height: number) => void;
  let disconnected: number;

  beforeEach(() => {
    disconnected = 0;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: (entries: unknown[]) => void) {
          resizeTo = (width, height) => callback([{ contentRect: { width, height } }]);
        }
        observe = () => undefined;
        disconnect = () => disconnected++;
      },
    );
    vi.stubGlobal('devicePixelRatio', 2);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function open() {
    // jsdom has no canvas.
    const fakes = new Map<HTMLCanvasElement, FakeCanvas>();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      const fake = fakes.get(this) ?? fakeCanvas();
      fakes.set(this, fake);
      return fake.canvas.getContext('2d') as never;
    });
    const state = missionOn(...ROWS);
    const plant = placeBuilding(state, 'fuelPlant', 'blue', 5, 5, { finished: true });
    placeBuilding(state, 'radar', 'blue', 10, 5, { finished: true });
    const fixture = TestBed.createComponent(Minimap);
    fixture.componentRef.setInput('map', state.map);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const [ground, view] = root.querySelectorAll('canvas');
    if (!ground || !view) throw new Error('no canvas');
    const frame: MinimapFrame = {
      state,
      camera: { centre: { x: 20, y: 5 }, zoom: 20, viewport: { width: 200, height: 100 } },
      alpha: 0,
    };
    const rings = new MinimapRings('blue');
    const draw = async (elapsedMs = 100) => {
      fixture.componentInstance.draw(frame, rings, elapsedMs);
      await fixture.whenStable();
    };
    const message = () => root.querySelector('p')?.textContent.trim();
    return { fixture, root, state, plant, ground, view, fakes, draw, message };
  }

  it('has the proportions of the map, and a name (AC-RAD-002.1)', async () => {
    const { root } = await open();
    expect(root.style.aspectRatio).toBe('40 / 10');
    expect(root.getAttribute('aria-label')).toBe('Minimap. The arrow keys move the view.');
  });

  it('can have the focus (AC-RAD-003.5)', async () => {
    const { root } = await open();
    document.body.append(root);
    root.focus();
    expect(document.activeElement).toBe(root);
  });

  it('says where the player presses it, in tiles, until it is gone (AC-RAD-003.4)', async () => {
    const { fixture, root } = await open();
    const moves: object[] = [];
    fixture.componentInstance.moved.subscribe((place) => moves.push(place));
    root.setPointerCapture = () => undefined;
    root.getBoundingClientRect = () => new DOMRect(0, 0, 400, 100);
    const press = () =>
      root.dispatchEvent(new PointerEvent('pointerdown', { clientX: 200, clientY: 40 }));
    press();
    expect(moves).toEqual([{ x: 20, y: 4 }]);
    fixture.destroy();
    press();
    expect(moves).toHaveLength(1);
  });

  it('draws in its size, and at once in a new one', async () => {
    const { ground, view, fakes, draw } = await open();
    await draw();
    expect(fakes.size).toBe(0);
    resizeTo(300, 75);
    expect([ground.width, ground.height, view.width, view.height]).toEqual([600, 150, 600, 150]);
    const drawn = () => fakes.get(ground)?.images.length;
    expect(drawn()).toBe(1);
    resizeTo(200, 50);
    expect(ground.width).toBe(400);
    expect(drawn()).toBe(2);
    // On another screen.
    vi.stubGlobal('devicePixelRatio', 1);
    await draw(0);
    expect(ground.width).toBe(200);
    expect(drawn()).toBe(3);
  });

  it('says in words why there is no signal, and shows the map again after it (AC-RAD-002.5)', async () => {
    const { state, plant, ground, fakes, draw, message } = await open();
    resizeTo(300, 75);
    await draw();
    expect(message()).toBeUndefined();
    plant.finished = false;
    state.tick++;
    await draw();
    expect(message()).toBe('No signal: not enough fuel');
    const kinds = fakes.get(ground)?.order ?? [];
    expect(kinds.at(-1)).toBe('image');
    plant.finished = true;
    bringFlareForward(state, 0);
    state.tick++;
    await draw();
    expect(message()).toBe('No signal: flare');
    bringFlareForward(state, 0, 'great');
    state.tick++;
    await draw();
    expect(message()).toBe('No signal: great flare');
    state.flare = null;
    state.tick++;
    await draw();
    expect(message()).toBeUndefined();
    // The marks of its buildings.
    expect(kinds.at(-1)).toBe('rect');
  });

  it('lets go of its observer', async () => {
    const { fixture } = await open();
    fixture.destroy();
    expect(disconnected).toBe(1);
  });
});
