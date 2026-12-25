import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DIALOGUE, type StoryMission } from '../../game/story/dialogue';
import {
  HUB_BUILDINGS,
  type HubBuilding,
  NEW_VISIT,
  type Offers,
  type Research,
  type Visit,
} from '../../game/campaign/visit';
import type { PersonId } from '../../game/story/people';
import story from '../../i18n/en/story.json';
import { type BuildingStates, buildingStatesOf, CITY_BUILDINGS } from '../hub/city-buildings';
import { CityView } from '../hub/city-view';
import { project } from '../hub/perspective';
import { HubScreen } from './hub-screen';

/** The city without its drawing, which needs a canvas. */
@Component({ selector: 'app-city-view', template: '{{ debt() }}, {{ buildings().clinic }}' })
class PlainCity {
  readonly debt = input.required<number>();
  readonly buildings = input.required<BuildingStates>();
  readonly hiddenLeft = input(0);
  readonly hiddenRight = input(0);
}

const marketMarker = CITY_BUILDINGS.find(({ id }) => id === 'market')?.marker ?? [0, 0, 0];
const NO_OFFERS: Offers = { research: [], buildings: [], miniGames: [] };
const ALL_OFFERS: Offers = {
  research: ['flareProtection', 'strongerWalls'],
  buildings: HUB_BUILDINGS,
  miniGames: [],
};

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
    next?: StoryMission,
    briefingSeen = false,
    read: readonly PersonId[] = [],
    {
      offers = NO_OFFERS,
      visit = {},
      known = [],
      finished = [],
    }: {
      offers?: Offers;
      visit?: Partial<Visit>;
      known?: readonly Research[];
      finished?: readonly HubBuilding[];
    } = {},
  ) {
    const fixture = TestBed.createComponent(HubScreen);
    fixture.componentRef.setInput('last', last);
    fixture.componentRef.setInput('next', next);
    fixture.componentRef.setInput('briefingSeen', briefingSeen);
    fixture.componentRef.setInput('debt', 411_440);
    fixture.componentRef.setInput('buildings', buildingStatesOf(finished, visit.building ?? null));
    fixture.componentRef.setInput('read', read);
    fixture.componentRef.setInput('offers', offers);
    fixture.componentRef.setInput('visit', { ...NEW_VISIT, ...visit });
    fixture.componentRef.setInput('known', known);
    fixture.componentRef.setInput('warned', false);
    const chosen: string[] = [];
    fixture.componentInstance.talked.subscribe((person) => chosen.push(person));
    fixture.componentInstance.started.subscribe(() => chosen.push('started'));
    fixture.componentInstance.researchChosen.subscribe((id) => chosen.push(id));
    fixture.componentInstance.buildingChosen.subscribe((id) => chosen.push(id));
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
    return { fixture, root, find, press, text, goOn, chosen, news, show, scrollTo };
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
      const { find, press, text, goOn, chosen } = open('arrivalFee', 'firstInstalment');
      expect(find('hub-next')?.textContent.trim()).toBe('Next mission: First instalment');
      expect(find('hub-start')).toBeNull();
      expect(find('hub-end')).toBeNull();
      press(button);
      expect(text()).toBe(story.firstInstalment.briefing[0]);
      goOn(DIALOGUE.firstInstalment.briefing.length);
      expect(chosen).toEqual(['started']);
    },
  );

  it('has another briefing for a mission that comes back harder (AC-HUB-009.2)', () => {
    const { fixture, press, text, goOn, chosen } = open('foundation', 'hotEdge');
    press('hub-next');
    expect(text()).toBe(story.hotEdge.briefing[0]);
    press('conversation-leave');
    fixture.componentRef.setInput('harder', true);
    fixture.detectChanges();
    press('hub-next');
    expect(text()).toBe(story.hotEdge.harderBriefing[0]);
    goOn(DIALOGUE.hotEdge.harderBriefing?.length ?? 0);
    expect(chosen).toEqual(['started']);
  });

  it('starts the mission at once for a player who has seen the briefing (AC-HUB-003.2)', () => {
    const { press, chosen } = open('arrivalFee', 'firstInstalment', true);
    press('hub-start');
    expect(chosen).toEqual(['started']);
  });

  it('says that the story goes on later in place of the next mission (AC-STO-001.5)', () => {
    const { find } = open('foundation');
    expect(find('hub-next')).toBeNull();
    expect(find('hub-end')?.textContent).toContain('later version');
  });

  it('has nobody at Dispatch while there is neither a briefing nor anything to say', () => {
    expect(open('arrivalFee').find('hub-brandt')).toBeNull();
  });

  it('leads back to the start screen (AC-HUB-001.4)', () => {
    const { press, chosen } = open('arrivalFee');
    press('hub-leave');
    expect(chosen).toEqual(['left']);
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
    fixture.componentRef.setInput('briefingSeen', true);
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
    fixture.componentRef.setInput('briefingSeen', true);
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
      const marker = find('hub-clinic')?.parentElement;
      expect([...(marker?.classList ?? [])]).toEqual(expect.arrayContaining(['building', 'above']));
      expect(find('hub-workshop')).toBeNull();
      press('hub-clinic');
      expect(dialog(root)).toBe('Build');
    });

    it('has no group of buttons while nothing is open (AC-HUB-005.2)', () => {
      expect(start({}).root.querySelector('app-visit-bar')).toBeNull();
      expect(start({ offers: ALL_OFFERS }).root.querySelector('app-visit-bar')).not.toBeNull();
    });

    // The clinic and the workshop only until their mini games are there (D-5.18).
    it.each(HUB_BUILDINGS)(
      'has a marker for the finished %s, which opens research while there is any (D-5.15)',
      (building) => {
        const { press, root, fixture, find } = start({ offers: ALL_OFFERS, finished: [building] });
        press(`hub-${building}`);
        expect(dialog(root)).toBe('Research');
        press('choice-cancel');
        fixture.componentRef.setInput('offers', NO_OFFERS);
        fixture.detectChanges();
        expect(find(`hub-${building}`)).toBeNull();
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
