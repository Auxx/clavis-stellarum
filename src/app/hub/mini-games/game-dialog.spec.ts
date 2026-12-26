import { TestBed } from '@angular/core/testing';
import type { MiniGame, Visit } from '../../../game/campaign/visit';
import { GameDialog } from './game-dialog';

const ALL: readonly MiniGame[] = ['supplyHack', 'implantTuning', 'gridRerouting'];

describe('GameDialog', () => {
  function open(
    offered: readonly MiniGame[],
    { wanted = null, played = null }: { wanted?: MiniGame | null; played?: Visit['miniGame'] } = {},
  ) {
    const fixture = TestBed.createComponent(GameDialog);
    const started: MiniGame[] = [];
    let answer: (begins: boolean) => void = () => undefined;
    const inputs = {
      offered,
      wanted,
      played,
      start: (game: MiniGame) => {
        started.push(game);
        // As the campaign does: the attempt is used before it is saved.
        fixture.componentRef.setInput('offered', []);
        fixture.componentRef.setInput('played', { game, won: false });
        return new Promise<boolean>((resolve) => (answer = resolve));
      },
    };
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    const heard: string[] = [];
    fixture.componentInstance.left.subscribe(() => heard.push('left'));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const find = (id: string) => root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
    const press = (id: string) => {
      find(id)?.click();
      fixture.detectChanges();
    };
    const title = () => root.querySelector('h2')?.textContent;
    const text = () => root.querySelector('[role="dialog"]')?.textContent ?? '';
    const saved = async (begins: boolean) => {
      answer(begins);
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { root, find, press, title, text, saved, started, heard };
  }

  it.each([
    ['supplyHack', /Trap number 3 raises/, 'Harvesters gather 25% faster in the next mission.'],
    [
      'implantTuning',
      /the 3 rounds.*number 3/,
      'All units do 10% more damage in the next mission.',
    ],
    [
      'gridRerouting',
      /all 3 systems.*in 60 seconds/,
      'Buildings are constructed 25% faster in the next mission.',
    ],
  ] as const)('says before %s how it is played and what for (AC-HUB-008.2)', (game, how, boost) => {
    const { find, text, started } = open([game]);
    expect(text()).toMatch(how);
    expect(find('game-boost')?.textContent).toBe(boost);
    expect(text()).toContain('You have one attempt');
    expect(started).toEqual([]);
  });

  it('offers a choice only where more than one is open (AC-HUB-008.2)', () => {
    expect(open(['supplyHack']).title()).toBe('Supply hack');
    const { title, press, root, find } = open(ALL);
    expect(title()).toBe('Mini game');
    expect(root.querySelectorAll('app-choice-card')).toHaveLength(3);
    expect(find('choice-confirm')?.disabled).toBe(true);
    press('game-gridRerouting');
    press('choice-confirm');
    expect(title()).toBe('Grid rerouting');
  });

  it('leads from a building to its own game (D-5.15)', () => {
    expect(open(ALL, { wanted: 'implantTuning' }).title()).toBe('Implant tuning');
  });

  it('uses no attempt when it is left before the start (AC-HUB-008.4)', () => {
    const { press, started, heard } = open(['supplyHack']);
    press('choice-cancel');
    expect(heard).toEqual(['left']);
    expect(started).toEqual([]);
  });

  it('shows the game only once the attempt is saved (AC-HUB-008.4)', async () => {
    const { root, find, press, saved, started, heard, title } = open(['supplyHack']);
    press('choice-confirm');
    expect(started).toEqual(['supplyHack']);
    expect(root.querySelector('app-game-screen')).toBeNull();
    // Neither a second start nor a way out, as the attempt is used already.
    expect(title()).toBe('Supply hack');
    expect(find('choice-confirm')?.disabled).toBe(true);
    press('choice-cancel');
    expect(heard).toEqual([]);
    await saved(true);
    expect(root.querySelector('app-game-screen app-supply-hack')).not.toBeNull();
  });

  it('closes if the game may not begin', async () => {
    const { root, press, saved, heard } = open(['supplyHack']);
    press('choice-confirm');
    await saved(false);
    expect(root.querySelector('app-game-screen')).toBeNull();
    expect(heard).toEqual(['left']);
  });

  it.each([
    [true, /Boost won.*Harvesters gather 25% faster/],
    [false, /No boost this time/],
  ])(
    'says later what came of it, with no way to play again: won %s (AC-HUB-008.2)',
    (won, what) => {
      const { root, text, find, press, heard } = open([], { played: { game: 'supplyHack', won } });
      expect(text()).toMatch(what);
      expect(text()).toContain('again after you win the next mission');
      expect(find('choice-cancel')).toBeNull();
      expect(root.querySelectorAll('button')).toHaveLength(1);
      press('choice-confirm');
      expect(heard).toEqual(['left']);
    },
  );
});
