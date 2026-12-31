import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  InjectionToken,
  Injector,
  input,
  output,
  type Signal,
  signal,
  viewChild,
} from '@angular/core';
import type { Bonus } from '../../game/bonuses';
import { startingRanges } from '../../game/combat/weapons';
import type { DebugCommand } from '../../game/debug/debug-commands';
import { flareStatus, unitsInTheOpen } from '../../game/economy/flares';
import { surgeStatus } from '../../game/economy/overcharge';
import { waterPerSecond } from '../../game/economy/water';
import { nextRaids, raidsOnTheWay } from '../../game/enemy/raids';
import { createMission } from '../../game/mission';
import type { MissionResult } from '../../game/mission-result';
import { DIALOGUE, type Line, type StoryMission } from '../../game/story/dialogue';
import type { HubBuilding } from '../../game/campaign/visit';
import { type Statement, statementOf } from '../../game/story/statement';
import { type UnitType, WEAPON_TYPES, type WeaponType } from '../../game/values';
import type { Scenario } from '../../game/scenarios/scenario';
import { ActionBar } from '../hud/action-bar';
import { BankPanel } from '../hud/bank-panel';
import { Texts } from '../i18n/texts';
import { CancelSite } from '../hud/cancel-site';
import { type BuildChoice, ConstructionMenu } from '../hud/construction-menu';
import { DEBUG_MODE, DebugOverlay } from '../hud/debug-overlay';
import { DebugSettings } from '../hud/debug-settings';
import { DeployBar } from '../hud/deploy-preview';
import { GoalList } from '../hud/goal-list';
import { MissionGoal } from '../hud/mission-goal';
import { flareNotice, placingNotice, postEvents, siteNotice, surgeNotice } from '../hud/notices';
import { NotificationArea } from '../hud/notification-area';
import { type Notification, Notifications } from '../hud/notifications';
import type { MessageView } from '../hud/message-history';
import { PauseMenu } from '../hud/pause-menu';
import type { RaidReading } from '../hud/raid-timers';
import { ProductionPanel, type Unmake } from '../hud/production-panel';
import { ResourceBar } from '../hud/resource-bar';
import { ShownGoals } from '../hud/shown-goals';
import { UnitActions } from '../hud/unit-actions';
import { selectedWeapons } from '../hud/weapon-ranges';
import {
  type HudSnapshot,
  bankOf,
  hasShieldCarrier,
  buildMenuOf,
  constructingOf,
  fuelOf,
  goalsOf,
  hasRadar,
  HudState,
  homeOf,
  needsOf,
  productionOf,
  siteOf,
} from '../hud/hud-state';
import { CameraInput } from '../input/camera-input';
import { MissionInput } from '../input/mission-input';
import { Minimap } from '../minimap/minimap';
import { MinimapRings } from '../minimap/minimap-view';
import { BuildingMotion } from '../render/building-motion';
import {
  clampCamera,
  initialCamera,
  type MapSize,
  type Point,
  roundZoom,
  type Viewport,
} from '../render/camera';
import { CanvasRenderer } from '../render/canvas-renderer';
import { Explosions } from '../render/effects';
import { ShieldHits } from '../render/shield-marks';
import { FrameLoop } from '../render/frame-loop';
import { FrameStats } from '../render/frame-stats';
import { GOAL_PULSE_MS } from '../render/goal-marks';
import { GroundMarks } from '../render/ground-marks';
import { Recoil } from '../render/recoil';
import type { FrameInput, Renderer } from '../render/renderer';
import { isShellShotShown } from '../render/shells';
import { Shots } from '../render/shots';
import { TurretAim } from '../render/turret-aim';
import { UnitMotion } from '../render/unit-motion';
import { BattleSounds } from '../sound/battle-sounds';
import { selectionSound } from '../sound/selection-sound';
import { NotificationSounds } from '../sound/notification-sounds';
import { Sounds } from '../sound/sounds';
import { Resolution } from '../settings/resolution';
import { Radio, radioOf, type SentMessage, storyMissionOf } from '../story/radio';
import { ResultScreen } from './result-screen';
import { StatementScreen } from './statement-screen';

/** Creates what draws the mission, so that it can be replaced (A-1.4). */
export const RENDERER_FACTORY = new InjectionToken<(canvas: HTMLCanvasElement) => Renderer>(
  'RENDERER_FACTORY',
  { providedIn: 'root', factory: () => (canvas) => new CanvasRenderer(canvas) },
);

/**
 * The least time between two frames of a mission, in milliseconds (AC-APP-004.5). Phones and tablets draw
 * at most 60 frames a second. It is less than the 16.7 ms between those, because the times of frames
 * vary a little, and more than two frames of a screen with 144. Frames stay evenly spaced, so a screen
 * with 90 gets 45.
 */
export const LEAST_FRAME_MS = new InjectionToken<number>('LEAST_FRAME_MS', {
  providedIn: 'root',
  factory: () => (window.matchMedia('(pointer: coarse)').matches ? 15 : 0),
});

/** Whether the device asks for less motion now, which can change during a mission. */
export const LESS_MOTION = new InjectionToken<() => boolean>('LESS_MOTION', {
  providedIn: 'root',
  factory: () => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    return () => query.matches;
  },
});

/**
 * Whether the minimap is in a corner, as on a desktop, and not over a part of the screen that a phone
 * needs for other things. Follows the size of the window. The styles of the screen and the actions
 * ask the same.
 */
