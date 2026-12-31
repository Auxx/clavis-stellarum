/**
 * Shows the screens and the parts of the HUD with every text of the language marked, in their
 * various states, and fails on text that isn't marked (AC-APP-007.1). The debug tools and the
 * development scenarios are left out (D-38.6). The last test fails on a text in the English file
 * that none of them asked for, which is one that nothing uses or a state that is missing here.
 * As it shows every dialog, it also fails on a positive button that is not the last of those beside
 * it (AC-APP-003.6).
 */
import { Component, input, type Type } from '@angular/core';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import type { RunnerTask } from 'vitest';
import { costOf } from '../../game/buildings/construction';
import type { Forces } from '../../game/campaign/forces';
import {
  ADVANCED_RESEARCH,
  boostsOf,
  HUB_BUILDINGS,
  MINI_GAMES,
  type MiniGame,
  type PuzzleSize,
  NEW_CAMPAIGN,
  NEW_VISIT,
  NO_OFFERS,
  RESEARCH,
  RESEARCH_BUILDINGS,
} from '../../game/campaign/visit';
import { bringFlareForward } from '../../game/economy/flares';
import { createMission } from '../../game/mission';
import type { MissionResult } from '../../game/mission-result';
import { neighbours } from '../../game/puzzles/board';
import { createImplantTuning } from '../../game/puzzles/implant-tuning';
import { createSupplyHack, trapsAround } from '../../game/puzzles/supply-hack';
import { firstStateOf } from '../../game/campaign/play-test-state';
import { DEV_SCENARIOS } from '../../game/scenarios/dev-scenarios';
import { type Scenario, SCENARIOS } from '../../game/scenarios/scenario';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { briefingOf, DIALOGUE } from '../../game/story/dialogue';
import { PEOPLE, type PersonId } from '../../game/story/people';
import { COUNTED_CHARGES, PLAIN_CHARGES, type Statement } from '../../game/story/statement';
import { VALUES } from '../../game/values';
import { App } from '../app';
import { type LoadedSave, NEW_SAVE, readSave, SAVE_VERSION } from '../campaign/save';
import { SAVE_STORAGE, SaveStore } from '../campaign/save-store';
import afterMission1 from '../campaign/testing/save-0.3.0-after-mission-1.json';
import afterMission2 from '../campaign/testing/save-0.3.0-after-mission-2.json';
import { ActionBar, TOUCH_DEVICE } from '../hud/action-bar';
import { BankPanel } from '../hud/bank-panel';
import { CancelSite } from '../hud/cancel-site';
import { ConstructionMenu } from '../hud/construction-menu';
import { CostLabel } from '../hud/cost-label';
import { DeployBar } from '../hud/deploy-preview';
import { GoalList } from '../hud/goal-list';
import { MessageHistory } from '../hud/message-history';
import { MissionGoal } from '../hud/mission-goal';
import { flareNotice, placingNotice, postEvents, siteNotice, surgeNotice } from '../hud/notices';
import { NotificationArea } from '../hud/notification-area';
import { PauseMenu } from '../hud/pause-menu';
import { Portrait } from '../hud/portrait';
import { ProductionPanel } from '../hud/production-panel';
import { ResourceBar } from '../hud/resource-bar';
import { Notifications } from '../hud/notifications';
import { Minimap } from '../minimap/minimap';
import { MinimapRings } from '../minimap/minimap-view';
import { UnitActions } from '../hud/unit-actions';
import { CityBrush } from '../hub/city-brush';
import { type BuildingStates, buildingStatesOf, NO_BUILDINGS } from '../hub/city-buildings';
import { CITY_LAYERS } from '../hub/city-drawing';
import { cityTextOf } from '../hub/city-text';
import { CityView } from '../hub/city-view';
import { nextMissionsOf } from '../hub/next-mission';
import { GameDialog } from '../hub/mini-games/game-dialog';
import { GameScreen } from '../hub/mini-games/game-screen';
import { MissionDialog } from '../hub/mission-dialog';
import { CITY_HEIGHT, CITY_MAX_WIDTH } from '../hub/perspective';
import { recordingContext } from '../hub/testing/recording-context';
import { Install } from '../offline/install';
import { ArtworkScreen } from '../screens/artwork-screen';
import { BriefingScreen } from '../screens/briefing-screen';
import { HubScreen } from '../screens/hub-screen';
import { MissionScreen, RENDERER_FACTORY } from '../screens/mission-screen';
import { PlayTestDialog } from '../screens/play-test-dialog';
import { PlayTestList, playTestTitle } from '../screens/play-test-list';
import { ResultScreen } from '../screens/result-screen';
import { StartScreen } from '../screens/start-screen';
import { StatementScreen } from '../screens/statement-screen';
import { TEST_MODE } from '../screens/test-mode';
import { CampaignSettings } from '../settings/campaign-settings';
import { SettingsDialog } from '../settings/settings-dialog';
import { fakeFullScreen } from '../settings/testing/fake-full-screen';
import { Conversation } from '../story/conversation';
import english from './english';
import { Texts } from './texts';
import { outsideMarks, unmarkedIn, useMarkedTexts } from './testing-marks';

/** What may stand in the code: the names of factions and people (D-38.7). */
const ALLOWED = new Set([
  'Hartmann-Valois',
  ...Object.values(PEOPLE).flatMap(({ name }) => (name === null ? [] : [name])),
]);

