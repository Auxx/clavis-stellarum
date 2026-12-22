import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  inject,
  InjectionToken,
  viewChild,
} from '@angular/core';
import { createMission } from '../../game/mission';
import { DEV_SCENARIOS } from '../../game/scenarios/dev-scenarios';
import type { Scenario } from '../../game/scenarios/scenario';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { ActionBar } from '../hud/action-bar';
import { DEBUG_MODE, DebugOverlay } from '../hud/debug-overlay';
import { DeployBar } from '../hud/deploy-preview';
import { type HudSnapshot, HudState, homeOf } from '../hud/hud-state';
import { CameraInput } from '../input/camera-input';
import { MissionInput } from '../input/mission-input';
import { clampCamera, initialCamera, roundZoom, type Viewport } from '../render/camera';
import { CanvasRenderer } from '../render/canvas-renderer';
import { FrameLoop } from '../render/frame-loop';
import { FrameStats } from '../render/frame-stats';
import type { FrameInput, Renderer } from '../render/renderer';
import { Shots } from '../render/shots';

/** Creates what draws the mission, so that it can be replaced (A-1.4). */
export const RENDERER_FACTORY = new InjectionToken<(canvas: HTMLCanvasElement) => Renderer>(
  'RENDERER_FACTORY',
  { providedIn: 'root', factory: () => (canvas) => new CanvasRenderer(canvas) },
);

/**
 * The scenario named by `?scenario=name`, or the test mission. The production build
 * replaces the development scenarios with none (see `angular.json`).
 */
function chooseScenario(search: string): Scenario {
  const name = new URLSearchParams(search).get('scenario') ?? '';
  const development = Object.hasOwn(DEV_SCENARIOS, name) ? DEV_SCENARIOS[name] : undefined;
  return development ?? TEST_MISSION;
}

const EMPTY_HUD: HudSnapshot = {
  hasSelection: false,
  boxNext: false,
  home: undefined,
  deploy: 'none',
  deployFits: false,
};

/** The canvas fills the window; the interface layer sits on top of it. */
@Component({
  selector: 'app-mission-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ActionBar, DebugOverlay, DeployBar],
  template: `
    <canvas #canvas></canvas>
    <div class="interface-layer">
      @if (stats) {
        <app-debug-overlay [stats]="stats" />
      }
      <app-deploy-bar
        [stage]="hud.deploy()"
        [fits]="hud.deployFits()"
        (start)="actions?.startDeploy()"
        (confirm)="actions?.confirmDeploy()"
        (dismiss)="actions?.cancelDeploy()"
      />
      <app-action-bar
        [hasSelection]="hud.hasSelection()"
        [boxNext]="hud.boxNext()"
        (clear)="actions?.clear()"
        (stop)="actions?.stop()"
        (box)="actions?.box()"
        (home)="actions?.home()"
      />
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      display: block;
      overflow: hidden;
    }

    canvas {
      display: block;
      width: 100%;
      height: 100%;
      /* The page's own touch-action doesn't stop panning inside this element. */
      touch-action: none;
      /* A long press draws a box, and must not select text or open a menu. */
      user-select: none;
      -webkit-touch-callout: none;
    }

    /* Lets pointer events through to the canvas. styles.css excepts its buttons. */
    .interface-layer {
      position: absolute;
      inset: 0;
      padding: var(--safe-top) var(--safe-right) var(--safe-bottom) var(--safe-left);
      pointer-events: none;
    }
  `,
})
export class MissionScreen {
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly createRenderer = inject(RENDERER_FACTORY);
  private readonly destroyRef = inject(DestroyRef);
  /** Measured only for the debug overlay. */
  protected readonly stats = inject(DEBUG_MODE) ? new FrameStats() : undefined;
  /** What the buttons show, a few times a second. Empty until the mission has started. */
  protected readonly hud = new HudState(() => this.readHud?.() ?? EMPTY_HUD);
  /** What the buttons do. Exists once the mission has started. */
  protected actions:
    | {
        clear(): void;
        stop(): void;
        box(): void;
        home(): void;
        startDeploy(): void;
        confirmDeploy(): void;
        cancelDeploy(): void;
      }
    | undefined;
  private readHud: (() => HudSnapshot) | undefined;

