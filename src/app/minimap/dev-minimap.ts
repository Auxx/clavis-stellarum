import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { type Building, placeBuilding } from '../../game/buildings/building';
import { radarWorks } from '../../game/buildings/radar';
import { bringFlareForward } from '../../game/economy/flares';
import { TICK_RATE } from '../../game/clock';
import { createMission, type MissionState } from '../../game/mission';
import { isBlocked } from '../../game/path/blocked-grid';
import { DEV_SCENARIOS } from '../../game/scenarios/dev-scenarios';
import { type Scenario, SCENARIOS } from '../../game/scenarios/scenario';
import { type BuildingType, VALUES } from '../../game/values';
import { CameraInput } from '../input/camera-input';
import { clampCamera, initialCamera, type Viewport } from '../render/camera';
import { CanvasRenderer } from '../render/canvas-renderer';
import { FrameLoop } from '../render/frame-loop';
import { FrameStats } from '../render/frame-stats';
import { Recoil } from '../render/recoil';
import type { FrameInput } from '../render/renderer';
import { TurretAim } from '../render/turret-aim';
import { UnitMotion } from '../render/unit-motion';
import { Minimap } from './minimap';
import { MinimapRings } from './minimap-view';

/** The mission or development scenario that the address asks for with `?minimap=name`. */
export function minimapScenarioOf(search: string): Scenario | undefined {
  const name = new URLSearchParams(search).get('minimap') ?? '';
  const scenarios = { ...SCENARIOS, ...DEV_SCENARIOS };
  return Object.hasOwn(scenarios, name) ? scenarios[name] : undefined;
}

/** How often the page shows the frame rate. */
const READ_MS = 500;
/** More than any scenario needs for a radar. */
const MOST_PLANTS = 8;

/** Puts a finished building of the player's on the nearest free place to its start. */
function addBuilding(state: MissionState, type: BuildingType): Building {
  const { map, blocked } = state;
  const { width, height } = VALUES.buildings[type].size;
  const isFree = (left: number, top: number) => {
    if (left < 0 || top < 0 || left + width > map.width || top + height > map.height) return false;
    for (let y = top; y < top + height; y++) {
      for (let x = left; x < left + width; x++) if (isBlocked(blocked, x, y)) return false;
    }
    return !state.units.some(
      ({ x, y }) => x > left - 1 && x < left + width + 1 && y > top - 1 && y < top + height + 1,
    );
  };
  const { x, y } = map.blueStart;
  const places = Array.from({ length: map.width * map.height }, (_, index) => ({
    x: index % map.width,
    y: Math.floor(index / map.width),
  }))
    .filter((place) => isFree(place.x, place.y))
    .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  const [place] = places;
  if (!place) throw new Error(`No room for a ${type}`);
  return placeBuilding(state, type, 'blue', place.x, place.y, { finished: true });
}

/**
 * A page for looking at the minimap over a mission that runs, with a radar in it, and for measuring
 * what it costs. Like the development scenarios, it is in the development build and in previews of
 * pull requests (D-10.5), and not in the production build.
 */
@Component({
  selector: 'app-dev-minimap',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Minimap],
  template: `
    <canvas #canvas></canvas>
    <div class="tools">
      @for (tool of tools; track tool.id) {
        <button
          type="button"
          class="button"
          [attr.data-testid]="'minimap-' + tool.id"
          (click)="tool.press()"
        >
          {{ tool.title }}
        </button>
      }
      <span data-testid="minimap-fps">{{ fps() }}</span>
    </div>
    @if (shown()) {
      <app-minimap #minimap [map]="state.map" />
    }
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      overflow: hidden;
    }

    canvas {
      display: block;
      width: 100%;
      height: 100%;
      touch-action: none;
    }

    .tools {
      position: absolute;
      /* The minimap of a high map reaches up to them. */
      z-index: 1;
      top: var(--safe-top);
      left: var(--safe-left);
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      padding: 0.5rem;
    }

    /* The sizes of the prototype. */
    app-minimap {
      position: absolute;
      right: 14px;
      bottom: 14px;
      width: 300px;
    }

    @media (max-width: 40rem) and (orientation: portrait) {
      app-minimap {
        right: 6px;
        bottom: 6px;
        width: calc(100% - 12px);
      }
    }
  `,
})
export class DevMinimap {
  protected readonly state = this.createState();
  protected readonly shown = signal(true);
  protected readonly fps = signal('');
  protected readonly tools = [
    { id: 'toggle', title: 'Minimap', press: () => this.shown.update((shown) => !shown) },
    { id: 'pause', title: 'Pause', press: () => this.pause() },
    { id: 'fog', title: 'Fog', press: () => (this.fogHidden = !this.fogHidden) },
    { id: 'attack', title: 'Attack', press: () => this.attack() },
    {
      id: 'flare',
      title: 'Flare',
      press: () => bringFlareForward(this.state, this.state.tick / TICK_RATE),
    },
    { id: 'fuel', title: 'Fuel', press: () => this.switchFuel() },
  ];
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly minimap = viewChild<Minimap>('minimap');
  private readonly destroyRef = inject(DestroyRef);
  private readonly rings = new MinimapRings('blue');
  private fogHidden = false;
  private loop: FrameLoop | undefined;
  private paused = false;