export const MINIMAP_IN_CORNER = new InjectionToken<Signal<boolean>>('MINIMAP_IN_CORNER', {
  providedIn: 'root',
  factory: () => {
    const query = window.matchMedia('(min-width: 40.01rem) and (min-height: 37.5rem)');
    const matches = signal(query.matches);
    query.addEventListener('change', () => matches.set(query.matches));
    return matches.asReadonly();
  },
});

/** The text of each goal of the mission, by its id. */
function goalTextsOf(
  scenario: Scenario,
  mission: StoryMission | undefined,
  texts: Texts,
): Readonly<Record<string, string>> {
  if (!mission) return scenario.goalTexts ?? {};
  return Object.fromEntries(DIALOGUE[mission].goals.map(({ id, key }) => [id, texts.text(key)]));
}

const EMPTY_HUD: HudSnapshot = {
  hasSelection: false,
  hasUnits: false,
  boxNext: false,
  home: undefined,
  radar: false,
  deploy: 'none',
  deployFits: false,
  deployMechs: 0,
  needs: {},
  resources: { substrate: 0, water: 0 },
  fuel: { production: 0, need: 0 },
  waterRate: undefined,
  flare: { phase: 'none' },
  inTheOpen: 0,
  placing: undefined,
  site: undefined,
  production: undefined,
  bank: undefined,
  surge: { phase: 'none' },
  hasShield: false,
  buildMenu: false,
  constructing: undefined,
  goals: [],
};

/** What winning a story mission leads to: its bill, and the hub buildings that were destroyed in it. */
export interface WonMission {
  statement: Statement;
  destroyed: readonly HubBuilding[];
}

