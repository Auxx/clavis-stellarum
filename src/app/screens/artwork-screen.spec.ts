import { TestBed } from '@angular/core/testing';
import type { FrameInput, Renderer } from '../render/renderer';
import { ArtworkScreen } from './artwork-screen';
import { RENDERER_FACTORY } from './mission-screen';

describe('ArtworkScreen (REQ-APP-009)', () => {
  let resizeTo: (width: number, height: number) => void;
  let frames: Map<number, FrameRequestCallback>;
  let rendered: FrameInput[];
  let renderers: number;

  beforeEach(() => {
    frames = new Map();
    rendered = [];
    renderers = 0;
    let lastHandle = 0;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: (entries: unknown[]) => void) {
          resizeTo = (width, height) => callback([{ contentRect: { width, height } }]);
        }
        observe = () => undefined;
        disconnect = () => undefined;
      },
    );
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.set(++lastHandle, callback);
      return lastHandle;
    });
    vi.stubGlobal('cancelAnimationFrame', (handle: number) => frames.delete(handle));
    vi.stubGlobal('devicePixelRatio', 2);
    const renderer: Renderer = {
      resize: () => undefined,
      render: (frame) => rendered.push({ ...frame }),
    };
    const create = () => {
      renderers++;
      return renderer;
    };
    TestBed.configureTestingModule({
      providers: [{ provide: RENDERER_FACTORY, useValue: create }],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  async function open(width: number, height: number) {
    const fixture = TestBed.createComponent(ArtworkScreen);
    await fixture.whenStable();
    resizeTo(width, height);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const button = (id: string) => {
      const found = root.querySelector<HTMLButtonElement>(`[data-testid="artwork-${id}"]`);
      if (!found) throw new Error(`no ${id}`);
      return found;
    };
    return { fixture, root, button };
  }

  function nextFrame(timeMs: number) {
    const due = [...frames.values()];
    frames.clear();
    due.forEach((callback) => callback(timeMs));
  }

  function last(): FrameInput {
    const frame = rendered.at(-1);
    if (!frame) throw new Error('nothing drawn');
    return frame;
  }

  it('opens with all of the grid in view on a wide screen (AC-APP-009.5)', async () => {
    await open(1280, 720);
    const { camera, state } = last();
    // The zoom is rounded for the ground's images, which takes less than the free tiles round the grid.
    expect((state.map.width - 1) * camera.zoom).toBeLessThan(1280);
    expect((state.map.height - 1) * camera.zoom).toBeLessThan(720);
  });

  it('opens at the top with the full width in view on an upright one (AC-APP-009.5)', async () => {
    await open(360, 640);
    const { camera, state } = last();
    expect(state.map.width * camera.zoom).toBeCloseTo(360, 0);
    expect(state.map.height * camera.zoom).toBeGreaterThan(640);
    expect(camera.centre.y * camera.zoom).toBeCloseTo(320, 0);
  });

  it('shows only the artwork, and never advances (AC-APP-009.4)', async () => {
    await open(1280, 720);
    for (const time of [0, 1000, 2000, 3000]) nextFrame(time);
    expect(rendered.length).toBeGreaterThan(4);
    expect(last()).toMatchObject({ artOnly: true, fogHidden: true, alpha: 0 });
    expect(last().state.tick).toBe(0);
    // Without it, plants and pumps stand still.
    expect(last().buildingMotion).toBeUndefined();
    // Every gun points the way that the units face.
    for (const { id } of last().state.buildings) expect(last().aim.angle(id, 0)).toBe(0);
  });

  it('moves the names with the view, and spreads them with the zoom (AC-APP-009.3)', async () => {
    const { root } = await open(360, 640);
    const names = root.querySelector<HTMLElement>('.names');
    expect([...root.querySelectorAll('span')].map((one) => one.textContent)).toEqual(
      expect.arrayContaining(['Rifle infantry', 'Slab', 'Slab, calm', 'Camp centre', 'Wreck']),
    );
    const before = names?.getAttribute('style');
    root
      .querySelector('canvas')
      ?.dispatchEvent(new WheelEvent('wheel', { deltaY: -300, clientX: 50, clientY: 50 }));
    nextFrame(0);
    nextFrame(20);
    expect(names?.style.getPropertyValue('--tile')).toBe(`${last().camera.zoom}px`);
    expect(names?.getAttribute('style')).not.toBe(before);
  });

  it('switches the ground, with a renderer that has not drawn the other one (AC-APP-009.6)', async () => {
    const { fixture, button } = await open(1280, 720);
    const ground = button('ground');
    const shown = () => {
      const { dark, jungle } = last().state.map;
      return [dark, jungle, ground.textContent.trim()];
    };
    const next = () => {
      ground.click();
      fixture.detectChanges();
    };
    expect(shown()).toEqual([false, false, 'Show moss']);
    next();
    expect(shown()).toEqual([true, false, 'Show jungle']);
    next();
    expect(shown()).toEqual([true, true, 'Show sand']);
    expect(renderers).toBe(3);
    next();
    expect(shown()).toEqual([false, false, 'Show moss']);
    // The first one still has the sand.
    expect(renderers).toBe(3);
  });

  it('goes back, and draws nothing after that (AC-APP-009.1)', async () => {
    const { fixture, button } = await open(1280, 720);
    let left = 0;
    fixture.componentInstance.left.subscribe(() => left++);
    button('back').click();
    expect(left).toBe(1);
    fixture.destroy();
    const drawn = rendered.length;
    nextFrame(50);
    expect(rendered).toHaveLength(drawn);
  });
});
