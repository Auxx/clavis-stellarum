import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  Injector,
  input,
  type OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { PuzzleSize } from '../../../game/campaign/visit';
import {
  canRotate,
  connectedTiles,
  createGridRerouting,
  type GridRerouting,
  linesOf,
  passTime,
  rotateTile,
} from '../../../game/puzzles/grid-rerouting';
import { VALUES } from '../../../game/values';
import { Texts } from '../../i18n/texts';
import { moveOverTiles } from './tile-keys';

/** From the middle of a tile over its edge, in the order of the bits of its lines. */
const ARMS = ['M50 50V-10', 'M50 50H110', 'M50 50V110', 'M50 50H-10'];
const WAYS = ['up', 'right', 'down', 'left'] as const;
const REACTOR = 'M56 22L32 54h16l-6 26 26-34H52z';
/** Soot in the corners of a burnt-out tile, where no line runs, and the cracks in from them. */
const SCORCH =
  'M0 0H38L31 9 34 17 22 19 20 31 11 27 0 36zM100 100H58L67 90 63 83 77 81 79 67 89 73 100 62z';
const CRACKS =
  'M0 8l13 7 3 11 10 3 2 9M16 26l-9 7M100 14l-12 5-2 9-13 4M86 28l5 9M6 100l7-13 10-2 3-12M94 96l-11-9 1-8-10-8';
/** What stands on the tiles that need power. */
const SYSTEMS = [
  { name: 'radar', icon: 'M34 34a24 24 0 0 0 32 32zM56 36l10-10 8 8-10 10z' },
  { name: 'turret', icon: 'M34 46h20v24H34zM46 50h32v10H46zM28 70h32v6H28z' },
  { name: 'waterPump', icon: 'M50 24c12 16 18 24 18 32a18 18 0 0 1-36 0c0-8 6-16 18-32z' },
  { name: 'barracks', icon: 'M26 50l24-20 24 20v24H58V58H42v16H26z' },
] as const;

/** How often the time is counted, in milliseconds. */
const COUNT_EVERY = 100;
/** The most that counts at once, in seconds, so that a device that was stuck costs no time. */
const LONGEST_COUNT = 1;