/** The canvas fills the window; the interface layer sits on top of it. */
@Component({
  selector: 'app-mission-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionBar,
    BankPanel,
    CancelSite,
    ConstructionMenu,
    DebugOverlay,
    DeployBar,
    GoalList,
    Minimap,
    MissionGoal,
    NotificationArea,
    PauseMenu,
    ProductionPanel,
    ResourceBar,
    ResultScreen,
    StatementScreen,
    UnitActions,
  ],
  providers: [
    {
      provide: Notifications,
      useFactory: () => {
        const sounds = new NotificationSounds(inject(Sounds));
        return new Notifications((notice) => sounds.hear(notice));
      },
    },
  ],
  template: `
    <canvas #canvas></canvas>
    <!-- Out of reach of the keyboard too, while the goal or the result covers it. -->
    <div
      #layer
      class="interface-layer"
      [class.with-radar]="hud.radar()"
      [class.with-minimap]="minimapOpen()"
      [style.--map-ratio]="map().width / map().height"
      [attr.inert]="goalText() || reading() || result() ? '' : null"
    >
      <app-resource-bar
        [resources]="hud.resources()"
        [fuel]="hud.fuel()"
        [waterRate]="hud.waterRate()"
      />
      <app-goal-list
        #goalList
        [class.beside-panel]="besidePanel()"
        [class.paused]="paused()"
        [goals]="hud.goals()"
        [shown]="shownGoals.current()"
        (show)="actions?.goTo($event)"
        (countdownEnded)="actions?.endCountdown($event)"
      />
      <div #rightSide class="right-side">
        <app-notification-area
          [notices]="notifications.current()"
          [collapsed]="besidePanel()"
          (show)="actions?.goTo($event)"
          (read)="actions?.read($event)"
          (expand)="actions?.clear()"
        />
        @if (stats) {
          <app-debug-overlay
            [stats]="stats"
            player="blue"
            [readRaids]="readRaids"
            [readWeapons]="readWeapons"
            (send)="actions?.send($event)"
          />
        }
      </div>
      <app-production-panel
        [production]="hud.placing() ? undefined : hud.production()"
        [resources]="hud.resources()"
        (make)="actions?.make($event)"
        (unmake)="actions?.unmake($event)"
        (setPoint)="actions?.setPoint()"
      />
      <app-bank-panel
        [bank]="hud.placing() ? undefined : hud.bank()"
        (overcharge)="actions?.overcharge($event)"
      />
      <app-construction-menu
        [shown]="hud.buildMenu()"
        [constructing]="hud.constructing()"
        [needs]="hud.needs()"
        [resources]="hud.resources()"
        [placing]="hud.placing()"
        (cancelConstruction)="actions?.cancelConstruction($event)"
        (choose)="actions?.place($event)"
        (confirm)="actions?.confirmBuilding()"
        (dismiss)="actions?.cancelPlacing()"
      />
      <div class="actions global">
        <!-- Nothing to continue before the mission has started, or once it is over. -->
        @if (!goalText() && !reading() && !result()) {
          <app-pause-menu
            [class.beside-panel]="besidePanel()"
            [class.map-open]="minimapOpen()"
            [paused]="paused()"
            [goals]="hud.goals()"
            [messages]="storyMission() ? messages() : undefined"
            (toggled)="actions?.setPaused(!paused())"
            (restart)="restarted.emit()"
            [covered]="covered()"
            (leave)="left.emit()"
            (settingsOpened)="settingsOpened.emit()"
          />
        }
        <app-action-bar
          [boxNext]="hud.boxNext()"
          [hasCamp]="!!hud.home()"
          [minimap]="hud.radar() ? (minimapOpen() ? 'open' : 'closed') : undefined"
          (box)="actions?.box()"
          (home)="actions?.home()"
          (map)="actions?.toggleMap()"
        />
      </div>
      @if (minimapOpen()) {
        <div #minimapBox class="minimap" animate.enter="rise-in">
          <app-minimap [map]="map()" [player]="player" (moved)="actions?.goTo($event)" />
        </div>
      }
      <!-- Placing a building has buttons of its own here. The one nearest to the corner always
           clears or cancels. -->
      @if (!hud.placing()) {
        <div class="actions unit">
          <app-deploy-bar
            [stage]="hud.deploy()"
            [fits]="hud.deployFits()"
            [mechs]="hud.deployMechs()"
            (start)="actions?.startDeploy()"
            (confirm)="actions?.confirmDeploy()"
            (dismiss)="actions?.cancelDeploy()"
          />
          <app-cancel-site [site]="hud.site()" (cancelSite)="actions?.cancelConstruction($event)" />
          @if (hud.deploy() !== 'previewing') {
            <app-unit-actions
              [hasSelection]="hud.hasSelection()"
              [hasUnits]="hud.hasUnits()"
              (clear)="actions?.clear()"
              (stop)="actions?.stop()"
            />
          }
        </div>
      }
    </div>
    <app-mission-goal [title]="goalTitle()" [text]="goalText()" (start)="actions?.start()" />
    @if (reading(); as more) {
      <app-mission-goal
        [title]="more.title"
        [text]="more.text"
        [action]="texts.text('hud.goal.close')"
        (start)="actions?.read(undefined)"
      />
    }
    @if (result(); as ended) {
      @if (statement(); as bill) {
        <!-- Where leaving leads is up to the campaign, here and after a loss. -->
        <app-statement-screen [statement]="bill" (done)="left.emit()" />
      } @else {
        <app-result-screen
          [result]="ended"
          [mission]="storyMission()"
          [message]="lossMessage()"
          (again)="restarted.emit()"
          (leave)="left.emit()"
        />
      }
    }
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
      /* Keeps the layers in it below the dialogs that cover the screen. */
      z-index: 0;
      inset: 0;
      /* Below the resource bar. */
      padding: var(--hud-top) var(--safe-right) var(--safe-bottom) var(--safe-left);
      pointer-events: none;
    }

    /* There the goals are a part of the bar (AC-STO-003.7). Their height is measured, because a
       long one can take two lines. */
    @media (max-width: 40rem) and (orientation: portrait) {
      .interface-layer {
        --hud-top: calc(var(--bar-height) + var(--goals-height, 0px));
      }
    }

    /* The notifications, and the debug overlay below them if there is one, between the top bar and
       the actions. Placed by hand, because an absolute box ignores the padding of the layer. */
    .right-side {
      position: absolute;
      top: var(--hud-top);
      right: 0;
      bottom: var(--side-bottom, var(--hud-bottom));
      left: var(--safe-left);
      display: flex;
      flex-direction: column;
      align-items: flex-end;
    }

    /* The past messages take its place, unless a menu does (D-35.10). */
    .interface-layer:has(app-pause-menu.viewing:not(.beside-panel)) app-notification-area {
      visibility: hidden;
    }

    /* On a phone the past messages make way for the minimap, so the notifications are back. */
    @media not ((min-width: 40.01rem) and (min-height: 37.5rem)) {
      .interface-layer.with-minimap:has(app-pause-menu.viewing) app-notification-area {
        visibility: visible;
      }
    }

    app-notification-area {
      flex-shrink: 0;
    }

    app-debug-overlay {
      margin: 0.5rem var(--safe-right) 0 0;
    }

    /* What needs no selection on the left, and what is done with the selection on the right.
       Under each other on a phone held upright (D-35.4). */
    .actions {
      position: absolute;
      display: flex;
      flex-direction: var(--actions-direction);
      gap: 0.5rem;
      padding: 0.5rem;
    }

    .global {
      bottom: var(--global-bottom);
      left: var(--safe-left);
      align-items: flex-start;
    }

    .unit {
      right: var(--unit-right);
      bottom: var(--unit-bottom);
      align-items: flex-end;
    }

    /* The minimap is as large as its place allows, in the proportions of the map
       (AC-RAD-003.2, 003.3). What is around it is placed by its size. */
    .minimap {
      position: absolute;
      z-index: var(--layer-submenu);
      padding: 6px;
      background: var(--ui-bar);
      box-shadow: 0 0 8px rgb(0 0 0 / 45%);
      pointer-events: auto;
    }

    app-minimap {
      width: var(--minimap-width);
      margin: auto;
    }

    .with-minimap {
      --minimap-height: calc(var(--minimap-width) / var(--map-ratio));
      /* To the upper edge of its box, with the padding. */
      --minimap-top: calc(var(--safe-bottom) + var(--minimap-height) + 12px);
    }

    @keyframes rise {
      from {
        transform: translateY(100%);
      }
    }

    .rise-in {
      animation: rise 200ms ease-out;
    }

    @media (prefers-reduced-motion: reduce) {
      .rise-in {
        animation-duration: 1ms;
      }
    }

    /* On a phone held upright, over the full width, with the actions above it. */
    @media (max-width: 40rem) and (orientation: portrait) {
      /* "Map" is a fourth button. */
      .with-radar {
        --actions-height: calc(4 * 44px + 2.5rem);
      }

      .with-minimap {
        --actions-height: calc(3 * 44px + 2rem);
        /* Leaves 8rem free above the actions, for the battle and the notifications. */
        --minimap-room: calc(
          100dvh - var(--hud-top) - var(--safe-bottom) - var(--actions-height) - 12px - 8rem
        );
        --minimap-width: min(
          100vw - var(--safe-left) - var(--safe-right) - 12px,
          var(--minimap-room) * var(--map-ratio)
        );
        --global-bottom: var(--minimap-top);
        --unit-bottom: var(--minimap-top);
      }

      .minimap {
        right: 0;
        bottom: 0;
        left: 0;
        padding: 6px calc(var(--safe-right) + 6px) calc(var(--safe-bottom) + 6px)
          calc(var(--safe-left) + 6px);
      }
    }

    /* On its side, at the bottom in the middle, with the actions beside it. */
    @media (orientation: landscape) and (not ((min-width: 40.01rem) and (min-height: 37.5rem))) {
      .with-minimap {
        --actions-direction: column;
        --actions-height: calc(3 * 44px + 2rem);
        /* What is left above it for the battle. Beside a map that is taller than wide there is more of
           it to see, so less will do, or its tiles would be too small to read. */
        --above-minimap: calc(7.5rem * min(1, var(--map-ratio)));
        --minimap-room: calc(
          100dvh - var(--hud-top) - var(--safe-bottom) - 12px - var(--above-minimap)
        );
        --minimap-width: min(
          100vw - 2 * max(var(--safe-left), var(--safe-right)) - 16rem,
          var(--minimap-room) * var(--map-ratio)
        );
        --hud-bottom: max(var(--minimap-top), var(--safe-bottom) + var(--actions-height));
      }

      .minimap {
        bottom: 0;
        left: 50%;
        padding-bottom: calc(var(--safe-bottom) + 6px);
        border-radius: 6px 6px 0 0;
        translate: -50%;
      }
    }

    /* On a desktop, in the lower right corner, with the unit actions to its left. */
    @media (min-width: 40.01rem) and (min-height: 37.5rem) {
      .with-minimap {
        --minimap-width: min(300px, 40dvh * var(--map-ratio));
        --unit-right: calc(var(--safe-right) + var(--minimap-width) + 12px + 0.5rem);
        --side-bottom: calc(var(--minimap-top) + 1rem);
      }

      .minimap {
        right: calc(var(--safe-right) + 0.5rem);
        bottom: calc(var(--safe-bottom) + 0.5rem);
        border-radius: 6px;
      }
    }

    /* In a narrow window both groups of actions don't fit beside it, and a dialog in the middle
       would meet it. */
    @media (min-width: 40.01rem) and (max-width: 72rem) and (min-height: 37.5rem) {
      .with-minimap {
        --unit-right: var(--safe-right);
        --unit-bottom: calc(var(--minimap-top) + 0.5rem);
        --side-bottom: initial;
        --hud-bottom: calc(var(--unit-bottom) + var(--actions-height));
      }
    }
  `,
})
export class MissionScreen {
  /** What is played. Read once, when the mission opens. */
  readonly scenario = input.required<Scenario>();
  /** Which mission of the campaign it is. The earliest that it can be if it isn't given (AC-WAR-005.6). */
  readonly missionNumber = input<number | null>();
  /** What the player owes before this mission, which a story mission adds to. */
  readonly balance = input.required<number>();
  /** The player's research and boost. Those of the scenario if it is given none. */
  readonly bonuses = input<readonly Bonus[]>();
  /** The player's hub buildings that stand, for a mission in their city. */
  readonly hubBuildings = input<readonly HubBuilding[]>([]);
  /** Leaves out the goal that a mission opens behind, for a play test (AC-APP-008.3). */
  readonly atOnce = input(false);
  /** The player confirmed starting the mission again, or leaving it (AC-MIS-004.4). */
  readonly restarted = output();
  readonly left = output();
  /** The player wants the settings, from the pause menu. */
  readonly settingsOpened = output();
  /** Whether the settings cover the screen. The mission takes no key then (AC-SET-001.2). */
  readonly covered = input(false);
  /** A story mission was won, with its bill. Sent before the bill is shown (AC-SAV-001.1). */
  readonly won = output<WonMission>();
  protected readonly paused = signal(false);
  /** The radio messages sent so far in this run of the mission, for the pause menu. */
  private readonly sent = signal<readonly SentMessage[]>([]);
  protected readonly messages = computed<readonly MessageView[]>(() =>
    this.sent().map(({ who, key, tick }) => ({ who, text: this.texts.text(key), tick })),
  );
  /**
   * Gives what the player is told until they start the mission. Nothing for a scenario without a
   * goal. A function, so that the text follows the language.
   */
  private readonly goal = signal<(() => string) | undefined>(undefined);
  protected readonly goalText = computed(() => this.goal()?.());
  /** What stands above it: the name of a story mission (AC-STO-003.6). */
  protected readonly goalTitle = computed(() => {
    const mission = this.storyMission();
    return this.texts.text(mission ? `${mission}.name` : 'hud.goal.title');
  });
  /** How the mission ended. Nothing goes on after it is set. */
  protected readonly result = signal<MissionResult | undefined>(undefined);
  /** The story mission that is played, if it is one. */
  protected readonly storyMission = signal<StoryMission | undefined>(undefined);
  /** The bill of a story mission that was won, which shows in place of the result. */
  protected readonly statement = signal<Statement | undefined>(undefined);
  /** What was said about a story mission that was lost. */
  protected readonly lossMessage = signal<Line | undefined>(undefined);
  /** When the start button had opened the screen, for the debug overlay. */
  private readonly openedMs = performance.now();
  private readonly layer = viewChild.required<ElementRef<HTMLElement>>('layer');
  private readonly goalList = viewChild.required('goalList', { read: ElementRef<HTMLElement> });
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly rightSide = viewChild.required<ElementRef<HTMLElement>>('rightSide');
  protected readonly texts = inject(Texts);
  private readonly createRenderer = inject(RENDERER_FACTORY);
  private readonly lessMotion = inject(LESS_MOTION);
  private readonly leastFrameMs = inject(LEAST_FRAME_MS);
  private readonly resolution = inject(Resolution);
  private readonly debugSettings = inject(DebugSettings);
  private readonly sounds = inject(Sounds);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  /** Measured only for the debug overlay. */
  protected readonly stats = inject(DEBUG_MODE) ? new FrameStats() : undefined;
  /** What the buttons show, a few times a second. Empty until the mission has started. */
  protected readonly hud = new HudState(() => this.readHud?.() ?? EMPTY_HUD);
  protected readonly shownGoals = new ShownGoals();
  /** Whether the construction menu or the panel of a building takes the left side. */
  protected readonly besidePanel = computed(
    () =>
      !this.hud.placing() && (!!this.hud.production() || !!this.hud.bank() || this.hud.buildMenu()),
  );
  /** The player is blue for now. */
  protected readonly player = 'blue';
  /** The size of the map in tiles. */
  protected readonly map = signal<MapSize>({ width: 1, height: 1 });
  private readonly minimapInCorner = inject(MINIMAP_IN_CORNER);
  /** Whether the player wants the minimap, once they have opened or closed it. */
  private readonly wantsMinimap = signal<boolean | undefined>(undefined);
  /** On a desktop it opens by itself, until the player closes it (AC-RAD-003.2, 003.3). */
  protected readonly minimapOpen = computed(
    () => this.hud.radar() && (this.wantsMinimap() ?? this.minimapInCorner()),
  );
  private readonly minimap = viewChild(Minimap);
  private readonly minimapBox = viewChild<ElementRef<HTMLElement>>('minimapBox');
  private readonly actionBar = viewChild.required(ActionBar);
  protected readonly notifications = inject(Notifications);
  /** The text of a notification that the player reads in a dialog, while the mission waits. */
  protected readonly reading = signal<Notification['more']>(undefined);
  /** What the buttons do. Exists once the mission has started. */
  protected actions:
    | {
        clear(): void;
        stop(): void;
        box(): void;
        home(): void;
        goTo(place: Point): void;
        endCountdown(goal: string): void;
        toggleMap(): void;
        read(notification: Notification | undefined): void;
        startDeploy(): void;
        confirmDeploy(): void;
        cancelDeploy(): void;
        place(choice: BuildChoice): void;
        confirmBuilding(): void;
        cancelPlacing(): void;
        cancelConstruction(buildingId: number): void;
        make(type: UnitType): void;
        unmake(choice: Unmake): void;
        setPoint(): void;
        overcharge(bankId: number): void;
        start(): void;
        setPaused(paused: boolean): void;
        send(command: DebugCommand): void;
      }
    | undefined;
  private readHud: (() => HudSnapshot) | undefined;
  private raidReading: (() => RaidReading) | undefined;
  /** For the debug panel, which reads it while its raids are open (AC-APP-006.5). */
  protected readonly readRaids = () => this.raidReading?.();
  private weaponReading: (() => readonly WeaponType[]) | undefined;
  /** For the debug panel, which reads it while its weapon ranges are open (AC-APP-006.7). */
  protected readonly readWeapons = () => this.weaponReading?.() ?? [];

