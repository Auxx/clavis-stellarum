import { describe, expect, it } from 'vitest';
import { createImplantTuning, type ImplantTuning, roundSignal, tapImplant } from './implant-tuning';
import { VALUES } from '../values';

// The game is type-checked without the DOM types, which declare it.
declare function structuredClone<T>(value: T): T;

/** Taps the whole signal of this round, and returns what the last tap did. */
function repeatRound(tuning: ImplantTuning) {
  const results = roundSignal(tuning).map((implant) => tapImplant(tuning, implant));
  expect(results.slice(0, -1).every((result) => result === 'right')).toBe(true);
  return results.at(-1);
}

/** An implant that isn't the next one of the signal. */
function wrong(tuning: ImplantTuning): number {
  const next = roundSignal(tuning)[tuning.entered] as number;
  return (next + 1) % (tuning.width * tuning.height);
}

describe('createImplantTuning', () => {
  it('has four implants, three rounds and three pulses at first unless told otherwise', () => {
    const tuning = createImplantTuning(1);
    expect([tuning.width, tuning.height, tuning.pulses, tuning.rounds]).toEqual([2, 2, 3, 3]);
    expect(tuning.signal).toHaveLength(5);
    expect(tuning).toMatchObject({ round: 0, entered: 0, mistakes: 0, outcome: 'playing' });
  });

  it('can have a larger one', () => {
    const tuning = createImplantTuning(1, { width: 3, height: 3, pulses: 5, rounds: 3 });
    expect(tuning.signal).toHaveLength(7);
    expect(roundSignal(tuning)).toHaveLength(5);
  });

  it('makes 200 medium puzzles that can all be won by repeating the signal', () => {
    const size = VALUES.puzzles.implantTuning.sizes.medium;
    const used = new Set<number>();
    for (let seed = 0; seed < 200; seed++) {
      const tuning = createImplantTuning(seed, size);
      expect(tuning.signal).toHaveLength(size.pulses + size.rounds - 1);
      tuning.signal.forEach((implant, place) => {
        expect(implant).not.toBe(tuning.signal[place - 1]);
        used.add(implant);
      });
      while (tuning.outcome === 'playing') repeatRound(tuning);
      expect(tuning.outcome, `seed ${seed}`).toBe('won');
    }
    expect([...used].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('never pulses the same implant twice in a row', () => {
    const used = new Set<number>();
    for (let seed = 0; seed < 200; seed++) {
      const { signal } = createImplantTuning(seed);
      signal.forEach((implant, place) => {
        expect(implant).toBeGreaterThanOrEqual(0);
        expect(implant).toBeLessThan(4);
        expect(implant).not.toBe(signal[place - 1]);
        used.add(implant);
      });
    }
    expect(used.size).toBe(4);
  });

  it('makes the same signal from the same seed, and another from another', () => {
    expect(createImplantTuning(7)).toEqual(createImplantTuning(7));
    expect(createImplantTuning(8).signal).not.toEqual(createImplantTuning(7).signal);
  });

  it('is plain data', () => {
    const tuning = createImplantTuning(3);
    expect(structuredClone(tuning)).toEqual(tuning);
    expect(JSON.parse(JSON.stringify(tuning))).toEqual(tuning);
  });
});

describe('tapImplant', () => {
  it('lengthens the signal by one pulse each round, and wins after the third', () => {
    const tuning = createImplantTuning(1);
    expect(roundSignal(tuning)).toEqual(tuning.signal.slice(0, 3));
    expect(repeatRound(tuning)).toBe('roundDone');
    expect(tuning).toMatchObject({ round: 1, entered: 0 });
    expect(roundSignal(tuning)).toEqual(tuning.signal.slice(0, 4));
    expect(repeatRound(tuning)).toBe('roundDone');
    expect(roundSignal(tuning)).toEqual(tuning.signal);
    expect(repeatRound(tuning)).toBe('won');
    expect(tuning).toMatchObject({ round: 2, entered: 5, outcome: 'won' });
  });

  it('shows the same round again from its first pulse after a mistake', () => {
    const tuning = createImplantTuning(1);
    repeatRound(tuning);
    const signal = roundSignal(tuning);
    tapImplant(tuning, signal[0] as number);
    tapImplant(tuning, signal[1] as number);
    expect(tapImplant(tuning, wrong(tuning))).toBe('mistake');
    expect(tuning).toMatchObject({ round: 1, entered: 0, mistakes: 1, outcome: 'playing' });
    expect(roundSignal(tuning)).toEqual(signal);
    expect(repeatRound(tuning)).toBe('roundDone');
  });

  it('loses at the third mistake, whichever rounds they are in', () => {
    const tuning = createImplantTuning(1);
    expect(tapImplant(tuning, wrong(tuning))).toBe('mistake');
    repeatRound(tuning);
    expect(tapImplant(tuning, wrong(tuning))).toBe('mistake');
    repeatRound(tuning);
    expect(tapImplant(tuning, wrong(tuning))).toBe('lost');
    expect(tuning).toMatchObject({ mistakes: 3, outcome: 'lost' });
  });

  it.each([-1, 4, 0.5])("changes nothing for %s, which isn't an implant", (implant) => {
    const tuning = createImplantTuning(1);
    expect(tapImplant(tuning, implant)).toBe('notAllowed');
    expect(tuning).toEqual(createImplantTuning(1));
  });

  it('changes nothing after the puzzle is won or lost', () => {
    const won = createImplantTuning(1);
    for (let round = 0; round < 3; round++) repeatRound(won);
    const lost = createImplantTuning(1);
    for (let mistake = 0; mistake < 3; mistake++) tapImplant(lost, wrong(lost));
    for (const tuning of [won, lost]) {
      const before = structuredClone(tuning);
      for (let implant = 0; implant < 4; implant++) {
        expect(tapImplant(tuning, implant)).toBe('notAllowed');
      }
      expect(tuning).toEqual(before);
    }
  });
});