  constructor() {
    afterNextRender(() => this.run(this.canvas().nativeElement));
  }

  private createState(): MissionState {
    const scenario = minimapScenarioOf(window.location.search);
    if (!scenario) throw new Error('No such scenario');
    const state = createMission({ scenario, seed: 1 });
    addBuilding(state, 'radar');
    for (let plants = 0; plants < MOST_PLANTS && !radarWorks(state, 'blue'); plants++) {
      addBuilding(state, 'fuelPlant');
    }
    return state;
  }

  private pause(): void {
    this.paused = !this.paused;
    if (this.paused) this.loop?.pause();
    else this.loop?.resume();
  }

  /** Rings at the player's start, as if something there were under attack. */
  private attack(): void {
    const { x, y } = this.state.map.blueStart;
    const { tick } = this.state;
    const what = { kind: 'unit', id: 0, unitType: 'mainTank', faction: 'blue' } as const;
    this.rings.record({ events: [{ type: 'underAttack', ...what, x, y }], tick });
  }

  /** Has the player's fuel plants stop, or work again. */
  private switchFuel(): void {
    const plants = this.state.buildings.filter(
      ({ type, faction }) => type === 'fuelPlant' && faction === 'blue',
    );
    const finished = !plants.some((plant) => plant.finished);
    for (const plant of plants) plant.finished = finished;
  }

  private run(canvas: HTMLCanvasElement): void {
    const { state, rings } = this;
    const { map } = state;
    const scenario = minimapScenarioOf(window.location.search);
    const renderer = new CanvasRenderer(canvas);
    const motion = new UnitMotion();
    const aim = new TurretAim();
    const stats = new FrameStats();
    const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame: FrameInput | undefined;
    let readAge = 0;
    const input = new CameraInput(canvas, map, (change) => {
      if (frame) frame.camera = change(frame.camera);
    });
    const resize = (viewport: Viewport) => {
      renderer.resize(viewport.width, viewport.height, window.devicePixelRatio);
      const camera = frame
        ? { ...frame.camera, viewport }
        : initialCamera(viewport, { x: map.blueStart.x, y: map.blueStart.y });
      frame ??= {
        camera,
        state,
        alpha: 0,
        marks: [],
        shots: [],
        explosions: [],
        motion,
        recoil: new Recoil(),
        aim,
        box: undefined,
        selected: new Set(),
      };
      frame.camera = clampCamera(camera, map);
      renderer.render(frame);
    };
    const loop = new FrameLoop(
      state,
      (alpha, elapsedMs) => {
        if (!frame) return;
        input.update(elapsedMs);
        frame.alpha = alpha;
        frame.fogHidden = this.fogHidden;
        frame.lessMotion = lessMotion.matches;
        renderer.render(frame);
        this.minimap()?.draw(frame, rings, elapsedMs);
        readAge += elapsedMs;
        if (readAge < READ_MS) return;
        readAge = 0;
        this.fps.set(stats.read(performance.now()).fps.toFixed(1));
      },
      undefined,
      stats,
      undefined,
      () => {
        motion.record(state.units);
        aim.record(state, 'blue', this.fogHidden);
        rings.record(state);
        for (const command of scenario?.script?.(state) ?? []) loop.send(command);
      },
    );
    this.loop = loop;
    for (const command of scenario?.script?.(state) ?? []) loop.send(command);
    const observer = new ResizeObserver(([entry]) => {
      const { width = 0, height = 0 } = entry?.contentRect ?? {};
      // Under the tools, as under the top bar of a mission.
      if (width > 0 && height > 0) resize({ width, height, top: 44 });
    });
    observer.observe(canvas);
    loop.start();
    this.destroyRef.onDestroy(() => {
      loop.stop();
      input.disconnect();
      observer.disconnect();
    });
  }
}
