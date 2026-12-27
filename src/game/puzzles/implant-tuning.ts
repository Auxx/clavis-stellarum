/**
 * Implant tuning (REQ-HUB-008, D-6.6): a signal pulses over a panel of implants, and the player
 * taps them in the same order. Each round has one pulse more than the one before. After a mistake
 * the same round is shown again, and too many mistakes lose.
 *
 * A puzzle is plain data, and a tap changes it. Showing the signal is left to the screen.
 */
import { createRandom, nextInt } from '../random';
import { VALUES } from '../values';

/** The size of a puzzle. The signal has `pulses` in the first round. */
export interface ImplantTuningSize {
  readonly width: number;
  readonly height: number;
  readonly pulses: number;
  readonly rounds: number;
}

export interface ImplantTuning extends ImplantTuningSize {
  /** The implant of each pulse of the last round, which the earlier ones are the start of. */
  readonly signal: readonly number[];
  /** Counted from 0. */
  round: number;
  /** How many pulses of this round the player has repeated. */
  entered: number;
  mistakes: number;
  outcome: 'playing' | 'won' | 'lost';
}

/** A new puzzle. The same seed makes the same one. */
export function createImplantTuning(
  seed: number,
  size: ImplantTuningSize = VALUES.puzzles.implantTuning.sizes.small,
): ImplantTuning {
  const { width, height, pulses, rounds } = size;
  const random = createRandom(seed);
  const signal: number[] = [];
  while (signal.length < pulses + rounds - 1) {
    const implant = nextInt(random, width * height);
    // Never the same implant twice in a row, so that each pulse is easy to see.
    if (implant !== signal.at(-1)) signal.push(implant);
  }
  return {
    width,
    height,
    pulses,
    rounds,
    signal,
    round: 0,
    entered: 0,
    mistakes: 0,
    outcome: 'playing',
  };
}

/** What this round shows, and what the player repeats. */
export function roundSignal(tuning: ImplantTuning): readonly number[] {
  return tuning.signal.slice(0, tuning.pulses + tuning.round);
}

/**
 * Taps an implant. After `'mistake'` and `'roundDone'` the signal of the round that the puzzle
 * is now in has to be shown, before the next tap.
 */
export function tapImplant(
  tuning: ImplantTuning,
  implant: number,
): 'right' | 'mistake' | 'roundDone' | 'won' | 'lost' | 'notAllowed' {
  const onThePanel =
    Number.isInteger(implant) && implant >= 0 && implant < tuning.width * tuning.height;
  if (tuning.outcome !== 'playing' || !onThePanel) return 'notAllowed';
  const signal = roundSignal(tuning);
  if (implant !== signal[tuning.entered]) {
    tuning.mistakes++;
    tuning.entered = 0;
    if (tuning.mistakes < VALUES.puzzles.implantTuning.mistakesToLose) return 'mistake';
    tuning.outcome = 'lost';
    return 'lost';
  }
  tuning.entered++;
  if (tuning.entered < signal.length) return 'right';
  if (tuning.round === tuning.rounds - 1) {
    tuning.outcome = 'won';
    return 'won';
  }
  tuning.round++;
  tuning.entered = 0;
  return 'roundDone';
}
