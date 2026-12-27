import { TICK_RATE } from '../clock';
import { type MissionResult, resultTime } from '../mission-result';
import { VALUES } from '../values';
import type { StoryMission } from './dialogue';

type MissionCharge = {
  [M in StoryMission]: keyof (typeof VALUES.statements.missions)[M]['charges'];
}[StoryMission];

/** What a line can be for. The app looks up the words by these names (D-38.5). */
export const PLAIN_CHARGES = [
  'interest',
  'passage',
  'arrivalFee',
  'suitHire',
  'surveyRecorder',
  'rocketTransport',
  'surveyRig',
  'victoryBonus',
  'restructuring',
  'campCentre',
  'twoCampCentres',
  'managerRoom',
  'roomWindow',
  'largerDesk',
  'cityDefence',
  'doors',
  'waterLicence',
  'takeoverCosts',
  'towerStorage',
  'broadcastLicence',
  'rounding',
  'pay',
] as const satisfies readonly (MissionCharge | 'interest' | 'rounding' | 'pay')[];
/** The same for a line that also says how many: minutes of air, flares in the shade, units lost. */
export const COUNTED_CHARGES = ['air', 'shade', 'termination'] as const;

/** One charge, or what is taken off, the pay or a bonus, which has an amount below 0. */
export type StatementLine =
  | { charge: (typeof PLAIN_CHARGES)[number]; amount: number }
  | { charge: (typeof COUNTED_CHARGES)[number]; count: number; amount: number };

/**
 * The bill at the end of a story mission (REQ-STO-004). A save keeps it, so it is plain data
 * that fits `SavedStatement`, with whole credits only.
 */
export interface Statement {
  mission: StoryMission;
  oldBalance: number;
  /** The charges and the pay, which take the old balance to the new one. */
  lines: StatementLine[];
  newBalance: number;
  /** The time the mission took. */
  seconds: number;
  unitsLost: number;
  enemiesDestroyed: number;
}

/**
 * The statement of a mission that was won, from the balance before it (AC-STO-004.1, 004.2). `harder` is
 * whether it was its harder version, which can have other charges.
 */
export function statementOf(
  mission: StoryMission,
  oldBalance: number,
  result: MissionResult,
  harder = false,
): Statement {
  const { airPerMinute, shadePerFlare, terminationPerUnit, roundUpTo, missions, harderMissions } =
    VALUES.statements;
  const { interest, charges, pay } =
    harder && mission === 'collateral' ? harderMissions.collateral : missions[mission];
  const lines: StatementLine[] = [];
  const charge = (line: StatementLine) => {
    // What there was none of has no line.
    if (line.amount !== 0) lines.push(line);
  };

  // In hundredths of a percent, so that half a credit is exactly half, and rounds up.
  charge({
    charge: 'interest',
    amount: Math.round((oldBalance * Math.round(interest * 10_000)) / 10_000),
  });
  for (const [name, amount] of Object.entries(charges)) {
    charge({ charge: name as MissionCharge, amount });
  }
  // From the ticks, which are whole, so that a full minute doesn't begin the next one.
  const minutes = Math.ceil(result.ticks / (60 * TICK_RATE));
  charge({ charge: 'air', count: minutes, amount: minutes * airPerMinute });
  charge({ charge: 'shade', count: result.flares, amount: result.flares * shadePerFlare });
  charge({
    charge: 'termination',
    count: result.unitsLost,
    amount: result.unitsLost * terminationPerUnit,
  });

  const exact = lines.reduce((sum, { amount }) => sum + amount, oldBalance) - pay;
  const newBalance = Math.ceil(exact / roundUpTo) * roundUpTo;
  charge({ charge: 'rounding', amount: newBalance - exact });
  charge({ charge: 'pay', amount: -pay });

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
