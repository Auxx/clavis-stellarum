import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DIALOGUE, type StoryMission } from '../../game/story/dialogue';
import {
  boostsOf,
  buildingAtRiskOf,
  HUB_BUILDINGS,
  type HubBuilding,
  NEW_CAMPAIGN,
  NEW_VISIT,
  NO_OFFERS,
  type Offers,
  type Research,
  type Visit,
} from '../../game/campaign/visit';
import { earliestNumberOf } from '../../game/campaign/missions';
import type { PersonId } from '../../game/story/people';
import story from '../../i18n/en/story.json';
import { type BuildingStates, buildingStatesOf, CITY_BUILDINGS } from '../hub/city-buildings';
import { CityView } from '../hub/city-view';
import { type NextMission, nextMissionsOf } from '../hub/next-mission';
import { project } from '../hub/perspective';
import { SETTLE_MS } from '../hud/settle';
import { HubScreen } from './hub-screen';

/** The city without its drawing, which needs a canvas. */
@Component({ selector: 'app-city-view', template: '{{ debt() }}, {{ buildings().clinic.stage }}' })
class PlainCity {
  readonly debt = input.required<number>();
  readonly buildings = input.required<BuildingStates>();
  readonly hiddenLeft = input(0);
  readonly hiddenRight = input(0);
}

const marketMarker = CITY_BUILDINGS.find(({ id }) => id === 'market')?.marker ?? [0, 0, 0];
const ALL_OFFERS: Offers = {
  research: ['flareProtection', 'strongerWalls'],
  buildings: HUB_BUILDINGS,
  upgrades: [],
  rebuilds: [],
  miniGames: [],
};

/** One mission to go on with. */
const only = (mission: StoryMission, seen: boolean, harder = false) =>
  nextMissionsOf(
    [{ mission, harder }],
    earliestNumberOf(mission, harder) ?? 1,
    seen ? [mission] : [],
  );
/** A mission that need not be in the game yet, with the briefing of another. */
const standIn = (mission: NextMission['mission'], from: StoryMission): NextMission => ({
  mission,
  harder: false,
  name: DIALOGUE[from].name,
  briefing: DIALOGUE[from].briefing,
  seen: false,
});
const HOT = standIn('hotEdge', 'hotEdge');
const DARK = standIn('darkEdge', 'firstInstalment');

