import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { DIALOGUE } from '../game/story/dialogue';
import { App } from './app';
import { Campaign } from './campaign/campaign';
import { NEW_SAVE } from './campaign/save';
import oldSave from './campaign/testing/save-0.3.0-after-mission-2.json';
import afterMission3 from './campaign/testing/save-0.3.0-after-mission-3.json';
import { SAVE_STORAGE, type SaveStorage, SaveStore } from './campaign/save-store';
import { GameScreen } from './hub/mini-games/game-screen';
import { Texts } from './i18n/texts';
import { MissionScreen, RENDERER_FACTORY } from './screens/mission-screen';
import { TEST_MODE } from './screens/play-test-list';

describe('App', () => {
  let storage: SaveStorage;

  beforeEach(async () => {
    storage = { read: () => Promise.resolve(undefined), write: () => Promise.resolve() };
    // jsdom has neither layout nor a canvas.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = () => undefined;
        disconnect = () => undefined;
      },
    );
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        { provide: RENDERER_FACTORY, useValue: () => ({}) },
        { provide: SAVE_STORAGE, useValue: storage },
        { provide: TEST_MODE, useValue: true },
      ],
    }).compileComponents();
  });

  afterEach(() => vi.unstubAllGlobals());

  /** Opens the app, and waits until the save is loaded. */
  async function open() {
    const fixture = TestBed.createComponent(App);
    const el = fixture.nativeElement as HTMLElement;
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(el.querySelector('button')).not.toBeNull();
    });
    return { fixture, el };
  }

  async function startMission() {
    const { fixture, el } = await open();
    const press = async (selector: string) => {
      el.querySelector<HTMLButtonElement>(selector)?.click();
      await fixture.whenStable();
    };
    const choose = async (choice: 'restart' | 'leave') => {
      await press('[data-testid="pause-toggle"]');
      await press(`[data-testid="pause-${choice}"]`);
      await press('[data-testid="pause-confirm"]');
    };
    await press('[data-testid="practice-battle"]');
    await press('[data-testid="play-test-mission"]');
    return { el, choose, mission: () => el.querySelector('app-mission-screen') };
  }

  it('gives a mission of the campaign the research, and a practice battle none (AC-HUB-006.5)', async () => {
    // This player has seen the briefing of mission 3.
    storage.read = () => Promise.resolve(oldSave);
    const { fixture, el } = await open();
    const press = async (id: string) => {
      el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click();
      await fixture.whenStable();
    };
    const bonuses = () => {
      const screen = fixture.debugElement.query(By.directive(MissionScreen));
      return (screen.componentInstance as MissionScreen).bonuses();
    };
    await press('continue');
    TestBed.inject(Campaign).chooseResearch('strongerWalls');
    await fixture.whenStable();
    await press('hub-start');
    expect(bonuses()).toEqual(['strongerWalls']);
    TestBed.inject(Campaign).toStart();
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(el.querySelector('[data-testid="practice-battle"]')).not.toBeNull();
    });
    await press('practice-battle');
    await press('play-test-mission');
    expect(bonuses()).toBeUndefined();
  });

  it('gives a play test what was chosen for it, also after a restart (AC-APP-010.5)', async () => {
    const { fixture, el } = await open();
    const press = async (id: string) => {
      el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click();
      await fixture.whenStable();
    };
    const screen = () =>
      fixture.debugElement.query(By.directive(MissionScreen)).componentInstance as MissionScreen;
    const chosen = ['strongerWalls', 'largerLoads', 'supplyHack'];
    for (const id of ['practice-battle', 'play-collateral', 'play-test-market']) await press(id);
    for (const id of ['flareProtection', 'largerLoads', 'supplyHack']) {
      await press(`play-test-${id}`);
    }
    await press('choice-confirm');
    const first = screen();
    expect(first.bonuses()).toEqual(chosen);
    for (const id of ['pause-toggle', 'pause-restart', 'pause-confirm']) await press(id);
    expect(screen()).not.toBe(first);
    expect(screen().bonuses()).toEqual(chosen);
  });

  it('leads from Continue through the choice to the mission that was picked (REQ-HUB-009)', async () => {
    storage.read = () => Promise.resolve(afterMission3);
    const { fixture, el } = await open();
    const start = vi.spyOn(TestBed.inject(Campaign), 'startMission').mockReturnValue();
    const press = async (id: string) => {
      el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click();
      await fixture.whenStable();
    };
    expect(el.querySelector('[data-testid="continue"]')?.textContent.trim()).toBe(
      'Continue: choose a mission',
    );
    await press('continue');
    TestBed.inject(Campaign).warn();
    await fixture.whenStable();
    for (const id of ['hub-next', 'mission-darkEdge', 'choice-confirm']) await press(id);
    for (const line of DIALOGUE.darkEdge.briefing) {
      expect(el.querySelector('#conversation-text')?.textContent).toBe(
        TestBed.inject(Texts).text(line.key),
      );
      await press('conversation-next');
    }
    expect(start.mock.calls).toEqual([['darkEdge']]);
  });

  it('asks only once about starting without research (AC-HUB-005.3)', async () => {
    storage.read = () => Promise.resolve(oldSave);
    const { fixture, el } = await open();
    const press = async (id: string) => {
      el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click();
      await fixture.whenStable();
    };
    await press('continue');
    await press('hub-start');
    expect(el.querySelector('app-choice-dialog')).not.toBeNull();
    await press('choice-cancel');
    await press('hub-start');
    expect(el.querySelector('app-mission-screen')).not.toBeNull();
  });

  it('saves that a mini game was started and won (AC-HUB-008.3, 008.4)', async () => {
    const written: unknown[] = [];
    storage.read = () => Promise.resolve(afterMission3);
    storage.write = (data) => Promise.resolve(void written.push(data));
    const { fixture, el } = await open();
    const press = async (id: string) => {
      el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click();
      await fixture.whenStable();
    };
    for (const id of ['continue', 'visit-game', 'choice-confirm']) await press(id);
    await vi.waitFor(() => expect(el.querySelector('app-supply-hack')).not.toBeNull());
    const attempt = (won: boolean) => ({ visit: { miniGame: { game: 'supplyHack', won } } });
    expect(written.at(-1)).toMatchObject(attempt(false));
    const screen = fixture.debugElement.query(By.directive(GameScreen));
    (screen.componentInstance as GameScreen).won.emit();
    await vi.waitFor(() => expect(written.at(-1)).toMatchObject(attempt(true)));
  });

  it('starts a mini game only after the message that it could not be saved (AC-SAV-001.5)', async () => {
    storage.read = () => Promise.resolve(afterMission3);
    storage.write = () => Promise.reject(new Error('refused'));
    const { fixture, el } = await open();
    const press = async (id: string) => {
      el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click();
      await fixture.whenStable();
    };
    for (const id of ['continue', 'visit-game', 'choice-confirm']) await press(id);
    await vi.waitFor(() => expect(el.querySelector('.refused')).not.toBeNull());
    await fixture.whenStable();
    expect(el.querySelector('app-game-screen')).toBeNull();
    TestBed.inject(SaveStore).told();
    await vi.waitFor(() => expect(el.querySelector('app-game-screen')).not.toBeNull());
  });

  it('starts the mission anew when restart is confirmed (AC-MIS-004.4)', async () => {
    const disconnect = vi.fn();
    const created = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor() {
          created();
        }
        observe = () => undefined;
        disconnect = disconnect;
      },
    );
    const { el, choose, mission } = await startMission();
    const first = mission();
    await choose('restart');
    expect(el.querySelectorAll('app-mission-screen')).toHaveLength(1);
    expect(mission()).not.toBe(first);
    expect(created).toHaveBeenCalledTimes(2);
    // The old one was torn down.
    expect(disconnect).toHaveBeenCalledTimes(1);
    // The new one runs at once too, with no goal in front of it and no pause menu (AC-APP-008.3).
    const toggle = () => el.querySelector('[data-testid="pause-toggle"]')?.textContent.trim();
    const inert = () => el.querySelector('.interface-layer')?.hasAttribute('inert');
    expect(el.querySelector('[data-testid="goal-start"]')).toBeNull();
    expect(toggle()).toBe('Pause');
    expect(inert()).toBe(false);
  });

  it('returns to the start screen when leaving is confirmed (AC-MIS-004.4)', async () => {
    const { el, choose, mission } = await startMission();
    await choose('leave');
    expect(mission()).toBeNull();
    expect(el.querySelector('app-start-screen')).not.toBeNull();
  });

  it('leads from a new campaign through its briefing to mission 1 (AC-STO-001.1, 001.4)', async () => {
    const { fixture, el } = await open();
    const press = async (id: string) => {
      el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click();
      await fixture.whenStable();
    };
    const screens = () =>
      [...el.querySelectorAll('.screen > *')].map((one) => one.tagName.toLowerCase());
    expect(screens()).toEqual(['app-start-screen']);
    await press('new-campaign');
    expect(screens()).toEqual(['app-briefing-screen']);
    const texts = TestBed.inject(Texts);
    for (const { key } of DIALOGUE.arrivalFee.briefing) {
      expect(el.querySelector('#conversation-text')?.textContent).toBe(texts.text(key));
      await press('conversation-next');
    }
    expect(screens()).toEqual(['app-mission-screen']);
    expect(el.querySelector('[data-testid="goal-title"]')?.textContent).toBe('Arrival fee');
    await press('goal-start');
    for (const id of ['pause-toggle', 'pause-leave', 'pause-confirm']) await press(id);
    expect(screens()).toEqual(['app-briefing-screen']);
    await press('briefing-start');
    expect(screens()).toEqual(['app-mission-screen']);
  });

  it('says once that the browser refused to save, over everything else (AC-SAV-001.5)', async () => {
    const refuse = () => Promise.reject(new Error('refused'));
    storage.write = refuse;
    const { fixture, el } = await open();
    const save = async () => {
      await TestBed.inject(SaveStore).save(NEW_SAVE);
      await fixture.whenStable();
    };
    const message = () => el.querySelector<HTMLButtonElement>('.refused button');
    const inert = () => el.querySelector('.screen')?.hasAttribute('inert');
    expect(message()).toBeNull();
    await save();
    expect(el.querySelector('.refused')?.textContent).toContain('refused to save');
    expect(inert()).toBe(true);
    await vi.waitFor(() => expect(message()?.disabled).toBe(false));
    message()?.click();
    await fixture.whenStable();
    expect(message()).toBeNull();
    expect(inert()).toBe(false);
    await save();
    expect(message()).toBeNull();
  });
});