  /** A computed, so that the notice of a blackout isn't made again each second of the flare. */
  private readonly greatFlare = computed(() => {
    const flare = this.hud.flare();
    return flare.phase === 'under way' && flare.strength === 'great';
  });

  constructor() {
    effect(() =>
      this.notifications.keep(
        'flare',
        flareNotice(this.hud.flare(), this.hud.inTheOpen(), this.texts),
      ),
    );
    effect(() =>
      this.notifications.keep(
        'surge',
        surgeNotice(this.hud.surge(), this.texts, this.hud.hasShield(), this.greatFlare()),
      ),
    );
    // The next radar starts anew, but what the player closed on a desktop stays closed. On a phone a
    // menu needs the room of the minimap.
    effect(() => {
      const makesWay = !this.hud.radar() || (this.besidePanel() && !this.minimapInCorner());
      if (makesWay) this.wantsMinimap.update((wants) => (wants ? undefined : wants));
    });
    effect(() => this.notifications.keep('site', siteNotice(this.hud.site(), this.texts)));
    effect(() => this.notifications.keep('placing', placingNotice(this.hud.placing(), this.texts)));
    afterNextRender(() => this.run(this.canvas().nativeElement));
  }

  /**
   * Shows how the mission ended. The browser tests of the campaign call it through Angular's tools
   * for debugging, because playing to the end takes too long.
   */
  private end(result: MissionResult): void {
    const mission = this.storyMission();
    if (mission && result.outcome === 'won') {
      const statement = statementOf(mission, this.balance(), result, {
        harder: this.scenario().harder,
        missionNumber: this.missionNumber(),
      });
      this.won.emit({ statement, destroyed: result.hubBuildingsDestroyed ?? [] });
      this.statement.set(statement);
    }
    this.result.set(result);
  }

