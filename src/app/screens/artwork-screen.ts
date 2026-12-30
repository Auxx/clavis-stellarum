import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  type Artwork,
  type ArtworkLabel,
  type ArtworkName,
  createArtwork,
} from '../../game/scenarios/artwork';
import type { BuildingType, UnitType } from '../../game/values';
import { nameKey } from '../hud/names';
import { type TextKey, Texts } from '../i18n/texts';
import { CameraInput } from '../input/camera-input';
import { clampCamera, roundZoom, type Viewport, worldToScreen } from '../render/camera';
import { FrameLoop } from '../render/frame-loop';
import { Recoil } from '../render/recoil';
import type { FrameInput, Renderer } from '../render/renderer';
import { TurretAim } from '../render/turret-aim';
import { UnitMotion } from '../render/unit-motion';
import { RENDERER_FACTORY } from './mission-screen';

/** Guns that all point the way that the units face, so that they can be compared. */
class StillAim extends TurretAim {
  override angle(): number {
    return 0;
  }
}

/** The most that a name takes below what it names, on two lines, in CSS pixels. */
const NAME_HEIGHT = 30;

/** What has no name in the game yet, because no text for the player mentions it. */
type NamedHere = Exclude<ArtworkName, UnitType | BuildingType | 'deployedMech'>;
const NAMED_HERE: Record<NamedHere, TextKey> = {
  calmSlab: 'artwork.names.calmSlab',
  nest: 'artwork.names.nest',
  thicket: 'artwork.names.thicket',
  overhang: 'artwork.names.overhang',
  wreck: 'artwork.names.wreck',
  settlement: 'artwork.names.settlement',
  terrace: 'artwork.names.terrace',
  flats: 'artwork.names.flats',
  glasshouse: 'artwork.names.glasshouse',
  glassDome: 'artwork.names.glassDome',
  ruin: 'artwork.names.ruin',
  beacon: 'artwork.names.beacon',
  rover: 'artwork.names.rover',
  surveyTeam: 'artwork.names.surveyTeam',
  pickupPoint: 'artwork.names.pickupPoint',
};

/** The kinds of ground, in the order that the button goes through them (AC-APP-009.6). */
const GROUNDS = ['sand', 'moss', 'jungle'] as const;
type Ground = (typeof GROUNDS)[number];
/** What the button says for the ground that it leads to. */
const SHOW_GROUND: Record<Ground, TextKey> = {
  sand: 'artwork.showSand',
  moss: 'artwork.showMoss',
  jungle: 'artwork.showJungle',
};

function groundAfter(ground: Ground): Ground {
  return GROUNDS[(GROUNDS.indexOf(ground) + 1) % GROUNDS.length] ?? GROUNDS[0];
}

function isNamedHere(name: ArtworkName): name is NamedHere {
  return name in NAMED_HERE;
}

/**
 * Every unit, building and animal, and what lies about on the maps, in a grid on open ground with
 * their names, to judge the artwork (REQ-APP-009). It draws a mission that never advances.
 */
