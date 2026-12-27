import { TestBed } from '@angular/core/testing';
import type { PuzzleSize } from '../../../game/campaign/visit';
import { createImplantTuning } from '../../../game/puzzles/implant-tuning';
import { VALUES } from '../../../game/values';
import { isHeardButton } from '../../sound/button-sounds';
import type { SoundName } from '../../sound/sound-list';
import { Sounds } from '../../sound/sounds';
import { ImplantTuningGame } from './implant-tuning';

const SEED = 3;
const NAMES = ['Triangle', 'Square', 'Circle', 'Cross'];

describe('ImplantTuningGame', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const { signal } = createImplantTuning(SEED);

  function open(size: PuzzleSize = 'small') {
    const fixture = TestBed.createComponent(ImplantTuningGame);
    fixture.componentRef.setInput('seed', SEED);
    fixture.componentRef.setInput('size', size);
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

  describe('the medium size (AC-HUB-008.5)', () => {
    const medium = createImplantTuning(SEED, VALUES.puzzles.implantTuning.sizes.medium);
    const all = [...NAMES, 'Two bars', 'Lightning bolt'];

    it('has six implants, each with a name and a shape of its own (AC-HUB-005.5)', () => {
      const { pads } = open('medium');
      expect(pads().map((pad) => pad.getAttribute('aria-label'))).toEqual(all);
      const shapes = pads().map((pad) => pad.querySelector('path')?.getAttribute('d'));
      expect(new Set(shapes).size).toBe(6);
    });

    it('is won after three rounds, with four pulses in the first', () => {
      const { tap, watch, ended } = open('medium');
      for (const length of [4, 5, 6]) {
        expect(watch()).toEqual(medium.signal.slice(0, length));
        medium.signal.slice(0, length).forEach(tap);
      }
      expect(ended).toEqual([true]);
    });

    it('plays a tone of its own for each of the two new implants (AC-SND-001.5)', () => {
      const played: SoundName[] = [];
      vi.spyOn(TestBed.inject(Sounds), 'play').mockImplementation((name) => void played.push(name));
      const { tap, watch } = open('medium');
      for (const length of [4, 5, 6]) {
        watch();
        medium.signal.slice(0, length).forEach(tap);
      }
      expect(medium.signal.some((implant) => implant > 3)).toBe(true);
      expect(new Set(played)).toEqual(new Set(medium.signal.map((at) => `implant${at + 1}`)));
    });
  });

  it('plays no button sound for an implant, which has a tone of its own (AC-SND-001.4)', () => {
    const { pads, watch } = open();
    watch();
    expect(pads().map(isHeardButton)).toEqual([false, false, false, false]);
  });

  describe('its tones (AC-SND-001.5)', () => {
    const tone = (implant: number) => `implant${implant + 1}`;

    function listen() {
      const played: SoundName[] = [];
      vi.spyOn(TestBed.inject(Sounds), 'play').mockImplementation((name) => void played.push(name));
      return played;
    }

    it('plays that of each implant when it lights up in the signal', () => {
      const played = listen();
      const { watch } = open();
      watch();
      expect(played).toEqual(signal.slice(0, 3).map(tone));
    });

    it('plays that of the implant that is pressed rightly, also with the last press', () => {
      const played = listen();
      const { tap, watch, ended } = open();
      for (const length of [3, 4, 5]) {
        watch();
        played.length = 0;
        for (const implant of signal.slice(0, length)) {
          tap(implant);
          expect(played.at(-1)).toBe(tone(implant));
        }
        expect(played).toEqual(signal.slice(0, length).map(tone));
      }
      expect(ended).toEqual([true]);
    });

    it('plays only refused for a wrong one', () => {
      const played = listen();
      const { tap, watch } = open();
      const wrong = [0, 1, 2, 3].find((implant) => implant !== signal[0]) ?? 0;
      watch();
      played.length = 0;
      tap(wrong);
      expect(played).toEqual(['refused']);
    });

    it('plays nothing for a press while the signal is shown', () => {
      const played = listen();
      const { tap } = open();
      tap(signal[0] ?? 0);
      expect(played).toEqual([]);
    });
  });

  it('stops when it is taken away', () => {
    const { fixture } = open();
    fixture.destroy();
    // Angular has timers of its own, which end at once.
    vi.advanceTimersByTime(100);
    expect(vi.getTimerCount()).toBe(0);
  });
});