  /** Gives the text of the goal that the mission opens with, if it has one. */
  private goalOf(
    { goal }: Scenario,
    mission: StoryMission | undefined,
  ): (() => string) | undefined {
    if (mission) {
      const key = DIALOGUE[mission].goals[0]?.key;
      return key && (() => this.texts.text(key));
    }
    return goal && (() => this.texts.text(`mission.goals.${goal}`));
  }

  /** Starts the mission and shows it on the canvas until the screen is destroyed. */
  private run(canvas: HTMLCanvasElement): void {
    const scenario = this.scenario();
    const bonuses = this.bonuses();
    const missionNumber = this.missionNumber();
    const state = createMission({
      scenario,
      seed: Math.floor(Math.random() * 2 ** 32),
      ...(bonuses && { bonuses }),
      hubBuildings: this.hubBuildings(),
      ...(missionNumber !== undefined && { missionNumber }),
    });
    const { map } = state;
    this.map.set({ width: map.width, height: map.height });
    const storyMission = storyMissionOf(state);
    this.storyMission.set(storyMission);
    const renderer = this.createRenderer(canvas);
    const shots = new Shots();
    const explosions = new Explosions();
    const shieldHits = new ShieldHits();
    const battleSounds = new BattleSounds(this.sounds, this.player);
    const motion = new UnitMotion();
    const buildingMotion = new BuildingMotion();
    const recoil = new Recoil();
    const aim = new TurretAim();
    const groundMarks = new GroundMarks();
    const rings = new MinimapRings(this.player);
    // Exists once the canvas has a size, and is reused for every frame.
    let frame: FrameInput | undefined;
    let pixelRatio = 0;
    const missionInput = new MissionInput(
      () => frame,
      (command) => loop.send(command),
      this.player,
      // Escape pauses and continues when it has nothing else to end (AC-MIS-004.5). Once the
      // mission is over, nothing is left to pause.
      () => {
        if (!this.result()) this.actions?.setPaused(!this.paused());
      },
      (selected) => {
        const answer = selectionSound(selected);
        if (answer) this.sounds.play(answer);
      },
      (kind) => this.sounds.play(kind),
      () => {
        if (this.hud.radar() && !this.result()) this.actions?.toggleMap();
      },
    );
    const { placement } = missionInput;

    const resize = (viewport: Viewport): FrameInput => {
      pixelRatio = this.resolution.pixelRatio();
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
        explosions: explosions.current,
        shieldHits,
        motion,
        buildingMotion,
        recoil,
        aim,
        groundMarks,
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
        const hadSelection = missionInput.selection.ids().size > 0;
        missionInput.handle(intent);
        // Turns the box button off at once, so that a press does what the button shows.
        // After a building was dragged, or a tap moved a wall, the confirm button must fit its
        // new place. And a click on an empty place clears the selection, and closes the panels
        // with it.
        const cleared = hadSelection && missionInput.selection.ids().size === 0;
        const tapped = intent.type === 'tap' || intent.type === 'doubleTap';
        const moved = intent.type === 'drop' || (tapped && placement.active);
        if (intent.type === 'boxEnd' || moved || cleared) this.hud.refresh();
      },
      placement,
      () => this.resolution.pixelRatio(),
    );

