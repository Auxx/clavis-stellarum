import { TestBed } from '@angular/core/testing';
import type { Point } from '../render/camera';
import { GoalList } from './goal-list';
import type { GoalView } from './hud-state';

const view = (id: string, more: Partial<GoalView> = {}): GoalView => ({
  id,
  text: `Goal ${id}`,
  done: false,
  amount: undefined,
  place: undefined,
  ...more,
});

describe('GoalList (REQ-STO-003)', () => {
  function open(goals: GoalView[], shown = goals) {
    const fixture = TestBed.createComponent(GoalList);
    const set = (all: GoalView[], some = all) => {
      fixture.componentRef.setInput('goals', all);
      fixture.componentRef.setInput('shown', some);
      fixture.detectChanges();
    };
    set(goals, shown);
    const root = fixture.nativeElement as HTMLElement;
    const chosen: Point[] = [];
    fixture.componentInstance.show.subscribe((place) => chosen.push(place));
    const ended: string[] = [];
    fixture.componentInstance.countdownEnded.subscribe((id) => ended.push(id));
    const rows = () => [...root.querySelectorAll<HTMLElement>('[data-testid="goal"]')];
    const said = () =>
      [...root.querySelectorAll('[aria-live] p')].map(({ textContent }) => textContent.trim());
    return { set, root, chosen, ended, rows, said };
  }
  const textOf = (element?: Element) => element?.textContent.replace(/\s+/g, ' ').trim();

  it('shows each goal with its count or countdown (AC-STO-003.1, 003.2)', () => {
    const { rows } = open([view('a'), view('b', { amount: '1/2' }), view('c', { amount: '3:05' })]);
    expect(rows().map(textOf)).toEqual(['Goal a', 'Goal b 1/2', 'Goal c 3:05']);
  });

  it('has a tick, and no amount, for a goal that is done (AC-STO-003.4)', () => {
    const { rows } = open([view('a', { done: true, amount: '2/2' }), view('b')]);
    expect(rows().map(textOf)).toEqual(['Done: Goal a', 'Goal b']);
    expect(rows().map((row) => row.classList.contains('done'))).toEqual([true, false]);
    const signs = rows().map((row) => row.querySelector('svg')?.dataset['sign']);
    expect(signs).toEqual(['done', 'open']);
  });

  it('shows no list without goals, as in the practice battle', () => {
    expect(open([]).root.querySelector('ul')).toBeNull();
  });

  it('says what is new and what is done, also of a goal that has gone', () => {
    const { set, said } = open([view('a')]);
    expect(said()).toEqual(['New goal: Goal a']);
    set([view('a', { done: true }), view('b')], [view('b')]);
    expect(said()).toEqual(['New goal: Goal a', 'Goal done: Goal a', 'New goal: Goal b']);
  });

  it('does not say a countdown or a count again when it changes', () => {
    const { set, root } = open([view('a', { amount: '0:09' }), view('b', { amount: '0/2' })]);
    const live = root.querySelector('[aria-live]');
    const before = [...(live?.childNodes ?? [])];
    set([view('a', { amount: '0:08' }), view('b', { amount: '1/2' })]);
    expect([...(live?.childNodes ?? [])]).toEqual(before);
    expect(live?.textContent).not.toMatch(/\d/);
    expect(root.querySelector('ul')?.closest('[aria-live]')).toBeNull();
  });

  it('asks to show the place of the goal that is chosen (AC-STO-003.3)', () => {
    const { rows, chosen } = open([view('a'), view('b', { place: { x: 3, y: 4 } })]);
    rows()[1]?.click();
    expect(chosen).toEqual([{ x: 3, y: 4 }]);
  });

  it('has a button for a countdown that the player can end, and for no other (AC-WAR-003.2)', () => {
    const { root, ended, chosen, set } = open([
      view('a', { amount: '3:05', canEnd: true }),
      view('b', { amount: '1:00' }),
    ]);
    const buttons = () => [...root.querySelectorAll<HTMLElement>('[data-testid="goal-end"]')];
    expect(buttons().map(textOf)).toEqual(['Start now']);
    // A real button, so that it can be pressed by keyboard.
    expect(buttons()[0]?.tagName).toBe('BUTTON');
    buttons()[0]?.click();
    expect(ended).toEqual(['a']);
    expect(chosen).toEqual([]);
    set([view('a', { done: true })]);
    expect(buttons()).toEqual([]);
  });

  it('does nothing for a goal without a place, which is no button', () => {
    const { rows, chosen } = open([view('a')]);
    rows()[0]?.click();
    expect(chosen).toEqual([]);
    expect(rows()[0]?.tagName).not.toBe('BUTTON');
  });
});
