import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { Faction } from '../../game/faction';
import { Texts } from '../i18n/texts';
import type { MapSize } from '../render/camera';
import { type NoSignal, noSignalReason } from './minimap-noise';
import { type MinimapFrame, MinimapPainter } from './minimap-painter';
import type { MinimapRings } from './minimap-view';

/**
 * The whole map, small, as the player knows it (REQ-RAD-002). It has the proportions of the map, so
 * whoever places it gives it a width or a height. It only shows something once `draw` is
 * called, which it wants in every frame, because signals are too slow for that (A-1.11).
 */
@Component({
  selector: 'app-minimap',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.aspect-ratio]': 'map().width + " / " + map().height' },
  template: `
    <canvas #ground role="img" [attr.aria-label]="texts.text('hud.minimap.label')"></canvas>
    <!-- Over it, so that moving the view doesn't draw the map anew. -->
    <canvas #view aria-hidden="true"></canvas>
    @if (noSignal(); as reason) {
      <p data-testid="minimap-no-signal">{{ texts.text(NO_SIGNAL_TEXTS[reason]) }}</p>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      overflow: hidden;
      border-radius: 3px;
    }

    canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }

    p {
      position: absolute;
      inset: 0;
      display: grid;
      place-content: center;
      margin: 0;
      padding: 0.5rem;
      font-weight: 700;
      text-align: center;
      text-shadow: var(--ui-outline);
      pointer-events: none;
    }
  `,
})
export class Minimap {
  /** The size of the map, in tiles. */
  readonly map = input.required<MapSize>();
  readonly player = input<Faction>('blue');
  protected readonly texts = inject(Texts);
  protected readonly NO_SIGNAL_TEXTS = {
    flare: 'hud.minimap.noSignal.flare',
    fuel: 'hud.minimap.noSignal.fuel',
  } as const;
  /** Why nothing but noise shows, if so. */
  protected readonly noSignal = signal<NoSignal | undefined>(undefined);
  private readonly ground = viewChild.required<ElementRef<HTMLCanvasElement>>('ground');
  private readonly view = viewChild.required<ElementRef<HTMLCanvasElement>>('view');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);
  /** Exists once the minimap has a size. */
  private painter: MinimapPainter | undefined;
  private readonly size = { width: 0, height: 0, pixelRatio: 0 };
  /** What was drawn last, to draw it again in a new size. */
  private lastFrame: MinimapFrame | undefined;
  private lastRings: MinimapRings | undefined;
  /** The tick that the signal was looked at in. Nothing about it changes between two. */
  private checkedTick = -1;

  constructor() {
    afterNextRender(() => {
      const observer = new ResizeObserver(([entry]) => {
        const { width = 0, height = 0 } = entry?.contentRect ?? {};
        if (width === 0 || height === 0) return;
        this.resize(width, height);
        // At once, because the browser shows the cleared canvas before the next frame.
        if (this.lastFrame && this.lastRings) this.draw(this.lastFrame, this.lastRings, 0);
      });
      observer.observe(this.host);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  /** Call once per frame of the mission, with the real time since the frame before. */
  draw(frame: MinimapFrame, rings: MinimapRings, elapsedMs: number): void {
    this.lastFrame = frame;
    this.lastRings = rings;
    const { state } = frame;
    if (state.tick !== this.checkedTick) {
      this.checkedTick = state.tick;
      this.noSignal.set(noSignalReason(state, this.player()));
    }
    const { painter, size } = this;
    if (!painter) return;
    // Can change without the size changing, when the window moves to another screen.
    if (window.devicePixelRatio !== size.pixelRatio) this.resize(size.width, size.height);
    painter.draw(frame, rings, !this.noSignal(), elapsedMs);
  }

  private resize(width: number, height: number): void {
    const pixelRatio = window.devicePixelRatio;
    Object.assign(this.size, { width, height, pixelRatio });
    this.painter ??= new MinimapPainter(
      this.ground().nativeElement,
      this.view().nativeElement,
      this.player(),
    );
    this.painter.resize(width, height, pixelRatio);
  }
}
