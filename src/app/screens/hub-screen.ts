import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { briefingOf, DIALOGUE, type Line, type StoryMission } from '../../game/story/dialogue';
import type { HubBuilding, Offers, Research, Visit } from '../../game/campaign/visit';
import { type HubPersonId, PEOPLE, type PersonId } from '../../game/story/people';
import { BuildDialog } from '../hub/build-dialog';
import { ChoiceDialog } from '../hub/choice-dialog';
import { type BuildingStates, CITY_BUILDINGS } from '../hub/city-buildings';
import { CITY_PLACES, type PlaceId } from '../hub/city-places';
import { CityView } from '../hub/city-view';
import { fitCity, project } from '../hub/perspective';
import { PlaceMarker } from '../hub/place-marker';
import { ResearchDialog } from '../hub/research-dialog';
import { VisitBar, type VisitChoice } from '../hub/visit-bar';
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
  kind: 'talk';
  person: PersonId | undefined;
  lines: readonly Line[];
}

/** Where the way to the next mission leads: to its briefing, or into it without that. */
type Way = Talk | 'mission';

/** What covers the hub. Only one thing at a time. */
type Cover = Talk | { kind: VisitChoice } | { kind: 'without'; way: Way };

/**
 * The hub between two missions: a view of the city, with a marker for everybody who can be talked
 * to, what can be chosen in this visit, and the next mission (REQ-HUB-001 to 007). On a narrow screen the city scrolls sideways. It
 * only shows what it is given and says what the player did.
 */
