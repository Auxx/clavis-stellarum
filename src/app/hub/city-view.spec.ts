import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import english from '../../i18n/en/interface.json';
import { unmarkedIn, useMarkedTexts } from '../i18n/testing-marks';
import { buildingStatesOf, NO_BUILDINGS } from './city-buildings';
import { CITY_LAYERS } from './city-drawing';
import { CityView, cityRatio, MAX_LAYER_PIXELS } from './city-view';
import { recordingContext } from './testing/recording-context';

describe('CityView', () => {
  let frames: Map<number, FrameRequestCallback>;
  let nowMs: number;
  let resize: () => void;
  let intersect: (isIntersecting: boolean) => void;
  let ratio: EventTarget;
  let calm: EventTarget & { matches: boolean };
  let recordings: Map<string, ReturnType<typeof recordingContext>>;
  let loadFonts: () => void;

  beforeEach(() => {
    frames = new Map();
    nowMs = 1000;
    recordings = new Map();
    let next = 1;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.set(next, callback);
      return next++;
    });
    vi.stubGlobal('cancelAnimationFrame', (handle: number) => frames.delete(handle));
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe = () => undefined;
        disconnect = () => undefined;
      },
    );
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          intersect = (isIntersecting) => callback([{ isIntersecting }]);
        }
        observe = () => undefined;
        disconnect = () => undefined;
      },
    );
    calm = Object.assign(new EventTarget(), { matches: false });
    ratio = new EventTarget();
    vi.stubGlobal('matchMedia', (query: string) => (query.includes('motion') ? calm : ratio));
    vi.stubGlobal('devicePixelRatio', 1);
    const fonts = new Promise<void>((resolve) => (loadFonts = resolve));
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { load: () => fonts },
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      const id = this.dataset['layer'] ?? '';
      const recording = recordings.get(id) ?? recordingContext();
      recordings.set(id, recording);
      return recording.context as never;
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, 'fonts');
  });

  async function open(width = 1600, height = 900) {
    const fixture = TestBed.createComponent(CityView);
    fixture.componentRef.setInput('debt', 411_440);
    fixture.componentRef.setInput('buildings', NO_BUILDINGS);
    const host = fixture.nativeElement as HTMLElement;
    const setSize = (w: number, h: number) => {
      Object.defineProperty(host, 'clientWidth', { configurable: true, value: w });
      Object.defineProperty(host, 'clientHeight', { configurable: true, value: h });
      resize();
    };
    await fixture.whenStable();
    setSize(width, height);
    loadFonts();
    await new Promise((resolve) => setTimeout(resolve));
    const canvas = (id: string) => {
      const found = host.querySelector<HTMLCanvasElement>(`canvas[data-layer="${id}"]`);
      if (!found) throw new Error(`no layer ${id}`);
      return found;
    };
    return { fixture, host, setSize, canvas };
  }

  const settle = () => new Promise((resolve) => setTimeout(resolve, 200));

  /** Runs one frame, and returns the layers that were drawn in it. */
  function frame(afterMs = 50): string[] {
    nowMs += afterMs;
    for (const { steps } of recordings.values()) steps.length = 0;
    const waiting = [...frames.values()];
    frames.clear();
    for (const callback of waiting) callback(nowMs);
    return [...recordings].filter(([, { steps }]) => steps.length > 0).map(([id]) => id);
  }
  /** Without the smoke, which only a damaged city has. */
  const needed = CITY_LAYERS.filter((layer) => layer.isNeeded?.(NO_BUILDINGS) !== false);
  const moving = needed.filter(({ moves }) => moves).map(({ id }) => id);

  it('draws only what moves in a frame', async () => {
    await open();
    expect([...recordings.keys()]).toEqual(needed.map(({ id }) => id));
    expect(frame()).toEqual(moving);
    expect(frame()).toEqual(moving);
  });

  it('draws at most about 30 times a second', async () => {
    await open();
    frame();
    expect(frame(8)).toEqual([]);
    expect(frame(8)).toEqual([]);
    expect(frame(16)).toEqual(moving);
  });

  it('stands still for who asks for less motion, also when that changes (AC-HUB-001.7)', async () => {
    calm.matches = true;
    await open();
    // The picture is there, but no frame is asked for.
    expect(recordings.get('back')?.steps.length).toBeGreaterThan(0);
    expect(recordings.get('tram')?.steps.length).toBeGreaterThan(0);
    expect(frames.size).toBe(0);
    calm.matches = false;
    calm.dispatchEvent(new Event('change'));
    expect(frame()).toEqual(moving);
    calm.matches = true;
    calm.dispatchEvent(new Event('change'));
    expect(frames.size).toBe(0);
  });

  it('stands still while it is not on the screen, and goes on where it was', async () => {
    await open();
    frame();
    frame();
    intersect(false);
    expect(frames.size).toBe(0);
    const tram = () => JSON.stringify(recordings.get('tram')?.steps);
    const before = tram();
    intersect(true);
    // A minute later. The first frame back shows the same moment.
    frame(60_000);
    expect(tram()).toBe(before);
  });

  it('stops when it is taken away, and frees the memory of its layers', async () => {
    const { fixture, canvas } = await open();
    const back = canvas('back');
    expect(back.width).toBe(1600);
    fixture.destroy();
    expect(frames.size).toBe(0);
    expect(back.width).toBe(0);
  });

  it('shows a new debt on the board (AC-HUB-001.2)', async () => {
    const { fixture } = await open();
    fixture.componentRef.setInput('debt', 413_925);
    await fixture.whenStable();
    expect(recordings.get('square')?.texts().slice(-30)).toContain('413,925');
  });

  it('draws what stands still once for a new building, and not in each frame (AC-HUB-007.2)', async () => {
    const { fixture } = await open();
    const set = async (...states: Parameters<typeof buildingStatesOf>) => {
      for (const { steps } of recordings.values()) steps.length = 0;
      fixture.componentRef.setInput('buildings', buildingStatesOf(...states));
      await fixture.whenStable();
    };
    const drawn = (id: string) => recordings.get(id)?.steps.length ?? 0;
    const boards = () =>
      recordings
        .get('square')
        ?.texts()
        .filter((text) => text === '7741').length;

    await set([], 'clinic');
    expect(boards()).toBe(1);
    expect(drawn('back')).toBeGreaterThan(0);
    expect(recordings.get('square')?.texts()).not.toContain('CLINIC');
    expect(frame()).toEqual(moving);
    // The same again, as after a conversation, which changes the campaign but no building.
    await set([], 'clinic');
    expect([drawn('back'), drawn('square')]).toEqual([0, 0]);
    await set(['clinic'], null);
    expect(boards()).toBe(1);
    expect(recordings.get('square')?.texts()).toContain('CLINIC');
    expect(frame()).toEqual(moving);
  });

  it('has smoke only while a building is damaged (AC-HUB-012.4)', async () => {
    const { fixture, canvas } = await open();
    const show = async (damaged: readonly 'market'[]) => {
      fixture.componentRef.setInput('buildings', buildingStatesOf(['market'], null, { damaged }));
      await fixture.whenStable();
    };
    expect(canvas('smoke-market').width).toBe(0);
    await show(['market']);
    expect(canvas('smoke-market').width).toBeGreaterThan(0);
    expect(canvas('smoke-clinic').width).toBe(0);
    expect(frame()).toEqual([...moving, 'smoke-market']);
    await show([]);
    expect(canvas('smoke-market').width).toBe(0);
    expect(frame()).toEqual(moving);
  });

  it('draws its texts anew when the language changes (AC-APP-007.1)', async () => {
    const transloco = TestBed.inject(TranslocoService);
    transloco.setAvailableLangs(['en', 'pl']);
    transloco.setTranslation(
      { ...english, city: { ...english.city, owed: 'Dług', stores: 'MAGAZYN' } },
      'pl',
    );
    const { fixture, host } = await open();
    const texts = () => recordings.get('square')?.texts() ?? [];
    expect(texts()).toContain('STORES');
    recordings.get('square')?.steps.splice(0);
    transloco.setActiveLang('pl');
    await fixture.whenStable();
    expect(texts()).toContain('MAGAZYN');
    expect(texts()).toContain('Dług');
    expect(texts()).not.toContain('STORES');
    expect(host.getAttribute('aria-label')).toContain('Dispatch');
  });

  it('is described with the text of the language (AC-APP-007.1)', async () => {
    useMarkedTexts();
    const { host } = await open();
    expect(unmarkedIn(host, new Set())).toEqual([]);
  });

  it('waits for the font of its signs', async () => {
    const fixture = TestBed.createComponent(CityView);
    fixture.componentRef.setInput('debt', 1);
    fixture.componentRef.setInput('buildings', NO_BUILDINGS);
    await fixture.whenStable();
    expect(recordings.size).toBe(0);
  });

  it('is drawn anew for a new size, sharp at that size', async () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const { setSize, canvas } = await open(1000, 600);
    expect([canvas('back').width, canvas('back').height]).toEqual([2000, 1200]);
    setSize(1100, 650);
    setSize(1200, 700);
    // Stretched until the size has settled, and then drawn once.
    expect(canvas('back').width).toBe(2000);
    await settle();
    expect([canvas('back').width, canvas('back').height]).toEqual([2400, 1400]);
  });

  it('is drawn anew, sharp, on a screen with more pixels, also when nothing moves', async () => {
    calm.matches = true;
    const { canvas } = await open(1000, 600);
    expect(canvas('back').width).toBe(1000);
    vi.stubGlobal('devicePixelRatio', 2);
    ratio.dispatchEvent(new Event('change'));
    await settle();
    expect(canvas('back').width).toBe(2000);
  });

  it('is drawn once when the browser gives all its layers back', async () => {
    calm.matches = true;
    const { host } = await open();
    const boards = () =>
      recordings
        .get('square')
        ?.texts()
        .filter((text) => text === '7741').length;
    const before = boards() ?? 0;
    for (const canvas of host.querySelectorAll('canvas')) {
      canvas.dispatchEvent(new Event('contextrestored'));
    }
    await settle();
    expect(boards()).toBe(before + 1);
  });

  it('moves what is in front by half as much again as it is scrolled', async () => {
    const { fixture, host } = await open();
    fixture.componentRef.setInput('hiddenLeft', 300);
    fixture.componentRef.setInput('hiddenRight', 100);
    await fixture.whenStable();
    const slid = (side: string) =>
      (host.querySelector(`svg.${side}`) as SVGElement).style.getPropertyValue('translate');
    expect([slid('left'), slid('right')]).toEqual(['-150px', '50px']);
  });

  it('is described for who can not see it', async () => {
    const { host } = await open();
    expect(host.getAttribute('role')).toBe('img');
    expect(host.getAttribute('aria-label')).toContain('Dispatch');
  });
});

describe('cityRatio', () => {
  it('uses every pixel of a screen, up to those of a 4K one', () => {
    expect(cityRatio(1920, 1080, 1)).toBe(1);
    expect(cityRatio(2560, 1440, 1.5)).toBe(1.5);
    // A phone held upright, whose view is much wider than its screen.
    const ratio = cityRatio(1505, 915, 3.1);
    expect(ratio).toBeGreaterThan(2.4);
    expect(1505 * ratio * 915 * ratio).toBeCloseTo(MAX_LAYER_PIXELS, 0);
  });
});