const RESULT: MissionResult = {
  outcome: 'won',
  ticks: 9_000,
  flares: 2,
  unitsLost: 1,
  enemiesDestroyed: 3,
};
/** A bill with a line for everything there can be one for. */
const STATEMENT: Statement = {
  mission: 'arrivalFee',
  oldBalance: 96_400,
  lines: [
    ...PLAIN_CHARGES.map((charge) => ({ charge, amount: 5 })),
    ...COUNTED_CHARGES.map((charge) => ({ charge, count: 2, amount: 5 })),
  ],
  newBalance: 96_500,
  seconds: 450,
  unitsLost: 1,
  enemiesDestroyed: 3,
};

/** The city without its drawing, which is checked below. */
@Component({ selector: 'app-city-view', template: '' })
class PlainCity {
  readonly debt = input.required<number>();
  readonly buildings = input.required<BuildingStates>();
  readonly hiddenLeft = input(0);
  readonly hiddenRight = input(0);
}

const FIRST_INSTALMENT = {
  mission: 'firstInstalment',
  harder: false,
  name: DIALOGUE.firstInstalment.name,
  briefing: DIALOGUE.firstInstalment.briefing,
  seen: false,
} as const;
const BOOSTS = boostsOf(NEW_CAMPAIGN);
const LINE = { who: 'brandt', key: 'arrivalFee.briefing.0' } as const;
/** What the HUD is given of the story, which is text already. Only once the texts are marked. */
const goalText = () => TestBed.inject(Texts).text('arrivalFee.goals.beaconReached');
const lineText = () => TestBed.inject(Texts).text(LINE.key);
const goals = () => [
  {
    id: 'one',
    text: goalText(),
    done: false,
    amount: '1/2',
    canEnd: true as const,
    place: { x: 1, y: 1 },
  },
  { id: 'two', text: goalText(), done: true, amount: undefined, place: undefined },
  ...[1, 6].map((left) => ({
    id: `left-${left}`,
    text: goalText(),
    done: false,
    amount: TestBed.inject(Texts).count('hud.goalList.harvestersLeft', left),
    place: undefined,
  })),
];

/**
 * The positive buttons that have another button to their right (AC-APP-003.6). Those of a page,
 * which stacks its buttons (D-52.2), are left out.
 */
function misplacedIn(root: Element): string[] {
  return [...root.querySelectorAll('.button.primary')]
    .filter((primary) => !primary.parentElement?.matches('.page'))
    .filter((primary) => {
      let next = primary.nextElementSibling;
      while (next && !next.matches('button')) next = next.nextElementSibling;
      return next !== null;
    })
    .map((primary) => `not the last button: ${primary.getAttribute('data-testid')}`);
}

/** The keys that were asked for, without the form of a text with a number in it. */
const asked = new Set<string>();
/**
 * Values that were put into a text and are words from the code. The marks around the text would
 * hide them.
 */
const loose: string[] = [];

function keysOf(texts: object, before = ''): string[] {
  return Object.entries(texts).flatMap(([name, value]) => {
    const key = before + name;
    if (typeof value === 'string') return [key];
    return 'one' in (value as object) ? [key] : keysOf(value as object, `${key}.`);
  });
}

/** Whether a test other than the last was left out, such as by a filter on its name. */
function hasSkipped(tasks: readonly RunnerTask[]): boolean {
  return tasks.some((task) => task.mode === 'skip' || ('tasks' in task && hasSkipped(task.tasks)));
}