@Component({
  selector: 'app-artwork-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #canvas></canvas>
    <!-- Moved and spread out by the camera, in every frame. -->
    <div #names class="names">
      @for (label of labels(); track label.name) {
        <span
          [style.left]="tiles(label.x)"
          [style.top]="tiles(label.y)"
          [style.width]="tiles(label.width)"
          >{{ nameOf(label) }}</span
        >
      }
    </div>
    <div #actions class="actions">
      <button
        #back
        type="button"
        class="button text"
        data-testid="artwork-back"
        (click)="left.emit()"
      >
        {{ texts.text('artwork.back') }}
      </button>
      <button
        type="button"
        class="button text"
        data-testid="artwork-ground"
        (click)="switchGround?.()"
      >
        {{ texts.text(showNext()) }}
      </button>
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
      user-select: none;
      -webkit-touch-callout: none;
    }

    .names {
      position: absolute;
      top: 0;
      left: 0;
      pointer-events: none;
      user-select: none;
    }

    span {
      position: absolute;
      transform: translateX(-50%);
      font-size: 0.75rem;
      line-height: 1.1;
      font-weight: 700;
      text-align: center;
      text-shadow: var(--ui-outline);
    }

    .actions {
      position: absolute;
      bottom: 0;
      left: var(--safe-left);
      display: flex;
      gap: 0.5rem;
      /* Inside it, so that its height is all that the grid has to keep clear of. */
      padding: 0.5rem 0.5rem calc(0.5rem + var(--safe-bottom));
    }
  `,
})
export class ArtworkScreen {
  readonly left = output();

  protected readonly texts = inject(Texts);
  /** What is named. Nothing until the size of the screen is known, which decides on the grid. */
  protected readonly labels = signal<readonly ArtworkLabel[]>([]);
  private readonly ground = signal<Ground>('sand');
  protected readonly showNext = computed(() => SHOW_GROUND[groundAfter(this.ground())]);
  protected switchGround: (() => void) | undefined;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly names = viewChild.required<ElementRef<HTMLElement>>('names');
  private readonly actions = viewChild.required<ElementRef<HTMLElement>>('actions');
  private readonly back = viewChild.required<ElementRef<HTMLButtonElement>>('back');
  private readonly createRenderer = inject(RENDERER_FACTORY);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      // The button that opened the page is gone.
      this.back().nativeElement.focus();
      this.waitForSize(this.canvas().nativeElement);
    });
  }

  /** A length on the map as one on the screen, which follows the zoom. */
  protected tiles(length: number): string {
    return `calc(${length} * var(--tile))`;
  }

  protected nameOf({ name }: ArtworkLabel): string {
    return this.texts.text(isNamedHere(name) ? NAMED_HERE[name] : nameKey(name));
  }

  /** Shows the page once the canvas has a size, and follows its changes. */
  private waitForSize(canvas: HTMLCanvasElement): void {
    let resize: ((viewport: Viewport) => void) | undefined;
    const observer = new ResizeObserver(([entry]) => {
      const { width = 0, height = 0 } = entry?.contentRect ?? {};
      if (width === 0 || height === 0) return;
      const viewport = { width, height };
      if (resize) resize(viewport);
      else {
        // Stays as it is when a phone is turned, so that nothing jumps to another place.
        const covered = this.actions().nativeElement.offsetHeight + NAME_HEIGHT;
        const wide = width > height;
        const artwork = createArtwork(wide ? 'wide' : 'tall', (map) => {
          // At the zoom that it opens with, which is by the width, or by the height with the room.
          const byWidth = (covered * map.width) / width;
          const byHeight = (covered * map.height) / Math.max(height - covered, covered);
          return Math.ceil(wide ? Math.max(byWidth, byHeight) : byWidth);
        });
        this.labels.set(artwork.labels);
        resize = this.run(canvas, artwork, viewport);
      }
    });
    observer.observe(canvas);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  /** Shows the artwork until the screen is destroyed. Returns what to call with a new size. */
  private run(
    canvas: HTMLCanvasElement,
    { state }: Artwork,
    viewport: Viewport,
  ): (viewport: Viewport) => void {
    const { map } = state;
    /** One for each ground, because a renderer keeps the ground that it has drawn. */
    const first = this.createRenderer(canvas);
    const renderers: Partial<Record<Ground, Renderer>> = { [this.ground()]: first };
    let renderer = first;
    let pixelRatio = 0;
    const frame: FrameInput = {
      camera: {
        viewport,
        centre: { x: 0, y: 0 },
        // The full width of the grid, or all of it on a wide screen: no zoom is less than that.
        zoom: viewport.width > viewport.height ? 0 : viewport.width / map.width,
      },
      state,
      alpha: 0,
      marks: [],
      shots: [],
      explosions: [],
      motion: new UnitMotion(),
      recoil: new Recoil(),
      aim: new StillAim(),
      box: undefined,
      selected: new Set(),
      fogHidden: true,
      artOnly: true,
    };

    const draw = () => {
      renderer.render(frame);
      const { style } = this.names().nativeElement;
      const { x, y } = worldToScreen(frame.camera, { x: 0, y: 0 });
      style.transform = `translate(${x}px, ${y}px)`;
      style.setProperty('--tile', `${frame.camera.zoom}px`);
    };
    // Drawn at once: resizing clears the canvas, and the browser shows it before the next frame.
    const resize = (size: Viewport) => {
      pixelRatio = window.devicePixelRatio;
      renderer.resize(size.width, size.height, pixelRatio);
      frame.camera = clampCamera(
        roundZoom(clampCamera({ ...frame.camera, viewport: size }, map), pixelRatio),
        map,
      );
      draw();
    };

    const input = new CameraInput(canvas, map, (change) => {
      frame.camera = change(frame.camera);
    });
    this.switchGround = () => {
      const ground = groundAfter(this.ground());
      this.ground.set(ground);
      const looks = { dark: ground !== 'sand', jungle: ground === 'jungle' };
      frame.state = { ...state, map: { ...map, ...looks } };
      renderer = renderers[ground] ??= this.createRenderer(canvas);
      resize(frame.camera.viewport);
    };
    const loop = new FrameLoop(state, (_alpha, elapsedMs) => {
      input.update(elapsedMs);
      // Can change without the size changing, when the window moves to another screen.
      if (window.devicePixelRatio !== pixelRatio) resize(frame.camera.viewport);
      else draw();
    });
    // For good, so that it only draws.
    loop.pause();
    resize(viewport);
    loop.start();
    this.destroyRef.onDestroy(() => {
      loop.stop();
      input.disconnect();
    });
    return resize;
  }
}