/** Grid rerouting, which is played until it says how it ended (REQ-HUB-008). */
@Component({
  selector: 'app-grid-rerouting',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(keydown)': 'keys($event)',
    '(window:blur)': 'cover()',
    '(document:visibilitychange)': 'coverIfHidden()',
  },
  template: `
    <div class="info">
      <span role="status" data-testid="grid-powered">{{ poweredText() }}</span>
      <progress
        [attr.aria-label]="texts.text('hub.game.gridRerouting.timeLeft')"
        [max]="grid().time"
        [value]="secondsLeft()"
      ></progress>
      <span class="seconds" data-testid="grid-seconds">
        {{ texts.text('hub.game.gridRerouting.seconds', { seconds: texts.number(secondsLeft()) }) }}
      </span>
    </div>
    <div class="board">
      <div
        class="tiles"
        [style.--columns]="grid().width"
        [style.--rows]="grid().height"
        [attr.inert]="covered() ? '' : null"
      >
        @for (tile of tiles(); track $index) {
          <button
            type="button"
            [class.on]="tile.on"
            [class.empty]="tile.empty"
            [class.burnt]="tile.burnt"
            [disabled]="covered() || over()"
            [attr.aria-disabled]="!tile.turns"
            [attr.data-testid]="'tile-' + $index"
            [attr.aria-label]="tile.label"
            (click)="press($index)"
          >
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <g [style.transform]="tile.transform"><path class="lines" [attr.d]="tile.lines" /></g>
              @if (tile.burnt) {
                <path class="scorch" [attr.d]="scorch" />
                <path class="cracks" [attr.d]="cracks" />
              }
              @if (tile.icon) {
                @if (tile.isReactor) {
                  <circle class="node" cx="50" cy="50" r="36" />
                } @else {
                  <rect class="node" x="16" y="16" width="68" height="68" rx="12" />
                }
                <path class="icon" [attr.d]="tile.icon" />
              }
            </svg>
          </button>
        }
      </div>
      @if (covered()) {
        <div class="cover" data-testid="grid-cover">
          <b>{{ texts.text('hub.game.gridRerouting.paused') }}</b>
          <button
            #resume
            type="button"
            class="button primary"
            data-testid="grid-continue"
            (click)="uncover()"
          >
            {{ texts.text('hub.game.gridRerouting.continue') }}
          </button>
        </div>
      }
    </div>
  `,
  styleUrl: './game.css',
  styles: `
    .tiles {
      gap: 4px;
      grid-template-columns: repeat(var(--columns), 1fr);
      width: min(var(--full), var(--room) * var(--columns) / var(--rows), 20rem);
    }

    .tiles button {
      border-radius: 6px;
      background: #282d36;
      overflow: hidden;
    }

    .tiles .empty {
      opacity: 0.35;
    }

    svg {
      display: block;
      width: 100%;
      height: 100%;
    }

    g {
      transform-origin: 50px 50px;
      transition: transform 150ms;
    }

    /* With power they are wider too, so not only of another colour. */
    .lines {
      fill: none;
      stroke: #7d8898;
      stroke-width: 10;
      stroke-linecap: round;
    }

    .on .lines {
      stroke: var(--ui-goal);
      stroke-width: 20;
    }

    /* Burnt out: cracked, and not only darker. With power its line shows it as any other. */
    .tiles .burnt {
      background: #1c1410;
      box-shadow: inset 0 0 0 2px #6e5445;
    }

    .burnt:not(.on) .lines {
      stroke: #655a54;
    }

    .scorch {
      fill: #4a2c1f;
    }

    .cracks {
      fill: none;
      stroke: #b08f7a;
      stroke-width: 3;
      stroke-linejoin: round;
    }

    .node {
      fill: #7d8898;
    }

    .on .node {
      fill: var(--ui-goal);
    }

    .icon {
      fill: var(--ui-dark);
    }

    progress {
      flex: 1;
      min-width: 0;
      height: 0.75rem;
      border-radius: 6px;
    }

    progress::-webkit-progress-value {
      background: var(--ui-goal);
    }

    progress::-moz-progress-bar {
      background: var(--ui-goal);
    }

    .seconds {
      min-width: 2.5rem;
      font-variant-numeric: tabular-nums;
      text-align: right;
    }

    .cover {
      position: absolute;
      inset: -6px;
      z-index: 2;
      display: grid;
      place-content: center;
      justify-items: center;
      gap: 0.75rem;
      border-radius: 10px;
      background: #171b22;
    }

    @media (max-height: 30rem) and (min-width: 35rem) {
      progress {
        flex-basis: 100%;
        order: 1;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      g {
        transition: none;
      }
    }
  `,
})
export class GridReroutingGame implements OnInit {
  protected readonly texts = inject(Texts);
  readonly seed = input.required<number>();
  readonly size = input.required<PuzzleSize>();
  /** Whether it was won. */
  readonly finished = output<boolean>();

  protected readonly scorch = SCORCH;
  protected readonly cracks = CRACKS;

  private readonly injector = inject(Injector);
  private readonly resume = viewChild<ElementRef<HTMLElement>>('resume');

  /** The turns change it, and are counted so that what is shown follows. */
  private readonly puzzle = computed(() =>
    createGridRerouting(this.seed(), VALUES.puzzles.gridRerouting.sizes[this.size()]),
  );
  private readonly turns = signal(0);
  protected readonly grid = computed<GridRerouting>(
    () => {
      this.turns();
      return this.puzzle();
    },
    { equal: () => false },
  );
  protected readonly over = signal(false);
  /** Whether the time stands still, and the board can't be seen (AC-HUB-008.7). */
  protected readonly covered = signal(false);
  protected readonly secondsLeft = signal(0);
  /** When the time was last counted. */
  private counted = 0;
  /** What had the focus before the board was covered. */
  private focused: Element | null = null;