    this.readHud = () => ({
      hasSelection: missionInput.selection.ids().size > 0,
      hasUnits: missionInput.hasUnits(),
      boxNext: input.boxNext,
      // The player is blue for now.
      home: homeOf(state, 'blue'),
      radar: hasRadar(state, 'blue'),
      deploy: missionInput.deployStage(),
      deployFits: missionInput.deployFits(),
      deployMechs: missionInput.deployMechs(),
      needs: needsOf(state, 'blue'),
      resources: state.resources.blue,
      fuel: fuelOf(state, 'blue'),
      waterRate: waterPerSecond(state, 'blue'),
      flare: flareStatus(state),
      inTheOpen: unitsInTheOpen(state, 'blue'),
      placing: placement.status(),
      site: siteOf(state, 'blue', missionInput.selection.ids()),
      production: productionOf(
        state,
        'blue',
        missionInput.selection.ids(),
        missionInput.rally.active,
      ),
      bank: bankOf(state, 'blue', missionInput.selection.ids()),
      surge: surgeStatus(state, 'blue'),
      hasShield: hasShieldCarrier(state, 'blue'),
      buildMenu: buildMenuOf(state, 'blue', missionInput.selection.ids()),
      constructing: constructingOf(
        state,
        'blue',
        missionInput.selection.ids(),
        placement.pending(),
      ),
      goals: goalsOf(state, goalTextsOf(scenario, storyMission, this.texts), {
        percent: (share) => this.texts.percent(share),
        harvestersLeft: (count) => this.texts.count('hud.goalList.harvestersLeft', count),
      }),
    });
    this.raidReading = () => ({ next: nextRaids(state), onTheWay: raidsOnTheWay(state) });
    this.weaponReading = () => selectedWeapons(state, missionInput.selection.ids());
    /**
     * Moves the view to a place. On a phone the minimap covers so much that the place would be
     * behind it, so it goes to the middle of what is free.
     */
    const goTo = ({ x, y }: Point) => {
      if (!frame) return;
      const { viewport, zoom } = frame.camera;
      const { hidden = 0, top = 0 } = viewport;
      const lower = hidden > 0 ? (hidden - top) / 2 / zoom : 0;
      frame.camera = clampCamera({ ...frame.camera, centre: { x, y: y + lower } }, map);
    };
    // While anything covers the mission, the keys of the window do nothing.
    effect(
      () => {
        const covered = this.covered() || !!this.goal() || !!this.reading();
        input.ignoreKeys = missionInput.ignoreKeys = covered;
      },
      { injector: this.injector },
    );
    /** Opens the text of a notification, or closes it and goes on as before (D-35.9). */
    const read = (notification: Notification | undefined) => {
      this.reading.set(notification?.more);
      if (notification) {
        loop.pause();
        this.notifications.withdraw(notification.id);
      } else if (!this.paused()) loop.resume();
    };
    this.actions = {
      start: () => {
        this.goal.set(undefined);
        this.actions?.setPaused(false);
      },
      setPaused: (paused: boolean) => {
        this.paused.set(paused);
        if (paused) loop.pause();
        else loop.resume();
      },
      send: (command: DebugCommand) => loop.send(command),
      goTo,
      endCountdown: (goal: string) => loop.send({ type: 'endCountdown', goal }),
      toggleMap: () => {
        const opens = !this.minimapOpen();
        // The menu closes for it, as it does for the notifications.
        if (opens && this.besidePanel() && !this.minimapInCorner()) this.actions?.clear();
        const hadFocus = !!this.minimapBox()?.nativeElement.contains(document.activeElement);
        this.wantsMinimap.set(opens);
        if (hadFocus) this.actionBar().focusMap();
      },
      read,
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
      place: ({ type, byTouch, mouse }: BuildChoice) => {
        // A box would take the drag that moves the building.
        if (missionInput.startPlacing(type, byTouch, mouse)) input.boxNext = false;
        this.hud.refresh();
      },
      confirmBuilding: () => {
        placement.confirm();
        this.hud.refresh();
      },
      cancelPlacing: () => {
        placement.cancel();
        this.hud.refresh();
      },
      cancelConstruction: (buildingId: number) => missionInput.cancelConstruction(buildingId),
      make: (type: UnitType) => {
        const id = this.hud.production()?.id;
        if (id !== undefined) missionInput.enqueue(id, type);
      },
      unmake: ({ index, unitType }: Unmake) => {
        const id = this.hud.production()?.id;
        if (id !== undefined) missionInput.dequeue(id, index, unitType);
      },
      overcharge: (bankId: number) => missionInput.overcharge(bankId),
      setPoint: () => {
        // Pressing it again changes the mind.
        if (missionInput.rally.active) missionInput.rally.cancel();
        else missionInput.startRally();
        this.hud.refresh();
      },
      home: () => {
        // The camp may have moved since the last reading.
        this.hud.refresh();
        const home = this.hud.home();
        if (home) goTo(home);
      },
    };

