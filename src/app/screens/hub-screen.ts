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
import {
  DAMAGE_TALK,
  DIALOGUE,
  EIGHTH_BANK_TALK,
  type Line,
  REBUILDING_TALK,
  type StoryMission,
} from '../../game/story/dialogue';
import {
  type CampaignMission,
  isFieldManager,
  isTheirCityNext,
} from '../../game/campaign/missions';
import {
  type Boost,
  HUB_BUILDINGS,
  type HubBuilding,
  MINI_GAMES,
  type MiniGame,
  type Offers,
  puzzleSizeOf,
  type Research,
  type Visit,
} from '../../game/campaign/visit';
import { type HubPersonId, PEOPLE, type PersonId } from '../../game/story/people';
import { BuildDialog } from '../hub/build-dialog';
import { ChoiceDialog } from '../hub/choice-dialog';
import { type BuildingStates, CITY_BUILDINGS } from '../hub/city-buildings';
import { CITY_PLACES, type PlaceId } from '../hub/city-places';
import { CityView } from '../hub/city-view';
import { GameDialog } from '../hub/mini-games/game-dialog';
import { MissionDialog } from '../hub/mission-dialog';
import type { NextMission } from '../hub/next-mission';
import { LABEL_SPOTS } from '../hub/label-spots';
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

/** Where the way to a mission leads: to its briefing, or into it without that. */
interface Way {
  to: 'briefing' | 'mission';
  next: NextMission;
}

/** What a marker says and does, apart from where it is. */
interface Marked {
  above: string;
  name: string;
  news: boolean;
  /** Nothing for the way to the next mission. */
  opens: Cover | undefined;
}

/** What covers the hub. Only one thing at a time. */
type Cover =
  | { kind: 'talk'; person: PersonId; lines: readonly Line[] }
  | { kind: 'briefing'; next: NextMission }
  | { kind: 'missions'; picked: CampaignMission | null }
  | { kind: 'research' | 'build' }
  | { kind: 'game'; wanted: MiniGame | null }
  | { kind: 'damage'; building: HubBuilding }
  | { kind: 'without'; way: Way };

/**
 * The hub between two missions: a view of the city, with a marker for everybody who can be talked
 * to, what can be chosen in this visit, and the next mission (REQ-HUB-001 to 013). On a narrow
 * screen the city scrolls sideways. It only shows what it is given and says what the player did.
 */
