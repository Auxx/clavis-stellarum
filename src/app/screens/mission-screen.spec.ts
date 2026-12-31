import { signal, type WritableSignal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import english from '../../i18n/en/interface.json';
import { placeBuilding } from '../../game/buildings/building';
import { secondsToTicks } from '../../game/clock';
import { orderUnload } from '../../game/economy/harvesting';
import { RUN_ON_THE_BANK } from '../../game/scenarios/run-on-the-bank';
import { ARRIVAL_FEE } from '../../game/scenarios/arrival-fee';
import { COLLATERAL, COLLATERAL_HARDER } from '../../game/scenarios/collateral';
import { FIRST_INSTALMENT } from '../../game/scenarios/first-instalment';
import { GOALS } from '../../game/scenarios/goals';
import type { Scenario } from '../../game/scenarios/scenario';
import { RADAR } from '../../game/scenarios/radar';
import { STRESS } from '../../game/scenarios/stress';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { FACTIONS } from '../../game/faction';
import { SHIELDS } from '../../game/scenarios/shields';
import { UNIT_GALLERY } from '../../game/scenarios/unit-gallery';
import story from '../../i18n/en/story.json';
import { SCRIPTS } from '../../game/story/script';
import { UNIT_TYPES, VALUES } from '../../game/values';
import { createUnit, startTravel } from '../../game/units/unit';
import { changeSides } from '../../game/vision';
import { TOUCH_DEVICE } from '../hud/action-bar';
import type { Command } from '../../game/commands';
import { startingRanges } from '../../game/combat/weapons';
import { DEBUG_MODE } from '../hud/debug-overlay';
import { DEBUG_SPEEDS, DebugSettings, type DebugSpeed } from '../hud/debug-settings';
import { FrameLoop } from '../render/frame-loop';
import type { FrameInput, Renderer } from '../render/renderer';
import { Notifications } from '../hud/notifications';
import { isHeardButton } from '../sound/button-sounds';
import type { SoundName } from '../sound/sound-list';
import { type PlayOptions, Sounds } from '../sound/sounds';
import { Minimap } from '../minimap/minimap';
import { Resolution } from '../settings/resolution';
import {
  LEAST_FRAME_MS,
  LESS_MOTION,
  MINIMAP_IN_CORNER,
  MissionScreen,
  RENDERER_FACTORY,
} from './mission-screen';
import { PRESS_DELAY_MS } from './result-screen';

describe('MissionScreen', () => {
  let resizeTo: (width: number, height: number) => void;
  let observing: boolean;
  /** Waiting callbacks by handle. Angular may ask for frames of its own. */
  let frames: Map<number, FrameRequestCallback>;
  let lastHandle: number;
  let rendered: FrameInput[];
  let sizes: number[][];
  let lessMotion: boolean;
  /** Whether the screen is one that has the minimap in a corner, as a desktop's is. */
  let desktop: WritableSignal<boolean>;
  /** Tells the screen that the list of goals has another height. */
  let resizeGoals: () => void;
  /** Tells the screen that what is free between the bar and the bottom has another height. */
  let resizeRightSide: () => void;
  /** What the screen is given to play. */
  let scenario: Scenario;

  beforeEach(() => {
    scenario = TEST_MISSION;
    frames = new Map();
    lastHandle = 0;
    rendered = [];
    sizes = [];
    lessMotion = false;
    desktop = signal(false);
    observing = false;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly callback: (entries: unknown[]) => void) {}
        observe(element: Element) {
          // The minimap has one of its own, and jsdom has no canvas that it could draw on.
          if (element.localName === 'app-minimap') return;
          observing = true;
          const { callback } = this;
          if (element.localName === 'canvas') {
            resizeTo = (width, height) => callback([{ contentRect: { width, height } }]);
          }
          if (element.localName === 'app-goal-list') {
            resizeGoals = () => callback([{ target: element }]);
          }
          if (element.classList.contains('right-side')) {
            resizeRightSide = () => callback([{ target: element, contentRect: {} }]);
          }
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
      providers: [
        { provide: RENDERER_FACTORY, useValue: () => renderer },
        { provide: TOUCH_DEVICE, useValue: true },
        { provide: LESS_MOTION, useValue: () => lessMotion },
        { provide: LEAST_FRAME_MS, useValue: 0 },
        { provide: MINIMAP_IN_CORNER, useFactory: () => desktop },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /**
   * Opens the screen with the goal closed, so that the mission runs. A test of the goal
   * itself asks to leave it open.
   */
  async function open({ goalOpen = false } = {}) {
    const fixture = TestBed.createComponent(MissionScreen);
    fixture.componentRef.setInput('scenario', scenario);
    fixture.componentRef.setInput('balance', VALUES.statements.openingBalance);
    await fixture.whenStable();
    fixture.detectChanges();
    if (!goalOpen) {
      const start = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '[data-testid="goal-start"]',
      );
      start?.click();
      fixture.detectChanges();
    }
    return fixture;
  }

  /** Changes to a language that exists only here, with the given texts and otherwise English. */
  function changeLanguage(texts: Partial<Record<keyof typeof english, object>>) {
    const transloco = TestBed.inject(TranslocoService);
    transloco.setAvailableLangs(['en', 'pl']);
    transloco.setTranslation({ ...english, ...texts }, 'pl');
    transloco.setActiveLang('pl');
  }

  function nextFrame(timeMs: number) {
    const due = [...frames.values()];
    frames.clear();
    due.forEach((callback) => callback(timeMs));
  }

  const lastCamera = () => rendered.at(-1)?.camera;

  /** As the browser sends it: from what has the focus, on its way up to the window. */
  function pressEscape(fixture: ComponentFixture<MissionScreen>, init: KeyboardEventInit = {}) {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    );
    fixture.detectChanges();
  }

  it("starts centred on blue's start (AC-MAP-002.4)", async () => {
    await open();
    resizeTo(400, 800);
    // `B` is at tile (8, 32).
    expect(lastCamera()).toMatchObject({ centre: { x: 8.5, y: 32.5 }, zoom: 40 });
  });

  it("starts as near blue's start as the map's edge allows (AC-MAP-002.4)", async () => {
    await open();
    resizeTo(1200, 720);
    // Half of the 1200 pixels, at 44 to a tile, from the left edge of the map.
    expect(lastCamera()).toMatchObject({ centre: { x: 600 / 44, y: 32.5 }, zoom: 44 });
  });

  it('knows what the bar, the actions and a notch cover (AC-STO-003.8)', async () => {
    const fixture = await open();
    const host = fixture.nativeElement as HTMLElement;
    const place = (selector: string, sizes: Record<string, number>) => {
      const element = host.querySelector(selector);
      if (!element) throw new Error(`no ${selector}`);
      for (const [name, value] of Object.entries(sizes)) {
        Object.defineProperty(element, name, { value, configurable: true });
      }
    };
    place('.right-side', { offsetTop: 44, offsetHeight: 596, offsetLeft: 20 });
    resizeTo(400, 800);
    expect(lastCamera()?.viewport).toEqual({
      width: 400,
      height: 800,
      top: 44,
      bottom: 160,
      sides: 20,
      hidden: 0,
    });
    // On a phone held upright, the rows of goals push down what is under the bar.
    place('app-goal-list', { offsetHeight: 96 });
    place('.right-side', { offsetTop: 140, offsetHeight: 500, offsetLeft: 20 });
    resizeGoals();
    const layer = host.querySelector<HTMLElement>('.interface-layer');
    expect(layer?.style.getPropertyValue('--goals-height')).toBe('96px');
    expect(lastCamera()?.viewport).toMatchObject({
      width: 400,
      height: 800,
      top: 140,
      bottom: 160,
    });
  });

  describe('the goals (REQ-STO-003)', () => {
    async function openGoals(played = GOALS) {
      scenario = played;
      const fixture = await open();
      resizeTo(400, 800);
      const state = rendered.at(-1)?.state;
      if (!state) throw new Error('no state');
      const root = fixture.nativeElement as HTMLElement;
      let time = 0;
      const wait = (ms: number) => {
        for (let left = ms; left > 0; left -= 100) nextFrame((time += Math.min(100, left)));
        fixture.detectChanges();
      };
      nextFrame(0);
      wait(300);
      const goals = () =>
        [...root.querySelectorAll('[data-testid="goal"]')].map((row) =>
          row.textContent.replace(/\s+/g, ' ').trim(),
        );
      const press = (testId: string) => {
        root.querySelector<HTMLElement>(`[data-testid="${testId}"]`)?.click();
        fixture.detectChanges();
      };
      const finishFirst = () => {
        Object.assign(state.units[0] ?? {}, state.story?.goals[0]?.place);
        wait(400);
      };
      return { root, state, wait, goals, press, finishFirst };
    }

    it('takes the words of a story mission from its dialogue (AC-STO-003.1)', async () => {
      const { goals } = await openGoals(ARRIVAL_FEE);
      expect(goals()).toEqual(['Reach the survey beacon']);
    });

    it('keeps a goal that is done for about 4 seconds of play (AC-STO-003.4)', async () => {
      const { goals, wait, press, finishFirst } = await openGoals();
      expect(goals()).toEqual(['Take a squad to the mark']);
      finishFirst();
      expect(goals()).toEqual(['Done: Take a squad to the mark', expect.stringMatching(/0:0\d$/)]);
      press('pause-toggle');
      wait(10_000);
      expect(goals()).toHaveLength(2);
      press('pause-toggle');
      wait(4000);
      expect(goals()).toEqual([expect.stringMatching(/^Wait for the signal 0:0\d$/)]);
    });

    it('lists those that have gone too in the dialog of a paused game (AC-STO-003.5)', async () => {
      const { root, wait, press, finishFirst } = await openGoals();
      finishFirst();
      wait(4000);
      press('pause-toggle');
      expect(root.querySelectorAll('app-pause-menu li')).toHaveLength(2);
    });

    it('takes the camera to the place of the goal that is chosen (AC-STO-003.3)', async () => {
      const { state, wait, press } = await openGoals();
      const goal = state.story?.goals[0];
      if (!goal) throw new Error('no goal');
      press('goal');
      wait(10);
      expect(lastCamera()?.centre.y).toBeCloseTo(goal.place?.y ?? NaN);
    });

    it('pulses in real time, also while paused, but not when the device asks for less motion', async () => {
      const { wait, press } = await openGoals();
      const pulse = () => rendered.at(-1)?.goalPulse;
      press('pause-toggle');
      wait(100);
      const before = pulse() ?? NaN;
      wait(200);
      expect(pulse()).toBeCloseTo((before + 200 / 1800) % 1);
      lessMotion = true;
      wait(10);
      expect(pulse()).toBeUndefined();
    });
  });

  it('tells the renderer when the device asks for less motion (AC-APP-005.12)', async () => {
    await open();
    resizeTo(400, 800);
    nextFrame(0);
    expect(rendered.at(-1)?.lessMotion).toBe(false);
    lessMotion = true;
    nextFrame(10);
    expect(rendered.at(-1)?.lessMotion).toBe(true);
  });

  describe('the minimap (REQ-RAD-003)', () => {
    async function openRadar(options: { goalOpen?: boolean } = {}) {
      scenario = options.goalOpen ? { ...RADAR, goal: 'practiceBattle' } : RADAR;
      const fixture = await open(options);
      resizeTo(400, 800);
      const root = fixture.nativeElement as HTMLElement;
      const state = rendered.at(-1)?.state;
      if (!state) throw new Error('no state');
      let time = 0;
      nextFrame(time);
      const wait = (ms = 300) => {
        for (let left = ms; left > 0; left -= 100) nextFrame((time += Math.min(100, left)));
        fixture.detectChanges();
      };
      const press = (testId: string) => {
        root.querySelector<HTMLElement>(`[data-testid="${testId}"]`)?.click();
        fixture.detectChanges();
      };
      const pressM = () => {
        const init = { key: 'm', code: 'KeyM', bubbles: true };
        (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', init));
        fixture.detectChanges();
      };
      const minimap = () => root.querySelector<HTMLElement>('app-minimap');
      const button = () =>
        root.querySelector('[data-testid="action-map"]')?.textContent.trim() ?? null;
      const radar = state.buildings.find(({ type }) => type === 'radar');
      if (!radar) throw new Error('no radar');
      /** Gives the only radar back, or takes it away. */
      const setRadar = (there: boolean) => {
        if (there) state.buildings.push(radar);
        else state.buildings.splice(state.buildings.indexOf(radar), 1);
        wait();
      };
      /** A click on a building of blue's, or on a unit. */
      const select = (type: string) => {
        const isBlues = (one: { type: string; faction: string }) =>
          one.type === type && one.faction === 'blue';
        const unit = state.units.find(isBlues);
        const building = unit ? { x: unit.x - 1, y: unit.y - 1 } : state.buildings.find(isBlues);
        const camera = lastCamera();
        const canvas = root.querySelector('canvas');
        if (!building || !camera || !canvas) throw new Error('nothing to click');
        const { centre, zoom, viewport } = camera;
        canvas.setPointerCapture = () => undefined;
        for (const kind of ['pointerdown', 'pointerup']) {
          canvas.dispatchEvent(
            new PointerEvent(kind, {
              pointerId: 1,
              pointerType: 'mouse',
              button: 0,
              clientX: (building.x + 1 - centre.x) * zoom + viewport.width / 2,
              clientY: (building.y + 1 - centre.y) * zoom + viewport.height / 2,
            }),
          );
        }
        wait();
      };
      return { fixture, root, state, wait, press, pressM, minimap, button, setRadar, select };
    }

    it('is closed on a phone until "Map" opens it (AC-RAD-003.1, 003.2)', async () => {
      const { root, press, minimap, button, wait } = await openRadar();
      wait();
      expect(button()).toBe('Map');
      expect(minimap()).toBeNull();
      press('action-map');
      expect(button()).toBe('Close map');
      expect(minimap()).not.toBeNull();
      expect(root.querySelector('.interface-layer.with-minimap')).not.toBeNull();
      press('action-map');
      expect(button()).toBe('Map');
      expect(minimap()).toBeNull();
    });

    it('goes with the last radar, and is closed on a phone when one comes back (AC-RAD-003.1)', async () => {
      const { press, minimap, button, setRadar } = await openRadar();
      press('action-map');
      setRadar(false);
      expect(button()).toBeNull();
      expect(minimap()).toBeNull();
      setRadar(true);
      expect(button()).toBe('Map');
      expect(minimap()).toBeNull();
    });

    it("comes with an opponent's radar that is hijacked, for a player without one (AC-RAD-005.5)", async () => {
      desktop.set(true);
      const { state, wait, minimap, button } = await openRadar();
      const radar = state.buildings.find(({ type }) => type === 'radar');
      if (!radar) throw new Error('no radar');
      changeSides(state, radar, 'green');
      wait();
      expect(button()).toBeNull();
      expect(minimap()).toBeNull();
      changeSides(state, radar, 'blue');
      wait();
      expect(minimap()).not.toBeNull();
    });

    it('opens by itself on a desktop, and stays closed once closed (AC-RAD-003.3)', async () => {
      desktop.set(true);
      const { press, minimap, button, setRadar } = await openRadar();
      expect(minimap()).not.toBeNull();
      setRadar(false);
      expect(minimap()).toBeNull();
      setRadar(true);
      expect(minimap()).not.toBeNull();
      press('action-map');
      expect(minimap()).toBeNull();
      setRadar(false);
      setRadar(true);
      expect(button()).toBe('Map');
      expect(minimap()).toBeNull();
      press('action-map');
      expect(minimap()).not.toBeNull();
    });

    it('is drawn in every frame, with the alerts from before it opened (AC-RAD-002.4)', async () => {
      const drawn = vi.spyOn(Minimap.prototype, 'draw');
      const { state, press, wait } = await openRadar();
      const camp = state.units.find(({ type }) => type === 'mobileCamp');
      if (!camp) throw new Error('no camp');
      createUnit(state, 'mainTank', 'red', camp.x - 2, camp.y);
      for (let i = 0; i < 40; i++) wait(100);
      expect(drawn).not.toHaveBeenCalled();
      press('action-map');
      wait(300);
      expect(drawn).toHaveBeenCalledTimes(3);
      const [frame, rings, elapsedMs] = drawn.mock.lastCall ?? [];
      expect(frame?.state).toBe(state);
      expect(rings?.current.length).toBeGreaterThan(0);
      expect(elapsedMs).toBe(100);
    });

    /** Presses a place on the minimap, given as a share of its size. */
    function pressMinimap(minimap: HTMLElement | null, x: number, y: number) {
      if (!minimap) throw new Error('no minimap');
      minimap.setPointerCapture = () => undefined;
      minimap.getBoundingClientRect = () => new DOMRect(0, 0, 208, 112);
      const init = { pointerId: 9, pointerType: 'touch', clientX: 208 * x, clientY: 112 * y };
      minimap.dispatchEvent(new PointerEvent('pointerdown', init));
      return (toX: number, toY: number) =>
        minimap.dispatchEvent(
          new PointerEvent('pointermove', { ...init, clientX: 208 * toX, clientY: 112 * toY }),
        );
    }

    it.each([false, true])(
      'moves the view to the place that is pressed, and along (AC-RAD-003.4, 003.6), paused: %s',
      async (paused) => {
        desktop.set(true);
        const { root, press, minimap, wait } = await openRadar();
        if (paused) press('pause-toggle');
        const drag = pressMinimap(minimap(), 0.5, 0.5);
        wait(100);
        expect(lastCamera()?.centre).toEqual({ x: 52, y: 28 });
        drag(0.25, 0.5);
        wait(100);
        expect(lastCamera()?.centre).toEqual({ x: 26, y: 28 });
        expect(root.querySelector('[data-testid="action-clear"]')).toBeNull();
        expect(rendered.at(-1)?.box).toBeUndefined();
      },
    );

    it('gives no order to what is selected (AC-RAD-003.4)', async () => {
      const send = vi.spyOn(FrameLoop.prototype, 'send');
      desktop.set(true);
      const { minimap, select, wait, root } = await openRadar();
      select('mainTank');
      send.mockClear();
      pressMinimap(minimap(), 0.5, 0.5);
      wait();
      expect(send).not.toHaveBeenCalled();
      expect(root.querySelector('[data-testid="action-stop"]')).not.toBeNull();
    });

    it('tells the marks at the edge of the map what is left free (REQ-STO-003)', async () => {
      const { root, press } = await openRadar();
      const place = (sizes: Record<string, number>) => {
        for (const [name, value] of Object.entries(sizes)) {
          const free = root.querySelector('.right-side');
          if (free) Object.defineProperty(free, name, { value, configurable: true });
        }
      };
      press('action-map');
      place({ offsetTop: 44, offsetHeight: 356, offsetLeft: 0 });
      resizeRightSide();
      expect(lastCamera()?.viewport).toMatchObject({ width: 400, height: 800, bottom: 400 });
    });

    it('shows the place above it on a phone, where it would be behind it (D-50.12)', async () => {
      const { root, press, minimap, wait } = await openRadar();
      press('action-map');
      const box = root.querySelector('.minimap');
      if (!box) throw new Error('no box');
      Object.defineProperty(box, 'offsetHeight', { value: 300 });
      const free = root.querySelector('.right-side');
      if (free) Object.defineProperty(free, 'offsetTop', { value: 44 });
      resizeRightSide();
      const drag = pressMinimap(minimap(), 0.5, 0.5);
      wait(100);
      // The middle between the bar and the minimap is 128 pixels higher, at 40 to a tile.
      expect(lastCamera()?.centre).toEqual({ x: 52, y: 28 + 128 / 40 });
      // The lower edge of the map comes clear of it, 100 pixels below the middle of the screen, and
      // goes back once it has closed.
      drag(0.5, 1);
      wait(100);
      expect(lastCamera()?.centre.y).toBeCloseTo(56 - 100 / 40);
      press('action-map');
      resizeRightSide();
      expect(lastCamera()?.centre.y).toBeCloseTo(56 - 400 / 40);
    });

    it('opens and closes with M, but not while a dialog covers the mission (AC-RAD-003.5)', async () => {
      const { fixture, press, pressM, minimap, setRadar } = await openRadar({ goalOpen: true });
      pressM();
      expect(minimap()).toBeNull();
      press('goal-start');
      fixture.componentRef.setInput('covered', true);
      fixture.detectChanges();
      pressM();
      expect(minimap()).toBeNull();
      fixture.componentRef.setInput('covered', false);
      fixture.detectChanges();
      pressM();
      expect(minimap()).not.toBeNull();
      pressM();
      expect(minimap()).toBeNull();
      // Nothing to open without a radar, also later.
      setRadar(false);
      pressM();
      setRadar(true);
      expect(minimap()).toBeNull();
    });

    it('moves the view with the arrow keys while it has the focus, and M gives that to "Map" (AC-RAD-003.5)', async () => {
      desktop.set(true);
      const { fixture, root, pressM, minimap, wait } = await openRadar();
      document.body.append(fixture.nativeElement as HTMLElement);
      minimap()?.focus();
      const before = lastCamera()?.centre.x ?? NaN;
      const init = { code: 'ArrowRight', bubbles: true };
      minimap()?.dispatchEvent(new KeyboardEvent('keydown', init));
      wait(100);
      expect(lastCamera()?.centre.x).toBeGreaterThan(before);
      pressM();
      expect(document.activeElement).toBe(root.querySelector('[data-testid="action-map"]'));
    });

    it('makes way for a menu on a phone, and the menu for it (D-50.11)', async () => {
      const { root, press, minimap, select, wait } = await openRadar();
      const menu = () => root.querySelector('app-construction-menu section');
      press('action-map');
      select('campCentre');
      expect(menu()).not.toBeNull();
      expect(minimap()).toBeNull();
      press('action-map');
      wait();
      expect(minimap()).not.toBeNull();
      expect(menu()).toBeNull();
    });

    it('follows a window that changes between the sizes of a desktop and a phone (D-50.13)', async () => {
      desktop.set(true);
      const { fixture, minimap } = await openRadar();
      expect(minimap()).not.toBeNull();
      desktop.set(false);
      fixture.detectChanges();
      expect(minimap()).toBeNull();
      desktop.set(true);
      fixture.detectChanges();
      expect(minimap()).not.toBeNull();
    });

    it('stays beside a menu on a desktop', async () => {
      desktop.set(true);
      const { root, minimap, select } = await openRadar();
      select('campCentre');
      expect(root.querySelector('app-construction-menu section')).not.toBeNull();
      expect(minimap()).not.toBeNull();
    });
  });

  describe('the camp button (AC-MAP-002.5)', () => {
    async function openMission(played: Scenario) {
      scenario = played;
      const fixture = await open();
      const shown = () =>
        !!(fixture.nativeElement as HTMLElement).querySelector('[data-testid="action-home"]');
      const beforeFirstFrame = shown();
      resizeTo(400, 800);
      const state = rendered.at(-1)?.state;
      if (!state) throw new Error('no state');
      let time = 0;
      nextFrame(time);
      const wait = () => {
        for (let step = 0; step < 4; step++) nextFrame((time += 100));
        fixture.detectChanges();
      };
      return { state, shown, beforeFirstFrame, wait };
    }

    it('is there from the start with a mobile camp, so that it moves no other button', async () => {
      const { shown, beforeFirstFrame, wait } = await openMission(TEST_MISSION);
      expect(beforeFirstFrame).toBe(true);
      wait();
      expect(shown()).toBe(true);
    });

    it.each([true, false])('is there with only a camp centre (finished: %s)', async (finished) => {
      const { state, shown, wait } = await openMission(ARRIVAL_FEE);
      const { x, y } = state.map.blueStart;
      placeBuilding(state, 'campCentre', 'blue', x, y, { finished });
      wait();
      expect(shown()).toBe(true);
    });

    it.each([
      ['Arrival fee', ARRIVAL_FEE],
      ['First instalment', FIRST_INSTALMENT],
    ])('is not there in "%s", where blue has no camp', async (_name, played) => {
      const { shown, beforeFirstFrame, wait } = await openMission(played);
      expect(beforeFirstFrame).toBe(false);
      wait();
      expect(shown()).toBe(false);
    });

    it('goes when the last camp is destroyed', async () => {
      const { state, shown, wait } = await openMission(TEST_MISSION);
      const camp = state.units.find(
        ({ type, faction }) => type === 'mobileCamp' && faction === 'blue',
      );
      if (!camp) throw new Error('no camp');
      const { x, y } = state.map.blueStart;
      const centre = placeBuilding(state, 'campCentre', 'blue', x + 4, y, { finished: true });
      camp.health = 0;
      wait();
      expect(state.units).not.toContain(camp);
      expect(shown()).toBe(true);
      centre.health = 0;
      wait();
      expect(state.buildings).not.toContain(centre);
      expect(shown()).toBe(false);
    });
  });

  it('has the hits that shields stop drawn for a moment (AC-UNT-017.8)', async () => {
    scenario = SHIELDS;
    await open();
    resizeTo(400, 800);
    let time = 0;
    const hits = () => rendered.at(-1)?.shieldHits?.size ?? 0;
    // Two gun turrets fire at once, and a little later their shots hit.
    for (let i = 0; i < 20 && hits() === 0; i++) nextFrame((time += 100));
    expect(hits()).toBeGreaterThan(0);
    const { state } = rendered.at(-1) ?? {};
    if (!state) throw new Error('no state');
    state.buildings = [];
    for (let i = 0; i < 5; i++) nextFrame((time += 100));
    expect(hits()).toBe(0);
  });

  it('plays the scenario it is given', async () => {
    scenario = UNIT_GALLERY;
    await open();
    resizeTo(400, 800);
    expect(rendered.at(-1)?.state.units).toHaveLength(FACTIONS.length * UNIT_TYPES.length);
  });

  it('shows the shots of every tick, also when a frame runs several', async () => {
    await open();
    resizeTo(400, 800);
    const state = rendered.at(-1)?.state;
    const tank = state?.units.find(({ type }) => type === 'mainTank');
    if (!state || !tank) throw new Error('no tank');
    createUnit(state, 'mobileCamp', 'red', tank.x + 3, tank.y);
    nextFrame(0);
    // The tank fires on the first tick of the three that are run now.
    nextFrame(160);
    expect(state.tick).toBe(3);
    expect(rendered.at(-1)?.shots.map(({ event }) => event.shooterId)).toContain(tank.id);
  });

  it('shows an explosion where a unit was destroyed (AC-UNT-006.1)', async () => {
    await open();
    resizeTo(400, 800);
    const state = rendered.at(-1)?.state;
    const tank = state?.units.find(({ type }) => type === 'mainTank');
    if (!state || !tank) throw new Error('no tank');
    tank.health = 0;
    nextFrame(0);
    // Removed on the first tick of the three that are run now.
    nextFrame(160);
    expect(state.units).not.toContain(tank);
    expect(rendered.at(-1)?.explosions).toMatchObject([{ event: { id: tank.id } }]);
    // And it is over soon after.
    for (let ms = 360; ms <= 960; ms += 200) nextFrame(ms);
    expect(rendered.at(-1)?.explosions).toEqual([]);
  });

  it('raises an alert that takes the camera to the attack, for a few seconds (AC-UNT-006.3)', async () => {
    const fixture = await open();
    resizeTo(400, 800);
    const state = rendered.at(-1)?.state;
    if (!state) throw new Error('no state');
    const camp = state.units.find(({ type }) => type === 'mobileCamp');
    if (!camp) throw new Error('no camp');
    camp.x = camp.hold.x = 14.5;
    createUnit(state, 'rifleInfantry', 'red', 17.5, camp.y);
    const alert = () =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '.interface-layer [data-testid="notice-alert"] button',
      );
    nextFrame(0);
    // The squad fires on the first tick of the three that are run now.
    nextFrame(160);
    fixture.detectChanges();
    expect(alert()?.textContent).toContain('Mobile camp under attack');
    alert()?.click();
    nextFrame(170);
    expect(lastCamera()?.centre).toEqual({ x: 14.5, y: camp.y });
    // In steps, as real frames come. Too long after for another alert of the same unit.
    for (let ms = 400; ms <= 6000; ms += 200) nextFrame(ms);
    fixture.detectChanges();
    expect(alert()).toBeNull();
  });

  it('waits for the canvas to have a size', async () => {
    await open();
    resizeTo(0, 0);
    expect(rendered).toEqual([]);
    resizeTo(1200, 720);
    expect(lastCamera()?.zoom).toBe(44);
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

  it('follows the setting for a lower resolution at once (AC-SET-005.2)', async () => {
    vi.stubGlobal('devicePixelRatio', 3);
    await open();
    resizeTo(400, 800);
    nextFrame(0);
    expect(sizes.at(-1)).toEqual([400, 800, 3]);
    const resolution = TestBed.inject(Resolution);
    resolution.setLow(true);
    nextFrame(16);
    expect(sizes.at(-1)).toEqual([400, 800, 2]);
    resolution.setLow(false);
    nextFrame(32);
    expect(sizes.at(-1)).toEqual([400, 800, 3]);
    localStorage.clear();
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

  describe('sounds (REQ-SND-001, 003)', () => {
    let played: { name: SoundName; options: PlayOptions | undefined }[];
    const names = () => played.map(({ name }) => name);

    async function openMission() {
      played = [];
      vi.spyOn(TestBed.inject(Sounds), 'play').mockImplementation(
        (name, options) => void played.push({ name, options }),
      );
      const fixture = await open();
      resizeTo(400, 800);
      nextFrame(0);
      const state = rendered.at(-1)?.state;
      const canvas = (fixture.nativeElement as HTMLElement).querySelector('canvas');
      if (!state || !canvas) throw new Error('no mission');
      canvas.setPointerCapture = () => undefined;
      const tap = (clientX: number, clientY: number) => {
        for (const type of ['pointerdown', 'pointerup']) {
          const init = { pointerId: 1, pointerType: 'touch', clientX, clientY };
          canvas.dispatchEvent(new PointerEvent(type, init));
        }
      };
      return { fixture, state, tap };
    }

    it('plays an order, also while paused (AC-SND-001.1, 003.5)', async () => {
      const { fixture, tap } = await openMission();
      // The tank is two tiles below the middle of the screen.
      tap(200, 480);
      tap(320, 600);
      expect(names()).toEqual(['selectedVehicle', 'move']);
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLElement>('[data-testid="pause-toggle"]')
        ?.click();
      tap(320, 560);
      expect(names()).toEqual(['selectedVehicle', 'move', 'move']);
    });

    it('plays "Stop" as an order, and not as a button too (AC-SND-001.4)', async () => {
      const { fixture, tap } = await openMission();
      tap(200, 480);
      nextFrame(300);
      fixture.detectChanges();
      const stop = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
        '[data-testid="action-stop"]',
      );
      stop?.click();
      expect(names()).toEqual(['selectedVehicle', 'move']);
      expect(isHeardButton(stop)).toBe(false);
    });

    it('plays the sound of what it is told (REQ-SND-002)', async () => {
      const { fixture } = await openMission();
      const notifications = fixture.debugElement.injector.get(Notifications);
      notifications.post({ urgency: 'alert', text: 'under attack' });
      expect(names()).toEqual(['alert']);
    });

    it('plays only refused for an order that the mission refuses (AC-SND-002.4)', async () => {
      const { fixture, state, tap } = await openMission();
      state.spared = ['barracks'];
      placeBuilding(state, 'barracks', 'red', 10, 32, { finished: true });
      nextFrame(100);
      tap(200, 480);
      tap(300, 420);
      nextFrame(200);
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Spare the barracks');
      expect(names()).toEqual(['selectedVehicle', 'refused']);
    });

    it('plays what happens on the screen in every tick, from its side', async () => {
      const { state } = await openMission();
      // The middle of the screen is (8.5, 32.5), and it shows 5 tiles to each side.
      const lost = createUnit(state, 'harvester', 'blue', 11, 28.5);
      createUnit(state, 'harvester', 'blue', 20, 32.5).health = 0;
      nextFrame(60);
      expect(names()).toEqual([]);
      lost.health = 0;
      nextFrame(260);
      expect(played).toEqual([
        { name: 'unitLost', options: { pan: expect.closeTo(0.3), volume: 1 } },
      ]);
    });

    it("plays an enemy's end in the fog only while the debug tools hide the fog", async () => {
      TestBed.overrideProvider(DEBUG_MODE, { useValue: true });
      const { state } = await openMission();
      // A mobile camp far away is left, so that the mission goes on.
      state.units = [];
      state.buildings = state.buildings.filter(({ faction }) => faction !== 'blue');
      createUnit(state, 'mobileCamp', 'blue', 40.5, 5.5);
      createUnit(state, 'harvester', 'red', 8.5, 30.5).health = 0;
      nextFrame(100);
      expect(names()).toEqual([]);
      TestBed.inject(DebugSettings).hideFog.set(true);
      createUnit(state, 'harvester', 'red', 8.5, 30.5).health = 0;
      nextFrame(200);
      expect(names()).toEqual(['unitLost']);
    });

    it('plays nothing but the selecting of units while paused (AC-SND-003.5)', async () => {
      const { fixture, state, tap } = await openMission();
      const pause = () =>
        (fixture.nativeElement as HTMLElement)
          .querySelector<HTMLElement>('[data-testid="pause-toggle"]')
          ?.click();
      pause();
      createUnit(state, 'harvester', 'blue', 11, 28.5).health = 0;
      nextFrame(100);
      nextFrame(300);
      // The tank is two tiles below the middle of the screen.
      tap(200, 480);
      expect(names()).toEqual(['selectedVehicle']);
      pause();
      nextFrame(400);
      nextFrame(500);
      expect(names()).toEqual(['selectedVehicle', 'unitLost']);
    });
  });

  describe('the action bar', () => {
    async function openMission() {
      const fixture = await open();
      resizeTo(400, 800);
      nextFrame(0);
      const root = fixture.nativeElement as HTMLElement;
      const canvas = root.querySelector('canvas');
      if (!canvas) throw new Error('no canvas');
      canvas.setPointerCapture = () => undefined;
      const send = (type: string, x: number, y: number) =>
        canvas.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 1,
            pointerType: 'touch',
            clientX: x,
            clientY: y,
            button: type === 'pointermove' ? -1 : 0,
          }),
        );
      const tap = (x: number, y: number) =>
        ['pointerdown', 'pointerup'].forEach((t) => send(t, x, y));
      const button = (name: string) =>
        root.querySelector<HTMLButtonElement>(`[data-testid="action-${name}"]`);
      /** Lets the interface follow the mission, which it does a few times a second. */
      const settle = (timeMs: number) => {
        nextFrame(timeMs);
        fixture.detectChanges();
      };
      // The middle of the screen is (8.5, 32.5), and the tank two tiles below it.
      const selectTank = () => {
        tap(200, 480);
        settle(300);
      };
      return { fixture, send, tap, button, settle, selectTank };
    }

    it('is in the interface layer', async () => {
      const { fixture } = await openMission();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector('.interface-layer app-action-bar'),
      ).not.toBeNull();
    });

    it('shows its selection buttons once something is selected, a few times a second', async () => {
      const { button, tap, settle, fixture } = await openMission();
      fixture.detectChanges();
      expect(button('stop')).toBeNull();
      tap(200, 480);
      // The mission knows, but the interface looks again only every quarter second.
      settle(100);
      expect(button('stop')).toBeNull();
      settle(300);
      expect(button('stop')).not.toBeNull();
      expect(button('clear')).not.toBeNull();
    });

    it('clears the selection with its button (AC-CTL-001.6)', async () => {
      const { button, selectTank, settle } = await openMission();
      selectTank();
      expect(rendered.at(-1)?.selected.size).toBe(1);
      button('clear')?.click();
      settle(310);
      expect(rendered.at(-1)?.selected.size).toBe(0);
      // At once, without waiting for the next look.
      expect(button('clear')).toBeNull();
    });

    it('stops the selected units with its button, and keeps them selected (AC-CTL-002.5)', async () => {
      const { button, tap, selectTank, settle } = await openMission();
      const tank = rendered.at(-1)?.state.units.find(({ type }) => type === 'mainTank');
      selectTank();
      tap(320, 600);
      settle(340);
      settle(420);
      expect(tank?.order).not.toBeNull();
      button('stop')?.click();
      settle(500);
      settle(580);
      expect(tank?.order).toBeNull();
      expect(rendered.at(-1)?.selected.size).toBe(1);
    });

    it('draws a box at once after the box button, and turns it off when the box is done (AC-CTL-001.3)', async () => {
      const { button, send, settle } = await openMission();
      expect(button('box')?.getAttribute('aria-pressed')).toBe('false');
      button('box')?.click();
      settle(310);
      expect(button('box')?.getAttribute('aria-pressed')).toBe('true');
      send('pointerdown', 100, 100);
      send('pointermove', 150, 160);
      settle(330);
      expect(rendered.at(-1)?.box).toEqual({ from: { x: 100, y: 100 }, to: { x: 150, y: 160 } });
      send('pointerup', 150, 160);
      // At once, without waiting for the next look.
      settle(340);
      expect(button('box')?.getAttribute('aria-pressed')).toBe('false');
    });

    it('turns box selection off when its button is pressed again', async () => {
      const { button, settle } = await openMission();
      button('box')?.click();
      button('box')?.click();
      settle(310);
      expect(button('box')?.getAttribute('aria-pressed')).toBe('false');
    });

    it('takes the camera home, to the mobile camp (AC-MAP-002.5)', async () => {
      const { button, settle } = await openMission();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
      settle(300);
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }));
      expect(lastCamera()?.centre.x).toBeGreaterThan(9);
      button('home')?.click();
      settle(310);
      expect(lastCamera()?.centre).toEqual({ x: 8.5, y: 32.5 });
    });

    it('takes the camera to the camp where it is now', async () => {
      const { button, settle } = await openMission();
      const camp = rendered.at(-1)?.state.units.find(({ type }) => type === 'mobileCamp');
      if (!camp) throw new Error('no camp');
      camp.x = 12.5;
      camp.y = 30.5;
      button('home')?.click();
      settle(310);
      expect(lastCamera()?.centre).toEqual({ x: 12.5, y: 30.5 });
    });

    it('leaves the camera alone when there is no camp (AC-MAP-002.5)', async () => {
      const { button, settle } = await openMission();
      const state = rendered.at(-1)?.state;
      if (!state) throw new Error('no state');
      state.units = state.units.filter(({ type }) => type !== 'mobileCamp');
      const before = lastCamera()?.centre;
      button('home')?.click();
      settle(310);
      expect(lastCamera()?.centre).toEqual(before);
    });

    it('does not go past the edge of the map', async () => {
      const { button, settle } = await openMission();
      const camp = rendered.at(-1)?.state.units.find(({ type }) => type === 'mobileCamp');
      if (!camp) throw new Error('no camp');
      camp.x = 0.5;
      button('home')?.click();
      settle(310);
      // 5 tiles from the left edge, at 40 pixels a tile on a screen 400 wide.
      expect(lastCamera()?.centre.x).toBe(5);
    });
  });

  describe('deploying the mobile camp (REQ-BLD-001)', () => {
    async function openMission() {
      const fixture = await open();
      resizeTo(400, 800);
      nextFrame(0);
      const root = fixture.nativeElement as HTMLElement;
      const canvas = root.querySelector('canvas');
      if (!canvas) throw new Error('no canvas');
      canvas.setPointerCapture = () => undefined;
      const tap = (x: number, y: number, pointerType = 'touch') =>
        ['pointerdown', 'pointerup'].forEach((type) =>
          canvas.dispatchEvent(
            new PointerEvent(type, { pointerId: 1, pointerType, clientX: x, clientY: y }),
          ),
        );
      const button = (name: string) =>
        root.querySelector<HTMLButtonElement>(`[data-testid="deploy-${name}"]`);
      let time = 0;
      /** Runs a frame and lets the interface follow the mission. */
      const settle = (elapsedMs = 300) => {
        nextFrame((time += elapsedMs));
        fixture.detectChanges();
      };
      // The mobile camp stands in the middle of the screen, on (8.5, 32.5).
      const selectCamp = () => {
        tap(200, 400);
        settle();
      };
      const state = rendered.at(-1)?.state;
      if (!state) throw new Error('no state');
      return { fixture, root, tap, button, settle, selectCamp, state };
    }

    it('has no deploy button until a mobile camp is selected (AC-BLD-001.1)', async () => {
      const { button, settle, tap } = await openMission();
      settle();
      expect(button('start')).toBeNull();
      // The tank.
      tap(200, 480);
      settle();
      expect(button('start')).toBeNull();
      tap(200, 400);
      settle();
      expect(button('start')).not.toBeNull();
    });

    it('shows the footprint and the area, and confirm and cancel buttons, when pressed (AC-BLD-001.1)', async () => {
      const { button, selectCamp, settle } = await openMission();
      selectCamp();
      expect(rendered.at(-1)?.footprint).toBeUndefined();
      button('start')?.click();
      settle();
      const footprint = rendered.at(-1)?.footprint;
      expect(footprint?.tiles).toHaveLength(9);
      expect(footprint?.tiles.every(({ allowed }) => allowed)).toBe(true);
      expect(footprint?.area).toEqual({ x: 0, y: 23, width: 18, height: 19 });
      expect(button('start')).toBeNull();
      expect(button('confirm')?.disabled).toBe(false);
      expect(button('cancel')).not.toBeNull();
    });

    it('ends when a click on an empty place clears the selection, at once (D-18, D-13.11)', async () => {
      const { button, selectCamp, settle, tap, fixture } = await openMission();
      selectCamp();
      button('start')?.click();
      settle();
      expect(rendered.at(-1)?.footprint).toBeDefined();
      tap(200, 150, 'mouse');
      fixture.detectChanges();
      expect(button('confirm')).toBeNull();
      expect(button('start')).toBeNull();
      settle();
      expect(rendered.at(-1)?.footprint).toBeUndefined();
    });

    it('goes back to the deploy button when cancelled, and draws nothing', async () => {
      const { button, selectCamp, settle } = await openMission();
      selectCamp();
      button('start')?.click();
      settle();
      button('cancel')?.click();
      settle();
      expect(rendered.at(-1)?.footprint).toBeUndefined();
      expect(button('start')).not.toBeNull();
      expect(button('confirm')).toBeNull();
    });

    it('turns the mobile camp into a camp centre when confirmed (AC-BLD-001.3)', async () => {
      const { button, selectCamp, settle, state } = await openMission();
      selectCamp();
      button('start')?.click();
      settle();
      button('confirm')?.click();
      settle(60);
      settle(60);
      expect(state.units.some(({ type }) => type === 'mobileCamp')).toBe(false);
      expect(state.buildings.filter(({ faction }) => faction === 'blue')).toMatchObject([
        { type: 'campCentre', faction: 'blue', finished: false },
      ]);
      // Nothing is left of the camp: not selected, not previewed, no button.
      expect(rendered.at(-1)?.selected.size).toBe(0);
      expect(rendered.at(-1)?.footprint).toBeUndefined();
      settle();
      expect(button('start')).toBeNull();
      expect(button('confirm')).toBeNull();
    });

    it('cannot be confirmed where the camp centre does not fit (AC-BLD-001.2)', async () => {
      const { button, selectCamp, settle, state } = await openMission();
      placeBuilding(state, 'gunTurret', 'red', 9, 32, { finished: true });
      selectCamp();
      button('start')?.click();
      settle();
      expect(button('confirm')?.disabled).toBe(true);
      expect(rendered.at(-1)?.footprint?.tiles.filter(({ allowed }) => !allowed)).toEqual([
        { x: 9, y: 32, allowed: false },
      ]);
    });

    it('keeps the camera button working after the camp has deployed (AC-MAP-002.5)', async () => {
      const { root, button, selectCamp, settle } = await openMission();
      selectCamp();
      button('start')?.click();
      settle();
      button('confirm')?.click();
      settle(60);
      settle(60);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
      settle(300);
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }));
      expect(lastCamera()?.centre.x).toBeGreaterThan(9);
      root.querySelector<HTMLButtonElement>('[data-testid="action-home"]')?.click();
      settle();
      expect(lastCamera()?.centre).toEqual({ x: 8.5, y: 32.5 });
    });
  });

  describe('constructing buildings (REQ-BLD-002)', () => {
    async function openMission() {
      const fixture = await open();
      resizeTo(400, 800);
      nextFrame(0);
      const root = fixture.nativeElement as HTMLElement;
      const canvas = root.querySelector('canvas');
      if (!canvas) throw new Error('no canvas');
      canvas.setPointerCapture = () => undefined;
      const send = (type: string, x: number, y: number, pointerType = 'touch') =>
        canvas.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 1,
            pointerType,
            clientX: x,
            clientY: y,
            button: type === 'pointermove' ? -1 : 0,
          }),
        );
      const tap = (x: number, y: number, pointerType = 'touch') =>
        ['pointerdown', 'pointerup'].forEach((type) => send(type, x, y, pointerType));
      const find = (testId: string) =>
        root.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
      let time = 0;
      const settle = (elapsedMs = 300) => {
        nextFrame((time += elapsedMs));
        fixture.detectChanges();
      };
      const state = rendered.at(-1)?.state;
      if (!state) throw new Error('no state');
      // Out of the way, so that a tap on the camp centre selects it.
      state.units = [];
      // Only blue's buildings matter here.
      state.buildings = [];
      // Without red's camp the mission would be won, and nothing would advance.
      state.judged = { win: false, lose: false };
      // On 6..8 x 30..32, left of and above the middle of the screen, (8.5, 32.5).
      placeBuilding(state, 'campCentre', 'blue', 6, 30, { finished: true });
      /** Where a place on the map is on the screen. */
      const at = (x: number, y: number) => ({
        x: (x - 8.5) * 40 + 200,
        y: (y - 32.5) * 40 + 400,
      });
      const press = (testId: string, pointerType = 'touch') => {
        find(testId)?.dispatchEvent(new PointerEvent('click', { pointerType, bubbles: true }));
        fixture.detectChanges();
      };
      /** Taps the camp centre, which opens the construction menu. */
      const selectCentre = () => {
        const { x, y } = at(7.5, 31.5);
        tap(x, y);
        settle();
      };
      const choose = (type: string, pointerType = 'touch') => {
        if (!find(`build-${type}`)) selectCentre();
        press(`build-${type}`, pointerType);
        settle();
      };
      const menu = () => root.querySelector('app-construction-menu section');
      const escape = () => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      const corner = () => {
        const [first] = rendered.at(-1)?.footprint?.tiles ?? [];
        return first && { x: first.x, y: first.y };
      };
      return {
        fixture,
        root,
        state,
        send,
        tap,
        find,
        press,
        settle,
        choose,
        corner,
        at,
        selectCentre,
        menu,
        escape,
      };
    }

    it('counts substrate up while a harvester unloads, but not while paused (AC-ECO-002.2)', async () => {
      const { state, settle, press, find } = await openMission();
      placeBuilding(state, 'fuelPlant', 'blue', 3, 37, { finished: true });
      const refinery = placeBuilding(state, 'substrateRefinery', 'blue', 10, 30, {
        finished: true,
      });
      const harvester = createUnit(state, 'harvester', 'blue', 11.5, 32.5);
      orderUnload(state, harvester, refinery.id);
      const work = harvester.harvest;
      if (!work) throw new Error('no work');
      work.load = VALUES.economy.harvesterLoad;
      const shown = () => Number(find('resource-substrate')?.textContent.replace(',', ''));
      /** Frames near enough to each other that no time of the mission is dropped. */
      const run = (ms: number) => {
        for (let passed = 0; passed < ms; passed += 100) settle(100);
      };
      // Until the number has begun to rise.
      settle();
      const start = VALUES.start.substrate;
      const before = shown();
      for (let i = 0; i < 50 && shown() === before; i++) settle(100);
      expect(shown()).toBeGreaterThan(before);
      expect(shown()).toBeLessThan(start + VALUES.economy.harvesterLoad);

      press('pause-toggle');
      settle();
      const paused = shown();
      run(2000);
      expect(shown()).toBe(paused);
      expect(work.load).toBeGreaterThan(0);

      press('pause-toggle');
      const seen = new Set<number>([paused]);
      for (let i = 0; i < 50 && work.load > 0; i++) {
        settle(100);
        seen.add(shown());
      }
      run(1000);
      expect(seen.size).toBeGreaterThan(4);
      expect(shown()).toBe(start + VALUES.economy.harvesterLoad);
    });

    it('opens the menu when the camp centre is selected, and closes it when cleared (AC-BLD-002.1)', async () => {
      const { selectCentre, menu, press, settle, find } = await openMission();
      expect(menu()).toBeNull();
      selectCentre();
      expect(menu()?.querySelector('h2')?.textContent).toBe('Camp centre');
      expect(find('build-fuelPlant')).not.toBeNull();
      // From the keyboard, as a second tap this soon would be ignored (D-35.4).
      press('action-clear', '');
      settle();
      expect(menu()).toBeNull();
    });

    it('closes the menu at once when a click on an empty place clears the selection (D-13.11)', async () => {
      const { selectCentre, menu, tap, at, fixture } = await openMission();
      selectCentre();
      expect(menu()).not.toBeNull();
      const { x, y } = at(14, 36);
      tap(x, y, 'mouse');
      // No frame in between: the HUD reads the mission again only a few times a second.
      fixture.detectChanges();
      expect(menu()).toBeNull();
    });

    /**
     * Places a fuel plant on 10..11 x 30..31, by a mouse click or by dragging and the confirm
     * button. Runs no frame after confirming, so that what shows then shows at once.
     */
    async function placeFuelPlant({ pointerType = 'mouse', paused = false } = {}) {
      const mission = await openMission();
      const { fixture, send, tap, choose, press, settle, at } = mission;
      if (paused) {
        press('pause-toggle');
        // The first frame after pausing counts no time, so the HUD would not be read in it.
        settle();
      }
      choose('fuelPlant', pointerType);
      if (pointerType === 'mouse') {
        const { x, y } = at(11, 31);
        send('pointermove', x, y, 'mouse');
        settle(20);
        tap(x, y, 'mouse');
        fixture.detectChanges();
      } else {
        const from = at(9, 33);
        const to = at(11, 31);
        send('pointerdown', from.x, from.y);
        send('pointermove', to.x, to.y);
        send('pointerup', to.x, to.y);
        settle();
        press('build-confirm');
      }
      return mission;
    }

    /** The row of what is being constructed, as it reads. */
    const rowText = (root: HTMLElement) =>
      root
        .querySelector('app-construction-menu .constructing')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim();

    it.each([
      { pointerType: 'mouse', paused: false },
      { pointerType: 'mouse', paused: true },
      { pointerType: 'touch', paused: false },
      { pointerType: 'touch', paused: true },
    ])(
      'closes the menu at once when a building is confirmed by $pointerType, paused: $paused (AC-BLD-002.12)',
      async (options) => {
        const { state, menu, find, settle } = await placeFuelPlant(options);
        expect(menu()).toBeNull();
        settle();
        settle();
        expect(state.buildings).toHaveLength(options.paused ? 1 : 2);
        expect(menu()).toBeNull();
        expect(find('build-cancel')).toBeNull();
        expect(find('action-clear')).toBeNull();
        expect(rendered.at(-1)?.selected?.size).toBe(0);
      },
    );

    it('does not open the menu by itself when the building is finished (AC-BLD-002.12)', async () => {
      const { state, menu, settle } = await placeFuelPlant();
      settle();
      for (const building of state.buildings) building.finished = true;
      settle();
      expect(state.buildings).toHaveLength(2);
      expect(menu()).toBeNull();
    });

    it('does not open the menu by itself when the building is cancelled (AC-BLD-002.12)', async () => {
      const { state, menu, tap, at, press, settle } = await placeFuelPlant();
      settle();
      const { x, y } = at(11, 31);
      tap(x, y);
      settle();
      press('site-cancel');
      settle(60);
      settle();
      expect(state.buildings).toHaveLength(1);
      expect(menu()).toBeNull();
    });

    it('does not open the menu by itself when the building is destroyed (AC-BLD-002.12)', async () => {
      const { state, menu, settle } = await placeFuelPlant();
      settle();
      const plant = state.buildings.find(({ type }) => type === 'fuelPlant');
      if (!plant) throw new Error('no fuel plant');
      plant.health = 0;
      settle(60);
      settle();
      expect(state.buildings).not.toContain(plant);
      expect(menu()).toBeNull();
    });

    it('shows the menu disabled when the busy camp centre is selected again, until the building is finished (AC-BLD-002.11)', async () => {
      const { state, selectCentre, settle, find, root } = await placeFuelPlant();
      settle();
      selectCentre();
      expect(state.buildings).toHaveLength(2);
      expect(find('build-barracks')?.disabled).toBe(true);
      expect(find('build-fuelPlant')?.disabled).toBe(true);
      expect(rowText(root)).toBe('Fuel plant ×');
      for (const building of state.buildings) building.finished = true;
      settle();
      expect(rowText(root)).toBeUndefined();
      expect(find('build-barracks')?.disabled).toBe(false);
    });

    it('shows the menu disabled for a building confirmed while paused (D-22.7)', async () => {
      const { state, selectCentre, press, settle, find, root } = await placeFuelPlant({
        paused: true,
      });
      selectCentre();
      settle(1000);
      expect(state.buildings).toHaveLength(1);
      expect(find('build-fuelPlant')?.disabled).toBe(true);
      expect(rowText(root)).toBe('Fuel plant ×');
      // Nothing to cancel yet.
      expect(find('constructing-cancel')?.disabled).toBe(true);
      press('pause-toggle');
      settle();
      settle();
      expect(state.buildings).toHaveLength(2);
      expect(find('build-fuelPlant')?.disabled).toBe(true);
      expect(find('constructing-cancel')?.disabled).toBe(false);
    });

    it('cancels from the row in the menu, which returns the cost (AC-BLD-002.14)', async () => {
      const { state, selectCentre, press, settle, find, root } = await placeFuelPlant();
      settle();
      selectCentre();
      const substrate = state.resources.blue.substrate;
      press('constructing-cancel');
      settle(60);
      settle();
      expect(state.buildings).toHaveLength(1);
      expect(state.resources.blue.substrate).toBe(substrate + VALUES.buildings.fuelPlant.substrate);
      expect(rowText(root)).toBeUndefined();
      expect(find('build-fuelPlant')?.disabled).toBe(false);
    });

    it('lists the buildings from what the mission has now (AC-BLD-002.1, AC-ECO-001.3)', async () => {
      const { state, selectCentre, settle, find } = await openMission();
      selectCentre();
      expect(find('build-fuelPlant')?.disabled).toBe(false);
      expect(find('build-barracks')?.disabled).toBe(true);
      state.resources.blue.substrate = 0;
      settle();
      expect(find('build-fuelPlant')?.disabled).toBe(true);
      expect(find('build-fuelPlant')?.textContent).toContain('Not enough substrate');
    });

    it('shows no menu for a camp centre that is still rising', async () => {
      const { state, tap, at, settle, menu, root } = await openMission();
      placeBuilding(state, 'campCentre', 'blue', 10, 30, { finished: false });
      const { x, y } = at(11.5, 31.5);
      tap(x, y);
      settle();
      expect(menu()).toBeNull();
      expect(root.querySelector('app-notification-area progress')).not.toBeNull();
    });

    it('shows the notifications as an icon while a menu is open (D-35.8)', async () => {
      const { root, choose, selectCentre, press, settle, find, fixture } = await openMission();
      const { notifications } = fixture.componentInstance as unknown as {
        notifications: Notifications;
      };
      notifications.post({ urgency: 'info', text: 'Hello' });
      fixture.detectChanges();
      const list = () => root.querySelector('[data-testid="notifications"]');
      const icon = () => find('notifications-expand');
      expect(list()?.textContent).toContain('Hello');
      expect(icon()).toBeNull();
      selectCentre();
      expect(list()).toBeNull();
      expect(icon()).not.toBeNull();
      // While placing there is no menu to make room for.
      choose('fuelPlant');
      expect(list()).not.toBeNull();
      press('build-cancel');
      expect(list()).toBeNull();
      // Closes the menu, and shows them again.
      press('notifications-expand');
      settle();
      expect(list()?.textContent).toContain('Hello');
      expect(icon()).toBeNull();
    });

    it('keeps a message until the player could read it, but not an alert (D-35.8)', async () => {
      const { root, selectCentre, press, settle, fixture } = await openMission();
      const { notifications } = fixture.componentInstance as unknown as {
        notifications: Notifications;
      };
      selectCentre();
      notifications.post({ urgency: 'info', text: 'Hello', lifetimeMs: 1000 });
      notifications.post({ urgency: 'alert', text: 'Attack', lifetimeMs: 1000 });
      for (let i = 0; i < 8; i++) settle(200);
      expect(notifications.current().map(({ text }) => text)).toEqual(['Hello']);
      press('notifications-expand');
      for (let i = 0; i < 8; i++) settle(200);
      expect(root.querySelector('[data-testid="notifications"]')).toBeNull();
    });

    it.each([false, true])(
      'opens a long message in a dialog while the mission waits, paused before: %s (D-35.9)',
      async (paused) => {
        const { root, state, press, settle, find, fixture } = await openMission();
        const { notifications } = fixture.componentInstance as unknown as {
          notifications: Notifications;
        };
        notifications.post({
          urgency: 'info',
          text: 'In short',
          more: { title: 'Story', text: 'At length' },
        });
        if (paused) press('pause-toggle');
        fixture.detectChanges();
        press('notice-open');
        const dialog = () => root.querySelector('[aria-modal="true"]');
        expect(dialog()?.textContent).toContain('At length');
        expect(root.querySelector('.interface-layer')?.hasAttribute('inert')).toBe(true);
        expect(notifications.current()).toEqual([]);
        const { tick } = state;
        settle(300);
        settle(300);
        expect(state.tick).toBe(tick);
        press('goal-start');
        expect(dialog()).toBeNull();
        expect(find('pause-toggle')?.textContent.trim()).toBe(paused ? 'Continue' : 'Pause');
        settle(300);
        settle(300);
        if (paused) expect(state.tick).toBe(tick);
        else expect(state.tick).toBeGreaterThan(tick);
      },
    );

    it('stays paused after a dialog that was open when the window lost the focus is closed (AC-MIS-004.3)', async () => {
      const { root, state, press, settle, find, fixture } = await openMission();
      const { notifications } = fixture.componentInstance as unknown as {
        notifications: Notifications;
      };
      notifications.post({
        urgency: 'info',
        text: 'In short',
        more: { title: 'Story', text: 'At length' },
      });
      fixture.detectChanges();
      press('notice-open');
      window.dispatchEvent(new Event('blur'));
      fixture.detectChanges();
      press('goal-start');
      expect(root.querySelector('[aria-modal="true"]')).toBeNull();
      expect(find('pause-toggle')?.textContent.trim()).toBe('Continue');
      const { tick } = state;
      settle(300);
      settle(300);
      expect(state.tick).toBe(tick);
    });

    it("shows the player's resources and fuel in the bar (AC-APP-003.3, AC-ECO-004.1)", async () => {
      const { state, settle, find } = await openMission();
      const text = (name: string) =>
        find(`resource-${name}`)?.textContent.replace(/\s+/g, ' ').trim();
      const { fuelPlant, barracks } = VALUES.buildings;
      state.resources.blue = { substrate: 640, water: 75 };
      state.resources.red = { substrate: 11, water: 12 };
      placeBuilding(state, 'fuelPlant', 'blue', 3, 30, { finished: true });
      placeBuilding(state, 'barracks', 'blue', 3, 33, { finished: true });
      // Red's fuel is not the player's.
      placeBuilding(state, 'barracks', 'red', 12, 30, { finished: true });
      settle();
      expect(text('substrate')).toBe('640');
      expect(text('water')).toBe('75');
      expect(text('fuel')).toBe(`${fuelPlant.fuelProduced} / ${barracks.fuelNeeded}`);

      // Losing the plant leaves the barracks without fuel.
      state.buildings = state.buildings.filter(({ type }) => type !== 'fuelPlant');
      settle();
      expect(text('fuel')).toBe(`0 / ${barracks.fuelNeeded} Low`);
      // No pump, so no water per second.
      expect(find('resource-water-rate')).toBeNull();

      // A pump of blue's on the ice, fed by a new plant.
      placeBuilding(state, 'fuelPlant', 'blue', 3, 37, { finished: true });
      placeBuilding(state, 'waterPump', 'blue', 10, 24, { finished: true });
      settle();
      expect(find('resource-water-rate')?.textContent).toContain(
        `+${VALUES.economy.waterPerPumpPerSecond.toFixed(1)}/s`,
      );
    });

    it('warns of a flare, and says when it is under way (AC-ECO-005.2)', async () => {
      const { state, settle, find } = await openMission();
      expect(find('notice-warning')).toBeNull();
      state.tick = secondsToTicks(VALUES.flares.first - 10);
      settle();
      expect(find('notice-warning')?.textContent).toContain('Flare in');
      state.tick = secondsToTicks(VALUES.flares.first + 10);
      settle();
      expect(find('notice-warning')?.textContent).toContain('Flare now');
    });

    it('says a warning in the new language when the language changes (AC-APP-007.1)', async () => {
      const { state, settle, find } = await openMission();
      state.tick = secondsToTicks(VALUES.flares.first - 10);
      settle();
      const flare = { ...english.notices.flare, coming: 'Rozbłysk za {{ seconds }} s' };
      changeLanguage({ notices: { ...english.notices, flare } });
      settle(0);
      expect(find('notice-warning')?.textContent).toContain('Rozbłysk za');
    });

    it('says how many of the player’s units are in the open (AC-ECO-006.4)', async () => {
      const { state, settle, find } = await openMission();
      state.tick = secondsToTicks(VALUES.flares.first - 10);
      settle();
      expect(find('notice-warning')?.textContent).not.toContain('in the open');
      state.flaresHurtUnits = true;
      state.units = state.units.filter(({ type }) => type === 'mobileCamp');
      const camp = state.buildings.find(({ faction }) => faction === 'blue');
      if (!camp) throw new Error('no building of blue');
      createUnit(state, 'rifleInfantry', 'blue', camp.x, camp.y - 1.5);
      settle();
      expect(find('notice-warning')?.textContent).toContain(', 1 unit in the open');
    });

    it('places with a mouse: the footprint follows it, and a click builds (AC-BLD-002.4)', async () => {
      const { state, send, tap, choose, settle, corner, at, find } = await openMission();
      choose('fuelPlant', 'mouse');
      expect(find('build-confirm')).toBeNull();
      const { x, y } = at(11, 31);
      send('pointermove', x, y, 'mouse');
      settle(20);
      expect(corner()).toEqual({ x: 10, y: 30 });
      tap(x, y, 'mouse');
      settle(60);
      settle(60);
      expect(state.buildings.at(-1)).toMatchObject({
        type: 'fuelPlant',
        x: 10,
        y: 30,
        finished: false,
      });
      expect(rendered.at(-1)?.footprint).toBeUndefined();
      settle();
      expect(find('build-cancel')).toBeNull();
      expect(find('build-fuelPlant')).toBeNull();
    });

    it('hides the menu while a building is placed, and keeps it closed after confirming', async () => {
      const { choose, menu, press, settle, send, at } = await openMission();
      choose('fuelPlant');
      expect(menu()).toBeNull();
      const from = at(9, 33);
      const to = at(11, 31);
      send('pointerdown', from.x, from.y);
      send('pointermove', to.x, to.y);
      send('pointerup', to.x, to.y);
      settle();
      press('build-confirm');
      settle(60);
      expect(menu()).toBeNull();
    });

    it('cancels placing with Escape first, and closes the menu with the second press', async () => {
      const { choose, settle, find, menu, escape } = await openMission();
      choose('fuelPlant', 'mouse');
      expect(menu()).toBeNull();
      escape();
      settle(20);
      expect(find('build-cancel')).toBeNull();
      expect(rendered.at(-1)?.footprint).toBeUndefined();
      expect(menu()).not.toBeNull();
      escape();
      settle();
      expect(menu()).toBeNull();
      expect(rendered.at(-1)?.selected?.size).toBe(0);
    });

    it('closes the menu when the camp centre is destroyed', async () => {
      const { state, selectCentre, menu, settle } = await openMission();
      selectCentre();
      expect(menu()).not.toBeNull();
      const [centre] = state.buildings;
      if (!centre) throw new Error('no camp centre');
      centre.health = 0;
      settle(60);
      settle();
      expect(state.buildings).not.toContain(centre);
      expect(menu()).toBeNull();
    });

    it('places by touch: dragging moves the building and not the map, and confirming builds it (AC-BLD-002.4)', async () => {
      const { state, send, choose, settle, corner, at, find, press } = await openMission();
      choose('fuelPlant');
      // In the middle of the screen.
      expect(corner()).toEqual({ x: 8, y: 32 });
      // On the camp centre, so it can't be confirmed there.
      expect(find('build-confirm')?.disabled).toBe(true);
      const camera = { ...lastCamera()?.centre };
      const from = at(9, 33);
      const to = at(11, 31);
      send('pointerdown', from.x, from.y);
      send('pointermove', to.x, to.y);
      send('pointerup', to.x, to.y);
      settle(20);
      expect(lastCamera()?.centre).toEqual(camera);
      expect(corner()).toEqual({ x: 10, y: 30 });
      expect(find('build-confirm')?.disabled).toBe(false);
      press('build-confirm');
      settle(60);
      settle(60);
      expect(state.buildings.at(-1)).toMatchObject({ type: 'fuelPlant', x: 10, y: 30 });
      expect(find('build-confirm')).toBeNull();
    });

    it('drops the building by its cancel button, and builds nothing', async () => {
      const { state, choose, settle, find, press } = await openMission();
      choose('fuelPlant');
      press('build-cancel');
      settle(60);
      expect(state.buildings).toHaveLength(1);
      expect(rendered.at(-1)?.footprint).toBeUndefined();
      expect(find('build-cancel')).toBeNull();
      expect(find('build-fuelPlant')).not.toBeNull();
    });

    it('turns off box selection, which a drag would otherwise do', async () => {
      const { find, press, choose } = await openMission();
      press('action-box');
      expect(find('action-box')?.getAttribute('aria-pressed')).toBe('true');
      choose('fuelPlant');
      expect(find('action-box')?.getAttribute('aria-pressed')).toBe('false');
    });

    it('stops placing when the camp centre that it needs is destroyed', async () => {
      const { state, choose, settle, find } = await openMission();
      choose('fuelPlant');
      state.buildings = [];
      // Long enough for a tick, which is when the mission changes.
      settle(60);
      expect(find('build-cancel')).toBeNull();
      expect(rendered.at(-1)?.footprint).toBeUndefined();
    });

    it('shows the progress of a selected unfinished building, and cancels it (AC-BLD-002.7)', async () => {
      const { state, tap, find, settle, at, press, root } = await openMission();
      placeBuilding(state, 'fuelPlant', 'blue', 10, 30, { finished: false });
      const { x, y } = at(11, 31);
      tap(x, y);
      settle();
      expect(root.querySelector('app-notification-area progress')).not.toBeNull();
      press('site-cancel');
      settle(60);
      settle(60);
      expect(state.buildings).toHaveLength(1);
      expect(state.resources.blue.substrate).toBe(
        VALUES.start.substrate + VALUES.buildings.fuelPlant.substrate,
      );
      settle();
      expect(find('site-cancel')).toBeNull();
    });

    it('has no cancel button for a camp centre that is still deploying (AC-BLD-001.3)', async () => {
      const { state, tap, find, settle, at, root } = await openMission();
      placeBuilding(state, 'campCentre', 'blue', 10, 30, { finished: false });
      const { x, y } = at(11.5, 31.5);
      tap(x, y);
      settle();
      expect(root.querySelector('app-notification-area progress')).not.toBeNull();
      expect(find('site-cancel')).toBeNull();
    });

    describe('overcharging (REQ-BLD-008)', () => {
      it('starts from the panel of a full bank, counts down, and ends in a blackout with a flare', async () => {
        const { state, tap, at, find, press, settle, root } = await openMission();
        const bank = placeBuilding(state, 'capacitorBank', 'blue', 10, 30, { finished: true });
        bank.charge = VALUES.overcharge.capacity;
        const { x, y } = at(11, 31);
        tap(x, y);
        settle();
        const button = () => find('overcharge') as HTMLButtonElement;
        const notices = () => root.querySelector('app-notification-area')?.textContent;
        expect(find('bank-charge')?.textContent).toBe('100% full');
        press('overcharge');
        settle(60);
        settle(60);
        expect(bank.charge).toBe(0);
        settle();
        expect(button().disabled).toBe(true);
        expect(find('bank-state')?.textContent).toMatch(/^Overcharging, \d+ s left$/);
        const empty = at(14, 38);
        tap(empty.x, empty.y, 'mouse');
        settle();
        expect(find('overcharge')).toBeNull();
        expect(notices()).toMatch(/Overcharge, \d+ s left/);
        state.flare = {
          startTick: state.tick + 1,
          endTick: state.tick + 600,
          told: true,
          strength: 'ordinary',
        };
        settle(60);
        settle();
        expect(notices()).toMatch(/Blackout, \d+ s left/);
        expect(notices()).not.toContain('Overcharge');
      });
    });

    it.each([
      ['ordinary', 'A flare has caused a blackout'],
      ['great', 'A great flare has caused a blackout'],
    ] as const)('says what causes a blackout: %s flare (AC-ECO-007.7)', async (strength, text) => {
      const { fixture, state, settle } = await openMission();
      state.flare = { startTick: state.tick, endTick: state.tick + 600, told: true, strength };
      state.surges.blue = { kind: 'blackout', endTick: state.tick + 400 };
      settle();
      settle();
      const spoken = fixture.debugElement.injector
        .get(Notifications)
        .current()
        .map((notice) => notice.spoken);
      expect(spoken.join()).toContain(text);
    });

    it('tells of shields when an overcharge is spoken of, if the player has a carrier (AC-UNT-017.5)', async () => {
      const { fixture, state, settle } = await openMission();
      const spoken = () =>
        fixture.debugElement.injector
          .get(Notifications)
          .current()
          .map((notice) => notice.spoken ?? '')
          .join();
      createUnit(state, 'shieldCarrier', 'blue', 12, 36);
      settle();
      settle();
      state.surges.blue = { kind: 'overcharge', endTick: state.tick + 600 };
      settle();
      settle();
      expect(spoken()).toContain('gun turrets and shields are stronger');
    });

    describe('producing units (REQ-BLD-003)', () => {
      async function openBarracks() {
        const mission = await openMission();
        const { state, tap, at, settle } = mission;
        // On 10..12 x 30..32.
        const barracks = placeBuilding(state, 'barracks', 'blue', 10, 30, { finished: true });
        const select = () => {
          const { x, y } = at(11.5, 31.5);
          tap(x, y);
          settle();
        };
        return { ...mission, barracks, select };
      }

      it('shows what the selected barracks makes, and queues what is pressed (AC-BLD-003.1, 003.2)', async () => {
        const { state, barracks, select, find, press, settle } = await openBarracks();
        expect(find('make-rifleInfantry')).toBeNull();
        select();
        expect(find('make-rifleInfantry')?.textContent).toContain('Rifle infantry');
        expect(find('make-mainTank')).toBeNull();
        press('make-rifleInfantry');
        settle(60);
        settle(60);
        expect(barracks.production?.queue).toEqual(['rifleInfantry']);
        expect(state.resources.blue.water).toBe(
          VALUES.start.water - VALUES.units.rifleInfantry.water,
        );
        settle();
        expect(find('queued-0')?.textContent).toContain('Rifle infantry');
      });

      it('takes a queued unit out, which gives its cost back (AC-BLD-003.3)', async () => {
        const { state, barracks, select, find, press, settle } = await openBarracks();
        select();
        press('make-rifleInfantry');
        press('make-rocketInfantry');
        settle(60);
        settle(60);
        settle();
        press('queued-1');
        settle(60);
        settle(60);
        expect(barracks.production?.queue).toEqual(['rifleInfantry']);
        expect(state.resources.blue.water).toBe(
          VALUES.start.water - VALUES.units.rifleInfantry.water,
        );
        settle();
        expect(find('queued-1')).toBeNull();
      });

      it('sets the rally point by the button and then a tap on the map (AC-BLD-003.5)', async () => {
        const { barracks, select, find, press, tap, at, settle } = await openBarracks();
        select();
        expect(rendered.at(-1)?.rally).toBeDefined();
        press('rally-start');
        settle();
        expect(find('rally-start')?.getAttribute('aria-pressed')).toBe('true');
        const { x, y } = at(14, 34);
        tap(x, y);
        settle(60);
        settle(60);
        expect(barracks.production?.rally).toEqual({ x: 14, y: 34 });
        expect(rendered.at(-1)?.rally).toEqual({ x: 14, y: 34 });
        settle();
        expect(find('rally-start')?.getAttribute('aria-pressed')).toBe('false');
      });

      it('sets it by a right click with the mouse, and stops showing it when deselected', async () => {
        const { state, barracks, select, root, at, settle } = await openBarracks();
        select();
        const { x, y } = at(15, 29);
        root.querySelector('canvas')?.dispatchEvent(
          new PointerEvent('pointerdown', {
            pointerId: 2,
            pointerType: 'mouse',
            clientX: x,
            clientY: y,
            button: 2,
            buttons: 2,
          }),
        );
        settle(60);
        settle(60);
        expect(barracks.production?.rally).toEqual({ x: 15, y: 29 });
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
        settle(60);
        expect(rendered.at(-1)?.rally).toBeUndefined();
        expect(state.buildings).toContain(barracks);
      });

      it('leaves the rally point when the button is pressed again', async () => {
        const { barracks, select, find, press, tap, at, settle } = await openBarracks();
        select();
        press('rally-start');
        settle();
        press('rally-start');
        settle();
        expect(find('rally-start')?.getAttribute('aria-pressed')).toBe('false');
        const { x, y } = at(14, 34);
        tap(x, y);
        settle(60);
        settle(60);
        expect(barracks.production?.rally ?? null).toBeNull();
      });

      it('leaves the rally point with Escape, and keeps the selection', async () => {
        const { select, find, press, settle } = await openBarracks();
        select();
        press('rally-start');
        settle();
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
        settle(20);
        expect(find('rally-start')?.getAttribute('aria-pressed')).toBe('false');
        expect(find('make-rifleInfantry')).not.toBeNull();
      });

      it('closes the production panel at once when a click on an empty place clears the selection (D-13.11)', async () => {
        const { select, find, tap, at, fixture } = await openBarracks();
        select();
        expect(find('make-rifleInfantry')).not.toBeNull();
        const { x, y } = at(14, 38);
        tap(x, y, 'mouse');
        fixture.detectChanges();
        expect(find('make-rifleInfantry')).toBeNull();
      });

      it('shows no production panel while a building is placed', async () => {
        const { select, find, choose } = await openBarracks();
        select();
        choose('fuelPlant');
        expect(find('make-rifleInfantry')).toBeNull();
      });
    });
  });

  it('rounds the zoom for the pixel ratio, so that the terrain does not shimmer', async () => {
    vi.stubGlobal('devicePixelRatio', 1.1);
    await open();
    resizeTo(1200, 720);
    const pixels = (lastCamera()?.zoom ?? 0) * 16 * 1.1;
    expect(pixels).toBeCloseTo(774, 9);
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

  describe('adding resources (AC-APP-006.2)', () => {
    async function openMission() {
      TestBed.overrideProvider(DEBUG_MODE, { useValue: true });
      const fixture = await open();
      resizeTo(400, 800);
      let time = 0;
      const settle = (elapsedMs = 300) => {
        nextFrame((time += elapsedMs));
        fixture.detectChanges();
      };
      nextFrame(0);
      const find = (testId: string) =>
        (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
          `[data-testid="${testId}"]`,
        );
      const press = (testId: string) => {
        find(testId)?.click();
        fixture.detectChanges();
      };
      const shown = () =>
        ['substrate', 'water'].map((name) =>
          Number(find(`resource-${name}`)?.textContent.replace(',', '')),
        );
      press('debug-section-resources');
      const { substrate, water } = VALUES.start;
      return { settle, press, shown, substrate, water };
    }

    it('shows what was added in the resource bar', async () => {
      const { settle, press, shown, substrate, water } = await openMission();
      settle();
      expect(shown()).toEqual([substrate, water]);
      press('debug-add-substrate');
      settle();
      expect(shown()).toEqual([substrate + 1000, water]);
      press('debug-add-water');
      settle();
      expect(shown()).toEqual([substrate + 1000, water + 1000]);
    });

    it('adds all that was pressed while paused when the mission continues (D-31.3)', async () => {
      const { settle, press, shown, substrate, water } = await openMission();
      press('pause-toggle');
      press('debug-add-substrate');
      press('debug-add-substrate');
      press('debug-add-water');
      settle(1000);
      expect(shown()).toEqual([substrate, water]);
      press('pause-toggle');
      settle();
      settle();
      expect(shown()).toEqual([substrate + 2000, water + 1000]);
    });
  });

  describe('the toggles of the View section (AC-APP-006.3, 006.4)', () => {
    async function openMission() {
      const fixture = await open();
      resizeTo(400, 800);
      let time = 0;
      const next = () => {
        nextFrame((time += 100));
        return rendered.at(-1);
      };
      const nextRanges = () => next()?.ranges;
      const nextFogHidden = () => next()?.fogHidden;
      const press = (testId: string) => {
        (fixture.nativeElement as HTMLElement)
          .querySelector<HTMLElement>(`[data-testid="${testId}"]`)
          ?.click();
        fixture.detectChanges();
      };
      return { fixture, next, nextRanges, nextFogHidden, press };
    }

    beforeEach(() => {
      TestBed.overrideProvider(DEBUG_MODE, { useValue: true });
    });

    it('tells the renderer what the toggle of the debug panel says', async () => {
      const { nextRanges, press } = await openMission();
      expect(nextRanges()).toBe(false);
      press('debug-section-view');
      press('debug-show-ranges');
      expect(nextRanges()).toBe(true);
      press('debug-show-ranges');
      expect(nextRanges()).toBe(false);
    });

    it('stays on after a restart, which makes the screen anew', async () => {
      const first = await openMission();
      first.press('debug-section-view');
      first.press('debug-show-ranges');
      first.fixture.destroy();
      const { nextRanges } = await openMission();
      expect(nextRanges()).toBe(true);
    });

    it('hides the fog at once, also while paused', async () => {
      const { next, nextFogHidden, press } = await openMission();
      expect(nextFogHidden()).toBe(false);
      press('pause-toggle');
      press('debug-section-view');
      const tickBefore = next()?.state.tick;
      press('debug-hide-fog');
      expect(nextFogHidden()).toBe(true);
      press('debug-hide-fog');
      expect(nextFogHidden()).toBe(false);
      expect(next()?.state.tick).toBe(tickBefore);
    });

    for (const hidden of [false, true]) {
      it(`${hidden ? 'follows' : "doesn't follow"} the target of an unseen turret with the fog ${hidden ? 'hidden' : 'shown'}`, async () => {
        const { next, press } = await openMission();
        press('debug-section-view');
        if (hidden) press('debug-hide-fog');
        const state = next()?.state;
        const turret = state?.buildings.find(({ type }) => type === 'gunTurret');
        if (!state || !turret) throw new Error('no turret');
        // Far from blue, so that only red sees the fight.
        const target = createUnit(state, 'nipper', 'wildlife', turret.x - 3.5, turret.y + 0.5);
        /** Where the gun points after a frame of two ticks with the target held in a place. */
        const gunWith = (dx: number, dy: number) => {
          target.health = 1e6;
          target.x = turret.x + 0.5 + dx;
          target.y = turret.y + 0.5 + dy;
          return next()?.aim.angle(turret.id, 1) ?? 0;
        };
        for (let i = 0; i < 10; i++) gunWith(-4, 0);
        // Just after a shot, so that the next one is far off.
        for (let i = 0; i < 20 && turret.nextShotTick - state.tick < 12; i++) gunWith(-4, 0);
        expect(turret.nextShotTick - state.tick).toBeGreaterThanOrEqual(12);
        const before = gunWith(-4, 0);
        for (let i = 0; i < 3; i++) gunWith(-3, -3);
        const after = gunWith(-3, -3);
        expect(state.tick).toBeLessThan(turret.nextShotTick);
        expect(Math.abs(Math.sin(after - before)) > 0.5).toBe(hidden);
      });
    }

    it('keeps the fog hidden after a restart', async () => {
      const first = await openMission();
      first.press('debug-section-view');
      first.press('debug-hide-fog');
      first.fixture.destroy();
      const { nextFogHidden } = await openMission();
      expect(nextFogHidden()).toBe(true);
    });
  });

  describe('the weapon ranges (AC-APP-006.7)', () => {
    beforeEach(() => {
      TestBed.overrideProvider(DEBUG_MODE, { useValue: true });
    });

    async function openMission() {
      const send = vi.spyOn(FrameLoop.prototype, 'send');
      const fixture = await open();
      resizeTo(400, 800);
      let time = 0;
      const next = () => {
        nextFrame((time += 100));
        const frame = rendered.at(-1);
        if (!frame) throw new Error('no frame');
        return frame;
      };
      const press = (testId: string) => {
        (fixture.nativeElement as HTMLElement)
          .querySelector<HTMLElement>(`[data-testid="${testId}"]`)
          ?.click();
        fixture.detectChanges();
      };
      /** What a slider does. */
      const set = (ranges: Partial<ReturnType<typeof startingRanges>>) =>
        TestBed.inject(DebugSettings).weaponRanges.update((now) => ({ ...now, ...ranges }));
      const sent = (): Command[] =>
        send.mock.calls.map(([command]) => command).filter(({ type }) => type === 'debugSetRange');
      return { fixture, next, press, set, sent };
    }

    it('are outlined at once while paused, when the command still waits for a tick', async () => {
      const { next, press, set } = await openMission();
      next();
      press('pause-toggle');
      const before = next();
      const { tick } = before.state;
      expect(before.weaponRanges).toEqual(startingRanges());
      set({ mainTank: 9 });
      const { weaponRanges, state } = next();
      expect(weaponRanges).toEqual({ ...startingRanges(), mainTank: 9 });
      expect(state.tick).toBe(tick);
      expect(state.ranges).toEqual(startingRanges());

      press('pause-toggle');
      next();
      expect(next().state.ranges).toEqual({ ...startingRanges(), mainTank: 9 });
    });

    it('are sent once a frame while dragging, and only the latest', async () => {
      const { next, set, sent } = await openMission();
      next();
      next();
      expect(sent()).toEqual([]);
      for (const mainTank of [6, 6.5, 7, 7.5]) set({ mainTank });
      next();
      expect(sent()).toEqual([{ type: 'debugSetRange', weapon: 'mainTank', range: 7.5 }]);
      next();
      next();
      expect(sent()).toHaveLength(1);
      set({ mainTank: 8 });
      next();
      expect(sent()).toHaveLength(2);
      expect(next().state.ranges.mainTank).toBe(8);
    });

    it('are kept by a restart, and in the mission before its first tick (D-31.4)', async () => {
      const first = await openMission();
      first.set({ mainTank: 9, gunTurret: 3 });
      first.next();
      first.fixture.destroy();
      const { next } = await openMission();
      const { state } = next();
      // The first frame only starts the clock.
      expect(state.tick).toBe(0);
      const ranges = { ...startingRanges(), mainTank: 9, gunTurret: 3 };
      nextFrame(151);
      expect(state.tick).toBe(1);
      expect(state.ranges).toEqual(ranges);
    });

    it('follow the slider of the selected unit, outline first and then the mission', async () => {
      const { fixture, next, press } = await openMission();
      const root = fixture.nativeElement as HTMLElement;
      const canvas = root.querySelector('canvas');
      if (!canvas) throw new Error('no canvas');
      canvas.setPointerCapture = () => undefined;
      const { state } = next();
      // In the middle of the screen, on blue's start.
      state.units = [];
      // Without the other units the mission would be over, and nothing would advance.
      state.judged = { win: false, lose: false };
      createUnit(state, 'mainTank', 'blue', 8.5, 32.5);
      for (const type of ['pointerdown', 'pointerup']) {
        canvas.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 1,
            pointerType: 'touch',
            clientX: 200,
            clientY: 400,
          }),
        );
      }
      next();
      press('debug-section-weapon-ranges');
      const slider = root.querySelector<HTMLInputElement>('[data-testid="debug-range-mainTank"]');
      if (!slider) throw new Error('no slider');
      press('pause-toggle');
      next();
      slider.value = '9';
      slider.dispatchEvent(new Event('input'));
      const paused = next();
      expect(paused.weaponRanges?.mainTank).toBe(9);
      expect(paused.state.ranges.mainTank).toBe(VALUES.weapons.mainTank.range);
      press('pause-toggle');
      next();
      expect(next().state.ranges.mainTank).toBe(9);
    });

    it('are in a restarted mission from its first tick, also before the canvas has a size', async () => {
      TestBed.inject(DebugSettings).weaponRanges.set({ ...startingRanges(), mainTank: 9 });
      await open();
      nextFrame(0);
      nextFrame(60);
      resizeTo(400, 800);
      const state = rendered.at(-1)?.state;
      expect(state?.tick).toBe(1);
      expect(state?.ranges.mainTank).toBe(9);
    });

    it('go back to the starting values in the mission too', async () => {
      const { next, set } = await openMission();
      set({ mainTank: 9 });
      next();
      expect(next().state.ranges.mainTank).toBe(9);
      TestBed.inject(DebugSettings).weaponRanges.set(startingRanges());
      next();
      expect(next().state.ranges).toEqual(startingRanges());
    });
  });

  describe('the speed (AC-APP-006.8)', () => {
    async function openMission(speed: DebugSpeed = TestBed.inject(DebugSettings).speed()) {
      TestBed.inject(DebugSettings).speed.set(speed);
      const fixture = await open();
      resizeTo(400, 800);
      let time = 0;
      /** Runs a frame this long after the one before. */
      const next = (elapsedMs: number) => {
        nextFrame((time += elapsedMs));
        fixture.detectChanges();
        const frame = rendered.at(-1);
        if (!frame) throw new Error('no frame');
        return frame;
      };
      const { state } = next(0);
      const root = fixture.nativeElement as HTMLElement;
      const canvas = root.querySelector('canvas');
      if (!canvas) throw new Error('no canvas');
      canvas.setPointerCapture = () => undefined;
      const tap = (x: number, y: number) =>
        ['pointerdown', 'pointerup'].forEach((type) =>
          canvas.dispatchEvent(
            new PointerEvent(type, { pointerId: 1, pointerType: 'touch', clientX: x, clientY: y }),
          ),
        );
      const find = (testId: string) =>
        root.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
      const press = (testId: string) => {
        find(testId)?.click();
        fixture.detectChanges();
      };
      const tank = state.units.find(({ type }) => type === 'mainTank');
      if (!tank) throw new Error('no tank');
      return { fixture, root, state, tank, next, tap, find, press };
    }

    const SPEEDS = [0.25, 2, 4] as const;
    /** The time of a frame in which one tick runs. */
    const tickMs = (speed: number) => 50 / speed;

    it.each(SPEEDS)(
      'ages shots and explosions by the mission time of a frame, at %s',
      async (speed) => {
        const { state, tank, next } = await openMission(speed);
        createUnit(state, 'mobileCamp', 'red', tank.x + 3, tank.y);
        const victim = createUnit(state, 'rifleInfantry', 'red', tank.x, tank.y + 6);
        victim.health = 0;
        // The tank fires, and the squad is removed, on the first tick.
        const ofTank = ({ shots }: FrameInput) =>
          shots.filter(({ event }) => event.shooterId === tank.id);
        const first = next(tickMs(speed));
        expect(state.tick).toBe(1);
        expect(ofTank(first)).toMatchObject([{ ageMs: 0 }]);
        expect(first.explosions).toMatchObject([{ ageMs: 0 }]);
        const later = next(20 / speed);
        expect(ofTank(later)).toMatchObject([{ ageMs: 20 }]);
        expect(later.explosions).toMatchObject([{ ageMs: 20 }]);
      },
    );

    it('ages the effects of a frame at the speed its ticks ran at', async () => {
      const { tank, next } = await openMission();
      tank.health = 0;
      next(50);
      TestBed.inject(DebugSettings).speed.set(4);
      // This frame still runs at 1×, and the new speed counts from the next one.
      expect(next(100).explosions).toMatchObject([{ ageMs: 100 }]);
      expect(next(50).explosions).toMatchObject([{ ageMs: 300 }]);
    });

    it.each(SPEEDS)('holds shots and explosions still while paused, at %s', async (speed) => {
      const { tank, next, press } = await openMission(speed);
      tank.health = 0;
      next(tickMs(speed));
      press('pause-toggle');
      expect(next(5000).explosions).toMatchObject([{ ageMs: 0 }]);
      expect(next(5000).explosions).toMatchObject([{ ageMs: 0 }]);
    });

    it.each(SPEEDS)(
      "holds an animal's attack still while paused, and runs it at %s (AC-APP-005.7)",
      async (speed) => {
        const { state, tank, next, press } = await openMission(speed);
        const nipper = createUnit(state, 'nipper', 'wildlife', tank.x + 0.8, tank.y);
        // It bites on the first tick.
        const age = ({ recoil }: FrameInput) => recoil.ageOf(nipper.id);
        expect(age(next(tickMs(speed)))).toBe(0);
        expect(age(next(20 / speed))).toBe(20);
        press('pause-toggle');
        expect(age(next(5000))).toBe(20);
        expect(age(next(5000))).toBe(20);
        press('pause-toggle');
        expect(age(next(20 / speed))).toBe(40);
      },
    );

    it.each(SPEEDS)('keeps the marks of orders on real time, at %s', async (speed) => {
      const { next, tap } = await openMission(speed);
      // The tank, two tiles below the middle of the screen, and then a place to go.
      tap(200, 480);
      tap(320, 600);
      expect(next(10).marks).toMatchObject([{ ageMs: 0 }]);
      expect(next(100).marks).toMatchObject([{ ageMs: 100 }]);
    });

    it('keeps the alerts on real time (D-31.9)', async () => {
      const { root, state, next } = await openMission(4);
      const camp = state.units.find(({ type }) => type === 'mobileCamp');
      if (!camp) throw new Error('no camp');
      camp.x = camp.hold.x = 14.5;
      createUnit(state, 'rifleInfantry', 'red', 17.5, camp.y);
      const alerts = () => root.querySelectorAll('[data-testid="notice-alert"]').length;
      next(60);
      const before = alerts();
      expect(before).toBeGreaterThan(0);
      // Attacked no more, so that no later alert takes its place.
      state.units = state.units.filter(({ faction }) => faction === 'blue');
      state.judged = { win: false, lose: false };
      // Four seconds of real time, which are 16 of the mission's.
      for (let i = 0; i < 20; i++) next(200);
      expect(alerts()).toBe(before);
      for (let i = 0; i < 6; i++) next(200);
      expect(alerts()).toBe(0);
    });

    it('moves the camera with a key at the same pace at any speed (D-31.9)', async () => {
      const { next } = await openMission(4);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
      // 900 pixels per second at 40 pixels per tile.
      expect(next(50).camera.centre.x).toBeCloseTo(8.5 + 45 / 40);
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }));
    });

    it.each([
      { speed: 0.25, waitMs: 300, updated: true },
      { speed: 4, waitMs: 100, updated: false },
    ] as const)(
      'updates the interface by real time, at $speed (D-31.9)',
      async ({ speed, waitMs, updated }) => {
        const { next, tap, find } = await openMission(speed);
        next(300);
        tap(200, 480);
        next(waitMs);
        expect(find('action-stop') !== null).toBe(updated);
      },
    );

    it('runs the mission as fast as the button that was pressed says', async () => {
      TestBed.overrideProvider(DEBUG_MODE, { useValue: true });
      const { state, next, press } = await openMission();
      next(100);
      expect(state.tick).toBe(2);
      press('debug-section-speed');
      press('debug-speed-4');
      // The frame that reads the setting still runs as before.
      next(50);
      expect(state.tick).toBe(3);
      next(50);
      expect(state.tick).toBe(7);
      press('debug-speed-0.25');
      next(50);
      expect(state.tick).toBe(11);
      for (let i = 0; i < 4; i++) next(50);
      expect(state.tick).toBe(12);
    });

    it('keeps the speed after a restart, from the first frame (D-31.4)', async () => {
      const first = await openMission(4);
      first.fixture.destroy();
      await open();
      // A frame before the canvas has a size draws nothing, but time counts from it.
      nextFrame(0);
      resizeTo(400, 800);
      nextFrame(50);
      expect(rendered.at(-1)?.state.tick).toBe(4);
    });

    it('pauses and continues with the space bar at another speed (AC-MIS-004.1)', async () => {
      const { state, next } = await openMission(4);
      const space = () => {
        for (const type of ['keydown', 'keyup']) {
          window.dispatchEvent(new KeyboardEvent(type, { code: 'Space' }));
        }
      };
      space();
      next(1000);
      expect(state.tick).toBe(0);
      space();
      // No tick is due in the first frame.
      next(50);
      next(50);
      expect(state.tick).toBe(4);
    });
  });

  describe('the raid timers (AC-APP-006.5)', () => {
    it('counts down with the mission, and stands still while it is paused', async () => {
      TestBed.overrideProvider(DEBUG_MODE, { useValue: true });
      const fixture = await open();
      resizeTo(400, 800);
      vi.useFakeTimers();
      let time = 0;
      nextFrame(time);
      /** Runs frames for this long, and lets the list read the mission. */
      const pass = (ms: number) => {
        for (let passed = 0; passed < ms; passed += 100) {
          nextFrame((time += 100));
          vi.advanceTimersByTime(100);
        }
        fixture.detectChanges();
      };
      const root = fixture.nativeElement as HTMLElement;
      const press = (testId: string) => {
        root.querySelector<HTMLElement>(`[data-testid="${testId}"]`)?.click();
        fixture.detectChanges();
      };
      const section = () =>
        root.querySelector('app-raid-timers')?.textContent.replace(/\s+/g, ' ').trim();
      const firstRaid = () =>
        root.querySelector('app-raid-timers li span')?.textContent.replace(/\s+/g, ' ').trim();

      press('debug-section-raids');
      expect(section()).toContain('Waiting for a substrate refinery');
      expect(firstRaid()).toBe('Raid 1, route 1: 2 rifle infantry, in 4:00');

      const state = rendered.at(-1)?.state;
      if (!state) throw new Error('no state');
      // On open ground near blue's start.
      placeBuilding(state, 'substrateRefinery', 'blue', 8, 28, { finished: true });
      pass(10_000);
      expect(section()).not.toContain('Waiting');
      expect(firstRaid()).toBe('Raid 1, route 1: 2 rifle infantry, in 3:51');

      press('pause-toggle');
      pass(10_000);
      expect(firstRaid()).toBe('Raid 1, route 1: 2 rifle infantry, in 3:51');
    });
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

  it('measures the time from opening to the first drawing only (AC-APP-002.2)', async () => {
    TestBed.overrideProvider(DEBUG_MODE, { useValue: true });
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const fixture = await open();
    now = 1300;
    resizeTo(400, 800);
    now = 5000;
    resizeTo(800, 400);
    vi.advanceTimersByTime(250);
    fixture.detectChanges();
    const start = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="debug-start"]',
    );
    expect(start?.textContent).toBe('300');
    fixture.destroy();
  });

  it('runs the script of a scenario after every tick, and applies its commands', async () => {
    scenario = STRESS;
    await open();
    resizeTo(400, 800);
    nextFrame(0);
    nextFrame(100);
    const state = rendered.at(-1)?.state;
    expect(state?.tick).toBe(2);
    // Its moving units have been ordered to the other end, which only the script does.
    expect(state?.units.filter(({ order }) => order?.type === 'move')).toHaveLength(40);
    // And it replaces units that fall later.
    const fighter = state?.units[40];
    if (!state || !fighter) throw new Error('no fighter');
    fighter.health = 0;
    nextFrame(200);
    expect(state.units).not.toContain(fighter);
    expect(state.units).toHaveLength(80);
  });

  describe('radio messages (REQ-STO-002)', () => {
    /** What Brandt says when the mission starts, and how long it takes to read. */
    const [text = ''] = story.arrivalFee.radio.missionStarted;
    const READ_MS = 3000 + 60 * text.length;

    const realScript = SCRIPTS['arrivalFee'];

    beforeEach(() => {
      SCRIPTS['arrivalFee'] = {
        goals: [[{ id: 'beaconReached', done: ({ tick }) => tick >= 10_000 }]],
        lost: () => false,
        triggers: [
          { name: 'missionStarted', when: () => true },
          { name: 'scoutAdvised', when: () => true },
        ],
      };
      scenario = {
        name: 'radio',
        map: TEST_MISSION.map,
        units: TEST_MISSION.units,
        guardGroups: TEST_MISSION.guardGroups ?? [],
        story: 'arrivalFee',
      };
    });

    afterEach(() => {
      if (realScript) SCRIPTS['arrivalFee'] = realScript;
    });

    async function openMission(speed: DebugSpeed = 1) {
      TestBed.inject(DebugSettings).speed.set(speed);
      const fixture = await open();
      resizeTo(400, 800);
      let time = 0;
      const next = (elapsedMs: number) => {
        nextFrame((time += elapsedMs));
        fixture.detectChanges();
      };
      /** Frames of 100 ms, as long as asked for. */
      const wait = (ms: number) => {
        for (let left = ms; left > 0; left -= 100) next(Math.min(100, left));
      };
      next(0);
      const root = fixture.nativeElement as HTMLElement;
      const canvas = root.querySelector('canvas');
      if (!canvas) throw new Error('no canvas');
      canvas.setPointerCapture = () => undefined;
      const tap = (x: number, y: number) =>
        ['pointerdown', 'pointerup'].forEach((type) =>
          canvas.dispatchEvent(
            new PointerEvent(type, { pointerId: 1, pointerType: 'touch', clientX: x, clientY: y }),
          ),
        );
      const message = () =>
        root.querySelector('[data-testid="notice-info"]')?.textContent.replace(/\s+/g, ' ').trim();
      const pause = () =>
        root.querySelector<HTMLButtonElement>('[data-testid="pause-toggle"]')?.click();
      return { fixture, next, wait, tap, message, pause };
    }

    it('go back to the dialog with Escape, and the mission stays paused (D-29.7)', async () => {
      const { next, tap, pause, fixture } = await openMission();
      const root = fixture.nativeElement as HTMLElement;
      next(50);
      tap(200, 480);
      next(400);
      const selected = new Set(rendered.at(-1)?.selected);
      expect(selected.size).toBe(1);
      pause();
      fixture.detectChanges();
      root.querySelector<HTMLButtonElement>('[data-testid="pause-messages"]')?.click();
      fixture.detectChanges();
      expect(root.querySelector('app-message-history')).not.toBeNull();
      pressEscape(fixture);
      expect(root.querySelector('app-message-history')).toBeNull();
      expect(fixture.componentInstance['paused']()).toBe(true);
      next(50);
      expect(rendered.at(-1)?.selected).toEqual(selected);
    });

    it.each(DEBUG_SPEEDS)(
      'come one after another in real time, at speed %s (AC-STO-002.3, 002.4)',
      async (speed) => {
        const { next, wait, message } = await openMission(speed);
        // The first tick, and the first frame that shows the message.
        next(50 / speed);
        expect(message()).toBe(`Ilse Brandt ${text}`);
        wait(READ_MS - 1);
        expect(message()).toContain('Ilse Brandt');
        next(1);
        expect(message()).toContain('Anselm Dietz');
      },
    );

    it('stay while the mission is paused (AC-STO-002.4)', async () => {
      const { next, wait, message, pause } = await openMission();
      next(50);
      pause();
      wait(READ_MS * 2);
      expect(message()).toContain('Ilse Brandt');
      pause();
      wait(READ_MS + 100);
      expect(message()).toContain('Anselm Dietz');
    });

    it('leave the mission, the view and the selection alone (AC-STO-002.2)', async () => {
      const { next, tap, message } = await openMission();
      const camera = lastCamera();
      // The tank, two tiles below the middle of the screen.
      tap(200, 480);
      next(10);
      const selected = [...(rendered.at(-1)?.selected ?? [])];
      expect(selected).toHaveLength(1);
      expect(message()).toBeUndefined();
      next(50);
      next(50);
      expect(message()).toContain('Ilse Brandt');
      expect(lastCamera()).toEqual(camera);
      expect([...(rendered.at(-1)?.selected ?? [])]).toEqual(selected);
      // The mission goes on, and takes orders.
      expect(rendered.at(-1)?.state.tick).toBe(2);
      tap(320, 600);
      next(10);
      expect(rendered.at(-1)?.marks).toMatchObject([{ kind: 'move' }]);
    });

    it('let the mission end when the last one was read (D-34.8)', async () => {
      const script = SCRIPTS['arrivalFee'];
      if (!script) throw new Error('no script');
      SCRIPTS['arrivalFee'] = {
        ...script,
        goals: [[{ id: 'beaconReached', done: () => true }]],
        triggers: [],
      };
      const { next, wait } = await openMission();
      const state = rendered.at(-1)?.state;
      next(50);
      wait(4000);
      expect(state?.result).toBeUndefined();
      // Two messages, both read well before the 30 seconds are over.
      wait(14_000);
      expect(state?.result?.outcome).toBe('won');
    });
  });

  it('starts with the research and boosts it is given (AC-HUB-006.3)', async () => {
    const fixture = TestBed.createComponent(MissionScreen);
    fixture.componentRef.setInput('scenario', scenario);
    fixture.componentRef.setInput('balance', VALUES.statements.openingBalance);
    fixture.componentRef.setInput('bonuses', ['strongerWalls', 'supplyHack']);
    await fixture.whenStable();
    resizeTo(400, 800);
    expect(rendered.at(-1)?.state.bonuses).toEqual(['strongerWalls', 'supplyHack']);
  });

  it('starts with the hub buildings it is given, and ends the countdown on the button (REQ-WAR-003)', async () => {
    const fixture = TestBed.createComponent(MissionScreen);
    fixture.componentRef.setInput('scenario', RUN_ON_THE_BANK);
    fixture.componentRef.setInput('balance', VALUES.statements.openingBalance);
    fixture.componentRef.setInput('hubBuildings', ['clinic']);
    fixture.componentRef.setInput('atOnce', true);
    await fixture.whenStable();
    resizeTo(400, 800);
    const state = rendered.at(-1)?.state;
    expect(state?.buildings.map(({ type }) => type)).toContain('clinic');
    expect(state?.buildings.map(({ type }) => type)).not.toContain('market');
    for (let time = 0; time <= 300; time += 50) nextFrame(time);
    await fixture.whenStable();
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '[data-testid="goal-end"]',
    );
    expect(button).not.toBeNull();
    button?.click();
    for (let time = 350; time <= 500; time += 50) nextFrame(time);
    expect(state?.story?.happened['cityPrepared']).not.toBeNull();
  });

  it('starts the practice battle with none (AC-HUB-006.5)', async () => {
    await open();
    resizeTo(400, 800);
    expect(rendered.at(-1)?.state.bonuses).toEqual([]);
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

  describe('the end of a story mission (REQ-STO-004)', () => {
    /** Opens mission 1, at the balance that is given, with what ends it at once. */
    async function openStory(
      balance: number = VALUES.statements.openingBalance,
      scenario: Scenario = ARRIVAL_FEE,
      missionNumber?: number,
    ) {
      const fixture = TestBed.createComponent(MissionScreen);
      if (missionNumber) fixture.componentRef.setInput('missionNumber', missionNumber);
      fixture.componentRef.setInput('scenario', scenario);
      fixture.componentRef.setInput('balance', balance);
      await fixture.whenStable();
      fixture.detectChanges();
      resizeTo(400, 800);
      nextFrame(0);
      fixture.detectChanges();
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[data-testid="goal-start"]')
        ?.click();
      // The mission goes on from the time of this frame.
      nextFrame(0);
      const state = rendered.at(-1)?.state;
      if (!state?.story) throw new Error('no story');
      const root = fixture.nativeElement as HTMLElement;
      const text = (id: string) => root.querySelector(`[data-testid="${id}"]`)?.textContent.trim();
      let time = 0;
      const settle = () => {
        nextFrame((time += 100));
        fixture.detectChanges();
      };
      /** Lets the last words be over, as if they were heard. */
      const win = () => {
        if (state.story) state.story.endsAt = state.tick;
        settle();
      };
      const lose = () => {
        for (const unit of state.units) if (unit.faction === 'blue') unit.health = 0;
        settle();
      };
      return { fixture, root, state, text, win, lose };
    }

    it('shows the statement of a won mission in place of the result', async () => {
      const { root, state, text, win } = await openStory();
      win();
      expect(state.result?.outcome).toBe('won');
      expect(root.querySelector('app-result-screen')).toBeNull();
      expect(text('statement-old')).toContain('96,400');
      expect(root.querySelector('.interface-layer')?.hasAttribute('inert')).toBe(true);
      expect(root.querySelector('[data-testid="pause-toggle"]')).toBeNull();
    });

    it('plays and bills a mission by its number in the campaign (AC-WAR-005.2, 005.4)', async () => {
      const played = async (missionNumber?: number) => {
        const { fixture, state, win } = await openStory(460_000, RUN_ON_THE_BANK, missionNumber);
        const charges: string[] = [];
        fixture.componentInstance.won.subscribe(({ statement }) =>
          charges.push(...statement.lines.map(({ charge }) => charge)),
        );
        win();
        return {
          shield: state.canMake.units.includes('shieldCarrier'),
          bonus: charges.includes('victoryBonus'),
          pay: charges.includes('pay'),
        };
      };
      expect(await played()).toEqual({ shield: false, bonus: true, pay: true });
      expect(await played(6)).toEqual({ shield: false, bonus: true, pay: true });
      expect(await played(7)).toEqual({ shield: true, bonus: false, pay: true });
    });

    it('has the statement of mission 6 after the harder Collateral (REQ-WAR-004)', async () => {
      const paid = async (scenario: Scenario) => {
        const { fixture, win } = await openStory(431_165, scenario);
        let pay = 0;
        fixture.componentInstance.won.subscribe(
          ({ statement }) =>
            (pay = statement.lines.find(({ charge }) => charge === 'pay')?.amount ?? 0),
        );
        win();
        return pay;
      };
      const { missions, harderMissions } = VALUES.statements;
      expect(await paid(COLLATERAL)).toBe(-missions.collateral.pay);
      expect(await paid(COLLATERAL_HARDER)).toBe(-harderMissions.collateral.pay);
    });

    it('does not pause with Escape, and keeps the statement (AC-MIS-004.5)', async () => {
      const { fixture, root, win } = await openStory();
      win();
      pressEscape(fixture);
      expect(fixture.componentInstance['paused']()).toBe(false);
      expect(root.querySelector('app-statement-screen')).not.toBeNull();
    });

    it('bills from the balance it is given', async () => {
      const { text, win } = await openStory(123_450);
      win();
      expect(text('statement-old')).toContain('123,450');
    });

    it('hands over the bill once, before it shows (AC-SAV-001.1)', async () => {
      const { fixture, root, win } = await openStory(123_450);
      const bills: { oldBalance: number; shown: boolean }[] = [];
      fixture.componentInstance.won.subscribe(({ statement, destroyed }) => {
        fixture.detectChanges();
        const { oldBalance } = statement;
        expect(destroyed).toEqual([]);
        bills.push({ oldBalance, shown: !!root.querySelector('app-statement-screen') });
      });
      win();
      win();
      expect(bills).toEqual([{ oldBalance: 123_450, shown: false }]);
      expect(root.querySelector('app-statement-screen')).not.toBeNull();
    });

    it('hands over which hub buildings were destroyed (AC-HUB-012.1)', async () => {
      const { fixture } = await openStory();
      const destroyed: (readonly string[])[] = [];
      fixture.componentInstance.won.subscribe((won) => destroyed.push(won.destroyed));
      fixture.componentInstance['end']({
        outcome: 'won',
        ticks: 1200,
        flares: 0,
        unitsLost: 0,
        enemiesDestroyed: 0,
        hubBuildingsDestroyed: ['market'],
      });
      expect(destroyed).toEqual([['market']]);
    });

    it('leaves the mission from the statement', async () => {
      const { fixture, root, win } = await openStory();
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      let left = 0;
      fixture.componentInstance.left.subscribe(() => left++);
      win();
      vi.advanceTimersByTime(PRESS_DELAY_MS);
      fixture.detectChanges();
      root.querySelector<HTMLButtonElement>('[data-testid="statement-done"]')?.click();
      expect(left).toBe(1);
    });

    it('shows what was said about a lost mission, and no statement (AC-STO-004.6)', async () => {
      const { fixture, root, text, lose } = await openStory();
      let won = 0;
      fixture.componentInstance.won.subscribe(() => won++);
      lose();
      expect(won).toBe(0);
      expect(root.querySelector('app-statement-screen')).toBeNull();
      expect(text('result-outcome')).toBe('Mission lost');
      expect(text('result-message')).toBe(story.arrivalFee.radio.missionLost[0]);
      expect(text('result-leave')).toBe('Back to the briefing');
    });
  });

  describe('pausing (REQ-MIS-004)', () => {
    let visibility: DocumentVisibilityState;

    beforeEach(() => {
      visibility = 'visible';
      vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
    });

    async function openMission() {
      const fixture = await open();
      resizeTo(400, 800);
      let time = 0;
      /** Runs a frame and lets the interface follow the mission. */
      const settle = (elapsedMs = 100) => {
        nextFrame((time += elapsedMs));
        fixture.detectChanges();
      };
      nextFrame(0);
      const root = fixture.nativeElement as HTMLElement;
      const canvas = root.querySelector('canvas');
      if (!canvas) throw new Error('no canvas');
      canvas.setPointerCapture = () => undefined;
      const send = (type: string, x: number, y: number) =>
        canvas.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 1,
            pointerType: 'touch',
            clientX: x,
            clientY: y,
            button: type === 'pointermove' ? -1 : 0,
          }),
        );
      const tap = (x: number, y: number) =>
        ['pointerdown', 'pointerup'].forEach((type) => send(type, x, y));
      const button = (name: string) =>
        root.querySelector<HTMLButtonElement>(`[data-testid="pause-${name}"]`);
      const press = (name: string) => {
        button(name)?.click();
        fixture.detectChanges();
      };
      const space = () => {
        for (const type of ['keydown', 'keyup']) {
          window.dispatchEvent(new KeyboardEvent(type, { code: 'Space' }));
        }
        fixture.detectChanges();
      };
      const show = (next: DocumentVisibilityState) => {
        visibility = next;
        document.dispatchEvent(new Event('visibilitychange'));
        fixture.detectChanges();
      };
      const onWindow = (type: 'blur' | 'focus') => {
        window.dispatchEvent(new Event(type));
        fixture.detectChanges();
      };
      const state = rendered.at(-1)?.state;
      const tank = state?.units.find(({ type }) => type === 'mainTank');
      if (!state || !tank) throw new Error('no tank');
      return { fixture, state, tank, settle, send, tap, button, press, space, show, onWindow };
    }

    it('stops the ticks with the button and continues them with it (AC-MIS-004.1)', async () => {
      const { state, settle, press, button } = await openMission();
      settle();
      expect(state.tick).toBe(2);
      press('toggle');
      expect(button('toggle')?.textContent.trim()).toBe('Continue');
      for (let i = 0; i < 20; i++) settle(1000);
      expect(state.tick).toBe(2);
      press('toggle');
      expect(button('toggle')?.textContent.trim()).toBe('Pause');
      // The long pause isn't caught up on.
      settle();
      expect(state.tick).toBe(2);
      settle();
      expect(state.tick).toBe(4);
    });

    it('pauses and continues with the space bar (AC-MIS-004.1)', async () => {
      const { state, settle, space } = await openMission();
      space();
      settle(1000);
      expect(state.tick).toBe(0);
      space();
      settle();
      settle();
      expect(state.tick).toBe(2);
    });

    it('pauses and continues with Escape when nothing is selected (AC-MIS-004.5)', async () => {
      const { fixture, state, settle, button } = await openMission();
      pressEscape(fixture);
      expect(button('toggle')?.textContent.trim()).toBe('Continue');
      settle(1000);
      expect(state.tick).toBe(0);
      pressEscape(fixture);
      expect(button('toggle')?.textContent.trim()).toBe('Pause');
      settle();
      settle();
      expect(state.tick).toBe(2);
    });

    it('pauses once while Escape is held down (AC-MIS-004.5)', async () => {
      const { fixture, button } = await openMission();
      pressEscape(fixture);
      pressEscape(fixture, { repeat: true });
      expect(button('toggle')?.textContent.trim()).toBe('Continue');
    });

    it('clears the selection with Escape before it continues (D-29.7)', async () => {
      const { fixture, tank, press, settle, tap, button } = await openMission();
      press('toggle');
      tap(200, 480);
      settle(400);
      expect(rendered.at(-1)?.selected).toEqual(new Set([tank.id]));
      pressEscape(fixture);
      settle();
      expect(rendered.at(-1)?.selected.size).toBe(0);
      expect(button('toggle')?.textContent.trim()).toBe('Continue');
      pressEscape(fixture);
      expect(button('toggle')?.textContent.trim()).toBe('Pause');
    });

    it('goes back from the question with Escape, and leaves the selection and the pause (D-29.7)', async () => {
      const { fixture, tank, press, settle, tap, button } = await openMission();
      press('toggle');
      tap(200, 480);
      settle(400);
      press('leave');
      settle();
      expect(document.activeElement).toBe(button('cancel'));
      pressEscape(fixture);
      settle();
      expect(button('confirm')).toBeNull();
      expect(button('leave')).not.toBeNull();
      expect(document.activeElement).toBe(button('toggle'));
      expect(button('toggle')?.textContent.trim()).toBe('Continue');
      expect(rendered.at(-1)?.selected).toEqual(new Set([tank.id]));
    });

    it.each([false, true])(
      "does nothing with Escape while a notification's dialog shows, paused before: %s",
      async (paused) => {
        const { fixture, press, button } = await openMission();
        const { notifications } = fixture.componentInstance as unknown as {
          notifications: Notifications;
        };
        notifications.post({
          urgency: 'info',
          text: 'In short',
          more: { title: 'Story', text: 'At length' },
        });
        if (paused) press('toggle');
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        root.querySelector<HTMLButtonElement>('[data-testid="notice-open"]')?.click();
        fixture.detectChanges();
        pressEscape(fixture);
        expect(fixture.componentInstance['paused']()).toBe(paused);
        expect(root.querySelector('[aria-modal="true"]')).not.toBeNull();
        root.querySelector<HTMLButtonElement>('[data-testid="goal-start"]')?.click();
        fixture.detectChanges();
        expect(button('toggle')?.textContent.trim()).toBe(paused ? 'Continue' : 'Pause');
      },
    );

    it('lets the view be moved by dragging and with keys (AC-MIS-004.2)', async () => {
      const { press, settle, send } = await openMission();
      press('toggle');
      settle();
      const before = lastCamera()?.centre.x ?? 0;
      send('pointerdown', 300, 400);
      send('pointermove', 200, 400);
      send('pointerup', 200, 400);
      settle();
      const dragged = lastCamera()?.centre.x ?? 0;
      expect(dragged).toBeGreaterThan(before);
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
      settle();
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD' }));
      expect(lastCamera()?.centre.x).toBeGreaterThan(dragged);
    });

    it('selects a unit and marks an order, which is carried out on continuing (AC-MIS-004.2)', async () => {
      const { state, tank, press, settle, tap } = await openMission();
      press('toggle');
      tap(200, 480);
      settle(400);
      expect(rendered.at(-1)?.selected).toEqual(new Set([tank.id]));
      tap(320, 600);
      settle();
      expect(rendered.at(-1)?.marks).toMatchObject([{ kind: 'move', x: 11.5, y: 37.5 }]);
      settle(5000);
      expect(tank.order).toBeNull();
      expect(state.tick).toBe(0);
      press('toggle');
      // No tick is due in the first frame.
      settle();
      expect(tank.order).toBeNull();
      settle(50);
      expect(state.tick).toBe(1);
      expect(tank.order).toEqual({ type: 'move', x: 11.5, y: 37.5 });
    });

    it('stops the animations of units (AC-APP-005.4)', async () => {
      const { tank, press, settle, tap } = await openMission();
      const gone = () => {
        const frame = rendered.at(-1);
        return frame?.motion.distance(tank.id, frame.alpha) ?? 0;
      };
      settle();
      expect(gone()).toBe(0);
      tap(200, 480);
      settle(400);
      tap(320, 600);
      for (let i = 0; i < 20; i++) settle(50);
      const before = gone();
      expect(before).toBeGreaterThan(0);
      expect(rendered.at(-1)?.motion.moved(tank.id)).toBe(true);
      press('toggle');
      settle(5000);
      settle(5000);
      expect(gone()).toBeCloseTo(before);
      press('toggle');
      settle();
      for (let i = 0; i < 5; i++) settle(50);
      expect(gone()).toBeGreaterThan(before);
    });

    it('stops the animations of buildings (AC-APP-005.12)', async () => {
      const { press, settle } = await openMission();
      const turn = () => {
        const frame = rendered.at(-1);
        return frame?.buildingMotion?.turn('fuelPlant', 'blue', 0, frame.alpha) ?? NaN;
      };
      settle();
      const start = turn();
      for (let i = 0; i < 10; i++) settle(50);
      const before = turn();
      expect(before).toBeGreaterThan(start);
      press('toggle');
      settle(5000);
      settle(5000);
      expect(turn()).toBe(before);
      press('toggle');
      for (let i = 0; i < 5; i++) settle(50);
      expect(turn()).toBeGreaterThan(before);
    });

    it('leaves tyre marks behind a tank, and none while paused (AC-APP-005.6)', async () => {
      const { state, settle, tap, press } = await openMission();
      const tyres = () => rendered.at(-1)?.groundMarks?.tyres;
      settle();
      expect(tyres()?.length).toBe(0);
      tap(200, 480);
      settle(400);
      tap(320, 600);
      for (let i = 0; i < 20; i++) settle(50);
      const before = tyres()?.length ?? 0;
      expect(before).toBeGreaterThan(0);
      const { tick } = state;
      press('toggle');
      settle(5000);
      settle(5000);
      // Marks fade by this tick, so they stand still too.
      expect(state.tick).toBe(tick);
      expect(tyres()?.length).toBe(before);
    });

    it('holds shots and explosions still', async () => {
      const { state, tank, press, settle } = await openMission();
      createUnit(state, 'mobileCamp', 'red', tank.x + 3, tank.y);
      // The tank fires on the first tick.
      settle(60);
      const shots = () => rendered.at(-1)?.shots.map(({ ageMs }) => ageMs);
      const before = shots();
      expect(before).not.toHaveLength(0);
      press('toggle');
      settle(5000);
      expect(shots()).toEqual(before);
    });

    it('holds the gun of a tank where it jumped back to (AC-APP-005.5)', async () => {
      const { state, tank, press, settle } = await openMission();
      createUnit(state, 'mobileCamp', 'red', tank.x + 3, tank.y);
      // The tank fires on the first tick.
      settle(60);
      settle(50);
      const age = () => rendered.at(-1)?.recoil.ageOf(tank.id);
      expect(age()).toBeGreaterThan(0);
      const before = age();
      press('toggle');
      settle(5000);
      expect(age()).toBe(before);
    });

    it('holds the gun of a gun turret still, and starts anew after a restart', async () => {
      const { fixture, state, tank, press, settle } = await openMission();
      const x = Math.floor(tank.x) + 3;
      const y = Math.floor(tank.y);
      const turret = placeBuilding(state, 'gunTurret', 'blue', x, y, { finished: true });
      placeBuilding(state, 'fuelPlant', 'blue', x + 3, y, { finished: true });
      const enemy = createUnit(state, 'mobileCamp', 'red', x + 0.5, y + 4.5);
      const angle = () => rendered.at(-1)?.aim.angle(turret.id, 1) ?? 0;
      const idle = angle();
      settle(60);
      const turning = angle();
      expect(turning).not.toBeCloseTo(idle);
      press('toggle');
      settle(5000);
      settle(5000);
      expect(angle()).toBe(turning);
      press('toggle');
      for (let i = 0; i < 10; i++) settle(50);
      const towards = Math.atan2(enemy.y - turret.y - 0.5, enemy.x - turret.x - 0.5);
      expect(Math.cos(angle() - towards)).toBeCloseTo(1, 1);
      fixture.destroy();
      await open();
      resizeTo(400, 800);
      expect(rendered.at(-1)?.aim.has(turret.id)).toBe(false);
      expect(angle()).toBe(idle);
    });

    it('holds explosions still', async () => {
      const { tank, press, settle } = await openMission();
      tank.health = 0;
      settle(60);
      expect(rendered.at(-1)?.explosions).toHaveLength(1);
      press('toggle');
      settle(5000);
      expect(rendered.at(-1)?.explosions).toMatchObject([{ ageMs: 0 }]);
    });

    it('pauses when the page is hidden, and stays paused when shown again (AC-MIS-004.3)', async () => {
      const { state, button, settle, show } = await openMission();
      show('hidden');
      expect(button('toggle')?.textContent.trim()).toBe('Continue');
      settle(60_000);
      show('visible');
      settle(1000);
      expect(button('toggle')?.textContent.trim()).toBe('Continue');
      expect(state.tick).toBe(0);
    });

    it('does not continue a paused mission when the page is hidden (AC-MIS-004.3)', async () => {
      const { state, button, press, settle, show } = await openMission();
      press('toggle');
      show('hidden');
      show('visible');
      settle(1000);
      expect(button('toggle')?.textContent.trim()).toBe('Continue');
      expect(state.tick).toBe(0);
    });

    it('still shows an alert from just before the page was hidden (AC-MIS-004.3)', async () => {
      const { fixture, state, settle, show } = await openMission();
      const camp = state.units.find(({ type }) => type === 'mobileCamp');
      if (!camp) throw new Error('no camp');
      camp.x = camp.hold.x = 14.5;
      createUnit(state, 'rifleInfantry', 'red', 17.5, camp.y);
      const alerts = () =>
        (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="notice-alert"]')
          .length;
      settle(160);
      const before = alerts();
      expect(before).toBeGreaterThan(0);
      show('hidden');
      show('visible');
      settle(60_000);
      expect(alerts()).toBe(before);
    });

    it('pauses when the window loses the focus, and stays paused when it gets it back (AC-MIS-004.3)', async () => {
      const { state, button, settle, onWindow } = await openMission();
      onWindow('blur');
      expect(button('toggle')?.textContent.trim()).toBe('Continue');
      settle(60_000);
      onWindow('focus');
      settle(1000);
      expect(button('toggle')?.textContent.trim()).toBe('Continue');
      expect(state.tick).toBe(0);
    });

    it('does not continue a paused mission when the window gets the focus (AC-MIS-004.3)', async () => {
      const { state, button, press, settle, onWindow } = await openMission();
      press('toggle');
      onWindow('blur');
      onWindow('focus');
      settle(1000);
      expect(button('toggle')?.textContent.trim()).toBe('Continue');
      expect(state.tick).toBe(0);
    });

    it('does not pause when an element of the page loses the focus (AC-MIS-004.3)', async () => {
      const { state, button, settle } = await openMission();
      const toggle = button('toggle');
      if (!toggle) throw new Error('no button');
      // A blur doesn't bubble, so it reaches the window only if it is caught on the way.
      toggle.dispatchEvent(new Event('blur'));
      settle();
      expect(button('toggle')?.textContent.trim()).toBe('Pause');
      expect(state.tick).toBeGreaterThan(0);
    });

    it('stops listening to the window when it is destroyed', async () => {
      const { fixture } = await openMission();
      fixture.destroy();
      window.dispatchEvent(new Event('blur'));
      expect(fixture.componentInstance['paused']()).toBe(false);
    });

    for (const [choice, event] of [
      ['restart', 'restarted'],
      ['leave', 'left'],
    ] as const) {
      it(`says that the player chose to ${choice}, once confirmed (AC-MIS-004.4)`, async () => {
        const { fixture, press } = await openMission();
        const events: string[] = [];
        fixture.componentInstance[event].subscribe(() => events.push(event));
        press('toggle');
        press(choice);
        expect(events).toEqual([]);
        press('confirm');
        expect(events).toEqual([event]);
      });
    }
  });

  describe('the goal (AC-MIS-001.4)', () => {
    async function openGoal() {
      const fixture = await open({ goalOpen: true });
      resizeTo(400, 800);
      let time = 0;
      const settle = (elapsedMs = 100) => {
        nextFrame((time += elapsedMs));
        fixture.detectChanges();
      };
      nextFrame(0);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const find = (testId: string) =>
        root.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
      const state = rendered.at(-1)?.state;
      if (!state) throw new Error('no state');
      return { fixture, root, state, settle, find };
    }

    it('opens the mission paused, with the goal, and starts it when closed', async () => {
      const { root, state, settle, find } = await openGoal();
      expect(root.querySelector('app-mission-goal')?.textContent).toContain(
        "Set up a camp, survive El Mandato's raids and destroy its camp centre.",
      );
      for (let i = 0; i < 10; i++) settle(1000);
      expect(state.tick).toBe(0);
      find('goal-start')?.click();
      settle(0);
      expect(find('goal-start')).toBeNull();
      expect(find('pause-toggle')?.textContent.trim()).toBe('Pause');
      settle();
      settle();
      expect(state.tick).toBeGreaterThan(0);
    });

    it('is told in the new language when the language changes (AC-APP-007.1)', async () => {
      const { root, settle } = await openGoal();
      changeLanguage({ mission: { goals: { practiceBattle: 'Zbuduj obóz.' } } });
      settle(0);
      expect(root.querySelector('[data-testid="goal-text"]')?.textContent).toBe('Zbuduj obóz.');
    });

    it("is the first goal of a story mission, under the mission's name (AC-STO-003.6)", async () => {
      scenario = ARRIVAL_FEE;
      const { root, state, settle, find } = await openGoal();
      expect(root.querySelector('[data-testid="goal-title"]')?.textContent).toBe('Arrival fee');
      expect(root.querySelector('[data-testid="goal-text"]')?.textContent).toBe(
        'Reach the survey beacon',
      );
      settle(1000);
      expect(state.tick).toBe(0);
      find('goal-start')?.click();
      settle();
      settle();
      expect(state.tick).toBeGreaterThan(0);
    });

    it('is not shown again after pausing and continuing', async () => {
      const { fixture, find } = await openGoal();
      find('goal-start')?.click();
      fixture.detectChanges();
      find('pause-toggle')?.click();
      fixture.detectChanges();
      expect(find('goal-start')).toBeNull();
      find('pause-toggle')?.click();
      fixture.detectChanges();
      expect(find('goal-start')).toBeNull();
    });

    it('is left out of a development scenario, which runs at once', async () => {
      scenario = UNIT_GALLERY;
      const { find, state, settle } = await openGoal();
      expect(find('goal-start')).toBeNull();
      expect(find('pause-toggle')?.textContent.trim()).toBe('Pause');
      settle();
      settle();
      expect(state.tick).toBeGreaterThan(0);
    });

    /** What shows that only the goal can be used. */
    function expectOnlyGoal(root: HTMLElement) {
      const layer = root.querySelector('.interface-layer');
      expect(layer?.hasAttribute('inert')).toBe(true);
      expect(root.querySelector('app-mission-goal [data-testid="goal-start"]')).not.toBeNull();
      expect(layer?.querySelector('app-mission-goal')).toBeNull();
      expect(root.querySelector('app-pause-menu')).toBeNull();
    }

    it('leaves nothing but the goal to use, until it is closed (AC-MIS-001.5)', async () => {
      const { fixture, root, find } = await openGoal();
      expectOnlyGoal(root);
      find('goal-start')?.click();
      fixture.detectChanges();
      const layer = root.querySelector('.interface-layer');
      expect(layer?.hasAttribute('inert')).toBe(false);
      expect(root.querySelector('[data-testid="goal-start"]')).toBeNull();
      expect(find('pause-toggle')).not.toBeNull();
    });

    it('stays, with the mission paused, when the page is hidden', async () => {
      const visibility = vi.spyOn(document, 'visibilityState', 'get');
      const { fixture, root, state, settle } = await openGoal();
      for (const next of ['hidden', 'visible'] as const) {
        visibility.mockReturnValue(next);
        document.dispatchEvent(new Event('visibilitychange'));
        fixture.detectChanges();
      }
      settle(1000);
      expectOnlyGoal(root);
      expect(state.tick).toBe(0);
    });

    it('stays, with the mission paused, when the window loses the focus', async () => {
      const { fixture, root, state, settle } = await openGoal();
      for (const type of ['blur', 'focus'] as const) {
        window.dispatchEvent(new Event(type));
        fixture.detectChanges();
      }
      settle(1000);
      expectOnlyGoal(root);
      expect(state.tick).toBe(0);
    });

    it('takes no Escape and no keys that move the map, until it is closed', async () => {
      const { root, fixture, find, settle } = await openGoal();
      const press = (code: string) => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code }));
        settle(50);
        window.dispatchEvent(new KeyboardEvent('keyup', { code }));
      };
      const canvas = root.querySelector('canvas');
      const before = lastCamera();
      const tank = rendered.at(-1)?.state.units.find(({ type }) => type === 'mainTank');
      if (!canvas || !before || !tank) throw new Error('no canvas, camera or tank');
      canvas.setPointerCapture = () => undefined;
      // Sent straight to the canvas, past the cover, to have a selection that Escape would clear.
      for (const type of ['pointerdown', 'pointerup']) {
        canvas.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 1,
            pointerType: 'touch',
            clientX: (tank.x - before.centre.x) * before.zoom + 200,
            clientY: (tank.y - before.centre.y) * before.zoom + 400,
          }),
        );
      }
      for (const code of ['ArrowRight', 'ArrowDown', 'KeyD', 'KeyS', 'Escape']) press(code);
      expect(lastCamera()?.centre).toEqual(before.centre);
      expect(rendered.at(-1)?.selected.size).toBe(1);

      find('goal-start')?.click();
      fixture.detectChanges();
      press('KeyD');
      expect(lastCamera()?.centre.x).toBeGreaterThan(before.centre.x);
      press('Escape');
      expect(rendered.at(-1)?.selected.size).toBe(0);
    });

    it('takes no key while the settings cover it, and stays paused (AC-SET-001.2)', async () => {
      const { fixture, state, settle, find } = await openGoal();
      find('goal-start')?.click();
      fixture.detectChanges();
      let opened = 0;
      fixture.componentInstance.settingsOpened.subscribe(() => opened++);
      find('pause-toggle')?.click();
      fixture.detectChanges();
      find('pause-settings')?.click();
      expect(opened).toBe(1);
      const cover = (covered: boolean) => {
        fixture.componentRef.setInput('covered', covered);
        fixture.detectChanges();
      };
      cover(true);
      const before = lastCamera()?.centre;
      const tick = state.tick;
      const press = (code: string) => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true }));
        settle(50);
        window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true }));
      };
      for (const code of ['KeyD', 'ArrowDown', 'Space', 'Escape']) press(code);
      settle(1000);
      settle(1000);
      expect(lastCamera()?.centre).toEqual(before);
      expect(fixture.componentInstance['paused']()).toBe(true);
      expect(state.tick).toBe(tick);
      cover(false);
      press('Escape');
      expect(fixture.componentInstance['paused']()).toBe(false);
    });

    it('takes no Escape to continue the mission behind it (AC-MIS-004.5)', async () => {
      const { fixture, root, state, settle } = await openGoal();
      pressEscape(fixture);
      expect(fixture.componentInstance['paused']()).toBe(true);
      // The first frame after a pause runs no tick, whether it goes on or not.
      settle(1000);
      settle(1000);
      expectOnlyGoal(root);
      expect(state.tick).toBe(0);
    });

    it('has the focus on its button, so that Enter starts the mission', async () => {
      const { find } = await openGoal();
      expect(find('goal-start')).not.toBeNull();
      expect(document.activeElement).toBe(find('goal-start'));
    });
  });

  describe('the result (AC-MIS-003.3, 003.4)', () => {
    async function openMission() {
      const fixture = await open();
      resizeTo(400, 800);
      let time = 0;
      const settle = (elapsedMs = 100) => {
        nextFrame((time += elapsedMs));
        fixture.detectChanges();
      };
      nextFrame(0);
      const root = fixture.nativeElement as HTMLElement;
      const find = (testId: string) =>
        root.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
      const state = rendered.at(-1)?.state;
      if (!state) throw new Error('no state');
      return { fixture, root, state, settle, find };
    }

    const redCamp = (state: { buildings: { type: string; faction: string; health: number }[] }) => {
      const camp = state.buildings.find((b) => b.type === 'campCentre' && b.faction === 'red');
      if (!camp) throw new Error('no red camp');
      return camp;
    };

    it('shows nothing while the mission goes on', async () => {
      const { find, settle } = await openMission();
      settle();
      expect(find('result-outcome')).toBeNull();
    });

    it('stops the mission and shows a win, with the time and the counts', async () => {
      const { state, settle, find } = await openMission();
      settle();
      const enemy = state.units.find(({ faction }) => faction === 'red');
      if (!enemy) throw new Error('no enemy');
      enemy.health = 0;
      redCamp(state).health = 0;
      settle();
      expect(state.result?.outcome).toBe('won');
      expect(find('result-outcome')?.textContent.trim()).toBe('Mission won');
      expect(find('result-destroyed')?.textContent.trim()).toBe('1');
      expect(find('result-lost')?.textContent.trim()).toBe('0');
      expect(find('result-time')?.textContent.trim()).toMatch(/^0:\d\d$/);
      // Nothing goes on, however long the page runs, and no pause menu offers to continue.
      const at = state.tick;
      for (let i = 0; i < 10; i++) settle(1000);
      expect(state.tick).toBe(at);
      expect(find('pause-toggle')).toBeNull();
    });

    it('does not pause, and keeps the result, when the window loses the focus', async () => {
      const { fixture, root, state, settle, find } = await openMission();
      settle();
      const enemy = state.units.find(({ faction }) => faction === 'red');
      if (!enemy) throw new Error('no enemy');
      enemy.health = 0;
      redCamp(state).health = 0;
      settle();
      expect(find('result-outcome')?.textContent.trim()).toBe('Mission won');
      window.dispatchEvent(new Event('blur'));
      fixture.detectChanges();
      // The screen behind the result stays as it was, with its list of goals.
      expect(root.querySelector('app-goal-list')?.classList.contains('paused')).toBe(false);
      expect(find('result-outcome')?.textContent.trim()).toBe('Mission won');
    });

    it('does not pause with Escape, and keeps the result (AC-MIS-004.5)', async () => {
      const { fixture, state, settle, find } = await openMission();
      settle();
      for (const unit of state.units.filter((u) => u.type === 'mobileCamp')) unit.health = 0;
      settle();
      pressEscape(fixture);
      expect(fixture.componentInstance['paused']()).toBe(false);
      expect(find('result-outcome')?.textContent.trim()).toBe('Mission lost');
    });

    it('shows a loss', async () => {
      const { state, settle, find } = await openMission();
      for (const unit of state.units.filter((u) => u.type === 'mobileCamp')) unit.health = 0;
      settle();
      expect(find('result-outcome')?.textContent.trim()).toBe('Mission lost');
      expect(find('result-lost')?.textContent.trim()).toBe('1');
    });

    it('shows the explosions of the tick that decided it, and no more ticks', async () => {
      const { state, settle } = await openMission();
      redCamp(state).health = 0;
      const tank = state.units.find((u) => u.type === 'mainTank' && u.faction === 'blue');
      if (!tank) throw new Error('no tank');
      tank.health = 0;
      // A frame that runs several ticks: the first decides it.
      nextFrame(1000);
      expect(state.tick).toBeGreaterThan(0);
      const decidedAt = state.result?.ticks;
      expect(decidedAt).toBe(state.tick);
      expect(rendered.at(-1)?.explosions).toMatchObject([{ event: { id: tank.id } }]);
      settle(0);
    });

    it('leaves one scorch mark for a tank destroyed in the tick that decided it (AC-APP-005.6)', async () => {
      const { state, settle } = await openMission();
      redCamp(state).health = 0;
      const tank = state.units.find((u) => u.type === 'mainTank' && u.faction === 'blue');
      if (!tank) throw new Error('no tank');
      tank.health = 0;
      // A frame that runs several ticks: the first decides it.
      settle(1000);
      const scorches = rendered.at(-1)?.groundMarks?.scorches;
      expect(scorches?.length).toBe(1);
      expect(scorches?.at(0)).toMatchObject({ x: tank.x, y: tank.y });
    });

    it('ends the animations with the tick that decided it (AC-APP-005.4)', async () => {
      const { state, settle } = await openMission();
      const tank = state.units.find((u) => u.type === 'mainTank' && u.faction === 'blue');
      if (!tank) throw new Error('no tank');
      startTravel(tank, tank.x, tank.y + 5);
      const gone = () => rendered.at(-1)?.motion.distance(tank.id, 1) ?? 0;
      for (let i = 0; i < 8; i++) settle();
      const before = gone();
      const { x, y } = tank;
      expect(before).toBeGreaterThan(0);
      redCamp(state).health = 0;
      // A frame that runs several ticks: the first decides it.
      settle(1000);
      const step = Math.hypot(tank.x - x, tank.y - y);
      expect(step).toBeGreaterThan(0);
      expect(gone() - before).toBeCloseTo(step);
    });

    it('makes the interface behind it inert', async () => {
      const { root, state, settle } = await openMission();
      const layer = root.querySelector('.interface-layer');
      settle();
      expect(layer?.hasAttribute('inert')).toBe(false);
      redCamp(state).health = 0;
      settle();
      expect(layer?.hasAttribute('inert')).toBe(true);
      expect(layer?.querySelector('app-result-screen')).toBeNull();
    });

    it('offers to play again or return to the start screen, without asking again', async () => {
      for (const [choice, event] of [
        ['again', 'restarted'],
        ['leave', 'left'],
      ] as const) {
        const { fixture, state, settle, find } = await openMission();
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        redCamp(state).health = 0;
        settle();
        vi.advanceTimersByTime(PRESS_DELAY_MS);
        fixture.detectChanges();
        vi.useRealTimers();
        const events: string[] = [];
        fixture.componentInstance[event].subscribe(() => events.push(event));
        find(`result-${choice}`)?.click();
        expect(events).toEqual([event]);
        fixture.destroy();
      }
    });
  });
});
