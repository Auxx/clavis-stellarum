import type { GoalView } from './hud-state';
import { ShownGoals } from './shown-goals';

const view = (id: string, done = false): GoalView => ({
  id,
  text: id,
  done,
  amount: undefined,
  place: undefined,
});

describe('ShownGoals (AC-STO-003.4)', () => {
  const ids = (shown: ShownGoals) => shown.current().map(({ id }) => id);

  it('keeps a goal that is done for 4 seconds, beside those that came after it', () => {
    const shown = new ShownGoals();
    shown.update([view('a')], 10_000);
    expect(ids(shown)).toEqual(['a']);
    const all = [view('a', true), view('b')];
    // The frame in which it is done doesn't count, however long it took.
    shown.update(all, 5000);
    expect(shown.current()).toEqual(all);
    shown.update(all, 3999);
    expect(ids(shown)).toEqual(['a', 'b']);
    shown.update(all, 1);
    expect(ids(shown)).toEqual(['b']);
    shown.update(all, 1000);
    expect(ids(shown)).toEqual(['b']);
  });

  it('shows a goal that was already done when it came up as well', () => {
    const shown = new ShownGoals();
    const all = [view('a', true)];
    shown.update(all, 0);
    expect(ids(shown)).toEqual(['a']);
  });

  it('gives each its own time', () => {
    const shown = new ShownGoals();
    shown.update([view('a', true), view('b')], 0);
    shown.update([view('a', true), view('b')], 2000);
    const all = [view('a', true), view('b', true)];
    shown.update(all, 0);
    shown.update(all, 2000);
    expect(ids(shown)).toEqual(['b']);
    shown.update(all, 2000);
    expect(ids(shown)).toEqual([]);
  });

  it('changes its signal only when the list does, not every frame (A-1.11)', () => {
    const shown = new ShownGoals();
    const all = [view('a', true), view('b')];
    shown.update(all, 0);
    const before = shown.current();
    shown.update(all, 100);
    expect(shown.current()).toBe(before);
  });
});
