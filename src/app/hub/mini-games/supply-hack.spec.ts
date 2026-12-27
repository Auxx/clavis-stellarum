import { TestBed } from '@angular/core/testing';
import type { PuzzleSize } from '../../../game/campaign/visit';
import { createSupplyHack, isInReach, trapsAround } from '../../../game/puzzles/supply-hack';
import { SupplyHackGame } from './supply-hack';

const SEED = 7;

describe('SupplyHackGame', () => {
  function open(size: PuzzleSize = 'small') {
    const fixture = TestBed.createComponent(SupplyHackGame);
    fixture.componentRef.setInput('seed', SEED);
    fixture.componentRef.setInput('size', size);
    const ended: boolean[] = [];
    fixture.componentInstance.finished.subscribe((won) => ended.push(won));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    document.body.append(root);
    onTestFinished(() => root.remove());
    const find = (id: string) => {
      const button = root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
      if (!button) throw new Error(`no ${id}`);
      return button;
    };
    const press = (id: string) => {
      find(id).click();
      fixture.detectChanges();
    };
    const node = (at: number) => find(`node-${at}`);
    const labelOf = (at: number) => node(at).getAttribute('aria-label');
    return { root, find, press, node, labelOf, ended };
  }

  /** The same puzzle, to know where the traps are. */
  const puzzle = createSupplyHack(SEED);
  const all = [...puzzle.open.keys()];
  const placeOf = (node: number) =>
    `Row ${Math.floor(node / puzzle.width) + 1}, column ${(node % puzzle.width) + 1}`;

  /** Opens every safe node in reach, until the goal is open. */
  function solve({ press, labelOf, ended }: ReturnType<typeof open>) {
    for (let guard = 0; guard < 100 && ended.length === 0; guard++) {
      const next = all.find((at) => !puzzle.traps[at] && labelOf(at)?.endsWith('in reach'));
      if (next === undefined) throw new Error('nothing in reach');
      press(`node-${next}`);
    }
  }
  /** Hits traps, opening safe nodes in between while none is in reach. */
  function hitTraps({ press, labelOf }: ReturnType<typeof open>, times: number) {
    for (let hit = 0; hit < times;) {
      const reach = all.filter((at) => labelOf(at)?.endsWith('in reach') && at !== puzzle.goal);
      const trap = reach.find((at) => puzzle.traps[at]);
      const next = trap ?? reach[0];
      if (next === undefined) throw new Error('nothing in reach');
      press(`node-${next}`);
      if (trap !== undefined) hit++;
    }
  }

  it('has 6 × 7 nodes in the medium size, each with its place (AC-HUB-008.5)', () => {
    const { root, labelOf } = open('medium');
    expect(root.querySelectorAll('.tiles button')).toHaveLength(42);
    expect(labelOf(41)).toMatch(/^Row 7, column 6: /);
  });

  it('tells what each node is by its label (AC-HUB-005.5)', () => {
    const { labelOf, node } = open();
    expect(labelOf(puzzle.goal)).toBe(`${placeOf(puzzle.goal)}: supply store`);
    for (const at of all.filter((at) => at !== puzzle.goal)) {
      const traps = trapsAround(puzzle, at);
      if (puzzle.open[at]) {
        const nearby = `${traps} ${traps === 1 ? 'trap' : 'traps'} nearby`;
        expect(labelOf(at)).toBe(`${placeOf(at)}: safe, ${nearby}`);
        expect(node(at).textContent.trim()).toBe(traps ? String(traps) : '');
      } else {
        const what = isInReach(puzzle, at) ? 'hidden, in reach' : 'hidden';
        expect(labelOf(at)).toBe(`${placeOf(at)}: ${what}`);
      }
    }
  });

  it('is won at the supply store, once (AC-HUB-008.1)', () => {
    const game = open();
    solve(game);
    expect(game.ended).toEqual([true]);
    expect(game.root.querySelectorAll('.tiles button:enabled')).toHaveLength(0);
    // Where the traps were.
    const traps = all.filter((at) => game.labelOf(at)?.endsWith(': trap'));
    expect(traps).toEqual(all.filter((at) => puzzle.traps[at]));
  });

  it('counts the traps that were hit, and is lost with the third (AC-HUB-008.1)', () => {
    const game = open();
    const hits = () => game.find('hack-hits').textContent;
    expect(hits()).toBe('Traps hit: 0 of 3');
    hitTraps(game, 2);
    expect(hits()).toBe('Traps hit: 2 of 3');
    expect(game.root.querySelectorAll('.pips .on')).toHaveLength(2);
    expect(game.ended).toEqual([]);
    hitTraps(game, 1);
    expect(game.ended).toEqual([false]);
  });

  it('marks a node, which then does not open by mistake', () => {
    const { press, labelOf, find } = open();
    const trap = all.find((at) => puzzle.traps[at] && isInReach(puzzle, at)) ?? -1;
    press('hack-mark');
    expect(find('hack-mark').getAttribute('aria-pressed')).toBe('true');
    press(`node-${trap}`);
    expect(labelOf(trap)).toBe(`${placeOf(trap)}: marked as a trap, in reach`);
    const far = all.find((at) => labelOf(at)?.endsWith(': hidden')) ?? -1;
    press(`node-${far}`);
    expect(labelOf(far)).toBe(`${placeOf(far)}: marked as a trap`);
    press('hack-mark');
    press(`node-${trap}`);
    expect(find('hack-hits').textContent).toBe('Traps hit: 0 of 3');
  });

  it('moves over the nodes with the arrow keys, and stops at the edges (AC-HUB-005.5)', () => {
    const { node } = open();
    const go = (key: string) =>
      document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    node(0).focus();
    go('ArrowRight');
    expect(document.activeElement).toBe(node(1));
    go('ArrowDown');
    expect(document.activeElement).toBe(node(1 + puzzle.width));
    go('ArrowLeft');
    go('ArrowLeft');
    expect(document.activeElement).toBe(node(puzzle.width));
    go('ArrowUp');
    go('ArrowUp');
    expect(document.activeElement).toBe(node(0));
  });
});
