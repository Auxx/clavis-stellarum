import { TestBed } from '@angular/core/testing';
import { createGridRerouting } from '../../../game/puzzles/grid-rerouting';
import { GridReroutingGame } from './grid-rerouting';

const SEED = 5;

describe('GridReroutingGame', () => {
  let hasFocus = true;

  beforeEach(() => {
    hasFocus = true;
    vi.spyOn(document, 'hasFocus').mockImplementation(() => hasFocus);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const puzzle = createGridRerouting(SEED);

  function open() {
    const fixture = TestBed.createComponent(GridReroutingGame);
    fixture.componentRef.setInput('seed', SEED);
    const ended: boolean[] = [];
    fixture.componentInstance.finished.subscribe((won) => ended.push(won));
    const root = fixture.nativeElement as HTMLElement;
    document.body.append(root);
    onTestFinished(() => root.remove());
    fixture.detectChanges();
    const find = (id: string) => root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
    const press = (id: string) => {
      find(id)?.click();
      fixture.detectChanges();
    };
    const wait = (seconds: number) => {
      vi.advanceTimersByTime(seconds * 1000);
      fixture.detectChanges();
    };
    const blur = () => {
      window.dispatchEvent(new Event('blur'));
      fixture.detectChanges();
    };
    const seconds = () => find('grid-seconds')?.textContent.trim();
    return { fixture, root, find, press, wait, blur, seconds, ended };
  }

  /** Turns every tile back to how the puzzle is solved. */
  function solve({ press, ended }: ReturnType<typeof open>) {
    puzzle.turns.forEach((turns, tile) => {
      for (let turn = turns; turn % 4 !== 0 && ended.length === 0; turn++) press(`tile-${tile}`);
    });
  }

  it('is won once every system has power (AC-HUB-008.1)', () => {
    const game = open();
    expect(game.find('grid-powered')?.textContent).toBe('0 of 3 powered');
    solve(game);
    expect(game.find('grid-powered')?.textContent).toBe('3 of 3 powered');
    expect(game.ended).toEqual([true]);
    game.wait(100);
    expect(game.ended).toEqual([true]);
  });

  it('is lost when the time is over (AC-HUB-008.1)', () => {
    const { wait, seconds, ended } = open();
    expect(seconds()).toBe('60 s');
    wait(59);
    expect(seconds()).toBe('1 s');
    expect(ended).toEqual([]);
    wait(1.2);
    expect(ended).toEqual([false]);
  });

  it.each(['blur', 'hidden'])(
    'stands still and is covered while the page is away: %s (AC-HUB-008.7)',
    (how) => {
      const { fixture, root, find, press, wait, blur, seconds, ended } = open();
      const turnable = puzzle.lines.findIndex(
        (lines, tile) => lines && tile !== puzzle.reactor && !puzzle.systems.includes(tile),
      );
      find(`tile-${turnable}`)?.focus();
      wait(10);
      if (how === 'blur') blur();
      else {
        const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
        document.dispatchEvent(new Event('visibilitychange'));
        fixture.detectChanges();
        hidden.mockRestore();
      }
      expect(find('grid-cover')).not.toBeNull();
      expect(document.activeElement).toBe(find('grid-continue'));
      expect(root.querySelectorAll('.tiles button:enabled')).toHaveLength(0);
      // Nor can a screen reader study it.
      expect(root.querySelector('.tiles')?.hasAttribute('inert')).toBe(true);
      wait(300);
      expect(seconds()).toBe('50 s');
      expect(ended).toEqual([]);
      press('grid-continue');
      expect(find('grid-cover')).toBeNull();
      expect(root.querySelector('.tiles')?.hasAttribute('inert')).toBe(false);
      expect(document.activeElement).toBe(find(`tile-${turnable}`));
      wait(5);
      expect(seconds()).toBe('45 s');
    },
  );

  it('begins covered if the page has lost the focus by then (AC-HUB-008.7)', () => {
    hasFocus = false;
    const { find, wait, seconds } = open();
    expect(find('grid-cover')).not.toBeNull();
    wait(5);
    expect(seconds()).toBe('60 s');
  });

  it('tells what each tile is, also those that do not turn (AC-HUB-005.5)', () => {
    const { find } = open();
    const labelOf = (tile: number) => find(`tile-${tile}`)?.getAttribute('aria-label');
    expect(labelOf(puzzle.reactor)).toMatch(/^Row \d, column \d: reactor, lines /);
    ['radar', 'turret', 'water pump'].forEach((name, index) => {
      const tile = puzzle.systems[index] ?? -1;
      expect(labelOf(tile)).toMatch(new RegExp(`: ${name}, lines .*, no power$`));
      expect(find(`tile-${tile}`)?.getAttribute('aria-disabled')).toBe('true');
      expect(find(`tile-${tile}`)?.disabled).toBe(false);
    });
  });

  it('says where the lines of a tile lead after a turn', () => {
    const { find, press } = open();
    // A straight line that stands upright.
    const tile = puzzle.lines.findIndex(
      (lines, at) =>
        [5, 10].includes(lines) &&
        (lines === 5) === ((puzzle.turns[at] ?? 0) % 2 === 0) &&
        at !== puzzle.reactor &&
        !puzzle.systems.includes(at),
    );
    expect(tile).toBeGreaterThanOrEqual(0);
    const label = () => find(`tile-${tile}`)?.getAttribute('aria-label');
    expect(label()).toContain('lines up, down');
    press(`tile-${tile}`);
    expect(label()).toContain('lines right, left');
  });
});
