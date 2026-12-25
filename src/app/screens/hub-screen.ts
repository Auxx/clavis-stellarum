import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { briefingOf, DIALOGUE, type Line, type StoryMission } from '../../game/story/dialogue';
import { type HubPersonId, PEOPLE, type PersonId } from '../../game/story/people';
import type { BuildingStates } from '../hub/city-buildings';
import { CITY_PLACES, type PlaceId } from '../hub/city-places';
import { CityView } from '../hub/city-view';
import { fitCity, project } from '../hub/perspective';
import { PlaceMarker } from '../hub/place-marker';
import { Conversation } from '../story/conversation';
import { Texts } from '../i18n/texts';

/** Who can be talked to at each place (AC-HUB-002.4). */
const PERSON_AT: Readonly<Record<PlaceId, HubPersonId>> = {
  airlock: 'dietz',
  stores: 'penrose',
  dispatch: 'brandt',
  survey: 'roux',
};
/** Room for a label over its point, on a screen so low and wide that the city's top is cut off. */
const LABEL_ROOM = 80;
/** How far a marker reaches from its point to the left, and to the right with its sign of news. */
const REACH = { left: 45, right: 95 } as const;
/** How much of what is on the screen an arrow moves on by. */
const STEP = 0.7;
/** How many pixels from an edge of the city count as being there. */
const NEARLY = 8;

/** What is said, and by whom. The briefing if it isn't a conversation with somebody. */
interface Talk {
  person: PersonId | undefined;
  lines: readonly Line[];
}

/**
 * The hub between two missions: a view of the city, with a marker for everybody who can be talked
 * to, and the next mission (REQ-HUB-001 to 003). On a narrow screen the city scrolls sideways. It
 * only shows what it is given and says what the player did.
 */
