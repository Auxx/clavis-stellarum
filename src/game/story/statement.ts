import { TICK_RATE } from '../clock';
import { type MissionResult, resultTime } from '../mission-result';
import { VALUES } from '../values';
import type { TutorialMission } from './dialogue';

/** One charge, or the pay, which is taken off and so has an amount below 0. */
export interface StatementLine {
  text: string;
  amount: number;
}

/**
 * The bill at the end of a story mission (REQ-STO-004). A save keeps it, so it is plain data
 * that fits `SavedStatement`, with whole credits only.
 */
export interface Statement {
  mission: TutorialMission;
  oldBalance: number;
  /** The charges and the pay, which take the old balance to the new one. */
  lines: StatementLine[];
  newBalance: number;
  /** The time the mission took. */
  seconds: number;
  unitsLost: number;
  enemiesDestroyed: number;
}

type ChargeName = {
  [M in TutorialMission]: keyof (typeof VALUES.statements.missions)[M]['charges'];
}[TutorialMission];

/** The words of the charges that a mission always has. */
const CHARGES: Record<ChargeName, string> = {
  passage: 'Passage to Proxima b, one way',
  arrivalFee: 'Arrival fee',
  suitHire: 'Suit hire',
  surveyRecorder: 'Lease of survey recorder',
  rocketTransport: 'Transport of two rocket squads',
  surveyRig: 'Wear of survey rig',
  campCentre: 'Lease of camp centre',
};

/** Such as "1 flare" and "2 flares". */
const counted = (count: number, what: string) => `${count} ${what}${count === 1 ? '' : 's'}`;

/** The statement of a mission that was won, from the balance before it (AC-STO-004.1, 004.2). */
export function statementOf(
  mission: TutorialMission,
  oldBalance: number,
  result: MissionResult,
): Statement {
  const { airPerMinute, shadePerFlare, terminationPerUnit, roundUpTo, missions } =
    VALUES.statements;
  const { interest, charges, pay } = missions[mission];
  const lines: StatementLine[] = [];
  const charge = (text: string, amount: number) => {
    // What there was none of has no line.
    if (amount !== 0) lines.push({ text, amount });
  };

  // In hundredths of a percent, so that half a credit is exactly half, and rounds up.
  charge('Interest', Math.round((oldBalance * Math.round(interest * 10_000)) / 10_000));
  for (const [name, amount] of Object.entries(charges)) charge(CHARGES[name as ChargeName], amount);
  // From the ticks, which are whole, so that a full minute doesn't begin the next one.
  const minutes = Math.ceil(result.ticks / (60 * TICK_RATE));
  charge(`Air, ${counted(minutes, 'minute')}`, minutes * airPerMinute);
  charge(`Company shade, ${counted(result.flares, 'flare')}`, result.flares * shadePerFlare);
  charge(
    `Early termination, ${counted(result.unitsLost, 'unit')}`,
    result.unitsLost * terminationPerUnit,
  );

  const exact = lines.reduce((sum, { amount }) => sum + amount, oldBalance) - pay;
  const newBalance = Math.ceil(exact / roundUpTo) * roundUpTo;
  charge('Rounding', newBalance - exact);
  charge('Your pay', -pay);

  return {
    mission,
    oldBalance,
    lines,
    newBalance,
    seconds: resultTime(result),
    unitsLost: result.unitsLost,
    enemiesDestroyed: result.enemiesDestroyed,
  };
}
