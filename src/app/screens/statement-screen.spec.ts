import { TestBed } from '@angular/core/testing';
import type { Statement, StatementLine } from '../../game/story/statement';
import { PRESS_DELAY_MS } from './result-screen';
import { StatementScreen } from './statement-screen';

const BILL: Statement = {
  mission: 'arrivalFee',
  oldBalance: 96_400,
  lines: [
    { charge: 'passage', amount: 310_000 },
    { charge: 'air', count: 13, amount: 910 },
    { charge: 'pay', amount: -1_500 },
  ],
  newBalance: 405_810,
  seconds: 754,
  unitsLost: 2,
  enemiesDestroyed: 31,
};

describe('StatementScreen', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function open(statement: Statement = BILL) {
    const fixture = TestBed.createComponent(StatementScreen);
    fixture.componentRef.setInput('statement', statement);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    let done = 0;
    fixture.componentInstance.done.subscribe(() => done++);
    /** The text of each element with this test id, with the spaces between its parts made one. */
    const texts = (id: string) =>
      [...root.querySelectorAll(`[data-testid="${id}"]`)].map((element) =>
        [...element.querySelectorAll('dt, dd')].length
          ? [...element.querySelectorAll('dt, dd')]
              .map((part) => part.textContent.trim())
              .join(' | ')
          : element.textContent.trim(),
      );
    const text = (id: string) => texts(id)[0];
    const button = () => root.querySelector<HTMLButtonElement>('[data-testid="statement-done"]');
    return { fixture, root, texts, text, button, done: () => done };
  }

  it('is headed by what it is for', () => {
    const { root } = open();
    expect(root.querySelector('h2')?.textContent.trim()).toBe('Statement of account');
    expect(root.textContent).toContain('Account 7741. Mission: Arrival fee, completed.');
    expect(root.textContent).toContain('Thank you for choosing Hartmann-Valois.');
  });

  it('lists the old balance, the lines and the sum (AC-STO-004.1)', () => {
    const { text, texts } = open();
    expect(text('statement-old')).toBe('Balance brought from Earth | 96,400');
    expect(texts('statement-line')).toEqual([
      'Passage to Proxima b, one way | 310,000',
      'Air, 13 minutes | 910',
      'Your pay | −1,500',
    ]);
    expect(text('statement-sum')).toBe('You owe | 405,810');
  });

  it('marks the pay, and not a bonus that is taken off too', () => {
    const lines: StatementLine[] = [
      { charge: 'victoryBonus', amount: -20_000 },
      { charge: 'pay', amount: -21_000 },
    ];
    const { root } = open({ ...BILL, mission: 'runOnTheBank', lines });
    const marked = [...root.querySelectorAll('[data-testid="statement-line"]')].map((line) =>
      line.classList.contains('pay'),
    );
    expect(marked).toEqual([false, true]);
  });

  it.each<[StatementLine, string]>([
    [{ charge: 'interest', amount: 1 }, 'Interest'],
    [{ charge: 'passage', amount: 1 }, 'Passage to Proxima b, one way'],
    [{ charge: 'arrivalFee', amount: 1 }, 'Arrival fee'],
    [{ charge: 'suitHire', amount: 1 }, 'Suit hire'],
    [{ charge: 'surveyRecorder', amount: 1 }, 'Lease of survey recorder'],
    [{ charge: 'rocketTransport', amount: 1 }, 'Transport of two rocket squads'],
    [{ charge: 'surveyRig', amount: 1 }, 'Wear of survey rig'],
    [{ charge: 'campCentre', amount: 1 }, 'Lease of camp centre'],
    [{ charge: 'air', count: 1, amount: 1 }, 'Air, 1 minute'],
    [{ charge: 'air', count: 2, amount: 1 }, 'Air, 2 minutes'],
    [{ charge: 'shade', count: 1, amount: 1 }, 'Company shade, 1 flare'],
    [{ charge: 'shade', count: 2, amount: 1 }, 'Company shade, 2 flares'],
    [{ charge: 'termination', count: 1, amount: 1 }, 'Early termination, 1 unit'],
    [{ charge: 'termination', count: 2, amount: 1 }, 'Early termination, 2 units'],
    [{ charge: 'rounding', amount: 1 }, 'Rounding'],
    [{ charge: 'pay', amount: 1 }, 'Your pay'],
  ])('says what %j is for (AC-STO-004.2, AC-APP-007.3)', (line, text) => {
    expect(open({ ...BILL, lines: [line] }).texts('statement-line')).toEqual([`${text} | 1`]);
  });

  it('calls the old balance just that after mission 1', () => {
    const { text, root } = open({ ...BILL, mission: 'foundation' });
    expect(text('statement-old')).toBe('Balance | 96,400');
    expect(root.textContent).toContain('Mission: Foundation, completed.');
  });

  it('shows the time taken and the units lost and destroyed (AC-STO-004.4)', () => {
    const { root } = open();
    const value = (id: string) => root.querySelector(`[data-testid="${id}"]`)?.textContent.trim();
    expect(value('statement-time')).toBe('12:34');
    expect(value('statement-lost')).toBe('2');
    expect(value('statement-destroyed')).toBe('31');
  });

  it('gives no rating (AC-STO-004.5)', () => {
    const { root } = open();
    expect(root.textContent).not.toMatch(/rating|score|target|well done|star|grade|rank/i);
  });

  it('has one button to go on, which takes no press meant for the battle', () => {
    const { fixture, root, button, done } = open();
    expect(root.querySelectorAll('button')).toHaveLength(1);
    expect(button()?.textContent.trim()).toBe('Continue');
    vi.advanceTimersByTime(PRESS_DELAY_MS - 1);
    fixture.detectChanges();
    button()?.click();
    expect(done()).toBe(0);
    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    button()?.click();
    expect(done()).toBe(1);
  });

  it('is a modal dialog that takes the focus itself, so that no key presses a button unseen', () => {
    const { root } = open();
    const dialog = root.querySelector('[role="dialog"]');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(dialog);
  });
});