    // As a new mission has them.
    let sentRanges = startingRanges();
    /**
     * Tells the mission the ranges of the debug panel that it doesn't have yet. Once a frame at
     * most, so that dragging a slider sends only where it is now.
     */
    const sendRanges = () => {
      const ranges = this.debugSettings.weaponRanges();
      // The settings replace the object to change it, so most frames end here.
      if (ranges === sentRanges) return;
      for (const weapon of WEAPON_TYPES) {
        const range = ranges[weapon];
        if (range !== sentRanges[weapon]) loop.send({ type: 'debugSetRange', weapon, range });
      }
      sentRanges = ranges;
    };

    let pulseMs = 0;
    let wasPlacing = false;
    let wasSettingPoint = false;
    const draw = (alpha: number, elapsedMs: number) => {
      if (!frame) return;
      input.update(elapsedMs);
      missionInput.update(elapsedMs);
      // They belong to what happens in the mission, so they run at its speed and stand still with
      // it (D-31.9). The rest of the frame keeps to real time.
      const missionMs = this.paused() || this.reading() ? 0 : elapsedMs * loop.speed;
      shots.update(missionMs);
      recoil.update(missionMs);
      explosions.update(missionMs);
      shieldHits.update(missionMs);
      // Can change without the size changing, when the window moves to another screen, or in the
      // settings.
      if (this.resolution.pixelRatio() !== pixelRatio) resize(frame.camera.viewport);
      frame.alpha = alpha;
      frame.box = missionInput.box;
      frame.selected = missionInput.selection.ids();
      frame.footprint = missionInput.footprint();
      frame.rally = missionInput.rallyPoint();
      frame.ranges = this.debugSettings.showRanges();
      frame.fogHidden = this.debugSettings.hideFog();
      // In real time like the marks of orders, because it belongs to the interface.
      pulseMs = (pulseMs + elapsedMs) % GOAL_PULSE_MS;
      frame.lessMotion = this.lessMotion();
      frame.goalPulse = frame.lessMotion ? undefined : pulseMs / GOAL_PULSE_MS;
      // From the settings, to outline it at once, also while the command waits (D-31.3).
      frame.weaponRanges = this.debugSettings.weaponRanges();
      sendRanges();
      // Set after the effects, which belong to the ticks that ran at the speed until now.
      loop.speed = this.debugSettings.speed();
      // Placing ends by a click, a key or what happens in the mission, and shows at once.
      if (wasPlacing !== placement.active) {
        wasPlacing = placement.active;
        this.hud.refresh();
      }
      // The same for the rally point, which a tap on the map sets.
      if (wasSettingPoint !== missionInput.rally.active) {
        wasSettingPoint = missionInput.rally.active;
        this.hud.refresh();
      }
      this.hud.update(elapsedMs);
      this.shownGoals.update(this.hud.goals(), this.paused() || this.reading() ? 0 : elapsedMs);
      this.notifications.update(
        elapsedMs,
        !this.paused() && !this.reading() && !this.besidePanel(),
      );
      renderer.render(frame);
      this.minimap()?.draw(frame, rings, elapsedMs);
    };
    const loop = new FrameLoop(
      state,
      draw,
      undefined,
      this.stats,
      undefined,
      () => {
        const fogHidden = this.debugSettings.hideFog();
        shots.record(state.events, (shot) => isShellShotShown(state, this.player, shot, fogHidden));
        recoil.record(state.events);
        explosions.record(state, this.player, fogHidden);
        shieldHits.record(state.events);
        battleSounds.record(state, frame?.camera, fogHidden);
        // Ticks of the same frame after the end change nothing, so they'd add the last step again.
        if (!this.result()) {
          motion.record(state.units);
          buildingMotion.record(state);
          // The player is blue for now.
          groundMarks.record(state, motion, 'blue');
          aim.record(state, this.player, this.debugSettings.hideFog());
        }
        // Also while the minimap is closed, so that it still rings when it opens after an alert.
        rings.record(state);
        postEvents(this.notifications, state.events, this.player, this.texts);
        radio.afterTick();
        runScript();
        // The mission is over: it stops, and the last frames still show what happened.
        if (state.result && !this.result()) {
          loop.pause();
          this.lossMessage.set(radio.lossMessage());
          this.end(state.result);
        }
      },
      this.leastFrameMs,
    );
    const radio = new Radio(
      state,
      radioOf(state),
      this.notifications,
      this.texts,
      (command) => loop.send(command),
      this.sent,
    );
    /** Lets a development scenario act between two ticks. */
    const runScript = () => {
      for (const command of scenario.script?.(state) ?? []) loop.send(command);
    };
    runScript();
    // Before the first tick, because a restarted mission starts with those of `VALUES` (D-31.4).
    sendRanges();
    // Before the browser shows the screen, so that no button comes or goes with the first frame.
    this.hud.refresh();

