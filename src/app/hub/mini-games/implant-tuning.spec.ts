import { TestBed } from '@angular/core/testing';
import { createImplantTuning } from '../../../game/puzzles/implant-tuning';
import { ImplantTuningGame } from './implant-tuning';

const SEED = 3;
const NAMES = ['Triangle', 'Square', 'Circle', 'Cross'];

describe('ImplantTuningGame', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const { signal } = createImplantTuning(SEED);

  function open() {
    const fixture = TestBed.createComponent(ImplantTuningGame);
    fixture.componentRef.setInput('seed', SEED);
    const ended: boolean[] = [];
    fixture.componentInstance.finished.subscribe((won) => ended.push(won));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const pads = () => [...root.querySelectorAll<HTMLButtonElement>('.tiles button')];
    const wait = (ms: number) => {
      vi.advanceTimersByTime(ms);
      fixture.detectChanges();
    };
    const tap = (implant: number) => {
      pads()[implant]?.click();
      fixture.detectChanges();
    };
    const status = () => root.querySelector('[role="status"]')?.firstChild?.textContent?.trim();
    /** Watches until it is the player's turn, and gives the implants that were lit. */
    const watch = () => {
      const lit: number[] = [];
      let before = -1;
      for (let time = 0; time < 10_000 && !status()?.startsWith('Your turn'); time += 20) {
        const now = pads().findIndex((pad) => pad.classList.contains('lit'));
        if (now >= 0 && now !== before) lit.push(now);
        before = now;
        wait(20);
      }
      return lit;
    };
    return { fixture, root, pads, wait, tap, status, watch, ended };
  }

  it('shows a signal that grows each round, and is won with the last (AC-HUB-008.1)', () => {
    const { root, tap, status, watch, ended } = open();
    for (const [round, length] of [3, 4, 5].entries()) {
      expect(root.querySelector('.info')?.textContent).toContain(`Round ${round + 1} of 3`);
      expect(status()).toBe('Watch');
      expect(watch()).toEqual(signal.slice(0, length));
      expect(status()).toBe(`Your turn: 0 of ${length}`);
      expect(ended).toEqual([]);
      signal.slice(0, length).forEach(tap);
    }
    expect(ended).toEqual([true]);
  });

  it('takes no press while the signal is shown, but keeps the focus of the keyboard', () => {
    const { pads, tap, watch, status } = open();
    expect(pads().map((pad) => pad.disabled)).toEqual([false, false, false, false]);
    expect(pads()[0]?.getAttribute('aria-disabled')).toBe('true');
    tap(signal[0] ?? 0);
    watch();
    expect(status()).toBe('Your turn: 0 of 3');
    expect(pads()[0]?.getAttribute('aria-disabled')).toBe('false');
  });

  it('shows the same round again after a mistake, and is lost with the third', () => {
    const { root, tap, status, watch, ended } = open();
    const wrong = [0, 1, 2, 3].find((implant) => implant !== signal[0]) ?? 0;
    for (const mistakes of [1, 2]) {
      watch();
      tap(wrong);
      expect(status()).toBe('Wrong, watch again');
      expect(root.querySelector('.pips')?.getAttribute('aria-label')).toBe(
        `Mistakes: ${mistakes} of 3`,
      );
    }
    expect(watch()).toEqual(signal.slice(0, 3));
    tap(wrong);
    expect(ended).toEqual([false]);
  });

  it('can be played by shape, and without seeing the signal (AC-HUB-005.5)', () => {
    const { root, pads, wait, watch, tap } = open();
    expect(pads().map((pad) => pad.getAttribute('aria-label'))).toEqual(NAMES);
    const shapes = pads().map((pad) => pad.querySelector('path')?.getAttribute('d'));
    expect(new Set(shapes).size).toBe(4);
    const spoken = () => root.querySelector('[data-testid="spoken-signal"]')?.textContent;
    // A screen reader passes over what is there from the start.
    expect(spoken()).toBe('');
    wait(700);
    const names = signal.slice(0, 3).map((implant) => NAMES[implant]);
    expect(spoken()).toBe(`Signal: ${names.join(', ')}`);
    watch();
    expect(spoken()).toBe(`Signal: ${names.join(', ')}`);
    tap(signal[0] ?? 0);
    expect(spoken()).toBe('');
  });

  it('stops when it is taken away', () => {
    const { fixture } = open();
    fixture.destroy();
    // Angular has timers of its own, which end at once.
    vi.advanceTimersByTime(100);
    expect(vi.getTimerCount()).toBe(0);
  });
});
