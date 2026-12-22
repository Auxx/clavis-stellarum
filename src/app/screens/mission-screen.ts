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
import { loadMap } from '../../game/map/load-map';
import { TEST_MAP } from '../../game/map/test-map';
import { createMission } from '../../game/mission';
import { VALUES } from '../../game/values';
import { CameraInput } from '../input/camera-input';
import { clampCamera, initialCamera, roundZoom, type Viewport } from '../render/camera';
import { CanvasRenderer } from '../render/canvas-renderer';
import { FrameLoop } from '../render/frame-loop';
import type { FrameInput, Renderer } from '../render/renderer';

/** Creates what draws the mission, so that it can be replaced (A-1.4). */
export const RENDERER_FACTORY = new InjectionToken<(canvas: HTMLCanvasElement) => Renderer>(
  'RENDERER_FACTORY',
  { providedIn: 'root', factory: () => (canvas) => new CanvasRenderer(canvas) },
);

/** The canvas fills the window; the interface layer sits on top of it. */
@Component({
  selector: 'app-mission-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #canvas></canvas>
    <div class="interface-layer"></div>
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

  constructor() {
    afterNextRender(() => this.run(this.canvas().nativeElement));
  }

  /** Starts the mission and shows it on the canvas until the screen is destroyed. */
  private run(canvas: HTMLCanvasElement): void {
    const state = createMission({
      map: loadMap(TEST_MAP, VALUES.economy.substratePerFieldTile),
      seed: Math.floor(Math.random() * 2 ** 32),
    });
    const { map } = state;
    const renderer = this.createRenderer(canvas);
    // Exists once the canvas has a size, and is reused for every frame.
    let frame: FrameInput | undefined;
    let pixelRatio = 0;

    const resize = (viewport: Viewport): FrameInput => {
      pixelRatio = window.devicePixelRatio;
      renderer.resize(viewport.width, viewport.height, pixelRatio);
      const camera = frame
        ? { ...frame.camera, viewport }
        : initialCamera(viewport, { x: map.blueStart.x + 0.5, y: map.blueStart.y + 0.5 });
      frame ??= { camera, state, alpha: 0 };
      frame.camera = clampCamera(roundZoom(camera, pixelRatio), map);
      return frame;
    };

    const input = new CameraInput(canvas, map, (change) => {
      if (frame) frame.camera = change(frame.camera);
    });

    const loop = new FrameLoop(state, (alpha, elapsedMs) => {
      if (!frame) return;
      input.update(elapsedMs);
      // Can change without the size changing, when the window moves to another screen.
      if (window.devicePixelRatio !== pixelRatio) resize(frame.camera.viewport);
      frame.alpha = alpha;
      renderer.render(frame);
    });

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
      observer.disconnect();
    });
  }
}
