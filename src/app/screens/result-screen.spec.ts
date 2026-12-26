import { TestBed } from '@angular/core/testing';
import type { MissionResult } from '../../game/mission-result';
import type { StoryMission } from '../../game/story/dialogue';
import { PRESS_DELAY_MS, ResultScreen } from './result-screen';

describe('ResultScreen', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function open(result: MissionResult, inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(ResultScreen);
    fixture.componentRef.setInput('result', result);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const pressed: string[] = [];
    fixture.componentInstance.again.subscribe(() => pressed.push('again'));
    fixture.componentInstance.leave.subscribe(() => pressed.push('leave'));
    const text = (id: string) => root.querySelector(`[data-testid="${id}"]`)?.textContent.trim();
    return { fixture, root, pressed, text };
  }

  const WON: MissionResult = {
    outcome: 'won',
    ticks: 20 * 754,
    flares: 0,
    unitsLost: 12,
    enemiesDestroyed: 31,
  };

  it('shows a win, with the time taken and the units lost and destroyed (AC-MIS-003.3)', () => {
    const { text } = open(WON);
    expect(text('result-outcome')).toBe('Mission won');
    expect(text('result-time')).toBe('12:34');
    expect(text('result-lost')).toBe('12');
    expect(text('result-destroyed')).toBe('31');
  });

  it('shows a loss', () => {
    const { text } = open({
      outcome: 'lost',
      ticks: 20 * 65,
      flares: 0,
      unitsLost: 0,
      enemiesDestroyed: 3,
    });
    expect(text('result-outcome')).toBe('Mission lost');
    expect(text('result-time')).toBe('1:05');
    expect(text('result-lost')).toBe('0');
    expect(text('result-destroyed')).toBe('3');
  });

  const LOST: MissionResult = { ...WON, outcome: 'lost' };

  it('shows what was said about a lost mission, with who said it (AC-STO-004.6)', () => {
    const { root, text } = open(LOST, {
      mission: 'arrivalFee',
      message: { who: 'brandt', key: 'arrivalFee.radio.missionLost.0' },
    });
    expect(text('result-speaker')).toBe('Ilse Brandt');
    expect(text('result-message')).toBe('Recon? … Recon. Closing account 7741.');
    expect(root.querySelector('app-portrait')).not.toBeNull();
    expect(text('result-time')).toBe('12:34');
  });

  it('shows nothing in the place of a message that is missing', () => {
    const { root } = open(LOST, { mission: 'arrivalFee' });
    expect(root.querySelector('app-portrait')).toBeNull();
    expect(root.querySelector('[data-testid="result-message"]')).toBeNull();
  });

  it.each<[StoryMission | undefined, string]>([
    ['arrivalFee', 'Back to the briefing'],
    ['firstInstalment', 'Back to the hub'],
    ['foundation', 'Back to the hub'],
    [undefined, 'Start screen'],
  ])('offers where to go after losing %s (AC-STO-001.3)', (mission, label) => {
    const { text } = open(LOST, { mission });
    expect(text('result-again')).toBe('Play again');
    expect(text('result-leave')).toBe(label);
  });

  it('counts hours too, in a mission that was left running', () => {
    const { text } = open({ ...WON, ticks: 20 * (3600 + 61) });
    expect(text('result-time')).toBe('1:01:01');
  });

  it('plays again or returns to the start screen (AC-MIS-003.4)', () => {
    const { fixture, root, pressed } = open(WON);
    vi.advanceTimersByTime(PRESS_DELAY_MS);
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('[data-testid="result-again"]')?.click();
    root.querySelector<HTMLButtonElement>('[data-testid="result-leave"]')?.click();
    expect(pressed).toEqual(['again', 'leave']);
  });

  it('has leaving on the left and playing again on the right (AC-APP-003.6)', () => {
    const { root } = open(WON);
    const ids = [...root.querySelectorAll<HTMLElement>('button')].map(
      (button) => button.dataset['testid'],
    );
    expect(ids).toEqual(['result-leave', 'result-again']);
  });

  it('takes no press meant for the battle that just ended', () => {
    const { fixture, root, pressed } = open(WON);
    vi.advanceTimersByTime(PRESS_DELAY_MS - 1);
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('[data-testid="result-again"]')?.click();
    root.querySelector<HTMLButtonElement>('[data-testid="result-leave"]')?.click();
    expect(pressed).toEqual([]);
  });

  it('is a modal dialog that takes the focus itself, so that no key presses a button unseen', () => {
    const { root } = open(WON);
    const dialog = root.querySelector('[role="dialog"]');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(dialog);
  });
});
