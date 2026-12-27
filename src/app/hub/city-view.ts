import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  viewChildren,
} from '@angular/core';
import { CityBrush } from './city-brush';
import { type BuildingStates, sameBuildings } from './city-buildings';
import { type Area, CITY_LAYERS } from './city-drawing';
import { cityTextOf } from './city-text';
import { CITY_HEIGHT, CITY_MIN_WIDTH, type CityFit, fitCity } from './perspective';
import { Texts } from '../i18n/texts';

/**
 * The most pixels in each of the two large layers: those of a 4K screen. A phone has more pixels
 * for the whole view than that, most of them out of sight. With 4 bytes each, both layers take
 * 66 MB at most.
 */
export const MAX_LAYER_PIXELS = 3840 * 2160;
/** At most about 30 frames a second, which is enough for slow things and saves battery. */
const FRAME_MS = 30;
/** How long nothing may have changed before everything is drawn anew. */
const SETTLE_MS = 120;
/** What the first picture shows, and the only one for who asks for less motion: a tram, too. */
export const FIRST_SECOND = 25;

/** A layer on the screen, in device pixels. */
interface Place {
  left: number;
  top: number;
  width: number;
  height: number;
}

function placeOf(area: Area, { scale, x, y }: CityFit, width: number, height: number): Place {
  const left = Math.max(Math.floor(x + area.left * scale), 0);
  const top = Math.max(Math.floor(y + area.top * scale), 0);
  const right = Math.min(Math.ceil(x + area.right * scale), width);
  const bottom = Math.min(Math.ceil(y + area.bottom * scale), height);
  return { left, top, width: Math.max(right - left, 0), height: Math.max(bottom - top, 0) };
}

/** How many device pixels to draw for each CSS pixel. */
export function cityRatio(width: number, height: number, deviceRatio: number): number {
  return Math.min(deviceRatio, Math.sqrt(MAX_LAYER_PIXELS / Math.max(width * height, 1)));
}

/**
 * The central city from a high floor (REQ-HUB-001). As high as what it is in, and as wide or
 * wider: on a narrow screen it is wider than the screen, and whoever shows it scrolls it.
 */
@Component({
  selector: 'app-city-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'img',
    '[attr.aria-label]': "texts.text('city.description')",
    '[style.aspect-ratio]': 'shape',
  },
  template: `
    @for (layer of layers; track layer.id) {
      <canvas #layer [attr.data-layer]="layer.id" (contextrestored)="drawSoon()"></canvas>
    }
    <!-- Dark things close to the viewer, at both edges. -->
    <svg
      class="left"
      viewBox="0 0 300 900"
      aria-hidden="true"
      [style.translate]="-0.5 * hiddenLeft() + 'px'"
    >
      <path
        fill="#180b14"
        d="M0 0h74l-8 250 26 8v26l-28 6-8 330 30 10v24L56 664l-6 236H0zM0 812h232v14H0zM0 868h260v32H0zM40 820h9v50h-9zM104 820h9v50h-9zM168 820h9v50h-9zM224 820h9v50h-9z"
      />
      <path
        fill="#2c1722"
        d="M74 0l-8 250 26 8v5l-34-9L62 0zM64 290l-8 330 30 10v5l-38-10 6-335z"
      />
      <path class="wire" stroke-width="13" d="M22 640q90 20 110 90t-10 170" />
      <path fill="#7a4038" d="M0 810h232v4H0z" />
    </svg>
    <svg
      class="right"
      viewBox="0 0 300 900"
      aria-hidden="true"
      [style.translate]="0.5 * hiddenRight() + 'px'"
    >
      <path
        fill="#180b14"
        d="M300 0h-62l10 210-40 12v22l42 8 8 300-52 14v26l56 8 6 300h32zM96 826h204v14H96zM70 874h230v26H70zM108 832h9v46h-9zM170 832h9v46h-9zM232 832h9v46h-9z"
      />
      <path
        fill="#a3583f"
        d="M238 0l10 210-40 12v5l46-11L245 0zM250 252l8 300-52 14v5l58-14-8-305z"
      />
      <path class="wire" stroke-width="10" d="M262 590q-60 40-64 120t20 190" />
      <path fill="#c9764a" d="M96 824h204v4H96z" />
    </svg>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      min-width: 100%;
      height: 100%;
      overflow: hidden;
      /* Until it is drawn. */
      background: #43203a;
    }

    canvas,
    svg {
      position: absolute;
      pointer-events: none;
    }

    svg {
      top: 0;
      height: 100%;
    }

    .left {
      left: 0;
    }

    .right {
      right: 0;
    }

    /* What is in front slides past only for who doesn't mind motion. */
    @media (prefers-reduced-motion: reduce) {
      svg {
        translate: none !important;
      }
    }

    .wire {
      fill: none;
      stroke: #180b14;
    }
  `,
})
export class CityView {
  /** What the player owes, for the board on the Dispatch tower. */
  readonly debt = input.required<number>();
  /** What stands at the places of the buildings that the player adds (AC-HUB-007.2). */
  readonly buildings = input.required<BuildingStates>();
  /**
   * How much of it is scrolled out of sight on each side, in CSS pixels. The dark things in front
   * move by half as much again, because they are closer to the viewer.
   */
  readonly hiddenLeft = input(0);
  readonly hiddenRight = input(0);