describe('HubScreen', () => {
  let resize: () => void;

  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback;
        }
        observe = () => undefined;
        disconnect = () => undefined;
      },
    );
    TestBed.overrideComponent(HubScreen, {
      remove: { imports: [CityView] },
      add: { imports: [PlainCity] },
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  function open(
    last: StoryMission,
    next?: StoryMission | readonly NextMission[],
    briefingSeen = false,
    read: readonly PersonId[] = [],
    {
      offers = NO_OFFERS,
      visit = {},
      known = [],
      finished = [],
      upgrades = [],
      damaged = [],
    }: {
      offers?: Offers;
      visit?: Partial<Visit>;
      known?: readonly Research[];
      finished?: readonly HubBuilding[];
      upgrades?: readonly HubBuilding[];
      damaged?: readonly HubBuilding[];
    } = {},
  ) {
    const fixture = TestBed.createComponent(HubScreen);
    fixture.componentRef.setInput('last', last);
    fixture.componentRef.setInput('won', [last]);
    fixture.componentRef.setInput(
      'next',
      typeof next === 'string' ? only(next, briefingSeen) : (next ?? []),
    );
    fixture.componentRef.setInput('debt', 411_440);
    fixture.componentRef.setInput(
      'buildings',
      buildingStatesOf(finished, visit.building ?? null, {
        upgrades,
        upgrade: visit.upgrade ?? null,
        damaged,
        rebuild: visit.rebuild ?? null,
      }),
    );
    fixture.componentRef.setInput('atRisk', buildingAtRiskOf({ buildings: finished, damaged }));
    fixture.componentRef.setInput('boosts', boostsOf({ ...NEW_CAMPAIGN, upgrades }));
    fixture.componentRef.setInput('read', read);
    fixture.componentRef.setInput('offers', offers);
    fixture.componentRef.setInput('visit', { ...NEW_VISIT, ...visit });
    fixture.componentRef.setInput('known', known);
    fixture.componentRef.setInput('warned', false);
    const chosen: string[] = [];
    fixture.componentRef.setInput('startGame', (game: string) => {
      chosen.push(`start ${game}`);
      return Promise.resolve(true);
    });
    fixture.componentInstance.gameWon.subscribe(() => chosen.push('gameWon'));
    fixture.componentInstance.talked.subscribe((person) => chosen.push(person));
    const started: string[] = [];
    fixture.componentInstance.started.subscribe((mission) => {
      chosen.push('started');
      started.push(mission);
    });
    fixture.componentInstance.researchChosen.subscribe((id) => chosen.push(id));
    fixture.componentInstance.buildingChosen.subscribe((id) => chosen.push(id));
    fixture.componentInstance.upgradeChosen.subscribe((id) => chosen.push(`upgrade ${id}`));
    fixture.componentInstance.rebuildChosen.subscribe((id) => chosen.push(`rebuild ${id}`));
    fixture.componentInstance.warning.subscribe(() => {
      chosen.push('warning');
      fixture.componentRef.setInput('warned', true);
    });
    fixture.componentInstance.left.subscribe(() => chosen.push('left'));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const find = (id: string) => root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
    const press = (id: string) => {
      find(id)?.click();
      fixture.detectChanges();
    };
    const text = () =>
      root.querySelector('[data-testid="conversation-text"] > .current')?.textContent.trim();
    const goOn = (times: number) => {
      for (let i = 0; i < times; i++) press('conversation-next');
    };
    /** Whose markers, and which arrows, have the sign of news. */
    const news = () =>
      [...root.querySelectorAll('[data-testid="news"]')].map((sign) =>
        sign.closest('button')?.dataset['testid']?.replace('hub-', ''),
      );
    /** Gives the city a size, and shows a part of its width. */
    const show = (width: number, height: number, shown: number) => {
      const sizes = [
        ['.pan', shown],
        ['.scene', width],
      ] as const;
      for (const [selector, value] of sizes) {
        const properties = { clientWidth: { value }, clientHeight: { value: height } };
        for (const property of Object.values(properties)) {
          Object.assign(property, { configurable: true });
        }
        Object.defineProperties(root.querySelector(selector), properties);
      }
      resize();
      fixture.detectChanges();
    };
    const scrollTo = (left: number) => {
      const pan = root.querySelector('.pan') as HTMLElement;
      pan.scrollLeft = left;
      pan.dispatchEvent(new Event('scroll'));
      fixture.detectChanges();
    };
    return { fixture, root, find, press, text, goOn, chosen, started, news, show, scrollTo };
  }

  it('has a button for each place, which opens what is said after the last mission', () => {
    const { press, text, find, root } = open('firstInstalment', 'foundation');
    for (const person of ['dietz', 'penrose', 'roux'] as const) {
      press(`hub-${person}`);
      expect(text()).toBe(story.firstInstalment.hub[person][0]);
      expect(root.querySelector('main')?.hasAttribute('inert')).toBe(true);
      press('conversation-leave');
    }
    expect(find('hub-dietz')?.textContent).toMatch(/Anselm Dietz.*Airlock 4/);
  });

  it('says that a conversation was read only at its end (AC-SAV-001.1)', () => {
    const { press, goOn, chosen, text } = open('arrivalFee', 'firstInstalment');
    const lines = DIALOGUE.arrivalFee.hub.roux?.length ?? 0;
    press('hub-roux');
    goOn(lines - 1);
    press('conversation-leave');
    expect(chosen).toEqual([]);
    press('hub-roux');
    goOn(lines);
    expect(chosen).toEqual(['roux']);
    expect(text()).toBeUndefined();
  });

  it.each(['hub-next', 'hub-brandt'])(
    'opens the briefing with %s, and starts the mission from its end (AC-HUB-003.1, 003.2)',
    (button) => {
      const { find, press, text, goOn, started } = open('arrivalFee', 'firstInstalment');
      expect(find('hub-next')?.textContent.trim()).toBe('Next mission: First instalment');
      expect(find('hub-start')).toBeNull();
      expect(find('hub-end')).toBeNull();
      press(button);
      expect(text()).toBe(story.firstInstalment.briefing[0]);
      goOn(DIALOGUE.firstInstalment.briefing.length);
      expect(started).toEqual(['firstInstalment']);
    },
  );

  it('has another briefing for a mission that comes back harder (AC-HUB-009.2)', () => {
    const { fixture, press, text, goOn, chosen } = open('foundation', 'hotEdge');
    press('hub-next');
    expect(text()).toBe(story.hotEdge.briefing[0]);
    press('conversation-leave');
    fixture.componentRef.setInput('next', only('hotEdge', false, true));
    fixture.detectChanges();
    press('hub-next');
    expect(text()).toBe(story.hotEdge.harderBriefing[0]);
    goOn(DIALOGUE.hotEdge.harderBriefing?.length ?? 0);
    expect(chosen).toEqual(['started']);
  });

  it('calls the player a field manager after Collateral only if it was mission 6 (D-56.25)', () => {
    const { fixture, press, root } = open('collateral', undefined);
    const own = DIALOGUE.collateral.hub.roux?.findIndex(({ who }) => who === 'you') ?? -1;
    expect(own).toBeGreaterThanOrEqual(0);
    const edges = ['arrivalFee', 'firstInstalment', 'foundation', 'hotEdge'] as const;
    for (const [won, role] of [
      [[...edges, 'collateral'], 'camp manager'],
      [[...edges, 'darkEdge', 'collateral'], 'field manager'],
    ] as const) {
      fixture.componentRef.setInput('won', won);
      fixture.detectChanges();
      press('hub-roux');
      for (let i = 0; i < own; i++) press('conversation-next');
      expect(root.querySelector('app-conversation')?.textContent).toContain(role);
      press('conversation-leave');
    }
  });

  it('starts the mission at once for a player who has seen the briefing (AC-HUB-003.2)', () => {
    const { press, chosen } = open('arrivalFee', 'firstInstalment', true);
    press('hub-start');
    expect(chosen).toEqual(['started']);
  });

  describe('a choice of missions (REQ-HUB-009)', () => {
    const choose = (
      missions: readonly NextMission[] = [HOT, DARK],
      choices?: Parameters<typeof open>[4],
    ) => open('foundation', missions, false, [], choices);
    const titleOf = (root: HTMLElement) =>
      root.querySelector('[role="dialog"] h2')?.textContent.trim();
    const pressed = (root: HTMLElement) =>
      [...root.querySelectorAll<HTMLElement>('[aria-pressed="true"]')].map(
        (card) => card.dataset['testid'],
      );

    it.each(['hub-next', 'hub-brandt'])(
      'opens with %s, and leads to the briefing and the mission (AC-HUB-003.1)',
      (button) => {
        const { find, press, root, text, goOn, started } = choose();
        expect(find('hub-next')?.textContent.trim()).toBe('Choose a mission');
        press(button);
        expect(titleOf(root)).toBe('Choose the next mission');
        press('mission-darkEdge');
        press('choice-confirm');
        expect(text()).toBe(story.firstInstalment.briefing[0]);
        expect(started).toEqual([]);
        goOn(DARK.briefing.length);
        expect(started).toEqual(['darkEdge']);
        expect(titleOf(root)).toBeUndefined();
      },
    );

    it('leads back from a briefing to the choice, and from there to the city', () => {
      const { press, root, text, started, find } = choose();
      press('hub-next');
      expect(pressed(root)).toEqual([]);
      press('mission-darkEdge');
      press('choice-confirm');
      press('conversation-leave');
      expect(text()).toBeUndefined();
      expect(pressed(root)).toEqual(['mission-darkEdge']);
      press('choice-cancel');
      expect(find('mission-darkEdge')).toBeNull();
      expect(root.querySelector('main')?.hasAttribute('inert')).toBe(false);
      expect(started).toEqual([]);
    });

    it('starts only the mission whose briefing was heard without it (AC-HUB-003.2)', () => {
      const { press, find, started, text } = choose([{ ...HOT, seen: true }, DARK]);
      // One button, whatever was seen, so that the row stays free of the market.
      expect(find('hub-start')).toBeNull();
      press('hub-next');
      press('mission-darkEdge');
      expect(find('choice-other')).toBeNull();
      press('mission-hotEdge');
      press('choice-other');
      expect(text()).toBe(story.hotEdge.briefing[0]);
      press('conversation-leave');
      press('choice-confirm');
      expect(started).toEqual(['hotEdge']);
    });

    it('shows the land from the missions that were won on the maps (D-5.15)', () => {
      const { fixture, press, find } = choose();
      fixture.componentRef.setInput('won', ['foundation', 'hotEdge']);
      press('hub-next');
      const held = find('mission-darkEdge')?.querySelectorAll<SVGElement>('[data-held]') ?? [];
      expect([...held].map((place) => place.dataset['held'])).toEqual(['city', 'hotEdge']);
    });

    it('says what turning Run on the bank down costs once a building is finished (AC-HUB-012.2)', () => {
      const offered = [HOT, standIn('runOnTheBank', 'hotEdge')];
      const costWith = (more: { visit?: Partial<Visit>; finished?: readonly HubBuilding[] }) => {
        const { press, find } = open('collateral', offered, false, [], more);
        press('hub-next');
        return find('mission-cost');
      };
      expect(costWith({ visit: { building: 'clinic' } })).toBeNull();
      expect(costWith({ finished: ['clinic'] })).not.toBeNull();
    });

    it('marks Dispatch until both briefings were heard (AC-HUB-002.2)', () => {
      const seen = (mission: NextMission) => ({ ...mission, seen: true });
      expect(choose([seen(HOT), DARK]).news()).toContain('brandt');
      expect(choose([seen(HOT), seen(DARK)]).news()).not.toContain('brandt');
    });

    it('asks about what is still to choose after the mission is picked (AC-HUB-005.3)', () => {
      const { press, root, text, chosen } = choose(undefined, { offers: ALL_OFFERS });
      press('hub-next');
      expect(chosen).toEqual([]);
      press('mission-hotEdge');
      press('choice-confirm');
      expect(titleOf(root)).toBe('Start without everything?');
      press('choice-confirm');
      expect(text()).toBe(story.hotEdge.briefing[0]);
      expect(chosen).toEqual(['warning']);
    });

    it('asks before a mission that starts without its briefing too (AC-HUB-005.3)', () => {
      const { press, root, started } = choose([{ ...HOT, seen: true }, DARK], {
        offers: ALL_OFFERS,
      });
      press('hub-next');
      press('mission-hotEdge');
      press('choice-confirm');
      expect(titleOf(root)).toBe('Start without everything?');
      expect(started).toEqual([]);
      press('choice-confirm');
      expect(started).toEqual(['hotEdge']);
    });

    it('gives the focus back to its button at the end', () => {
      const { press, find, root } = choose();
      document.body.append(root);
      onTestFinished(() => root.remove());
      find('hub-next')?.focus();
      press('hub-next');
      press('mission-hotEdge');
      press('choice-confirm');
      press('conversation-leave');
      expect(root.querySelector('app-mission-dialog')?.contains(document.activeElement)).toBe(true);
      press('choice-cancel');
      expect(document.activeElement).toBe(find('hub-next'));
    });
  });

  it('says that the story goes on later in place of the next mission (AC-STO-001.5)', () => {
    const { find } = open('foundation');
    expect(find('hub-next')).toBeNull();
    expect(find('hub-end')?.textContent).toContain('later version');
  });

  it('has Brandt talk in place of a briefing after mission 9 (D-32.20)', () => {
    const { press, text } = open('shockTreatment');
    press('hub-brandt');
    const [first] = DIALOGUE.shockTreatment.hub.brandt ?? [];
    expect(first?.who).toBe('brandt');
    expect(text()).toContain('the merger is complete');
  });

  it('has nobody at Dispatch while there is neither a briefing nor anything to say', () => {
    expect(open('arrivalFee').find('hub-brandt')).toBeNull();
  });

  it('has Brandt say what comes in place of a briefing after mission 9', () => {
    const { find, press, text, goOn, news } = open('throughTheGardens');
    expect(find('hub-next')).toBeNull();
    expect(news()).toContain('brandt');
    press('hub-brandt');
    const { brandt } = story.byNumber.mission9.hub;
    for (const line of brandt) {
      expect(text()).toBe(line);
      goOn(1);
    }
  });

  it('leads to the settings, and back to the start screen (AC-SET-001.1, AC-HUB-001.4)', () => {
    const { fixture, press, chosen } = open('arrivalFee');
    let settings = 0;
    fixture.componentInstance.settingsOpened.subscribe(() => settings++);
    press('hub-settings');
    expect(settings).toBe(1);
    press('hub-leave');
    expect(chosen).toEqual(['left']);
  });

  it('suggests installing the game until that is closed, or followed (AC-OFF-003.3)', () => {
    for (const [button, ways] of [
      ['install-close', ['closed']],
      ['install-settings', ['closed', 'settings']],
    ] as const) {
      const { fixture, root, find, press } = open('arrivalFee', 'firstInstalment');
      document.body.append(root);
      expect(find('install-hint')).toBeNull();
      fixture.componentRef.setInput('installHint', true);
      const heard: string[] = [];
      fixture.componentInstance.settingsOpened.subscribe(() => {
        // The settings give the focus back to it, because the hint is gone by then.
        expect(document.activeElement).toBe(find('hub-settings'));
        heard.push('settings');
      });
      fixture.componentInstance.installHintClosed.subscribe(() => {
        heard.push('closed');
        fixture.componentRef.setInput('installHint', false);
      });
      fixture.detectChanges();
      expect(find('install-hint')?.textContent).toContain('offline');
      find(button)?.focus();
      press(button);
      expect(heard).toEqual(ways);
      expect(find('install-hint')).toBeNull();
      expect(document.activeElement).toBe(find('hub-settings'));
      root.remove();
    }
  });

  it('shows the debt in the bar and in the city (AC-HUB-001.2)', () => {
    const { find, root } = open('arrivalFee');
    expect(find('hub-debt')?.textContent).toBe('411,440');
    expect(root.querySelector('app-city-view')?.textContent).toContain('411440');
  });

  it('shows the buildings in the city (AC-HUB-007.2)', () => {
    const { fixture, root } = open('foundation', undefined, false, [], {
      visit: { building: 'clinic' },
    });
    const city = () => root.querySelector('app-city-view')?.textContent;
    expect(city()).toContain('underConstruction');
    fixture.componentRef.setInput('buildings', buildingStatesOf(['clinic'], null));
    fixture.detectChanges();
    expect(city()).toContain('finished');
  });

  it('marks who has something new to say (AC-HUB-002.2)', () => {
    const { fixture, news } = open('arrivalFee', 'firstInstalment', false, ['penrose']);
    expect(news()).toEqual(['dietz', 'brandt', 'roux']);
    fixture.componentRef.setInput('read', ['penrose', 'dietz']);
    fixture.componentRef.setInput('next', only('firstInstalment', true));
    fixture.detectChanges();
    expect(news()).toEqual(['roux']);
  });

  it('has arrows only where the city is wider than the screen (AC-HUB-001.6)', () => {
    const { find, show } = open('arrivalFee', 'firstInstalment');
    show(1480, 900, 1480);
    expect(find('hub-left')).toBeNull();
    show(1480, 900, 400);
    expect(find('hub-left')?.getAttribute('aria-disabled')).toBe('false');
    expect(find('hub-right')?.getAttribute('aria-disabled')).toBe('false');
  });

  it('marks an arrow while a place out of sight on its side has news (AC-HUB-001.6)', () => {
    const { fixture, find, news, show, scrollTo } = open('arrivalFee', 'firstInstalment');
    const arrows = () => news().filter((id) => id === 'left' || id === 'right');
    show(1480, 900, 400);
    const atEnd = (id: string) => find(`hub-${id}`)?.getAttribute('aria-disabled') === 'true';
    // It opens in the middle, with nobody but Penrose near.
    expect(arrows()).toEqual(['left', 'right']);
    scrollTo(0);
    expect(atEnd('left')).toBe(true);
    expect(arrows()).toEqual(['right']);
    scrollTo(1080);
    expect(atEnd('right')).toBe(true);
    // Still there for the keyboard.
    expect(find('hub-right')?.disabled).toBe(false);
    expect(arrows()).toEqual(['left']);
    fixture.componentRef.setInput('read', ['dietz', 'penrose']);
    fixture.componentRef.setInput('next', only('firstInstalment', true));
    fixture.detectChanges();
    expect(arrows()).toEqual([]);
  });

  it('leaves the sign on an arrow until the whole marker is on the screen', () => {
    const { news, show, scrollTo } = open('arrivalFee', 'firstInstalment', true, [
      'dietz',
      'penrose',
    ]);
    // Roux's point is at about 1326, and her sign ends less than 95 pixels after it.
    show(1480, 900, 400);
    scrollTo(1000);
    expect(news()).toEqual(['roux', 'right']);
    scrollTo(1030);
    expect(news()).toEqual(['roux']);
  });

  it('keeps the middle of the view where it was when the screen turns', () => {
    const { root, show, scrollTo } = open('arrivalFee');
    show(1480, 900, 400);
    const pan = root.querySelector('.pan') as HTMLElement;
    expect(pan.scrollLeft).toBe(540);
    scrollTo(940);
    show(740, 450, 300);
    expect(pan.scrollLeft).toBe(420);
    // Also after a screen that shows all of it.
    show(640, 308, 640);
    scrollTo(0);
    show(740, 450, 300);
    expect(pan.scrollLeft).toBe(420);
  });

  describe('the bar (REQ-HUB-011)', () => {
    const DONE = { finished: ['bar'] } as const;

    it('has a marker once it is finished, with news until it was heard (AC-HUB-011.2)', () => {
      const { fixture, find, news, press, text, goOn, chosen } = open(
        'hotEdge',
        [HOT, DARK],
        false,
        [],
        DONE,
      );
      expect(find('hub-bar')?.textContent).toMatch(/Jonna Vik.*Bar/);
      expect(news()).toContain('bar');
      press('hub-bar');
      expect(text()).toBe(story.hotEdge.hub.vik[0]);
      goOn(story.hotEdge.hub.vik.length);
      expect(chosen).toEqual(['vik']);
      fixture.componentRef.setInput('read', ['vik']);
      fixture.detectChanges();
      expect(news()).not.toContain('bar');
    });

    it('has something new to say after each mission from 4 on', () => {
      for (const mission of ['hotEdge', 'darkEdge', 'collateral'] as const) {
        const { press, text } = open(mission, undefined, false, [], DONE);
        press('hub-bar');
        expect(text()).toBe(story[mission].hub.vik[0]);
      }
    });

    it('has other news after Run on the bank as mission 8 (D-58.24)', () => {
      for (const [count, expected] of [
        [7, story.runOnTheBank.hub.vik],
        [8, story.byNumber.mission8.runOnTheBank.vik],
      ] as const) {
        const { fixture, press, text, goOn } = open('runOnTheBank', undefined, false, [], DONE);
        fixture.componentRef.setInput('won', Array(count).fill('runOnTheBank'));
        fixture.detectChanges();
        press('hub-bar');
        for (const line of expected) {
          expect(text()).toBe(line);
          goOn(1);
        }
      }
    });

    it('is a place under construction before that', () => {
      const visit = { building: 'bar' } as const;
      const { find } = open('foundation', [HOT, DARK], false, [], { offers: ALL_OFFERS, visit });
      expect(find('hub-bar')?.textContent).toMatch(/Under construction.*Bar/);
    });
  });

  describe('damage to the city (REQ-HUB-012)', () => {
    it('is on the marker, which says what was lost and what was not (AC-HUB-012.3, 012.4)', () => {
      const { find, press, root, news } = open('collateral', undefined, false, [], {
        finished: HUB_BUILDINGS,
        upgrades: ['clinic'],
        damaged: HUB_BUILDINGS,
      });
      const said = HUB_BUILDINGS.map((id) => {
        expect(find(`hub-${id}`)?.textContent).toMatch(/^\s*Damaged/);
        press(`hub-${id}`);
        const dialog = root.querySelector('[role="dialog"]')?.textContent ?? '';
        press('choice-confirm');
        expect(root.querySelector('[role="dialog"]')).toBeNull();
        return dialog;
      });
      expect(said[0]).toMatch(/Clinic, damaged.*no research and no Implant tuning/);
      expect(said[0]).toMatch(/researched stays.*upgrade isn't lost/);
      expect(said[1]).toMatch(/no Grid rerouting/);
      expect(said[1]).not.toContain('upgrade');
      expect(said[2]).toMatch(/no research/);
      expect(said[3]).toMatch(/nobody can be visited/);
      expect(said[3]).not.toContain('researched');
      expect(news()).not.toContain('bar');
    });

    it('is what Penrose tells of first (AC-HUB-012.4)', () => {
      const { press, text, goOn, chosen } = open('collateral', undefined, false, [], {
        finished: ['market'],
        damaged: ['market'],
      });
      press('hub-penrose');
      expect(text()).toBe(story.damage.penrose[0]);
      goOn(story.damage.penrose.length);
      expect(text()).toBe(story.collateral.hub.penrose[0]);
      goOn(story.collateral.hub.penrose.length);
      expect(chosen).toEqual(['penrose']);
    });
  });

  describe('rebuilding (REQ-HUB-013)', () => {
    const offers: Offers = { ...NO_OFFERS, rebuilds: ['clinic', 'market'] };
    const city = {
      offers,
      finished: ['clinic', 'market'],
      upgrades: ['clinic'],
      damaged: ['clinic', 'market'],
    } as const;
    const start = (visit: Partial<Visit> = {}) =>
      open('collateral', 'foundation', true, [], { ...city, visit });

    it('is chosen in build mode, which says what comes back (AC-HUB-013.1, 013.4)', () => {
      const { press, find, chosen } = start();
      press('visit-build');
      expect(find('build-clinic')?.textContent).toContain('Rebuild, with its upgrade');
      expect(find('build-market')?.textContent).not.toContain('upgrade');
      press('build-clinic');
      press('choice-confirm');
      expect(chosen).toEqual(['rebuild clinic']);
    });

    it('is asked for like any build, until it is chosen (AC-HUB-005.3)', () => {
      const without = start();
      without.press('hub-start');
      expect(without.chosen).toEqual(['warning']);
      expect(without.root.querySelector('#choice-lead')?.textContent).toMatch(/chosen a building/);
      const { press, chosen } = start({ rebuild: 'clinic' });
      press('hub-start');
      expect(chosen).toEqual(['started']);
    });

    it('is on the marker, which opens build mode to change it (AC-HUB-013.1, 013.5)', () => {
      const { find, press, root } = start({ rebuild: 'clinic' });
      expect(find('hub-clinic')?.textContent).toMatch(/^\s*Being rebuilt.*Clinic/);
      expect(find('hub-clinic')?.parentElement?.classList).toContain('both-lines');
      expect(find('hub-market')?.textContent).toMatch(/^\s*Damaged/);
      press('hub-clinic');
      expect(root.querySelector('app-build-dialog')).not.toBeNull();
      expect(find('build-clinic')?.getAttribute('aria-pressed')).toBe('true');
    });

    it('changes what Penrose says, who stops once all is whole (AC-HUB-013.6)', () => {
      const said = story.collateral.hub.penrose;
      const { press, text, goOn, chosen } = start({ rebuild: 'clinic' });
      press('hub-penrose');
      // Although the market is still damaged.
      expect(text()).toBe(story.rebuilding.penrose[0]);
      goOn(story.rebuilding.penrose.length);
      expect(text()).toBe(said[0]);
      goOn(said.length);
      expect(chosen).toEqual(['penrose']);
      const whole = open('collateral', undefined, false, [], { ...city, damaged: [] });
      whole.press('hub-penrose');
      expect(whole.text()).toBe(said[0]);
    });
  });

  it('offers nothing after the last mission, but people still talk (AC-HUB-005.6)', () => {
    const { find, root } = open('collateral', undefined, false, [], {
      finished: ['clinic', 'market', 'bar'],
      upgrades: ['clinic'],
    });
    expect(find('hub-end')?.textContent).toContain('later version');
    expect(root.querySelector('app-visit-bar')).toBeNull();
    expect(find('hub-clinic')).toBeNull();
    expect(find('hub-market')).toBeNull();
    expect(find('hub-bar')).not.toBeNull();
  });

  describe('what can be chosen in this visit', () => {
    const start = (choices: Parameters<typeof open>[4], briefingSeen = true) =>
      open('firstInstalment', 'foundation', briefingSeen, [], choices);
    const dialog = (root: HTMLElement) =>
      root.querySelector('[role="dialog"] h2')?.textContent.trim();

    it('chooses research, and changes nothing with Cancel (AC-HUB-005.4)', () => {
      const { press, chosen, root } = start({ offers: ALL_OFFERS });
      press('visit-research');
      expect(root.querySelector('main')?.hasAttribute('inert')).toBe(true);
      press('research-strongerWalls');
      press('choice-cancel');
      expect(chosen).toEqual([]);
      press('visit-research');
      press('research-strongerWalls');
      press('choice-confirm');
      expect(chosen).toEqual(['strongerWalls']);
      expect(dialog(root)).toBeUndefined();
    });

    it('chooses a building, and moves the city to its place (AC-HUB-007.2)', () => {
      vi.stubGlobal('matchMedia', () => ({ matches: true }));
      const { press, chosen, show, root } = start({ offers: ALL_OFFERS });
      show(1480, 900, 400);
      const scrollTo = vi.fn();
      (root.querySelector('.pan') as HTMLElement).scrollTo = scrollTo;
      press('visit-build');
      press('build-market');
      press('choice-confirm');
      expect(chosen).toEqual(['market']);
      const { x } = project(...marketMarker);
      expect(scrollTo).toHaveBeenCalledWith({ left: 740 + x - 200, behavior: 'auto' });
    });

    it('shows what was researched before (AC-HUB-006.4)', () => {
      const known = ['flareProtection', 'strongerWalls'] as const;
      expect(start({ known }).find('hub-researched')?.textContent).toBe(
        'Researched: Flare protection, Stronger walls',
      );
      expect(start({}).find('hub-researched')).toBeNull();
    });

    it('has a marker for a building under construction, which opens build mode (D-5.15)', () => {
      const { find, press, root } = start({ offers: ALL_OFFERS, visit: { building: 'clinic' } });
      expect(find('hub-clinic')?.textContent).toMatch(/Under construction.*Clinic/);
      expect(find('hub-clinic')?.parentElement?.classList).toContain('building');
      expect(find('hub-workshop')).toBeNull();
      press('hub-clinic');
      expect(dialog(root)).toBe('Build');
    });

    it('chooses an upgrade, and asks for one as for a building (AC-HUB-010.1, 005.3)', () => {
      const offers: Offers = { ...NO_OFFERS, upgrades: ['clinic'] };
      const { press, chosen, root, fixture } = start({ offers, finished: ['clinic'] });
      press('hub-start');
      expect(root.querySelector('#choice-lead')?.textContent).toMatch(/chosen a building in/);
      press('choice-cancel');
      press('visit-build');
      press('build-clinic');
      press('choice-confirm');
      expect(chosen).toEqual(['warning', 'upgrade clinic']);
      fixture.componentRef.setInput('visit', { ...NEW_VISIT, upgrade: 'clinic' });
      fixture.componentRef.setInput('warned', false);
      fixture.detectChanges();
      press('visit-build');
      expect(root.querySelector('[aria-pressed="true"]')?.textContent).toContain('Clinic');
      press('choice-cancel');
      press('hub-start');
      expect(chosen).toEqual(['warning', 'upgrade clinic', 'started']);
    });

    it('keeps what a building gives while it is upgraded (AC-HUB-010.2)', () => {
      const offers: Offers = { ...NO_OFFERS, miniGames: ['implantTuning'], upgrades: ['clinic'] };
      const { press, root } = start({ offers, finished: ['clinic'], visit: { upgrade: 'clinic' } });
      press('hub-clinic');
      expect(dialog(root)).toBe('Implant tuning');
    });

    it('says the stronger boost of an upgraded building (AC-HUB-010.3)', () => {
      const offers: Offers = { ...NO_OFFERS, miniGames: ['gridRerouting'] };
      const { press, find } = start({
        offers,
        finished: ['workshop'],
        upgrades: ['workshop'],
      });
      press('hub-workshop');
      expect(find('game-boost')?.textContent).toContain('35%');
    });

    it('has no group of buttons while nothing is open (AC-HUB-005.2)', () => {
      expect(start({}).root.querySelector('app-visit-bar')).toBeNull();
      expect(start({ offers: ALL_OFFERS }).root.querySelector('app-visit-bar')).not.toBeNull();
    });

    it('has a marker for the finished market, which opens research while there is any (D-5.15)', () => {
      const { press, root, fixture, find } = start({ offers: ALL_OFFERS, finished: ['market'] });
      expect(find('hub-market')?.textContent).toMatch(/Research.*Market/);
      press('hub-market');
      expect(dialog(root)).toBe('Research');
      press('choice-cancel');
      fixture.componentRef.setInput('offers', NO_OFFERS);
      fixture.detectChanges();
      expect(find('hub-market')).toBeNull();
    });

    it.each([
      ['clinic', 'implantTuning', 'Implant tuning'],
      ['workshop', 'gridRerouting', 'Grid rerouting'],
    ] as const)(
      'has a marker for the finished %s, which opens its mini game (D-5.15)',
      (building, game, name) => {
        const offers: Offers = { ...NO_OFFERS, miniGames: ['supplyHack', game] };
        const { press, root, fixture, find } = start({ offers, finished: [building] });
        expect(find(`hub-${building}`)?.querySelector('.person')?.textContent).toBe(name);
        press(`hub-${building}`);
        expect(dialog(root)).toBe(name);
        press('choice-cancel');
        // After the attempt it leads to what came of it, also of another game.
        fixture.componentRef.setInput('offers', NO_OFFERS);
        fixture.componentRef.setInput('visit', {
          ...NEW_VISIT,
          miniGame: { game: 'supplyHack', won: false },
        });
        fixture.detectChanges();
        press(`hub-${building}`);
        expect(dialog(root)).toBe('Supply hack');
        press('choice-confirm');
        fixture.componentRef.setInput('visit', NEW_VISIT);
        fixture.detectChanges();
        expect(find(`hub-${building}`)).toBeNull();
      },
    );

    it('starts the mini game of this visit, and asks nothing about it (REQ-HUB-008, AC-HUB-005.3)', async () => {
      const offers: Offers = { ...NO_OFFERS, miniGames: ['supplyHack'] };
      const { press, root, chosen, fixture } = start({ offers });
      press('visit-game');
      expect(dialog(root)).toBe('Supply hack');
      press('choice-confirm');
      await Promise.resolve();
      fixture.detectChanges();
      expect(chosen).toEqual(['start supplyHack']);
      expect(root.querySelector('app-supply-hack')).not.toBeNull();
      expect(root.querySelector('main')?.hasAttribute('inert')).toBe(true);
      press('game-give-up');
      press('game-leave');
      expect(root.querySelector('app-game-dialog')).toBeNull();
      press('hub-start');
      expect(chosen).toEqual(['start supplyHack', 'started']);
    });

    it.each([
      [4, 30],
      [5, 42],
    ])(
      'plays the size for the visit after %i missions won (AC-HUB-008.5)',
      async (missions, nodes) => {
        const offers: Offers = { ...NO_OFFERS, miniGames: ['supplyHack'] };
        const { press, root, fixture } = start({ offers });
        fixture.componentRef.setInput('won', new Array<StoryMission>(missions).fill('arrivalFee'));
        press('visit-game');
        press('choice-confirm');
        await Promise.resolve();
        fixture.detectChanges();
        expect(root.querySelectorAll('app-supply-hack .tiles button')).toHaveLength(nodes);
      },
    );

    it.each([
      [{}, /chosen research or a building/],
      [{ building: 'clinic' }, /chosen research in/],
      [{ research: 'strongerWalls' }, /chosen a building in/],
    ] as const)(
      'names what is missing before the mission starts: %o (AC-HUB-005.3)',
      (visit, text) => {
        const { press, root, chosen } = start({ offers: ALL_OFFERS, visit });
        press('hub-start');
        expect(root.querySelector('#choice-lead')?.textContent).toMatch(text);
        expect(chosen).toEqual(['warning']);
        press('choice-confirm');
        expect(chosen).toEqual(['warning', 'started']);
      },
    );

    it('takes no second press of a double one as the answer (AC-APP-003.7)', () => {
      const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
      onTestFinished(() => now.mockRestore());
      const { press, find, chosen } = start({ offers: ALL_OFFERS });
      press('hub-start');
      const tapAfter = (ms: number) => {
        now.mockReturnValue(1000 + ms);
        const event = new PointerEvent('click', { pointerType: 'touch', cancelable: true });
        find('choice-confirm')?.dispatchEvent(event);
        return event;
      };
      // Prevented, so that it isn't heard either.
      expect(tapAfter(100).defaultPrevented).toBe(true);
      expect(chosen).toEqual(['warning']);
      expect(tapAfter(SETTLE_MS).defaultPrevented).toBe(false);
      expect(chosen).toEqual(['warning', 'started']);
    });

    it('asks only once (AC-HUB-005.3)', () => {
      const { press, chosen } = start({ offers: ALL_OFFERS });
      press('hub-start');
      press('choice-cancel');
      expect(chosen).toEqual(['warning']);
      press('hub-start');
      expect(chosen).toEqual(['warning', 'started']);
    });

    it.each([
      { offers: NO_OFFERS },
      {
        offers: { ...NO_OFFERS, research: ['strongerWalls'] },
        visit: { research: 'strongerWalls' },
      },
      { offers: ALL_OFFERS, visit: { research: 'strongerWalls', building: 'clinic' } },
    ] as const)('asks nothing when nothing is missing: %o', (choices) => {
      const { press, chosen } = start(choices);
      press('hub-start');
      expect(chosen).toEqual(['started']);
    });

    it.each(['hub-next', 'hub-brandt'])(
      'asks before the briefing with %s, and goes on to it',
      (id) => {
        const { press, root, text, goOn, chosen } = start({ offers: ALL_OFFERS }, false);
        press(id);
        expect(dialog(root)).toBe('Start without everything?');
        press('choice-confirm');
        expect(text()).toBe(story.foundation.briefing[0]);
        goOn(DIALOGUE.foundation.briefing.length);
        expect(chosen).toEqual(['warning', 'started']);
      },
    );

    describe('the focus', () => {
      const attach = (root: HTMLElement) => {
        // jsdom has no layout to scroll in.
        for (const button of root.querySelectorAll('button'))
          button.scrollIntoView = () => undefined;
        document.body.append(root);
        onTestFinished(() => root.remove());
      };

      it('comes back to the button after the question and the briefing', () => {
        const { press, find, root } = start({ offers: ALL_OFFERS }, false);
        attach(root);
        find('hub-next')?.focus();
        press('hub-next');
        press('choice-confirm');
        expect(root.querySelector('app-conversation')?.contains(document.activeElement)).toBe(true);
        press('conversation-leave');
        expect(document.activeElement).toBe(find('hub-next'));
      });

      it('goes to the button for buildings if the marker that opened the dialog is gone', () => {
        const { press, find, root, fixture } = start({
          offers: ALL_OFFERS,
          visit: { building: 'clinic' },
        });
        attach(root);
        fixture.componentInstance.buildingChosen.subscribe((building) => {
          fixture.componentRef.setInput('visit', { ...NEW_VISIT, building });
          fixture.componentRef.setInput('buildings', buildingStatesOf([], building));
        });
        find('hub-clinic')?.focus();
        press('hub-clinic');
        press('build-workshop');
        press('choice-confirm');
        expect(find('hub-clinic')).toBeNull();
        expect(document.activeElement).toBe(find('visit-build'));
      });
    });
  });
});
