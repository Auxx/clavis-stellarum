import { signal } from '@angular/core';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { forcesOf } from '../game/campaign/forces';
import { COLLATERAL } from '../game/scenarios/collateral';
import { DIALOGUE, OPENINGS } from '../game/story/dialogue';
import { App } from './app';
import { Campaign } from './campaign/campaign';
import { NEW_SAVE } from './campaign/save';
import oldSave from './campaign/testing/save-0.3.0-after-mission-2.json';
import afterMission3 from './campaign/testing/save-0.3.0-after-mission-3.json';
import afterCollateral from './campaign/testing/save-0.5.0-after-collateral.json';
import afterTakeover from './campaign/testing/save-0.6.0-after-hostile-takeover.json';
import { SAVE_STORAGE, type SaveStorage, SaveStore } from './campaign/save-store';
import { GameScreen } from './hub/mini-games/game-screen';
import { Texts } from './i18n/texts';
import { Volumes } from './sound/volumes';
import { MissionScreen, RENDERER_FACTORY } from './screens/mission-screen';
import { TEST_MODE } from './screens/test-mode';
import { RELOAD, Updates } from './offline/updates';
import type { SoundName } from './sound/sound-list';
import { Sounds } from './sound/sounds';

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

  /** Waits for the list of play tests, which is loaded as a part of its own. */
  const listed = (el: HTMLElement) =>
    vi.waitFor(() => expect(el.querySelector('app-play-test-list')).not.toBeNull());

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
    await listed(el);
    await press('[data-testid="play-test-mission"]');
    return { el, choose, mission: () => el.querySelector('app-mission-screen') };
  }

  it('gives a mission of the campaign the research and its number, and a practice battle none (AC-HUB-006.5)', async () => {
    // This player has seen the briefing of mission 3.
    storage.read = () => Promise.resolve(oldSave);
    const { fixture, el } = await open();
    const press = async (id: string) => {
      el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click();
      await fixture.whenStable();
    };
    const screen = () =>
      fixture.debugElement.query(By.directive(MissionScreen)).componentInstance as MissionScreen;
    await press('continue');
    TestBed.inject(Campaign).chooseResearch('strongerWalls');
    await fixture.whenStable();
    await press('hub-start');
    expect(screen().bonuses()).toEqual(['strongerWalls']);
    expect(screen().missionNumber()).toBe(3);
    TestBed.inject(Campaign).toStart();
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(el.querySelector('[data-testid="practice-battle"]')).not.toBeNull();
    });
    await press('practice-battle');
    await listed(el);
    await press('play-test-mission');
    expect(screen().bonuses()).toBeUndefined();
    expect(screen().missionNumber()).toBeNull();
  });

  describe('the sound of buttons (AC-SND-001.4)', () => {
    // What the city of the hub needs and jsdom lacks. Its font never loads, so nothing is painted.
    beforeEach(() => {
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          observe = () => undefined;
          disconnect = () => undefined;
        },
      );
      vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
      Object.defineProperty(document, 'fonts', {
        configurable: true,
        value: { load: () => new Promise(() => undefined) },
      });
    });

    afterEach(() => Reflect.deleteProperty(document, 'fonts'));

    /** Opens the app, and notes what it plays. */
    async function openListening() {
      const played: SoundName[] = [];
      vi.spyOn(TestBed.inject(Sounds), 'play').mockImplementation((name) => void played.push(name));
      const { fixture, el } = await open();
      const find = (id: string) => {
        const found = el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
        if (!found) throw new Error(`no ${id}`);
        return found;
      };
      /** As a key presses it, or else a mouse, whose clicks are counted. */
      const press = async (id: string, by: 'keyboard' | 'mouse' = 'keyboard') => {
        const button = find(id);
        if (by === 'keyboard') button.click();
        else
          button.dispatchEvent(
            new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }),
          );
        await fixture.whenStable();
      };
      return { fixture, el, find, press, played };
    }

    it.each(['mouse', 'keyboard'] as const)(
      'plays on the start screen, in the hub and in a mission, by %s',
      async (by) => {
        storage.read = () => Promise.resolve(oldSave);
        const { el, press, played } = await openListening();
        await press('continue', by);
        expect(played).toEqual(['button']);
        await press('hub-settings', by);
        expect(played).toEqual(['button', 'button']);
        await press('choice-confirm', by);
        played.length = 0;
        // The hub asks once about starting without research, so this goes back and starts again.
        await press('hub-start', by);
        await press('choice-cancel', by);
        await press('hub-start', by);
        await press('goal-start', by);
        await press('pause-toggle', by);
        expect(el.querySelector('app-mission-screen')).not.toBeNull();
        expect(played).toEqual(Array<string>(5).fill('button'));
      },
    );

    it('plays for the space bar, which pauses', async () => {
      storage.read = () => Promise.resolve(oldSave);
      const { press, played } = await openListening();
      for (const id of ['continue', 'hub-start', 'choice-confirm', 'goal-start']) await press(id);
      played.length = 0;
      const space = { code: 'Space', key: ' ', bubbles: true, cancelable: true };
      document.body.dispatchEvent(new KeyboardEvent('keydown', space));
      expect(played).toEqual(['button']);
    });

    it('plays nothing for a press that the button ignores', async () => {
      const { find, press, played } = await openListening();
      find('settings').addEventListener('click', (event) => event.preventDefault());
      await press('settings', 'mouse');
      expect(played).toEqual([]);
    });

    it('plays nothing for a disabled button', async () => {
      const { find, press, played } = await openListening();
      find('settings').disabled = true;
      await press('settings', 'mouse');
      expect(played).toEqual([]);
    });

    it('is heard when "Mute all" is turned off, and not when it is turned on', async () => {
      const { el, find, press } = await openListening();
      const volumes = TestBed.inject(Volumes);
      const mutedAtPlay: boolean[] = [];
      vi.mocked(TestBed.inject(Sounds).play).mockImplementation(
        () => void mutedAtPlay.push(volumes.muted()),
      );
      await press('settings');
      await vi.waitFor(() => expect(el.querySelector('[data-testid="mute-all"]')).not.toBeNull());
      mutedAtPlay.length = 0;
      await press('mute-all');
      expect(find('mute-all').getAttribute('aria-pressed')).toBe('true');
      await press('mute-all');
      // What plays while muted can't be heard.
      expect(mutedAtPlay).toEqual([true, false]);
    });

    it('plays nothing else in a briefing, which is not by radio (AC-SND-002.5)', async () => {
      storage.read = () => Promise.resolve(afterMission3);
      const { el, press, played } = await openListening();
      vi.spyOn(TestBed.inject(Campaign), 'startMission').mockReturnValue();
      await press('continue');
      TestBed.inject(Campaign).warn();
      for (const id of ['hub-next', 'mission-darkEdge', 'choice-confirm']) await press(id);
      expect(el.querySelector('#conversation-text')).not.toBeNull();
      played.length = 0;
      for (const { key } of DIALOGUE.darkEdge.briefing) {
        expect(el.querySelector('#conversation-text')?.textContent).toBe(
          TestBed.inject(Texts).text(key),
        );
        await press('conversation-next');
      }
      expect(played).toEqual(DIALOGUE.darkEdge.briefing.map(() => 'button'));
    });
  });

  it('shows on the cards of the missions what the informant tells of them (AC-HUB-011.4)', async () => {
    storage.read = () => Promise.resolve(afterMission3);
    const forces = forcesOf({ ...COLLATERAL, sends: {} });
    vi.spyOn(TestBed.inject(Campaign), 'forcesIn').mockImplementation(({ mission }) =>
      mission === 'darkEdge' ? forces : undefined,
    );
    const { fixture, el } = await open();
    for (const id of ['continue', 'hub-next']) {
      el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click();
      await fixture.whenStable();
    }
    const listOn = (id: string) => el.querySelector(`[data-testid="${id}"] app-informant-list`);
    expect(listOn('mission-darkEdge')?.textContent).toContain('broadcast tower');
    expect(listOn('mission-hotEdge')).toBeNull();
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
    await press('practice-battle');
    await listed(el);
    for (const id of ['play-collateral', 'play-test-market']) await press(id);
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

  it.each([
    ['6', afterCollateral, OPENINGS[6] ?? []],
    // That of mission 7 isn't written yet.
    ['7', afterTakeover, []],
  ])(
    'opens the briefing of Run on the bank as mission %s with what is new then (AC-WAR-005.4)',
    async (_, save, opening) => {
      storage.read = () => Promise.resolve(save);
      const { fixture, el } = await open();
      const press = async (id: string) => {
        el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click();
        await fixture.whenStable();
      };
      // In the save before mission 7, Run on the bank was turned down, so it would come back harder.
      const campaign = TestBed.inject(Campaign);
      if (opening.length === 0) {
        vi.spyOn(campaign, 'missions').mockReturnValue([
          { mission: 'runOnTheBank', harder: false },
          { mission: 'hotEdge', harder: false },
        ]);
      }
      await press('continue');
      campaign.warn();
      await fixture.whenStable();
      for (const id of ['hub-next', 'mission-runOnTheBank', 'choice-confirm']) await press(id);
      const [first] = [...opening, ...DIALOGUE.runOnTheBank.briefing];
      expect(first && el.querySelector('#conversation-text')?.textContent).toBe(
        first && TestBed.inject(Texts).text(first.key),
      );
    },
  );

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

  describe('the settings (AC-SET-001.1)', () => {
    /** Opens the settings with this button, as a player with the keyboard does. */
    async function openSettings(from: 'start' | 'hub' | 'mission') {
      if (from === 'hub') storage.read = () => Promise.resolve(oldSave);
      const { fixture, el } = await open();
      // In the document, so that focus works.
      document.body.append(el);
      onTestFinished(() => el.remove());
      const find = (id: string) => el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
      const press = async (id: string) => {
        find(id)?.click();
        await fixture.whenStable();
      };
      if (from === 'hub') await press('continue');
      if (from === 'mission') {
        await press('practice-battle');
        await listed(el);
        await press('play-test-mission');
        await press('pause-toggle');
      }
      const id = { start: 'settings', hub: 'hub-settings', mission: 'pause-settings' }[from];
      find(id)?.focus();
      await press(id);
      const dialog = () => el.querySelector('app-settings-dialog');
      await vi.waitFor(() => expect(dialog()).not.toBeNull());
      const inert = () => el.querySelector('.screen')?.hasAttribute('inert');
      return { fixture, el, find, press, dialog, inert, opener: () => find(id) };
    }

    for (const from of ['start', 'hub', 'mission'] as const) {
      for (const way of ['its button', 'Escape']) {
        it(`open from here and close to it with ${way}: ${from}`, async () => {
          const { fixture, find, press, dialog, inert, opener } = await openSettings(from);
          expect(inert()).toBe(true);
          if (way === 'Escape') {
            const keys = { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true };
            document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', keys));
            await fixture.whenStable();
          } else await press('choice-confirm');
          expect(dialog()).toBeNull();
          expect(inert()).toBe(false);
          expect(opener()).not.toBeNull();
          expect(document.activeElement).toBe(opener());
          // Escape has not continued the mission too.
          if (from === 'mission') expect(find('pause-toggle')?.textContent.trim()).toBe('Continue');
        });
      }
    }

    it('give the focus back also if it was lost while they were loading', async () => {
      const { press, opener } = await openSettings('start');
      opener()?.blur();
      await press('choice-confirm');
      expect(document.activeElement).toBe(opener());
    });

    it('come before the message that the browser refused to save', async () => {
      storage.write = () => Promise.reject(new Error('refused'));
      const { fixture, el, press, dialog, inert, opener } = await openSettings('start');
      await TestBed.inject(SaveStore).save(NEW_SAVE);
      await fixture.whenStable();
      expect(dialog()).not.toBeNull();
      expect(el.querySelector('.refused')).toBeNull();
      await press('choice-confirm');
      const message = () => el.querySelector<HTMLButtonElement>('.refused button');
      expect(message()).not.toBeNull();
      expect(inert()).toBe(true);
      // jsdom gives the focus to what is inert too, which a browser doesn't.
      opener()?.blur();
      await vi.waitFor(() => expect(message()?.disabled).toBe(false));
      message()?.click();
      await fixture.whenStable();
      expect(document.activeElement).toBe(opener());
    });

    for (const from of ['start', 'hub'] as const) {
      it(`close after an import, and the start screen offers it: ${from} (AC-SAV-003.5)`, async () => {
        const { fixture, find, press, dialog, inert } = await openSettings(from);
        await vi.waitFor(() => expect(find('save-import')).not.toBeNull());
        const input = find('import-file');
        const files = [new File([JSON.stringify(afterMission3)], 'save.json')];
        Object.defineProperty(input, 'files', { value: files });
        input?.dispatchEvent(new Event('change'));
        if (from === 'hub') {
          await vi.waitFor(() => expect(find('import-confirm')).not.toBeNull());
          await press('import-confirm');
        }
        await vi.waitFor(async () => {
          await fixture.whenStable();
          expect(dialog()).toBeNull();
        });
        expect(inert()).toBe(false);
        expect(find('continue')?.textContent).toContain('choose a mission');
        if (from === 'start') expect(document.activeElement).toBe(find('settings'));
      });
    }

    it('tell the player when the browser refuses to store an import (AC-SAV-001.5)', async () => {
      const { fixture, el, find } = await openSettings('start');
      storage.write = () => Promise.reject(new Error('refused'));
      await vi.waitFor(() => expect(find('save-import')).not.toBeNull());
      const input = find('import-file');
      const files = [new File([JSON.stringify(afterMission3)], 'save.json')];
      Object.defineProperty(input, 'files', { value: files });
      input?.dispatchEvent(new Event('change'));
      await vi.waitFor(async () => {
        await fixture.whenStable();
        expect(el.querySelector('.refused')).not.toBeNull();
      });
      // It goes on in memory.
      expect(find('continue')).not.toBeNull();
    });

    it.each([
      ['are still loading', DeferBlockState.Loading, 'Loading'],
      ['could not be loaded', DeferBlockState.Error, "couldn't be loaded"],
    ])('say that they %s, and let the player go on', async (_, state, text) => {
      // Or they would be loaded already, and can't go back to loading.
      TestBed.configureTestingModule({ deferBlockBehavior: DeferBlockBehavior.Manual });
      const { fixture, el } = await open();
      const press = async (selector: string) => {
        el.querySelector<HTMLButtonElement>(selector)?.click();
        await fixture.whenStable();
      };
      await press('[data-testid="settings"]');
      const blocks = await fixture.getDeferBlocks();
      await blocks.at(-1)?.render(state);
      expect(el.querySelector('.message')?.textContent).toContain(text);
      await press('.message button');
      expect(el.querySelector('.message')).toBeNull();
      expect(el.querySelector('.screen')?.hasAttribute('inert')).toBe(false);
    });
  });

  describe('a new version (AC-OFF-002.2)', () => {
    async function openWithUpdate() {
      const reload = vi.fn();
      let finish: () => void = () => undefined;
      const takeOver = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
      const updates = { ready: signal(false), takeOver };
      TestBed.configureTestingModule({
        providers: [
          { provide: RELOAD, useValue: reload },
          { provide: Updates, useValue: updates },
        ],
      });
      storage.read = () => Promise.resolve(oldSave);
      const { fixture, el } = await open();
      const button = () => el.querySelector<HTMLButtonElement>('[data-testid="update"]');
      const press = async (id: string) => {
        el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click();
        await fixture.whenStable();
      };
      const taken = async () => {
        finish();
        await fixture.whenStable();
      };
      return { fixture, updates, reload, takeOver, button, press, taken };
    }

    it('is offered on the start screen, and starts once it has taken over', async () => {
      const { fixture, updates, reload, button, press, taken } = await openWithUpdate();
      expect(button()).toBeNull();
      updates.ready.set(true);
      await fixture.whenStable();
      await press('update');
      expect(reload).not.toHaveBeenCalled();
      await taken();
      expect(reload).toHaveBeenCalledOnce();
    });

    it('is not offered in the hub or a mission', async () => {
      const { fixture, updates, reload, takeOver, button, press } = await openWithUpdate();
      await press('continue');
      updates.ready.set(true);
      await fixture.whenStable();
      expect(TestBed.inject(Campaign).place().at).toBe('hub');
      expect(button()).toBeNull();
      TestBed.inject(Campaign).startMission();
      await fixture.whenStable();
      expect(TestBed.inject(Campaign).place().at).toBe('mission');
      expect(button()).toBeNull();
      expect(takeOver).not.toHaveBeenCalled();
      expect(reload).not.toHaveBeenCalled();
    });

    it('never interrupts a player who went on before it was there', async () => {
      const { fixture, updates, reload, press, taken } = await openWithUpdate();
      updates.ready.set(true);
      await fixture.whenStable();
      await press('update');
      await press('continue');
      await taken();
      expect(reload).not.toHaveBeenCalled();
      // It can still be started later.
      TestBed.inject(Campaign).toStart();
      await vi.waitFor(async () => {
        await fixture.whenStable();
        await press('update');
        await taken();
        expect(reload).toHaveBeenCalled();
      });
    });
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