  protected readonly tiles = computed(() => {
    const grid = this.grid();
    const connected = connectedTiles(grid);
    return grid.lines.map((lines, tile) => {
      const isReactor = tile === grid.reactor;
      const system = SYSTEMS[grid.systems.indexOf(tile)];
      return {
        isReactor,
        on: connected[tile],
        empty: lines === 0,
        turns: canRotate(grid, tile),
        burnt: grid.burnt.includes(tile),
        icon: isReactor ? REACTOR : system?.icon,
        lines: ARMS.filter((_, way) => (lines >> way) & 1).join(''),
        transform: `rotate(${(grid.turns[tile] ?? 0) * 90}deg)`,
        label: this.texts.text('hub.game.tile', {
          row: this.texts.number(Math.floor(tile / grid.width) + 1),
          column: this.texts.number((tile % grid.width) + 1),
          what: this.describe(grid, tile, connected[tile] ?? false),
        }),
      };
    });
  });
  protected readonly poweredText = computed(() => {
    const { systems } = this.grid();
    const connected = connectedTiles(this.grid());
    return this.texts.text('hub.game.gridRerouting.powered', {
      powered: this.texts.number(systems.filter((tile) => connected[tile]).length),
      systems: this.texts.number(systems.length),
    });
  });

  constructor() {
    const timer = setInterval(() => this.count(), COUNT_EVERY);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  ngOnInit(): void {
    this.counted = performance.now();
    this.secondsLeft.set(Math.ceil(this.puzzle().timeLeft));
    // The page can have lost the focus while the attempt was saved.
    if (document.hidden || !document.hasFocus()) this.cover();
  }

  protected press(tile: number): void {
    // First the time up to now, which may be over.
    this.count();
    if (this.covered() || this.over()) return;
    const outcome = rotateTile(this.puzzle(), tile);
    this.turns.update((turns) => turns + 1);
    if (outcome === 'won') this.end(true);
  }

  protected keys(event: KeyboardEvent): void {
    moveOverTiles(event, this.grid().width);
  }

  protected coverIfHidden(): void {
    if (document.hidden) this.cover();
  }

  protected cover(): void {
    this.count();
    if (this.covered() || this.over()) return;
    this.focused = document.activeElement;
    this.covered.set(true);
    this.afterRender(() => this.resume()?.nativeElement.focus({ preventScroll: true }));
  }

  protected uncover(): void {
    this.counted = performance.now();
    this.covered.set(false);
    this.afterRender(() => {
      if (this.focused instanceof HTMLElement) this.focused.focus({ preventScroll: true });
    });
  }

  /** Lets the time pass since it was last counted. */
  private count(): void {
    const now = performance.now();
    const seconds = Math.min((now - this.counted) / 1000, LONGEST_COUNT);
    this.counted = now;
    if (this.covered() || this.over()) return;
    const outcome = passTime(this.puzzle(), seconds);
    this.secondsLeft.set(Math.ceil(this.puzzle().timeLeft));
    if (outcome === 'lost') this.end(false);
  }

  private end(won: boolean): void {
    this.over.set(true);
    this.finished.emit(won);
  }

  private afterRender(act: () => void): void {
    afterNextRender(act, { injector: this.injector });
  }

  private describe(grid: GridRerouting, tile: number, on: boolean): string {
    const lines = linesOf(grid, tile);
    if (!lines) return this.texts.text('hub.game.gridRerouting.empty');
    const ways = this.texts.list(
      WAYS.filter((_, way) => (lines >> way) & 1).map((way) =>
        this.texts.text(`hub.game.gridRerouting.${way}`),
      ),
    );
    if (tile === grid.reactor) return this.texts.text('hub.game.gridRerouting.reactor', { ways });
    const system =
      SYSTEMS[grid.systems.indexOf(tile)]?.name ?? (grid.burnt.includes(tile) ? 'burnt' : 'line');
    const name = this.texts.text(`hub.game.gridRerouting.${system}`);
    return this.texts.text(`hub.game.gridRerouting.${on ? 'on' : 'off'}`, { name, ways });
  }
}