@Component({
  selector: 'app-hub-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BuildDialog,
    ChoiceDialog,
    CityView,
    Conversation,
    GameDialog,
    MissionDialog,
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
        <div class="away">
          <button
            #settingsButton
            type="button"
            class="button"
            data-testid="hub-settings"
            (click)="settingsOpened.emit()"
          >
            <!-- sliders-horizontal from Lucide (lucide.dev), ISC licence. -->
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4" />
            </svg>
            <span>{{ texts.text('hub.settings') }}</span>
          </button>
          <button type="button" class="button" data-testid="hub-leave" (click)="left.emit()">
            {{ texts.text('hub.startScreen') }}
          </button>
        </div>
      </div>
      @if (installHint()) {
        <div class="hint" data-testid="install-hint">
          <p>{{ texts.text('hub.install.text') }}</p>
          <div class="buttons">
            <button
              type="button"
              class="button"
              data-testid="install-close"
              (click)="closeHint(settingsButton)"
            >
              {{ texts.text('hub.install.close') }}
            </button>
            <button
              type="button"
              class="button primary"
              data-testid="install-settings"
              (click)="closeHint(settingsButton); settingsOpened.emit()"
            >
              {{ texts.text('hub.install.settings') }}
            </button>
          </div>
        </div>
      }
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
                [class.building]="marker.isBuilding"
                [class.both-lines]="marker.bothLines"
                [spots]="marker.spots"
                [style.left.px]="marker.x"
                [style.top.px]="marker.y"
                [testId]="'hub-' + marker.id"
                [person]="marker.above"
                [place]="marker.name"
                [news]="marker.news"
                (chosen)="marker.opens ? cover.set(marker.opens) : goToMission()"
              />
            }
          </div>
        </div>
        <div class="controls">
          @if (choices()) {
            <app-visit-bar
              [offers]="offers()"
              [visit]="visit()"
              [boosts]="boosts()"
              (opened)="choose($event)"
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
              @if (next().length > 1) {
                <button
                  type="button"
                  class="button primary"
                  data-testid="hub-next"
                  (click)="goToMission()"
                >
                  {{ texts.text('hub.chooseMission') }}
                </button>
              } @else if (next()[0]; as only) {
                <button
                  type="button"
                  class="button"
                  [class.primary]="!only.seen"
                  data-testid="hub-next"
                  (click)="goToMission()"
                >
                  {{ texts.text('hub.nextMission', { mission: texts.text(only.name) }) }}
                </button>
                @if (only.seen) {
                  <button
                    type="button"
                    class="button primary"
                    data-testid="hub-start"
                    (click)="setOut({ to: 'mission', next: only })"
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
    @let open = cover();
    @switch (open?.kind) {
      @case ('talk') {
        <app-conversation
          [lines]="open.lines"
          [action]="texts.text('hub.done')"
          [sixthWon]="sixthWon()"
          (finished)="heard(open.person)"
          (left)="close()"
        />
      }
      @case ('missions') {
        <app-mission-dialog
          [offered]="next()"
          [current]="open.picked"
          [won]="won()"
          [atRisk]="atRisk()"
          (briefed)="setOut({ to: 'briefing', next: $event })"
          (started)="setOut({ to: 'mission', next: $event })"
          (left)="close()"
        />
      }
      @case ('briefing') {
        <app-conversation
          [lines]="open.next.briefing"
          [action]="texts.text('hub.startMission')"
          (finished)="start(open.next)"
          (left)="leaveBriefing(open.next)"
        />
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
          [upgrades]="offers().upgrades"
          [rebuilds]="offers().rebuilds"
          [upgraded]="upgraded()"
          [current]="visit().building ?? visit().upgrade ?? visit().rebuild"
          (confirmed)="build($event)"
          (left)="close()"
        />
      }
      @case ('game') {
        <app-game-dialog
          [offered]="offers().miniGames"
          [wanted]="open.wanted"
          [played]="visit().miniGame"
          [boosts]="boosts()"
          [size]="puzzleSize()"
          [start]="startGame()"
          (won)="gameWon.emit()"
          (left)="close()"
        />
      }
      @case ('damage') {
        <app-choice-dialog
          class="question"
          [heading]="texts.text('hub.damaged.title', { building: nameOf(open.building) })"
          [lead]="texts.text(lossOf(open.building))"
          [confirm]="texts.text('hub.damaged.close')"
          (confirmed)="close()"
          (left)="close()"
        >
          @for (kept of keptBy(open.building); track kept) {
            <p class="kept">{{ texts.text(kept) }}</p>
          }
        </app-choice-dialog>
      }
      @case ('without') {
        <app-choice-dialog
          class="question"
          [question]="true"
          [heading]="texts.text('hub.without.title')"
          [lead]="texts.text(question())"
          [cancel]="texts.text('hub.without.back')"
          [confirm]="texts.text('hub.without.goOn')"
          (confirmed)="follow(open.way)"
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

    .away {
      display: flex;
      gap: 0.5rem;
    }

    .away svg {
      display: none;
      vertical-align: middle;
    }

    .bar :is(p:first-child, .away, .button) {
      flex: none;
      white-space: nowrap;
    }

    /* Below the rest, where it has room for more than a word. */
    @media (max-width: 35rem) {
      .bar {
        flex-wrap: wrap;
        row-gap: 0;
      }

      /* A sign in place of the word, or the bar would take another line. */
      .away svg {
        display: inline;
      }

      .away span {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }

      .researched {
        order: 1;
        width: 100%;
        margin: 0;
        text-align: left;
      }
    }

    /* Between the bar and the city, so that it covers nothing. */
    .hint {
      display: flex;
      flex-shrink: 0;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.25rem 1rem;
      padding: 0.375rem max(0.5rem, var(--safe-right)) 0.375rem max(1rem, var(--safe-left));
      background: var(--ui-dark);
      font-size: 0.875rem;
      line-height: 1.25;
    }

    .hint p {
      flex: 1 1 14rem;
    }

    .hint .buttons {
      display: flex;
      gap: 0.5rem;
      margin-left: auto;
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

    .kept {
      line-height: 1.4;
    }

    .kept + .kept {
      margin-top: 0.5rem;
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
  /** All that were won, whose land the player holds. */
  readonly won = input.required<readonly CampaignMission[]>();
  /** The next mission, or those to choose from. None after the last one there is (AC-STO-001.5). */
  readonly next = input.required<readonly NextMission[]>();
  /** What the player owes. */
  readonly debt = input.required<number>();
  /** What stands at the places of the buildings that the player adds (AC-HUB-007.2). */
  readonly buildings = input.required<BuildingStates>();
  /** The one of them that is damaged if an attack on the city is turned down now (D-5.27). */
  readonly atRisk = input.required<HubBuilding | null>();
  /** Whose conversations were read to the end since the last mission. */
  readonly read = input.required<readonly PersonId[]>();
  /** What can be chosen in this visit, and what was (REQ-HUB-005). */
  readonly offers = input.required<Offers>();
  readonly visit = input.required<Visit>();
  /** What winning each mini game gives now (AC-HUB-010.3). */
  readonly boosts = input.required<Readonly<Record<MiniGame, Boost>>>();
  /** What was researched in the visits before (AC-HUB-006.4). */
  readonly known = input.required<readonly Research[]>();
  /** Whether the player was asked in this visit about going on without a choice. */
  readonly warned = input.required<boolean>();
  /** Whether to suggest installing the game (AC-OFF-003.3). */
  readonly installHint = input(false);
  readonly installHintClosed = output();
  /** The player chose the research of this visit, or its new building, upgrade or rebuild. */
  readonly researchChosen = output<Research>();
  readonly buildingChosen = output<HubBuilding>();
  readonly upgradeChosen = output<HubBuilding>();
  readonly rebuildChosen = output<HubBuilding>();
  /** Uses the one attempt at a mini game, and says once it is saved whether it can begin. */
  readonly startGame = input.required<(game: MiniGame) => Promise<boolean>>();
  readonly gameWon = output();
  /** The player is asked now whether to go on without what is still to choose. */
  readonly warning = output();
  /** A conversation with somebody was read to the end. */
  readonly talked = output<PersonId>();
  /** The player starts this mission, after its briefing or without it. */
  readonly started = output<CampaignMission>();
  /** The player goes back to the start screen. */
  readonly left = output();
  readonly settingsOpened = output();

  protected readonly credits = computed(() => this.texts.number(this.debt()));
  protected readonly researched = computed(() => {
    const names = this.known().map((id) => this.texts.text(`hub.research.${id}.name`));
    return names.length > 0
      ? this.texts.text('hub.researched', { names: this.texts.list(names) })
      : '';
  });
  protected readonly cover = signal<Cover | undefined>(undefined);
  protected readonly puzzleSize = computed(() => puzzleSizeOf(this.won().length));
  /** Whether there is a mini game to play, or one that was played. */
  private readonly hasGame = computed(
    () => this.offers().miniGames.length > 0 || this.visit().miniGame !== null,
  );
  /** Whether there is something to build, to upgrade or to rebuild. */
  private readonly canBuild = computed(() => {
    const { buildings, upgrades, rebuilds } = this.offers();
    return buildings.length + upgrades.length + rebuilds.length > 0;
  });
  /** The buildings with a finished upgrade, damaged or not. */
  protected readonly upgraded = computed(() =>
    HUB_BUILDINGS.filter((id) => this.buildings()[id].stage === 'upgraded'),
  );
  /** Whether anything is open in this visit (AC-HUB-005.2). */
  protected readonly choices = computed(
    () => this.offers().research.length > 0 || this.canBuild() || this.hasGame(),
  );
  /** What is missing for a player who goes on now, or nothing (AC-HUB-005.3). */
  private readonly missing = computed(() => {
    const visit = this.visit();
    const noResearch = this.offers().research.length > 0 && !visit.research;
    const isBuilding = visit.building ?? visit.upgrade ?? visit.rebuild;
    const noBuilding = this.canBuild() && !isBuilding;
    if (noResearch) return noBuilding ? 'both' : 'research';
    return noBuilding ? 'building' : undefined;
  });
  protected readonly question = computed(() => `hub.without.${this.missing() ?? 'both'}` as const);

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
      const lines = this.linesOf(person);
      const next = this.next();
      const briefs = person === 'brandt' && next.length > 0;
      if (!briefs && !lines) return [];
      return [
        {
          id: person as HubPersonId | HubBuilding,
          isBuilding: false,
          bothLines: true,
          spots: LABEL_SPOTS[id],
          at: marker,
          above: PEOPLE[person].name,
          name: this.texts.text(`people.${person}.place`),
          news: briefs ? next.some(({ seen }) => !seen) : !this.read().includes(person),
          // Nothing for the way to the next mission.
          opens: briefs || !lines ? undefined : ({ kind: 'talk', person, lines } as Cover),
        },
      ];
    }),
  );

  /** The buildings whose marker leads somewhere (AC-HUB-007.2, D-5.15). */
  private readonly sites = computed(() =>
    CITY_BUILDINGS.flatMap(({ id, marker }) => {
      const marked = this.markedAt(id);
      if (!marked) return [];
      return [
        {
          id: id as HubPersonId | HubBuilding,
          isBuilding: true,
          // Damage, also while it is rebuilt, and who there is to talk to (AC-HUB-012.4, 013.5, 002.4).
          bothLines: this.buildings()[id].damaged || marked.opens?.kind === 'talk',
          spots: LABEL_SPOTS[id],
          at: marker,
          ...marked,
        },
      ];
    }),
  );

  /** What the marker of a building says and opens, if it has one now. */
  private markedAt(id: HubBuilding): Marked | undefined {
    const { stage, damaged, rebuilding } = this.buildings()[id];
    if (stage === 'empty') return undefined;
    const name = this.nameOf(id);
    if (stage === 'underConstruction' || rebuilding) {
      if (!this.canBuild()) return undefined;
      const above = this.texts.text(rebuilding ? 'hub.beingRebuilt' : 'hub.underConstruction');
      return { above, name, news: false, opens: { kind: 'build' } };
    }
    // It gives nothing but this until it is rebuilt (AC-HUB-012.3, 012.4).
    if (damaged) {
      const above = this.texts.text('hub.damaged.marker');
      return { above, name, news: false, opens: { kind: 'damage', building: id } };
    }
    if (id === 'bar') {
      const lines = this.linesOf('vik');
      return (
        lines && {
          above: PEOPLE.vik.name,
          name: this.texts.text('people.vik.place'),
          news: !this.read().includes('vik'),
          opens: { kind: 'talk', person: 'vik', lines },
        }
      );
    }
    const game = gameOf(id);
    if (game) {
      if (!this.hasGame()) return undefined;
      const above = this.texts.text(`hub.game.${game}.name`);
      return { above, name, news: false, opens: { kind: 'game', wanted: game } };
    }
    if (this.offers().research.length === 0) return undefined;
    const above = this.texts.text('hub.visit.research');
    return { above, name, news: false, opens: { kind: 'research' } };
  }

  /** Whether mission 6 is won, so that the player speaks in their new role. */
  protected readonly sixthWon = computed(() => isFieldManager(this.won()));

  /** What Penrose says first: of damage, until something is rebuilt (AC-HUB-012.4, 013.6). */
  private readonly damageTalk = computed((): readonly Line[] => {
    const states = Object.values(this.buildings());
    if (states.some(({ rebuilding }) => rebuilding)) return REBUILDING_TALK;
    return states.some(({ damaged }) => damaged) ? DAMAGE_TALK : [];
  });

  /** What somebody has to say now, if anything. */
  private linesOf(person: HubPersonId): readonly Line[] | undefined {
    const isEighthBank = this.last() === 'runOnTheBank' && isTheirCityNext(this.won());
    if (person === 'vik' && isEighthBank) return EIGHTH_BANK_TALK;
    const lines = DIALOGUE[this.last()].hub[person];
    const first = person === 'penrose' ? this.damageTalk() : [];
    return first.length > 0 ? [...first, ...(lines ?? [])] : lines;
  }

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

  /** Opens the choice of the next mission, or its briefing if there is only one. */
  protected goToMission(): void {
    const [next, ...others] = this.next();
    if (others.length > 0) this.cover.set({ kind: 'missions', picked: null });
    else if (next) this.setOut({ to: 'briefing', next });
  }

  /** Goes on to a mission, but asks once about what is still to choose (AC-HUB-005.3). */
  protected setOut(way: Way): void {
    if (this.missing() && !this.warned()) {
      this.cover.set({ kind: 'without', way });
      this.warning.emit();
    } else this.follow(way);
  }

  /** The same without asking. */
  protected follow({ to, next }: Way): void {
    if (to === 'mission') this.start(next);
    else this.cover.set({ kind: 'briefing', next });
  }

  protected start({ mission }: NextMission): void {
    this.close();
    this.started.emit(mission);
  }

  /** Back to the choice, where there is one, with the same mission picked. */
  protected leaveBriefing({ mission }: NextMission): void {
    this.cover.set(this.next().length > 1 ? { kind: 'missions', picked: mission } : undefined);
  }

  protected nameOf(building: HubBuilding): string {
    return this.texts.text(`hub.build.${building}.name`);
  }

  /** What the city lost with a damaged building (AC-HUB-012.4). */
  protected lossOf(building: HubBuilding) {
    return `hub.damaged.${building}` as const;
  }

  /** What it didn't lose (AC-HUB-012.3). */
  protected keptBy(building: HubBuilding) {
    const { stage } = this.buildings()[building];
    return [
      ...(building === 'bar' ? [] : ['hub.damaged.keepsResearch' as const]),
      ...(stage === 'upgraded' ? ['hub.damaged.keepsUpgrade' as const] : []),
    ];
  }

  protected choose(choice: VisitChoice): void {
    this.cover.set(choice === 'game' ? { kind: 'game', wanted: null } : { kind: choice });
  }

  protected research(id: Research): void {
    this.close();
    this.researchChosen.emit(id);
  }

  /** Chooses the building, its upgrade or its rebuild, and looks at its place (AC-HUB-007.2). */
  protected build(id: HubBuilding): void {
    this.close();
    const { upgrades, rebuilds } = this.offers();
    if (rebuilds.includes(id)) this.rebuildChosen.emit(id);
    else if (upgrades.includes(id)) this.upgradeChosen.emit(id);
    else this.buildingChosen.emit(id);
    const building = CITY_BUILDINGS.find((other) => other.id === id);
    if (!building || this.fits()) return;
    const { width, height, shown } = this.size();
    const fit = fitCity(width, height);
    this.pan().nativeElement.scrollTo({
      left: fit.x + project(...building.marker).x * fit.scale - shown / 2,
      behavior: scrolling(),
    });
  }

  /** The hint and its buttons go, so the keyboard goes on from the settings, which it is about. */
  protected closeHint(settings: HTMLElement): void {
    settings.focus({ preventScroll: true });
    this.installHintClosed.emit();
  }

  protected close(): void {
    this.cover.set(undefined);
  }

  protected heard(person: PersonId): void {
    this.close();
    this.talked.emit(person);
  }
}

/** The mini game that a building is there for (D-6.3). */
function gameOf(building: HubBuilding): MiniGame | undefined {
  return (Object.keys(MINI_GAMES) as MiniGame[]).find((game) => MINI_GAMES[game] === building);
}

/** How to move the city: at once for players who ask for less motion. */
function scrolling(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}