@Component({
  selector: 'app-hub-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CityView, Conversation, PlaceMarker],
  template: `
    <main [attr.inert]="talk() ? '' : null">
      <h1 class="spoken">{{ texts.text('hub.title') }}</h1>
      <div class="bar">
        <p>
          {{ texts.text('hub.debt') }} <b data-testid="hub-debt">{{ credits() }}</b>
        </p>
        <button type="button" class="button" data-testid="hub-leave" (click)="left.emit()">
          {{ texts.text('hub.startScreen') }}
        </button>
      </div>
      <div class="view">
        <!-- Touch scrolls it by itself, a mouse drags it. Firefox would stop at it with Tab. -->
        <div
          #pan
          class="pan"
          tabindex="-1"
          [class.wide]="!fits()"
          [class.dragged]="grabbed() !== undefined"
          data-testid="hub-pan"
          (scroll)="look()"
          (focusin)="bringIntoView($event)"
          (pointerdown)="grab($event)"
          (pointermove)="drag($event)"
          (pointerup)="letGo()"
          (pointercancel)="letGo()"
          (lostpointercapture)="letGo()"
        >
          <div #scene class="scene">
            <app-city-view
              [debt]="debt()"
              [buildings]="buildings()"
              [hiddenLeft]="scrolled()"
              [hiddenRight]="ahead()"
            />
            @for (place of places(); track place.person) {
              <app-place-marker
                [class.aside]="place.id === 'airlock'"
                [style.left.px]="place.x"
                [style.top.px]="place.y"
                [testId]="'hub-' + place.person"
                [person]="place.name"
                [place]="place.where"
                [news]="place.news"
                (chosen)="talk.set(place.talk)"
              />
            }
          </div>
        </div>
        <div class="controls">
          @if (!fits()) {
            <div class="arrows">
              @for (arrow of arrows(); track arrow.id) {
                <button
                  type="button"
                  class="button"
                  [attr.data-testid]="'hub-' + arrow.id"
                  [attr.aria-label]="arrow.label"
                  [attr.aria-disabled]="arrow.atEnd"
                  (click)="turn(arrow.way)"
                >
                  <!-- chevron-left and chevron-right from Lucide (lucide.dev), ISC licence. -->
                  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                    <path [attr.d]="arrow.shape" />
                  </svg>
                  @if (arrow.news) {
                    <span class="sign" data-testid="news" aria-hidden="true">!</span>
                  }
                </button>
              }
            </div>
          }
          <div class="next">
            @if (briefing(); as next) {
              <button
                type="button"
                class="button"
                [class.primary]="!briefingSeen()"
                data-testid="hub-next"
                (click)="talk.set(next.talk)"
              >
                {{ texts.text('hub.nextMission', { mission: next.name }) }}
              </button>
              @if (briefingSeen()) {
                <button
                  type="button"
                  class="button primary"
                  data-testid="hub-start"
                  (click)="started.emit()"
                >
                  {{ texts.text('hub.startMission') }}
                </button>
              }
            } @else {
              <p data-testid="hub-end">{{ texts.text('hub.later') }}</p>
            }
          </div>
        </div>
      </div>
    </main>
    @if (talk(); as open) {
      <app-conversation
        [lines]="open.lines"
        [action]="texts.text(open.person ? 'hub.done' : 'hub.startMission')"
        (finished)="finish(open)"
        (left)="talk.set(undefined)"
      />
    }
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }

    main {
      display: flex;
      flex-direction: column;
      height: 100%;
      user-select: none;
      -webkit-touch-callout: none;
    }

    p {
      margin: 0;
    }

    .bar {
      z-index: 1;
      display: flex;
      flex-shrink: 0;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: calc(var(--safe-top) + 4px) max(0.5rem, var(--safe-right)) 4px
        max(1rem, var(--safe-left));
      background: var(--ui-bar);
      box-shadow: var(--ui-shadow);
    }

    .bar b {
      margin-left: 0.375rem;
      color: var(--ui-goal);
      font-size: 1.25rem;
      font-variant-numeric: tabular-nums;
    }

    .view {
      position: relative;
      flex: 1;
      min-height: 0;
    }

    .pan {
      height: 100%;
      overflow: auto hidden;
      overscroll-behavior: contain;
      scrollbar-width: none;
      touch-action: pan-x;
    }

    /* It only gets the focus from a press. */
    .pan:focus {
      outline: none;
    }

    .pan.wide {
      cursor: grab;
    }

    .pan.dragged {
      cursor: grabbing;
    }

    /* As wide as the city in it, or the markers would have no place to be measured from. */
    .scene {
      position: relative;
      width: max-content;
      min-width: 100%;
      height: 100%;
    }

    /* The city between them can still be touched. */
    .controls {
      position: absolute;
      inset: auto 0 0;
      display: flex;
      align-items: end;
      gap: 0.5rem;
      padding: 0 max(0.75rem, var(--safe-right)) calc(0.75rem + var(--safe-bottom))
        max(0.75rem, var(--safe-left));
      pointer-events: none;
    }

    .controls .button {
      box-shadow: var(--ui-shadow);
      pointer-events: auto;
    }

    .arrows {
      display: flex;
      flex-shrink: 0;
      gap: 0.5rem;
    }

    .arrows .button {
      position: relative;
      display: grid;
      place-items: center;
      padding: 0;
    }

    /* At the end of the city. It isn't disabled, because the keyboard would lose its place. */
    .arrows .button[aria-disabled='true'] {
      cursor: default;
      background: var(--ui-button-off);
      color: #7c7c7c;
    }

    svg {
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* The same as on the markers. */
    .sign {
      position: absolute;
      top: -10px;
      right: -6px;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: var(--ui-goal);
      color: var(--ui-dark);
      font-weight: 700;
      line-height: 22px;
      text-align: center;
    }

    .next {
      display: flex;
      flex-wrap: wrap;
      justify-content: end;
      gap: 0.5rem;
      margin-left: auto;
    }

    .next p {
      padding: 0.625rem 0.875rem;
      border-radius: 6px;
      background: var(--ui-dialog);
      font-size: 0.875rem;
    }

    /* For screen readers only. */
    .spoken {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: 0;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
})
export class HubScreen {
  protected readonly texts = inject(Texts);
  /** The mission that was won last, which people talk about. */
  readonly last = input.required<StoryMission>();
  /** The next mission, or nothing after the last one there is (AC-STO-001.5). */
  readonly next = input.required<StoryMission | undefined>();
  /** Whether that one was turned down before, and has another briefing (AC-HUB-009.2). */
  readonly harder = input(false);
  /** Whether the player has seen the next mission's briefing to the end before. */
  readonly briefingSeen = input.required<boolean>();
  /** What the player owes. */
  readonly debt = input.required<number>();
  /** What stands at the places of the buildings that the player adds (AC-HUB-007.2). */
  readonly buildings = input.required<BuildingStates>();
  /** Whose conversations were read to the end since the last mission. */
  readonly read = input.required<readonly PersonId[]>();
  /** A conversation with somebody was read to the end. */
  readonly talked = output<PersonId>();
  /** The player starts the next mission, after the briefing or without it. */
  readonly started = output();
  /** The player goes back to the start screen. */
  readonly left = output();

  protected readonly credits = computed(() => this.texts.number(this.debt()));
  protected readonly talk = signal<Talk | undefined>(undefined);
  protected readonly briefing = computed(() => {
    const next = this.next();
    if (!next) return undefined;
    return {
      name: this.texts.text(DIALOGUE[next].name),
      talk: { person: undefined, lines: briefingOf(next, this.harder()) } satisfies Talk,
    };
  });

  private readonly pan = viewChild.required<ElementRef<HTMLElement>>('pan');
  private readonly scene = viewChild.required<ElementRef<HTMLElement>>('scene');
  /** The size of the city, and how much of its width is on the screen, in CSS pixels. */
  private readonly size = signal({ width: 0, height: 0, shown: 0 });
  /** How much of the city is out of sight on the left, and on the right. */
  protected readonly scrolled = signal(0);
  protected readonly ahead = computed(() =>
    Math.max(this.size().width - this.size().shown - this.scrolled(), 0),
  );
  protected readonly fits = computed(() => this.size().width - this.size().shown <= NEARLY);
  /** What part of the city is in the middle of the screen, which stays when the screen turns. */
  private centre = 0.5;
  /** Where in the city the mouse holds it, while it drags. */
  protected readonly grabbed = signal<number | undefined>(undefined);

  /**
   * The places with somebody who has something to say, and where they are in the city. At Dispatch
   * that is the briefing first.
   */
  protected readonly places = computed(() => {
    const { width, height } = this.size();
    const fit = fitCity(width, height);
    return CITY_PLACES.flatMap(({ id, marker }) => {
      const person = PERSON_AT[id];
      const lines = DIALOGUE[this.last()].hub[person];
      const briefing = person === 'brandt' ? this.briefing()?.talk : undefined;
      const talk: Talk | undefined = briefing ?? (lines && { person, lines });
      if (!talk) return [];
      const point = project(...marker);
      return [
        {
          id,
          person,
          name: PEOPLE[person].name,
          where: this.texts.text(`people.${person}.place`),
          talk,
          news: briefing ? !this.briefingSeen() : !this.read().includes(person),
          x: fit.x + point.x * fit.scale,
          y: Math.max(fit.y + point.y * fit.scale, LABEL_ROOM),
        },
      ];
    });
  });

  /** The arrows, each with the sign of news that is out of sight on its side (AC-HUB-001.6). */
  protected readonly arrows = computed(() => {
    const from = this.scrolled();
    const to = from + this.size().shown;
    const news = this.places().filter((place) => place.news);
    const arrow = (
      id: 'left' | 'right',
      way: -1 | 1,
      shape: string,
      atEnd: boolean,
      hasNews: boolean,
    ) => {
      // At the end of the city everything on that side is on the screen.
      const shows = hasNews && !atEnd;
      const side = id === 'left' ? 'hub.lookLeft' : 'hub.lookRight';
      const label = this.texts.text(shows ? `${side}News` : side);
      return { id, way, shape, atEnd, news: shows, label };
    };
    return [
      arrow(
        'left',
        -1,
        'm15 18-6-6 6-6',
        from < NEARLY,
        news.some(({ x }) => x - REACH.left < from),
      ),
      arrow(
        'right',
        1,
        'm9 18 6-6-6-6',
        this.ahead() < NEARLY,
        news.some(({ x }) => x + REACH.right > to),
      ),
    ];
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const resized = new ResizeObserver(() => this.measure());
      resized.observe(this.pan().nativeElement);
      resized.observe(this.scene().nativeElement);
      destroyRef.onDestroy(() => resized.disconnect());
    });
  }

  /** The screen has another size: the middle of the view stays where it was in the city. */
  private measure(): void {
    const pan = this.pan().nativeElement;
    const { clientWidth: width, clientHeight: height } = this.scene().nativeElement;
    this.size.set({ width, height, shown: pan.clientWidth });
    pan.scrollLeft = this.centre * width - pan.clientWidth / 2;
    this.scrolled.set(pan.scrollLeft);
  }

  /** The city was scrolled, in whatever way. */
  protected look(): void {
    const { width, shown } = this.size();
    const { scrollLeft } = this.pan().nativeElement;
    this.scrolled.set(scrollLeft);
    // While all of it is there, the place to come back to stays.
    if (!this.fits()) this.centre = (scrollLeft + shown / 2) / width;
  }

  /**
   * A browser leaves a marker that is partly on the screen where it is. Only for the keyboard:
   * under a finger or the mouse, the marker would move away before the press ends.
   */
  protected bringIntoView({ target }: FocusEvent): void {
    if (target instanceof Element && target.matches(':focus-visible')) {
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  /** Moves the city on by a step, or to its end if little would be left after that. */
  protected turn(way: -1 | 1): void {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = STEP * this.size().shown;
    const rest = way < 0 ? this.scrolled() : this.ahead();
    this.pan().nativeElement.scrollBy({
      left: way * (rest < 1.5 * step ? rest : step),
      behavior: calm ? 'auto' : 'smooth',
    });
  }

  protected grab(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' || event.button !== 0 || this.fits()) return;
    // A press on a marker chooses it.
    if (event.target instanceof Element && event.target.closest('button')) return;
    const pan = this.pan().nativeElement;
    this.grabbed.set(event.clientX + pan.scrollLeft);
    // Goes on when the mouse leaves the city.
    pan.setPointerCapture(event.pointerId);
  }

  protected drag(event: PointerEvent): void {
    const grabbed = this.grabbed();
    if (grabbed !== undefined) this.pan().nativeElement.scrollLeft = grabbed - event.clientX;
  }

  protected letGo(): void {
    this.grabbed.set(undefined);
  }

  protected finish({ person }: Talk): void {
    this.talk.set(undefined);
    if (person) this.talked.emit(person);
    else this.started.emit();
  }
}