@Component({
  selector: 'app-hub-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BuildDialog,
    ChoiceDialog,
    CityView,
    Conversation,
    PlaceMarker,
    ResearchDialog,
    VisitBar,
  ],
  template: `
    <main [attr.inert]="cover() ? '' : null">
      <h1 class="spoken">{{ texts.text('hub.title') }}</h1>
      <div class="bar">
        <p>
          {{ texts.text('hub.debt') }} <b data-testid="hub-debt">{{ credits() }}</b>
        </p>
        @if (researched()) {
          <p class="researched" data-testid="hub-researched">{{ researched() }}</p>
        }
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
            @for (marker of markers(); track marker.id) {
              <app-place-marker
                [class.aside]="marker.makesWay === 'aside'"
                [class.above]="marker.makesWay === 'above'"
                [class.building]="marker.isBuilding"
                [style.left.px]="marker.x"
                [style.top.px]="marker.y"
                [testId]="'hub-' + marker.id"
                [person]="marker.above"
                [place]="marker.name"
                [news]="marker.news"
                (chosen)="choose(marker.opens)"
              />
            }
          </div>
        </div>
        <div class="controls">
          @if (choices()) {
            <app-visit-bar
              [offers]="offers()"
              [visit]="visit()"
              (opened)="cover.set({ kind: $event })"
            />
          }
          <div class="go">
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
                  (click)="choose(next.talk)"
                >
                  {{ texts.text('hub.nextMission', { mission: next.name }) }}
                </button>
                @if (briefingSeen()) {
                  <button
                    type="button"
                    class="button primary"
                    data-testid="hub-start"
                    (click)="setOut('mission')"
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
      </div>
    </main>
    @switch (cover()?.kind) {
      @case ('talk') {
        @if (talk(); as open) {
          <app-conversation
            [lines]="open.lines"
            [action]="texts.text(open.person ? 'hub.done' : 'hub.startMission')"
            (finished)="finish(open)"
            (left)="close()"
          />
        }
      }
      @case ('research') {
        <app-research-dialog
          [offered]="offers().research"
          [current]="visit().research"
          (confirmed)="research($event)"
          (left)="close()"
        />
      }
      @case ('build') {
        <app-build-dialog
          [offered]="offers().buildings"
          [current]="visit().building"
          (confirmed)="build($event)"
          (left)="close()"
        />
      }
      @case ('without') {
        <app-choice-dialog
          class="question"
          [heading]="texts.text('hub.without.title')"
          [lead]="texts.text(question())"
          [cancel]="texts.text('hub.without.back')"
          [confirm]="texts.text('hub.without.goOn')"
          (confirmed)="goOn()"
          (left)="close()"
        />
      }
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

    .researched {
      margin-left: auto;
      color: rgb(var(--ui-light) / 80%);
      font-size: 0.8125rem;
      line-height: 1.2;
      text-align: right;
    }

    .bar :is(p:first-child, .button) {
      flex: none;
      white-space: nowrap;
    }

    /* Below the rest, where it has room for more than a word. */
    @media (max-width: 35rem) {
      .bar {
        flex-wrap: wrap;
        row-gap: 0;
      }

      .researched {
        order: 1;
        width: 100%;
        margin: 0;
        text-align: left;
      }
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
      flex-wrap: wrap;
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

    .go {
      display: flex;
      align-items: end;
      gap: 0.5rem;
      margin-left: auto;
    }

    /* Two rows: what can be chosen, and the way on. */
    @media (max-width: 35rem) {
      app-visit-bar,
      .go {
        width: 100%;
      }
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
      line-height: 1.25;
    }

    .question {
      --width: 32rem;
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
  /** What can be chosen in this visit, and what was (REQ-HUB-005). */
  readonly offers = input.required<Offers>();
  readonly visit = input.required<Visit>();
  /** What was researched in the visits before (AC-HUB-006.4). */
  readonly known = input.required<readonly Research[]>();
  /** Whether the player was asked in this visit about going on without a choice. */
  readonly warned = input.required<boolean>();
  /** The player chose the research of this visit, or its building. */
  readonly researchChosen = output<Research>();
  readonly buildingChosen = output<HubBuilding>();
  /** The player is asked now whether to go on without what is still to choose. */
  readonly warning = output();
  /** A conversation with somebody was read to the end. */
  readonly talked = output<PersonId>();
  /** The player starts the next mission, after the briefing or without it. */
  readonly started = output();
  /** The player goes back to the start screen. */
  readonly left = output();

  protected readonly credits = computed(() => this.texts.number(this.debt()));
  protected readonly researched = computed(() => {
    const names = this.known().map((id) => this.texts.text(`hub.research.${id}.name`));
    return names.length > 0
      ? this.texts.text('hub.researched', { names: this.texts.list(names) })
      : '';
  });
  protected readonly cover = signal<Cover | undefined>(undefined);
  protected readonly talk = computed(() => {
    const cover = this.cover();
    return cover?.kind === 'talk' ? cover : undefined;
  });
  /** Whether anything is open in this visit (AC-HUB-005.2). */
  protected readonly choices = computed(() => {
    const { research, buildings } = this.offers();
    return research.length > 0 || buildings.length > 0;
  });
  /** What is missing for a player who goes on now, or nothing (AC-HUB-005.3). */
  private readonly missing = computed(() => {
    const { research, buildings } = this.offers();
    const visit = this.visit();
    const noResearch = research.length > 0 && !visit.research;
    const noBuilding = buildings.length > 0 && !visit.building;
    if (noResearch) return noBuilding ? 'both' : 'research';
    return noBuilding ? 'building' : undefined;
  });
  protected readonly question = computed(() => `hub.without.${this.missing() ?? 'both'}` as const);
  protected readonly briefing = computed(() => {
    const next = this.next();
    if (!next) return undefined;
    return {
      name: this.texts.text(DIALOGUE[next].name),
      talk: {
        kind: 'talk',
        person: undefined,
        lines: briefingOf(next, this.harder()),
      } satisfies Talk,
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
   * The places with somebody who has something to say, where at Dispatch that is the briefing
   * first, and the buildings that the player added. From left to right, as Tab goes through them.
   */
  protected readonly markers = computed(() => {
    const { width, height } = this.size();
    const fit = fitCity(width, height);
    return [...this.places(), ...this.sites()]
      .map(({ at, ...marker }) => ({ ...marker, point: project(...at) }))
      .sort((one, other) => one.point.x - other.point.x)
      .map(({ point, ...marker }) => ({
        ...marker,
        x: fit.x + point.x * fit.scale,
        y: Math.max(fit.y + point.y * fit.scale, LABEL_ROOM),
      }));
  });

  private readonly places = computed(() =>
    CITY_PLACES.flatMap(({ id, marker }) => {
      const person = PERSON_AT[id];
      const lines = DIALOGUE[this.last()].hub[person];
      const briefing = person === 'brandt' ? this.briefing()?.talk : undefined;
      const talk: Talk | undefined = briefing ?? (lines && { kind: 'talk', person, lines });
      if (!talk) return [];
      return [
        {
          id: person as HubPersonId | HubBuilding,
          isBuilding: false,
          makesWay: id === 'airlock' ? ('aside' as const) : undefined,
          at: marker,
          above: PEOPLE[person].name,
          name: this.texts.text(`people.${person}.place`),
          news: briefing ? !this.briefingSeen() : !this.read().includes(person),
          opens: talk as Cover,
        },
      ];
    }),
  );

  /** The buildings whose marker leads somewhere (AC-HUB-007.2, D-5.15). */
  private readonly sites = computed(() =>
    CITY_BUILDINGS.flatMap(({ id, marker, makesWay }) => {
      const state = this.buildings()[id];
      const finished = state === 'finished';
      const { research, buildings } = this.offers();
      if (state === 'empty' || (finished ? research : buildings).length === 0) return [];
      return [
        {
          id: id as HubPersonId | HubBuilding,
          isBuilding: true,
          makesWay,
          at: marker,
          above: this.texts.text(finished ? 'hub.visit.research' : 'hub.underConstruction'),
          name: this.texts.text(`hub.build.${id}.name`),
          news: false,
          opens: { kind: finished ? 'research' : 'build' } as Cover,
        },
      ];
    }),
  );

  /** The arrows, each with the sign of news that is out of sight on its side (AC-HUB-001.6). */
  protected readonly arrows = computed(() => {
    const from = this.scrolled();
    const to = from + this.size().shown;
    const news = this.markers().filter((marker) => marker.news);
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
    this.keepFocus();
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const resized = new ResizeObserver(() => this.measure());
      resized.observe(this.pan().nativeElement);
      resized.observe(this.scene().nativeElement);
      destroyRef.onDestroy(() => resized.disconnect());
    });
  }

  /**
   * What covers the hub gives the focus back to what opened it. That is gone if it was the marker of
   * a building that was changed, and out of reach if one cover followed another. Then the focus
   * goes to what opened the first one, or to the button for buildings.
   */
  private keepFocus(): void {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let opener: Element | null = null;
    let covered = false;
    // Before the cover is created and takes the focus.
    effect(() => {
      if (this.cover() && !covered) opener = document.activeElement;
      covered = this.cover() !== undefined;
    });
    afterRenderEffect(() => {
      if (this.cover() || !opener) return;
      const lost = document.activeElement === document.body || !document.activeElement;
      const target = opener.isConnected
        ? opener
        : host.querySelector('[data-testid="visit-build"]');
      if (lost && target instanceof HTMLElement) target.focus({ preventScroll: true });
      opener = null;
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
    const step = STEP * this.size().shown;
    const rest = way < 0 ? this.scrolled() : this.ahead();
    this.pan().nativeElement.scrollBy({
      left: way * (rest < 1.5 * step ? rest : step),
      behavior: scrolling(),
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

  /** Opens what a marker or a button leads to. The briefing is the way to the next mission. */
  protected choose(cover: Cover): void {
    if (cover.kind === 'talk' && !cover.person) this.setOut(cover);
    else this.cover.set(cover);
  }

  /** Goes on to the next mission, but asks once about what is still to choose (AC-HUB-005.3). */
  protected setOut(way: Way): void {
    if (this.missing() && !this.warned()) {
      this.cover.set({ kind: 'without', way });
      this.warning.emit();
    } else if (way === 'mission') this.started.emit();
    else this.cover.set(way);
  }

  /** The player goes on without the rest. */
  protected goOn(): void {
    const cover = this.cover();
    if (cover?.kind !== 'without') return;
    this.close();
    if (cover.way === 'mission') this.started.emit();
    else this.cover.set(cover.way);
  }

  protected research(id: Research): void {
    this.close();
    this.researchChosen.emit(id);
  }

  /** Chooses the building, and looks at its place (AC-HUB-007.2). */
  protected build(id: HubBuilding): void {
    this.close();
    this.buildingChosen.emit(id);
    const building = CITY_BUILDINGS.find((other) => other.id === id);
    if (!building || this.fits()) return;
    const { width, height, shown } = this.size();
    const fit = fitCity(width, height);
    this.pan().nativeElement.scrollTo({
      left: fit.x + project(...building.marker).x * fit.scale - shown / 2,
      behavior: scrolling(),
    });
  }

  protected close(): void {
    this.cover.set(undefined);
  }

  protected finish({ person }: Talk): void {
    this.close();
    if (person) this.talked.emit(person);
    else this.started.emit();
  }
}

/** How to move the city: at once for players who ask for less motion. */
function scrolling(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}
