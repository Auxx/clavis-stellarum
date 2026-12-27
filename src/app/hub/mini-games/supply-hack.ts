import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { PuzzleSize } from '../../../game/campaign/visit';
import {
  createSupplyHack,
  isInReach,
  openNode,
  type SupplyHack,
  toggleMark,
  trapsAround,
  trapsHit,
} from '../../../game/puzzles/supply-hack';
import { VALUES } from '../../../game/values';
import { Texts } from '../../i18n/texts';
import { moveOverTiles } from './tile-keys';

type Look = 'trap' | 'goal' | 'open' | 'marked' | 'next' | 'hidden';

const ICONS: Readonly<Partial<Record<Look, string>>> = {
  trap: 'M12 1l3 6 7-2-3 6 4 5-7 1-1 6-5-4-6 3 1-7-5-4 7-2z',
  marked: 'M5 2h3v20H5zM9 3l12 5-12 6z',
  goal: 'M2 7l10-5 10 5v2H2zM3 11h18v11H3z',
};

/** The supply hack, which is played until it says how it ended (REQ-HUB-008). */
@Component({
  selector: 'app-supply-hack',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown)': 'keys($event)' },
  template: `
    <div class="info">
      <span role="status" data-testid="hack-hits">{{ hitsText() }}</span>
      <span class="pips" aria-hidden="true">
        @for (hit of pips(); track $index) {
          <i [class.on]="hit"></i>
        }
      </span>
    </div>
    <div class="board" [class.tall]="size() === 'medium'">
      <div class="tiles" [style.--columns]="hack().width" [style.--rows]="hack().height">
        <svg class="path" [attr.viewBox]="viewBox()" preserveAspectRatio="none" aria-hidden="true">
          <path [attr.d]="path()" />
        </svg>
        @for (node of nodes(); track $index) {
          <button
            type="button"
            [class]="node.look"
            [disabled]="over()"
            [attr.data-testid]="'node-' + $index"
            [attr.aria-label]="node.label"
            (click)="press($index)"
          >
            @if (node.icon) {
              <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="node.icon" /></svg>
            } @else {
              {{ node.number }}
            }
          </button>
        }
      </div>
    </div>
    @if (!over()) {
      <div class="tools">
        <button
          type="button"
          class="button"
          data-testid="hack-mark"
          [attr.aria-pressed]="marking()"
          (click)="marking.set(!marking())"
        >
          {{ texts.text('hub.game.supplyHack.mark') }}
        </button>
      </div>
    }
  `,
  styleUrl: './game.css',
  styles: `
    .tiles {
      gap: 6px;
      grid-template-columns: repeat(var(--columns), 1fr);
      width: min(var(--full), var(--room) * var(--columns) / var(--rows), 21.25rem);
    }

    /* Seven rows of nodes to press fit on a small phone only with less around them. */
    .tall {
      --around: 18rem;
    }

    .tall .tiles {
      gap: 3px;
    }

    .path {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      fill: none;
      stroke: #6db3f2;
      stroke-width: 9;
      pointer-events: none;
    }

    .tiles button {
      border-radius: 50%;
      background: #282d36;
    }

    button svg {
      display: block;
      width: 52%;
      margin: auto;
      fill: currentColor;
    }

    .tiles .next {
      background: #3a4352;
      box-shadow: inset 0 0 0 2px #8794a8;
    }

    .tiles .open {
      background: #6db3f2;
      color: var(--ui-dark);
    }

    .tiles .goal {
      border-radius: 10px;
      background: var(--ui-goal);
      color: var(--ui-dark);
    }

    .tiles .marked {
      color: var(--bad);
      box-shadow: inset 0 0 0 2px var(--bad);
    }

    .tiles .trap {
      background: var(--bad);
      color: var(--ui-dark);
    }

    .tools {
      margin-top: 0.625rem;
      text-align: center;
    }
  `,
})
export class SupplyHackGame {
  protected readonly texts = inject(Texts);
  readonly seed = input.required<number>();
  readonly size = input.required<PuzzleSize>();
  /** Whether it was won. */
  readonly finished = output<boolean>();