describe('nothing is forgotten (AC-APP-007.1)', () => {
  afterEach(() => vi.restoreAllMocks());

  beforeEach(() => {
    loose.length = 0;
    const texts = Texts.prototype as unknown as Record<'translate', (...a: unknown[]) => string>;
    const translate = texts.translate;
    vi.spyOn(texts, 'translate').mockImplementation(function (this: unknown, ...args) {
      const [key, params] = args as [string, Record<string, string>];
      asked.add(key.replace(/\.(one|other)$/, ''));
      for (const value of Object.values(params)) {
        const rest = outsideMarks(value);
        if (/\p{L}/u.test(rest) && !ALLOWED.has(rest)) loose.push(`value in ${key}: ${value}`);
      }
      return translate.apply(this, args);
    });
    TestBed.configureTestingModule({
      // To show what is there while a part loads, and when it can't be loaded.
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        { provide: TOUCH_DEVICE, useValue: true },
        // For the buttons that only `?test` adds to the start screen.
        { provide: TEST_MODE, useValue: true },
        {
          provide: RENDERER_FACTORY,
          useValue: () => ({ resize: () => undefined, render: () => undefined }),
        },
        {
          provide: SAVE_STORAGE,
          useValue: {
            read: () => Promise.resolve(undefined),
            write: () => Promise.reject(new Error('refused')),
          },
        },
      ],
    });
    // Before anything is created, or it can't be replaced.
    TestBed.overrideComponent(HubScreen, {
      remove: { imports: [CityView] },
      add: { imports: [PlainCity] },
    });
    useMarkedTexts();
  });

  /**
   * Creates a component with inputs, and gives what has no mark, and which positive button is in
   * the wrong place, before and after each press.
   */
  function show<T>(component: Type<T>, inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(component);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const found = () => [...unmarkedIn(root, ALLOWED), ...loose, ...misplacedIn(root)];
    const press = (testId: string) => {
      const button = root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
      if (!button) throw new Error(`no ${testId}`);
      button.click();
      fixture.detectChanges();
    };
    const set = (name: string, value: unknown) => {
      fixture.componentRef.setInput(name, value);
      fixture.detectChanges();
    };
    return { fixture, root, found, press, set };
  }

  describe('the HUD', () => {
    it('the actions', () => {
      expect(show(ActionBar, { boxNext: false, hasCamp: true }).found()).toEqual([]);
      for (const minimap of ['open', 'closed']) {
        const bar = show(ActionBar, { boxNext: false, hasCamp: true, minimap });
        expect(bar.root.querySelector('[data-testid="action-map"]')).not.toBeNull();
        expect(bar.found()).toEqual([]);
      }
      expect(show(UnitActions, { hasSelection: true, hasUnits: true }).found()).toEqual([]);
      const site = { id: 1, type: 'wall', percent: 5, cancellable: true };
      expect(show(CancelSite, { site }).found()).toEqual([]);
      expect(show(DeployBar, { stage: 'available', fits: true }).found()).toEqual([]);
      expect(show(DeployBar, { stage: 'available', fits: true, mechs: 2 }).found()).toEqual([]);
      expect(show(DeployBar, { stage: 'previewing', fits: false }).found()).toEqual([]);
    });

    it('the costs', () => {
      for (const cost of [{ substrate: 100 }, { water: 40 }, { substrate: 100, water: 40 }]) {
        const resources = { substrate: 0, water: 0 };
        expect(show(CostLabel, { cost, resources }).found()).toEqual([]);
      }
    });

    it('the goals', () => {
      expect(show(GoalList, { goals: goals(), shown: goals() }).found()).toEqual([]);
      expect(show(MissionGoal, { text: goalText() }).found()).toEqual([]);
    });

    it('the messages and the pause menu', () => {
      const messages = [{ who: LINE.who, text: lineText(), tick: 30 }];
      expect(show(MessageHistory, { messages }).found()).toEqual([]);
      const menu = show(PauseMenu, { paused: false, goals: goals(), messages });
      expect(menu.found()).toEqual([]);
      menu.set('paused', true);
      expect(menu.found()).toEqual([]);
      for (const choice of ['restart', 'leave']) {
        menu.press(`pause-${choice}`);
        expect(menu.found()).toEqual([]);
        menu.press('pause-cancel');
      }
      menu.press('pause-messages');
      expect(menu.found()).toEqual([]);
    });

    it('the notifications', () => {
      const notice = (id: number) => ({
        id,
        urgency: 'info',
        title: PEOPLE.brandt.name,
        text: lineText(),
        who: 'brandt',
        progress: 50,
        place: { x: 1, y: 1 },
      });
      const read = { ...notice(2), more: { title: 'x', text: 'y' }, place: undefined };
      for (const notices of [[notice(1)], [notice(1), read]]) {
        const area = show(NotificationArea, { notices });
        expect(area.found()).toEqual([]);
        area.set('collapsed', true);
        expect(area.found()).toEqual([]);
      }
    });

    it('what the notices of a mission say', () => {
      const texts = TestBed.inject(Texts);
      const notifications = TestBed.runInInjectionContext(() => new Notifications());
      const at = { x: 1, y: 1, faction: 'blue' } as const;
      postEvents(
        notifications,
        [
          { type: 'underAttack', kind: 'unit', id: 1, unitType: 'harvester', ...at },
          { type: 'noFieldLeft', id: 2, ...at },
          { type: 'hijacked', id: 3, buildingType: 'barracks', ...at },
          { type: 'bankFull', id: 5, ...at },
          { type: 'mechsNotDeployed', count: 2, ...at },
          { type: 'attackRefused', id: 4, buildingType: 'broadcastTower', ...at },
          { type: 'targetGaveUp', id: 7, ...at },
          { type: 'workersWentOver', id: 6, ...at, faction: 'green' },
        ],
        'blue',
        texts,
      );
      const refusals = [
        'occupied',
        'terrain',
        'notRevealed',
        'outOfArea',
        'notALine',
        'cutsMap',
        'unavailable',
        'busy',
        'cost',
      ] as const;
      const notices = [
        ...[0, 1, 2].flatMap((inTheOpen) => [
          flareNotice({ phase: 'coming', seconds: 9, strength: 'ordinary' }, inTheOpen, texts),
          flareNotice({ phase: 'under way', seconds: 9, strength: 'ordinary' }, inTheOpen, texts),
          flareNotice({ phase: 'coming', seconds: 9, strength: 'great' }, inTheOpen, texts),
          flareNotice({ phase: 'under way', seconds: 9, strength: 'great' }, inTheOpen, texts),
          flareNotice({ phase: 'later', seconds: 9, strength: 'great' }, inTheOpen, texts),
        ]),
        surgeNotice({ phase: 'overcharge', seconds: 9 }, texts, false, false),
        surgeNotice({ phase: 'overcharge', seconds: 9 }, texts, true, false),
        surgeNotice({ phase: 'blackout', seconds: 9 }, texts, false, false),
        surgeNotice({ phase: 'blackout', seconds: 9 }, texts, false, true),
        siteNotice({ id: 1, type: 'wall', percent: 5, cancellable: true }, texts),
        ...refusals.map((refusal) =>
          placingNotice({ type: 'barracks', byTouch: true, refusal }, texts),
        ),
        placingNotice({ type: 'waterPump', byTouch: true, refusal: 'terrain' }, texts),
        placingNotice({ type: 'fuelRig', byTouch: true, refusal: 'terrain' }, texts),
      ];
      for (const notice of notices) if (notice) notifications.post(notice);
      const area = show(NotificationArea, { notices: notifications.current() });
      expect(area.found()).toEqual([]);
    });

    it('the portraits', () => {
      for (const who of Object.keys(PEOPLE) as PersonId[]) {
        expect(show(Portrait, { who }).found()).toEqual([]);
      }
    });

    it('the production panel', () => {
      const production = {
        id: 1,
        type: 'barracks',
        options: ['rifleInfantry', 'rocketInfantry'],
        queue: [
          'rifleInfantry',
          'rifleInfantry',
          'rifleInfantry',
          'rifleInfantry',
          'rifleInfantry',
        ],
        percent: 40,
        settingPoint: false,
      };
      const resources = { substrate: 0, water: 0 };
      const panel = show(ProductionPanel, { production, resources });
      expect(panel.found()).toEqual([]);
      panel.set('production', { ...production, settingPoint: true });
      expect(panel.found()).toEqual([]);
    });

    it('the panel of a capacitor bank', () => {
      const bank = {
        id: 1,
        percent: 40,
        refusal: null,
        seconds: 9,
        flareComing: false,
        greatFlare: false,
        shieldsDark: 0,
      };
      const panel = show(BankPanel, { bank });
      expect(panel.found()).toEqual([]);
      panel.set('bank', { ...bank, flareComing: true, shieldsDark: 25 });
      expect(panel.found()).toEqual([]);
      panel.set('bank', { ...bank, flareComing: true, greatFlare: true });
      expect(panel.found()).toEqual([]);
      panel.set('bank', { ...bank, refusal: 'flare', greatFlare: true });
      expect(panel.found()).toEqual([]);
      for (const refusal of ['not full', 'flare', 'under way', 'blackout']) {
        panel.set('bank', { ...bank, refusal });
        expect(panel.found()).toEqual([]);
      }
    });

    it('the resources', () => {
      const bar = show(ResourceBar, {
        resources: { substrate: 10, water: 10 },
        fuel: { production: 1, need: 2 },
        waterRate: 2,
      });
      expect(bar.found()).toEqual([]);
    });

    it('the construction menu', () => {
      const needs = { fuelPlant: null, barracks: 'fuelPlant', wall: null };
      const menu = show(ConstructionMenu, {
        shown: true,
        needs,
        resources: { substrate: 0, water: 0 },
        placing: undefined,
        constructing: undefined,
      });
      expect(menu.found()).toEqual([]);
      for (const constructing of [
        { type: 'fuelPlant', percent: 40, count: undefined, id: 1 },
        { type: 'fuelPlant', percent: 0, count: undefined, id: undefined },
        { type: 'wall', percent: 0, count: 1, id: 1 },
        { type: 'wall', percent: 0, count: 3, id: 1 },
      ]) {
        menu.set('constructing', constructing);
        expect(menu.found()).toEqual([]);
      }
      const placing = { type: 'wall', refusal: null };
      for (const byTouch of [true, false]) {
        for (const walls of [0, 1, 3]) {
          menu.set('placing', { ...placing, byTouch, walls, substrate: costOf('wall').substrate });
          expect(menu.found()).toEqual([]);
        }
      }
    });
  });

  describe('the screens', () => {
    let resized: (entries?: unknown[]) => void;

    beforeEach(() => {
      // jsdom has neither layout nor a canvas.
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: (entries: unknown[]) => void) {
            resized = (entries = []) => callback(entries);
          }
          observe = () => undefined;
          disconnect = () => undefined;
        },
      );
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('the minimap, with the reasons for no signal', () => {
      const state = createMission({ scenario: TEST_MISSION, seed: 1 });
      const camera = { centre: { x: 1, y: 1 }, zoom: 40, viewport: { width: 1, height: 1 } };
      const minimap = show(Minimap, { map: state.map });
      const draw = () => {
        state.tick++;
        const frame = { state, camera, alpha: 0 };
        minimap.fixture.componentInstance.draw(frame, new MinimapRings('blue'), 0);
        minimap.fixture.detectChanges();
        expect(minimap.root.querySelector('p')).not.toBeNull();
        expect(minimap.found()).toEqual([]);
      };
      draw();
      bringFlareForward(state, 0);
      draw();
      bringFlareForward(state, 0, 'great');
      draw();
    });

    it('the start screen', () => {
      const found = { status: 'found', save: {} };
      for (const saved of [{ status: 'none' }, { status: 'unreadable' }]) {
        expect(show(StartScreen, { saved }).found()).toEqual([]);
      }
      expect(show(StartScreen, { saved: found }).found()).toEqual([]);
      const screen = show(StartScreen, {
        saved: found,
        next: TestBed.inject(Texts).text('foundation.name'),
      });
      expect(screen.found()).toEqual([]);
      screen.set('choice', true);
      expect(screen.found()).toEqual([]);
      screen.set('updateReady', true);
      expect(screen.found()).toEqual([]);
      screen.press('new-campaign');
      expect(screen.found()).toEqual([]);
    });

    it('the settings', async () => {
      fakeFullScreen();
      // For the lower resolution, which only a sharp screen has.
      vi.stubGlobal('devicePixelRatio', 3);
      expect(show(SettingsDialog).found()).toEqual([]);
      const install = TestBed.inject(Install);
      for (const way of ['button', 'homeScreen', 'dock'] as const) {
        Object.assign(install, { way: () => way });
        expect(show(SettingsDialog).found()).toEqual([]);
      }
      // And the messages in their place while they load, and when they can't be loaded.
      const app = show(App);
      await vi.waitFor(async () => {
        await app.fixture.whenStable();
        app.press('settings');
      });
      const blocks = await app.fixture.getDeferBlocks();
      for (const state of [DeferBlockState.Loading, DeferBlockState.Error]) {
        await blocks.at(-1)?.render(state);
        expect(app.root.querySelector('.message')).not.toBeNull();
        expect(app.found()).toEqual([]);
      }
    });

    it('the campaign in the settings', async () => {
      const store = TestBed.inject(SaveStore);
      const choose = async (section: ReturnType<typeof show>, text: string, id: string) => {
        const input = section.root.querySelector('[data-testid="import-file"]');
        if (!input) throw new Error('no input');
        const files = [new File([text], 'save.json')];
        Object.defineProperty(input, 'files', { configurable: true, value: files });
        input.dispatchEvent(new Event('change'));
        await vi.waitFor(() => {
          section.fixture.detectChanges();
          expect(section.root.querySelector(`[data-testid="${id}"]`)).not.toBeNull();
        });
        expect(section.found()).toEqual([]);
      };
      const open = async (loaded: LoadedSave) => {
        vi.spyOn(store, 'load').mockResolvedValue(loaded);
        const section = show(CampaignSettings);
        await vi.waitFor(() => {
          section.fixture.detectChanges();
          expect(section.root.querySelector('[data-testid="save-import"]')).not.toBeNull();
        });
        expect(section.found()).toEqual([]);
        return section;
      };
      const save = readSave(afterMission2);
      for (const loaded of [save, { status: 'unreadable' } as const]) {
        const section = await open(loaded);
        await choose(section, 'no save', 'import-refused');
        await choose(section, JSON.stringify({ version: SAVE_VERSION + 1 }), 'import-refused');
        for (const file of [afterMission1, afterMission2]) {
          await choose(section, JSON.stringify(file), 'import-confirm');
          section.press('import-cancel');
        }
      }
    });

    it('the list of play tests', () => {
      // Development scenarios have no text for the player, only their names (D-38.7).
      const list = show(PlayTestList, {});
      const own = new Set(
        Object.values(DEV_SCENARIOS).map((one) => `button: ${playTestTitle(one)}`),
      );
      const found = () => list.found().filter((text) => !own.has(text));
      expect(found()).toEqual([]);
      list.press('play-collateral');
      for (const building of RESEARCH_BUILDINGS) {
        list.press(`play-test-${building}`);
        expect(found()).toEqual([]);
      }
    });

    it('the dialog of a play test of mission 6', () => {
      const scenario = { ...(SCENARIOS['collateral'] as Scenario), story: 'runOnTheBank' };
      const first = firstStateOf(scenario);
      // The heading is given to it, and the list makes it of a mission's name.
      const dialog = show(PlayTestDialog, { scenario, first, heading: '' });
      expect(dialog.found()).toEqual([]);
      dialog.press('play-test-upgrade-clinic');
      expect(dialog.found()).toEqual([]);
    });

    it('the artwork', () => {
      const contentRect = { width: 1280, height: 720 };
      const screen = show(ArtworkScreen);
      resized([{ contentRect }]);
      screen.fixture.detectChanges();
      expect(screen.root.querySelectorAll('span').length).toBeGreaterThan(0);
      expect(screen.found()).toEqual([]);
      for (let ground = 0; ground < 2; ground++) {
        screen.press('artwork-ground');
        expect(screen.found()).toEqual([]);
      }
    });

    it('the briefing and a conversation', () => {
      for (const seen of [false, true]) {
        expect(show(BriefingScreen, { mission: 'arrivalFee', seen }).found()).toEqual([]);
      }
      const action = TestBed.inject(Texts).text('hub.done');
      const talk = show(Conversation, { lines: DIALOGUE.arrivalFee.briefing, action });
      expect(talk.found()).toEqual([]);
      for (let line = 1; line < DIALOGUE.arrivalFee.briefing.length; line++) {
        talk.press('conversation-next');
        expect(talk.found()).toEqual([]);
      }
    });

    it('everybody who speaks', () => {
      const lines = Object.keys(PEOPLE).map((who) => ({ who, key: LINE.key }));
      expect(show(Conversation, { lines, action: '' }).found()).toEqual([]);
      // With the player's role after each promotion.
      for (const briefing of [DIALOGUE.hotEdge.briefing, briefingOf('runOnTheBank', false, 6)]) {
        expect(show(Conversation, { lines: briefing, action: '' }).found()).toEqual([]);
      }
    });

    it('the result and the statement', () => {
      for (const mission of [undefined, 'arrivalFee', 'firstInstalment']) {
        for (const outcome of ['won', 'lost']) {
          const result = { ...RESULT, outcome };
          expect(show(ResultScreen, { result, mission, message: LINE }).found()).toEqual([]);
        }
      }
      for (const mission of ['arrivalFee', 'firstInstalment']) {
        const statement = { ...STATEMENT, mission };
        expect(show(StatementScreen, { statement }).found()).toEqual([]);
      }
    });

    it('the hub', () => {
      const inputs = {
        last: 'arrivalFee',
        won: ['arrivalFee'],
        debt: 411_440,
        buildings: NO_BUILDINGS,
        atRisk: null,
        read: [],
        offers: NO_OFFERS,
        visit: NEW_VISIT,
        boosts: BOOSTS,
        known: [],
        warned: false,
        startGame: () => Promise.resolve(true),
      };
      expect(show(HubScreen, { ...inputs, next: [] }).found()).toEqual([]);
      const hub = show(HubScreen, { ...inputs, next: [FIRST_INSTALMENT], installHint: true });
      expect(hub.found()).toEqual([]);
      // Narrower than the city, so that the arrows show, in the middle of it and at its end.
      for (const [selector, width] of [
        ['.pan', 300],
        ['.scene', 1600],
      ] as const) {
        const element = hub.root.querySelector(selector) as HTMLElement;
        Object.defineProperty(element, 'clientWidth', { configurable: true, value: width });
        Object.defineProperty(element, 'clientHeight', { configurable: true, value: 600 });
      }
      resized();
      hub.fixture.detectChanges();
      expect(hub.root.querySelector('[data-testid="hub-right"]')).not.toBeNull();
      expect(hub.found()).toEqual([]);
      hub.set('next', [{ ...FIRST_INSTALMENT, seen: true }]);
      expect(hub.found()).toEqual([]);
      // Everybody was heard, so that the arrows have no news.
      hub.set('read', Object.keys(PEOPLE));
      expect(hub.found()).toEqual([]);
      hub.press('hub-next');
      expect(hub.found()).toEqual([]);
    });

    it('the choice of a mission', () => {
      const missions = (['hotEdge', 'darkEdge', 'collateral'] as const).map((mission) => ({
        ...FIRST_INSTALMENT,
        mission,
      }));
      const amounts = [{ type: 'deployedMech', count: 2 }] as const;
      const forces: Forces = {
        units: amounts,
        buildings: [{ type: 'wall', count: 1 }],
        raid: amounts,
        raidShrinks: true,
        takeBack: amounts,
        forGroup: amounts,
        greatFlares: { before: amounts, each: amounts },
        radarCallsGuards: true,
        drained: { count: 2, units: amounts },
        waves: { count: 2, units: amounts },
        animals: [{ type: 'slab', count: 1 }],
        packs: true,
        rigPacks: true,
        gardenPacks: 21,
        flares: 'hurtUnits',
      };
      const sixth = (
        [
          'hostileTakeover',
          'runOnTheBank',
          'assetRecovery',
          'bigStrike',
          'shortSupply',
          'shockTreatment',
          'throughTheGardens',
        ] as const
      ).map((mission) => ({
        ...FIRST_INSTALMENT,
        mission,
        harder: true,
      }));
      const won = ['arrivalFee', 'firstInstalment', 'foundation', 'hotEdge', 'collateral'];
      for (const known of [
        forces,
        { ...forces, flares: 'great' },
        {
          ...forces,
          raidShrinks: false,
          animals: [],
          packs: false,
          rigPacks: false,
          gardenPacks: 0,
          flares: 'cutFuel',
        },
      ] as const) {
        const offered = sixth.map((mission) => ({ ...mission, forces: known }));
        expect(
          show(MissionDialog, { offered, current: null, won, atRisk: 'clinic' }).found(),
        ).toEqual([]);
      }
      // What the dialog opens with goes by the number of the mission.
      for (const more of [
        [],
        ['hostileTakeover'],
        ['hostileTakeover', 'runOnTheBank'],
        ['hostileTakeover', 'runOnTheBank', 'bigStrike'],
      ]) {
        const inputs = { offered: missions, current: null, atRisk: null };
        expect(show(MissionDialog, { ...inputs, won: [...won, ...more] }).found()).toEqual([]);
      }
      for (const harder of [false, true]) {
        for (const seen of [false, true]) {
          const offered = missions.map((mission) => ({ ...mission, harder, seen }));
          const dialog = show(MissionDialog, {
            offered,
            current: null,
            won: ['hotEdge'],
            atRisk: 'clinic',
          });
          expect(dialog.found()).toEqual([]);
          dialog.press('mission-darkEdge');
          expect(dialog.found()).toEqual([]);
        }
      }
      const hub = show(HubScreen, {
        last: 'foundation',
        won: ['foundation'],
        next: missions,
        debt: 411_440,
        buildings: NO_BUILDINGS,
        atRisk: null,
        read: [],
        offers: NO_OFFERS,
        visit: NEW_VISIT,
        boosts: BOOSTS,
        known: [],
        warned: false,
        startGame: () => Promise.resolve(true),
      });
      expect(hub.found()).toEqual([]);
    });

    it('what can be chosen in the hub', () => {
      const offers = {
        research: [...Object.keys(RESEARCH), ...Object.keys(ADVANCED_RESEARCH)],
        buildings: HUB_BUILDINGS,
        upgrades: [],
        rebuilds: [],
        miniGames: [],
      };
      const hub = show(HubScreen, {
        last: 'firstInstalment',
        won: ['arrivalFee', 'firstInstalment'],
        next: nextMissionsOf([{ mission: 'foundation', harder: false }], 3, ['foundation']),
        debt: 411_440,
        buildings: buildingStatesOf(['market'], 'clinic'),
        atRisk: null,
        read: [],
        offers,
        visit: NEW_VISIT,
        boosts: BOOSTS,
        known: Object.keys(RESEARCH),
        warned: false,
        startGame: () => Promise.resolve(true),
      });
      expect(hub.found()).toEqual([]);
      for (const choice of ['research', 'build']) {
        hub.press(`visit-${choice}`);
        expect(hub.root.querySelector(`app-${choice}-dialog`)).not.toBeNull();
        expect(hub.found()).toEqual([]);
        hub.press('choice-cancel');
      }
      hub.set('offers', { ...offers, buildings: [], upgrades: HUB_BUILDINGS });
      hub.press('visit-build');
      hub.press('build-bar');
      expect(hub.found()).toEqual([]);
      hub.press('choice-cancel');
      hub.set('visit', { ...NEW_VISIT, upgrade: 'bar' });
      expect(hub.found()).toEqual([]);
      hub.set('visit', NEW_VISIT);
      const [research, building] = ['strongerWalls', 'clinic'];
      for (const visit of [
        { ...NEW_VISIT, research },
        { ...NEW_VISIT, building },
        NEW_VISIT,
        { ...NEW_VISIT, research, building },
      ]) {
        hub.set('visit', visit);
        expect(hub.found()).toEqual([]);
        if (visit.research && visit.building) continue;
        hub.press('hub-start');
        expect(hub.root.querySelector('app-choice-dialog')).not.toBeNull();
        expect(hub.found()).toEqual([]);
        hub.press('choice-cancel');
      }
    });

    it('the bar, and damage to the city', () => {
      const hub = show(HubScreen, {
        last: 'hotEdge',
        won: ['hotEdge'],
        next: [FIRST_INSTALMENT],
        debt: 411_440,
        buildings: buildingStatesOf(['bar'], null),
        atRisk: null,
        read: [],
        offers: NO_OFFERS,
        visit: NEW_VISIT,
        boosts: BOOSTS,
        known: [],
        warned: false,
        startGame: () => Promise.resolve(true),
      });
      expect(hub.found()).toEqual([]);
      hub.press('hub-bar');
      expect(hub.found()).toEqual([]);
      hub.press('conversation-leave');
      const damaged = HUB_BUILDINGS;
      hub.set('buildings', buildingStatesOf(damaged, null, { upgrades: damaged, damaged }));
      expect(hub.found()).toEqual([]);
      for (const building of HUB_BUILDINGS) {
        hub.press(`hub-${building}`);
        expect(hub.found()).toEqual([]);
        hub.press('choice-confirm');
      }
      hub.press('hub-penrose');
      expect(hub.found()).toEqual([]);
      hub.press('conversation-leave');
      const rebuild = 'clinic';
      const upgrades = ['clinic'] as const;
      hub.set('buildings', buildingStatesOf(damaged, null, { upgrades, damaged, rebuild }));
      hub.set('offers', { ...NO_OFFERS, rebuilds: damaged });
      hub.set('visit', { ...NEW_VISIT, rebuild });
      expect(hub.found()).toEqual([]);
      hub.press('hub-clinic');
      expect(hub.root.querySelector('app-build-dialog')).not.toBeNull();
      expect(hub.found()).toEqual([]);
      hub.press('choice-cancel');
      hub.press('hub-penrose');
      expect(hub.found()).toEqual([]);
    });

    it('the mini games before and after they are played', () => {
      const offers = { ...NO_OFFERS, miniGames: Object.keys(MINI_GAMES) };
      const hub = show(HubScreen, {
        last: 'foundation',
        won: ['foundation'],
        next: [FIRST_INSTALMENT],
        debt: 411_440,
        buildings: buildingStatesOf(['clinic', 'workshop'], null),
        atRisk: null,
        read: [],
        offers,
        visit: NEW_VISIT,
        boosts: BOOSTS,
        known: [],
        warned: false,
        startGame: () => Promise.resolve(true),
      });
      expect(hub.found()).toEqual([]);
      hub.press('visit-game');
      expect(hub.found()).toEqual([]);
      hub.press('choice-cancel');
      for (const size of ['small', 'medium']) {
        for (const game of Object.keys(MINI_GAMES)) {
          const inputs = {
            offered: [game],
            size,
            wanted: null,
            played: null,
            boosts: BOOSTS,
            start: () => undefined,
          };
          expect(show(GameDialog, inputs).found()).toEqual([]);
          for (const won of [true, false]) {
            const played = { game, won };
            const later = show(GameDialog, { ...inputs, offered: [], played });
            expect(later.found()).toEqual([]);
            hub.set('visit', { ...NEW_VISIT, miniGame: played });
            expect(hub.found()).toEqual([]);
          }
        }
      }
    });

    describe('the mini games while they are played', () => {
      beforeEach(() => vi.useFakeTimers());
      afterEach(() => vi.useRealTimers());

      const play = (game: MiniGame, seed = 1, size: PuzzleSize = 'small') => {
        const screen = show(GameScreen, { game, seed, boost: game, size });
        const wait = (ms: number) => {
          vi.advanceTimersByTime(ms);
          screen.fixture.detectChanges();
        };
        const tiles = () => [...screen.root.querySelectorAll<HTMLElement>('.tiles button')];
        const tap = (tile: number) => {
          tiles()[tile]?.click();
          screen.fixture.detectChanges();
          expect(screen.found()).toEqual([]);
        };
        expect(screen.found()).toEqual([]);
        return { ...screen, wait, tiles, tap };
      };

      it.each(['small', 'medium'] as const)('supply hack, %s', (size) => {
        // One in which the store is in reach before it opens, as no node without a number touches it.
        const seed = Array.from({ length: 50 }, (_, at) => at).find((at) => {
          const hack = createSupplyHack(at, VALUES.puzzles.supplyHack.sizes[size]);
          const around = neighbours(hack.width, hack.height, hack.goal, true);
          return around.every((node) => hack.traps[node] || trapsAround(hack, node) > 0);
        });
        const { traps, goal } = createSupplyHack(seed ?? 0, VALUES.puzzles.supplyHack.sizes[size]);
        for (const wins of [true, false]) {
          const { press, tap, tiles, found, root } = play('supplyHack', seed, size);
          press('game-give-up');
          expect(found()).toEqual([]);
          press('game-stay');
          press('hack-mark');
          for (const look of ['hidden', 'next']) {
            const node = tiles().findIndex((tile) => tile.classList.contains(look));
            tap(node);
            tap(node);
          }
          press('hack-mark');
          for (let round = 0; round < 10 && !root.querySelector('.end'); round++) {
            tiles().forEach((_, tile) => {
              if (wins ? !traps[tile] : tile !== goal) tap(tile);
            });
          }
          expect(root.querySelector('.end')?.classList.contains('won')).toBe(wins);
          expect(found()).toEqual([]);
        }
      });

      it.each(['small', 'medium'] as const)('implant tuning, %s', (size) => {
        const { signal, width, height } = createImplantTuning(
          1,
          VALUES.puzzles.implantTuning.sizes[size],
        );
        const { tap, wait, root, found } = play('implantTuning', 1, size);
        wait(10_000);
        expect(found()).toEqual([]);
        for (let mistake = 0; mistake < 3; mistake++) {
          tap(((signal[0] ?? 0) + 1) % (width * height));
          wait(10_000);
        }
        expect(root.querySelector('.end')).not.toBeNull();
        expect(found()).toEqual([]);
      });

      it.each(['small', 'medium'] as const)('grid rerouting, %s', async (size) => {
        const { press, wait, tiles, tap, root, found } = play('gridRerouting', 1, size);
        window.dispatchEvent(new Event('blur'));
        wait(0);
        expect(found()).toEqual([]);
        press('grid-continue');
        // Every way that a tile can be turned.
        for (let turn = 0; turn < 4; turn++) {
          tiles().forEach((_, tile) => tap(tile));
          // Angular takes too many presses in one go for a loop.
          await Promise.resolve();
        }
        wait(76_000);
        expect(root.querySelector('.end')).not.toBeNull();
        expect(found()).toEqual([]);
      });
    });

    it('the mission, with the goal of the practice battle and a text to read', async () => {
      vi.stubGlobal('requestAnimationFrame', () => 1);
      vi.stubGlobal('cancelAnimationFrame', () => undefined);
      const screen = show(MissionScreen, {
        scenario: TEST_MISSION,
        balance: VALUES.statements.openingBalance,
      });
      await screen.fixture.whenStable();
      const shownGoal = screen.root.querySelector('[data-testid="goal-text"]')?.textContent;
      expect(outsideMarks(shownGoal ?? 'none')).toBe('');
      expect(screen.found()).toEqual([]);
      screen.press('goal-start');
      expect(screen.found()).toEqual([]);
      const more = { title: lineText(), text: lineText() };
      screen.fixture.debugElement.injector
        .get(Notifications)
        .post({ urgency: 'info', text: lineText(), more });
      screen.fixture.detectChanges();
      screen.press('notice-open');
      expect(screen.found()).toEqual([]);
    });

    it('the message that the browser refused to save', async () => {
      const app = show(App);
      await TestBed.inject(SaveStore).save(NEW_SAVE);
      await app.fixture.whenStable();
      expect(app.root.querySelector('.refused button')).not.toBeNull();
      expect(app.found()).toEqual([]);
    });
  });

  it('what the city is described as', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = () => undefined;
        disconnect = () => undefined;
      },
    );
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = () => undefined;
        disconnect = () => undefined;
      },
    );
    vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
    // It never loads, so that nothing is drawn. What is painted is checked below.
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { load: () => new Promise(() => undefined) },
    });
    try {
      expect(show(CityView, { debt: 1, buildings: NO_BUILDINGS }).found()).toEqual([]);
    } finally {
      Reflect.deleteProperty(document, 'fonts');
      vi.unstubAllGlobals();
    }
  });

  it('what is painted in the city', () => {
    const text = cityTextOf(TestBed.inject(Texts));
    const seen = {
      left: -CITY_MAX_WIDTH / 2,
      top: 0,
      right: CITY_MAX_WIDTH / 2,
      bottom: CITY_HEIGHT,
    };
    // With every building, whose names are on them once they are finished.
    const buildings = buildingStatesOf(['clinic', 'workshop', 'market'], null);
    const moment = { debt: 411_440, seconds: 25, text, buildings };
    const painted = CITY_LAYERS.flatMap((layer) => {
      const recording = recordingContext();
      layer.draw(new CityBrush(recording.context), moment, seen);
      // A neon sign is painted letter by letter.
      const words: string[] = [];
      let letters = false;
      for (const word of recording.texts()) {
        if (letters && word.length === 1) words[words.length - 1] += word;
        else words.push(word);
        letters = word.length === 1;
      }
      return words;
    });
    expect(painted.length).toBeGreaterThan(10);
    const unmarked = painted.filter((word) => {
      const rest = outsideMarks(word);
      return /\p{L}/u.test(rest) && !ALLOWED.has(rest);
    });
    expect(unmarked).toEqual([]);
  });

  // Last, because it asks what the tests above showed. Without all of them it has no answer.
  it('uses every text in the English file', ({ task, skip }) => {
    if (hasSkipped(task.file.tasks)) skip('some tests of this file were left out');
    // A name for every type of unit and building, which the build sees to. What is said in the
    // missions, which a test of the dialogue compares with the English file.
    const elsewhere = new Set([
      'names',
      'namesInSentence',
      'damage',
      'byNumber',
      ...Object.keys(DIALOGUE),
    ]);
    const unused = keysOf(english).filter(
      (key) => !asked.has(key) && !elsewhere.has(key.split('.')[0] ?? ''),
    );
    expect(unused).toEqual([]);
  });
});