    let size = { width: 0, height: 0 };
    const observer = new ResizeObserver((entries) => {
      const goalList = this.goalList().nativeElement;
      const rightSide = this.rightSide().nativeElement;
      for (const { target, contentRect } of entries) {
        if (target === goalList) {
          // Not through the template, which would only follow after the next frame.
          const height = `${goalList.offsetHeight}px`;
          this.layer().nativeElement.style.setProperty('--goals-height', height);
        } else if (target !== rightSide)
          size = { width: contentRect.width, height: contentRect.height };
      }
      const { width, height } = size;
      if (width === 0 || height === 0) return;
      // Drawn at once: resizing clears the canvas, and the browser shows it before
      // the next frame of the loop.
      const isFirst = !frame;
      // What the top bar, with the goals that are a part of it, and the actions leave free, which
      // this element fills. A notch is taken to be as wide on the other side.
      const { offsetTop: top, offsetHeight, offsetLeft: sides } = rightSide;
      const bottom = Math.max(0, height - top - offsetHeight);
      const box = this.minimapInCorner() ? undefined : this.minimapBox()?.nativeElement;
      const hidden = box?.offsetHeight ?? 0;
      renderer.render(resize({ width, height, top, bottom, sides, hidden }));
      if (isFirst) this.stats?.recordStart(performance.now() - this.openedMs);
    });

    observer.observe(canvas);
    observer.observe(this.goalList().nativeElement);
    // The minimap changes what is free.
    observer.observe(this.rightSide().nativeElement);
    // The mission opens paused behind its goal, which is all that can be used (AC-MIS-001.5).
    const goal = this.atOnce() ? undefined : this.goalOf(scenario, storyMission);
    if (goal) {
      this.goal.set(goal);
      this.actions.setPaused(true);
    }
    // A restarted mission runs at the speed set in the panel from its first frame (D-31.4).
    loop.speed = this.debugSettings.speed();
    loop.start();
    // Stays paused when shown again, until the player continues (AC-MIS-004.3).
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') this.actions?.setPaused(true);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    // Also when the player switches to another program, which the browser reports as a blur of the
    // window (D-29.6). A blur of an element doesn't reach the window, because it doesn't bubble.
    // While the goal shows, the mission is paused already. Once it is over, nothing is left to pause.
    const onBlur = () => {
      if (!this.result()) this.actions?.setPaused(true);
    };
    window.addEventListener('blur', onBlur);
    this.destroyRef.onDestroy(() => {
      loop.stop();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onBlur);
      input.disconnect();
      missionInput.disconnect();
      observer.disconnect();
    });
  }
}