  constructor() {
    afterNextRender(() => this.run(this.canvas().nativeElement));
  }

  /** Starts the mission and shows it on the canvas until the screen is destroyed. */
  private run(canvas: HTMLCanvasElement): void {
    const state = createMission({
      scenario: chooseScenario(window.location.search),
      seed: Math.floor(Math.random() * 2 ** 32),
    });
    const { map } = state;
    const renderer = this.createRenderer(canvas);
    const shots = new Shots();
    // Exists once the canvas has a size, and is reused for every frame.
    let frame: FrameInput | undefined;
    let pixelRatio = 0;
    const missionInput = new MissionInput(
      () => frame,
      (command) => loop.send(command),
    );

    const resize = (viewport: Viewport): FrameInput => {
      pixelRatio = window.devicePixelRatio;
      renderer.resize(viewport.width, viewport.height, pixelRatio);
      const camera = frame
        ? { ...frame.camera, viewport }
        : initialCamera(viewport, { x: map.blueStart.x + 0.5, y: map.blueStart.y + 0.5 });
      frame ??= {
        camera,
        state,
        alpha: 0,
        marks: missionInput.marks.current,
        shots: shots.current,
        box: undefined,
        selected: missionInput.selection.ids(),
      };
      frame.camera = clampCamera(roundZoom(camera, pixelRatio), map);
      return frame;
    };

    const input = new CameraInput(
      canvas,
      map,
      (change) => {
        if (frame) frame.camera = change(frame.camera);
      },
      (intent) => {
        missionInput.handle(intent);
        // Turns the box button off at once, so that a press does what the button shows.
        if (intent.type === 'boxEnd') this.hud.refresh();
      },
    );

    this.readHud = () => ({
      hasSelection: missionInput.selection.ids().size > 0,
      boxNext: input.boxNext,
      // The player is blue for now.
      home: homeOf(state, 'blue'),
      deploy: missionInput.deployStage(),
      deployFits: missionInput.deployFits(),
    });
    this.actions = {
      clear: () => {
        missionInput.clearSelection();
        this.hud.refresh();
      },
      stop: () => missionInput.stop(),
      box: () => {
        input.boxNext = !input.boxNext;
        this.hud.refresh();
      },
      startDeploy: () => {
        missionInput.startDeploy();
        this.hud.refresh();
      },
      confirmDeploy: () => {
        missionInput.confirmDeploy();
        this.hud.refresh();
      },
      cancelDeploy: () => {
        missionInput.cancelDeploy();
        this.hud.refresh();
      },
      home: () => {
        // The camp may have moved since the last reading.
        this.hud.refresh();
        const home = this.hud.home();
        if (!frame || !home) return;
        frame.camera = clampCamera({ ...frame.camera, centre: home }, map);
      },
    };

    const draw = (alpha: number, elapsedMs: number) => {
      if (!frame) return;
      input.update(elapsedMs);
      missionInput.update(elapsedMs);
      shots.update(elapsedMs);
      // Can change without the size changing, when the window moves to another screen.
      if (window.devicePixelRatio !== pixelRatio) resize(frame.camera.viewport);
      frame.alpha = alpha;
      frame.box = missionInput.box;
      frame.selected = missionInput.selection.ids();
      frame.footprint = missionInput.footprint();
      this.hud.update(elapsedMs);
      renderer.render(frame);
    };
    const loop = new FrameLoop(state, draw, undefined, this.stats, undefined, () =>
      shots.record(state.events),
    );

    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width === 0 || height === 0) return;
      // Drawn at once: resizing clears the canvas, and the browser shows it before
      // the next frame of the loop.
      renderer.render(resize({ width, height }));
    });

    observer.observe(canvas);
    loop.start();
    this.destroyRef.onDestroy(() => {
      loop.stop();
      input.disconnect();
      missionInput.disconnect();
      observer.disconnect();
    });
  }
}