  protected readonly texts = inject(Texts);
  /** Looked up anew only when the language changes, not for each frame. */
  private readonly text = computed(() => cityTextOf(this.texts));
  /** Another object with the same states is no reason to draw everything anew. */
  private readonly standing = computed(() => this.buildings(), { equal: sameBuildings });
  protected readonly layers = CITY_LAYERS;
  protected readonly shape = `${CITY_MIN_WIDTH} / ${CITY_HEIGHT}`;
  private readonly canvases = viewChildren<ElementRef<HTMLCanvasElement>>('layer');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** The size in CSS pixels, and 0 until it is known. */
  private size = { width: 0, height: 0 };
  private settling: ReturnType<typeof setTimeout> | undefined;
  private brushes: { moves: boolean; draw: () => void }[] = [];
  private ready = false;
  private onScreen = true;
  private calm = false;
  private frame: number | undefined;
  private lastMs: number | undefined;
  private seconds = FIRST_SECOND;

  constructor() {
    const destroyRef = inject(DestroyRef);
    effect(() => {
      this.debt();
      this.standing();
      this.text();
      this.drawAll();
    });
    afterNextRender(() => this.watch(destroyRef));
  }

  private watch(destroyRef: DestroyRef): void {
    const resized = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = this.host;
      if (width === this.size.width && height === this.size.height) return;
      this.size = { width, height };
      // Until then the browser stretches the picture, which is placed in parts of the whole.
      if (this.brushes.length > 0) this.drawSoon();
      else this.drawAll();
    });
    const seen = new IntersectionObserver((entries) => {
      this.onScreen = entries.at(-1)?.isIntersecting ?? true;
      this.moveOrRest();
    });
    const less = window.matchMedia('(prefers-reduced-motion: reduce)');
    const listeners = new AbortController();
    const onLess = () => {
      this.calm = less.matches;
      this.moveOrRest();
    };
    const watchRatio = () => {
      // Matches until the page is zoomed, or moved to a screen with other pixels.
      const same = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      const onOther = () => {
        this.drawSoon();
        watchRatio();
      };
      same.addEventListener('change', onOther, { once: true, signal: listeners.signal });
    };
    watchRatio();
    less.addEventListener('change', onLess, { signal: listeners.signal });
    onLess();
    resized.observe(this.host);
    seen.observe(this.host);

    let alive = true;
    // A canvas doesn't wait for a font. Without it, the signs would have another one for good.
    const fonts = ['500 20px Saira', '700 20px Saira'].map((font) => document.fonts.load(font));
    void Promise.allSettled(fonts).then(() => {
      if (!alive) return;
      this.ready = true;
      this.drawAll();
    });

    destroyRef.onDestroy(() => {
      alive = false;
      this.ready = false;
      clearTimeout(this.settling);
      listeners.abort();
      resized.disconnect();
      seen.disconnect();
      this.moveOrRest();
      // Frees the memory now. Safari otherwise keeps it until garbage collection.
      for (const { nativeElement: canvas } of this.canvases()) canvas.width = canvas.height = 0;
    });
  }

  /** Draws every layer anew once things have settled, so that many changes cost one drawing. */
  protected drawSoon(): void {
    clearTimeout(this.settling);
    this.settling = setTimeout(() => this.drawAll(), SETTLE_MS);
  }

  /** Draws every layer anew, for a new size, debt or building, or another language. */
  private drawAll(): void {
    const { width, height } = this.size;
    if (!this.ready || !width || !height) return;
    const ratio = cityRatio(width, height, window.devicePixelRatio);
    const [across, down] = [Math.round(width * ratio), Math.round(height * ratio)];
    const fit = fitCity(across, down);
    const text = this.text();
    const buildings = this.standing();
    this.brushes = this.canvases().flatMap(({ nativeElement: canvas }, index) => {
      const layer = CITY_LAYERS[index];
      if (!layer) return [];
      if (layer.isNeeded?.(buildings) === false) {
        // Takes no memory, and no time in a frame.
        canvas.width = canvas.height = 0;
        return [];
      }
      const place = placeOf(layer.area, fit, across, down);
      // Also clears it, and forgets everything set on its context.
      canvas.width = place.width;
      canvas.height = place.height;
      canvas.style.left = `${(place.left / across) * 100}%`;
      canvas.style.top = `${(place.top / down) * 100}%`;
      canvas.style.width = `${(place.width / across) * 100}%`;
      canvas.style.height = `${(place.height / down) * 100}%`;
      const context = canvas.getContext('2d');
      if (!context || !place.width || !place.height) return [];
      const brush = new CityBrush(context);
      const [x, y] = [fit.x - place.left, fit.y - place.top];
      const seen: Area = {
        left: -x / fit.scale,
        top: -y / fit.scale,
        right: (place.width - x) / fit.scale,
        bottom: (place.height - y) / fit.scale,
      };
      const draw = () => {
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.clearRect(0, 0, place.width, place.height);
        context.setTransform(fit.scale, 0, 0, fit.scale, x, y);
        const moment = { debt: this.debt(), seconds: this.seconds, text, buildings };
        layer.draw(brush, moment, seen);
      };
      draw();
      return [{ moves: layer.moves, draw }];
    });
    this.moveOrRest();
  }

  /** Nothing moves for who asks for less motion, or while nobody can see it (AC-HUB-001.7). */
  private moveOrRest(): void {
    const moves = this.ready && this.onScreen && !this.calm && this.brushes.length > 0;
    if (moves) {
      this.frame ??= requestAnimationFrame(this.onFrame);
    } else if (this.frame !== undefined) {
      cancelAnimationFrame(this.frame);
      this.frame = undefined;
      this.lastMs = undefined;
    }
  }

  private readonly onFrame = (nowMs: number): void => {
    this.frame = requestAnimationFrame(this.onFrame);
    const elapsedMs = nowMs - (this.lastMs ?? nowMs);
    if (this.lastMs !== undefined && elapsedMs < FRAME_MS) return;
    this.lastMs = nowMs;
    // After a pause it goes on where it was.
    this.seconds += Math.min(elapsedMs, 100) / 1000;
    for (const { moves, draw } of this.brushes) if (moves) draw();
  };
}
