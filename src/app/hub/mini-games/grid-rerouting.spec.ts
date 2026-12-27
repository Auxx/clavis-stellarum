import { TestBed } from '@angular/core/testing';
import type { PuzzleSize } from '../../../game/campaign/visit';
import { createGridRerouting } from '../../../game/puzzles/grid-rerouting';
import { VALUES } from '../../../game/values';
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

  function open(size: PuzzleSize = 'small') {
    const fixture = TestBed.createComponent(GridReroutingGame);
    fixture.componentRef.setInput('seed', SEED);
    fixture.componentRef.setInput('size', size);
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

  describe('the medium size (AC-HUB-008.5)', () => {
    const medium = createGridRerouting(SEED, VALUES.puzzles.gridRerouting.sizes.medium);
    const burnt = medium.burnt[0] ?? -1;

    it('has 5 × 6 tiles, 4 systems and 75 seconds', () => {
      const { root, find, seconds } = open('medium');
      expect(root.querySelectorAll('.tiles button')).toHaveLength(30);
      expect(find('grid-powered')?.textContent).toBe('0 of 4 powered');
      expect(seconds()).toBe('75 s');
      const names = medium.systems.map(
        (tile) => find(`tile-${tile}`)?.getAttribute('aria-label')?.split(': ')[1]?.split(',')[0],
      );
      expect(names).toEqual(['radar', 'turret', 'water pump', 'barracks']);
    });

    it('says which tiles are burnt out, which show it and cannot be turned', () => {
      const { find, press, root } = open('medium');
      const tile = () => find(`tile-${burnt}`);
      expect(tile()?.getAttribute('aria-label')).toMatch(
        /: burnt-out tile, lines .*(powered|no power)$/,
      );
      expect(tile()?.classList.contains('burnt')).toBe(true);
      // A shape, and not only another colour.
      expect(tile()?.querySelector('.cracks')).not.toBeNull();
      expect(root.querySelectorAll('.tiles .burnt')).toHaveLength(2);
      expect(root.querySelectorAll('.tiles .cracks')).toHaveLength(2);
      // It is in the way of the keyboard like any other.
      expect(tile()?.disabled).toBe(false);
      expect(tile()?.getAttribute('aria-disabled')).toBe('true');
      const before = tile()?.getAttribute('aria-label');
      press(`tile-${burnt}`);
      expect(tile()?.getAttribute('aria-label')).toBe(before);
    });

    it('passes over a burnt-out tile with the arrow keys like any other', () => {
      const { find } = open('medium');
      // The burnt-out tiles are on the way to a system, so never alone in their row.
      const left = burnt % medium.width > 0;
      const from = find(`tile-${left ? burnt - 1 : burnt + 1}`);
      const [there, back] = left ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight'];
      const arrow = (key: string) =>
        document.activeElement?.dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
        );
      from?.focus();
      arrow(there);
      expect(document.activeElement).toBe(find(`tile-${burnt}`));
      arrow(back);
      expect(document.activeElement).toBe(from);
    });

    it('is won by turning the other tiles', () => {
      const { press, ended } = open('medium');
      medium.turns.forEach((turns, tile) => {
        for (let turn = turns; turn % 4 !== 0 && ended.length === 0; turn++) press(`tile-${tile}`);
      });
      expect(ended).toEqual([true]);
    });
  });
});