  /** The moves change it, and are counted so that what is shown follows. */
  private readonly puzzle = computed(() =>
    createSupplyHack(this.seed(), VALUES.puzzles.supplyHack.sizes[this.size()]),
  );
  private readonly moves = signal(0);
  protected readonly hack = computed<SupplyHack>(
    () => {
      this.moves();
      return this.puzzle();
    },
    { equal: () => false },
  );
  /** Whether a press marks a node in place of opening it. */
  protected readonly marking = signal(false);

  protected readonly over = computed(() => this.hack().outcome !== 'playing');
  private readonly hits = computed(() => trapsHit(this.hack()));
  protected readonly pips = computed(() =>
    Array.from({ length: VALUES.puzzles.supplyHack.trapsToLose }, (_, at) => at < this.hits()),
  );
  protected readonly hitsText = computed(() =>
    this.texts.text('hub.game.supplyHack.hits', {
      hits: this.texts.number(this.hits()),
      most: this.texts.number(VALUES.puzzles.supplyHack.trapsToLose),
    }),
  );

  protected readonly nodes = computed(() => {
    const hack = this.hack();
    return hack.open.map((_, node) => {
      const look = this.lookOf(hack, node);
      const traps = trapsAround(hack, node);
      return {
        look,
        icon: ICONS[look],
        number: look === 'open' && traps > 0 ? this.texts.number(traps) : '',
        label: this.texts.text('hub.game.tile', {
          row: this.texts.number(Math.floor(node / hack.width) + 1),
          column: this.texts.number((node % hack.width) + 1),
          what: this.describe(hack, node, look, traps),
        }),
      };
    });
  });

  protected readonly viewBox = computed(
    () => `0 0 ${this.hack().width * 100} ${this.hack().height * 100}`,
  );
  /** The lines between open nodes. */
  protected readonly path = computed(() => {
    const { open, width } = this.hack();
    const at = (node: number) =>
      `${(node % width) * 100 + 50} ${Math.floor(node / width) * 100 + 50}`;
    return open
      .flatMap((isOpen, node) => {
        if (!isOpen) return [];
        const next = [];
        if (node % width < width - 1 && open[node + 1]) next.push(node + 1);
        if (open[node + width]) next.push(node + width);
        return next.map((other) => `M${at(node)}L${at(other)}`);
      })
      .join('');
  });

  protected press(node: number): void {
    const hack = this.puzzle();
    const outcome = this.marking() ? toggleMark(hack, node) : openNode(hack, node);
    this.moves.update((moves) => moves + 1);
    if (outcome === 'won' || outcome === 'lost') this.finished.emit(outcome === 'won');
  }

  protected keys(event: KeyboardEvent): void {
    moveOverTiles(event, this.hack().width);
  }

  private lookOf(hack: SupplyHack, node: number): Look {
    // At the end it shows where the traps were.
    if (hack.hit[node] || (hack.outcome !== 'playing' && hack.traps[node])) return 'trap';
    if (node === hack.goal) return 'goal';
    if (hack.open[node]) return 'open';
    if (hack.marked[node]) return 'marked';
    return isInReach(hack, node) ? 'next' : 'hidden';
  }

  private describe(hack: SupplyHack, node: number, look: Look, traps: number): string {
    switch (look) {
      case 'trap':
        return this.texts.text('hub.game.supplyHack.trap');
      case 'goal':
        return this.texts.text(
          `hub.game.supplyHack.${isInReach(hack, node) ? 'storeInReach' : 'store'}`,
        );
      case 'open':
        return this.texts.count('hub.game.supplyHack.safe', traps);
      case 'marked':
        return this.texts.text(
          `hub.game.supplyHack.${isInReach(hack, node) ? 'markedInReach' : 'marked'}`,
        );
      case 'next':
        return this.texts.text('hub.game.supplyHack.inReach');
      case 'hidden':
        return this.texts.text('hub.game.supplyHack.hidden');
    }
  }
}
