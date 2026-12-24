import { describe, expect, it } from 'vitest';
import { TICK_RATE } from '../clock';
import type { MissionResult } from '../mission-result';
import { VALUES } from '../values';
import { DIALOGUE, type TutorialMission } from './dialogue';
import { type Statement, statementOf } from './statement';

const MISSIONS = Object.keys(DIALOGUE) as TutorialMission[];
const { openingBalance } = VALUES.statements;

/** A mission that was won in this many seconds. */
const won = (seconds: number, { flares = 0, unitsLost = 0 } = {}): MissionResult => ({
  outcome: 'won',
  ticks: Math.round(seconds * TICK_RATE),
  flares,
  unitsLost,
  enemiesDestroyed: 9,
});
/** The lines as text and amount, which are easier to compare. */
const linesOf = ({ lines }: Statement) => lines.map(({ text, amount }) => [text, amount]);
const amountOf = (statement: Statement, text: string) =>
  statement.lines.find((line) => line.text === text)?.amount;

describe('the examples of the prototype (AC-STO-004.1, 004.2)', () => {
  it('bills mission 1, from the balance brought from Earth', () => {
    const statement = statementOf(
      'arrivalFee',
      openingBalance,
      won(7.5 * 60, { flares: 2, unitsLost: 0 }),
    );
    expect(statement.oldBalance).toBe(96_400);
    expect(linesOf(statement)).toEqual([
      ['Passage to Proxima b, one way', 310_000],
      ['Arrival fee', 950],
      ['Suit hire', 4_200],
      ['Lease of survey recorder', 530],
      ['Air, 8 minutes', 560],
      ['Company shade, 2 flares', 300],
      ['Your pay', -1_500],
    ]);
    expect(statement.newBalance).toBe(411_440);
  });

  it('bills mission 2', () => {
    const statement = statementOf('firstInstalment', 411_440, won(11 * 60 - 1, { flares: 1 }));
    expect(linesOf(statement)).toEqual([
      ['Interest', 4_937],
      ['Transport of two rocket squads', 1_200],
      ['Wear of survey rig', 428],
      ['Air, 11 minutes', 770],
      ['Company shade, 1 flare', 150],
      ['Your pay', -5_000],
    ]);
    expect(statement.newBalance).toBe(413_925);
  });

  it('bills mission 3, with a line for the rounding', () => {
    const statement = statementOf('foundation', 413_925, won(15 * 60 + 1, { flares: 1 }));
    expect(linesOf(statement)).toEqual([
      ['Interest', 4_967],
      ['Lease of camp centre', 18_000],
      ['Air, 16 minutes', 1_120],
      ['Company shade, 1 flare', 150],
      ['Rounding', 3],
      ['Your pay', -7_000],
    ]);
    expect(statement.newBalance).toBe(431_165);
  });
});

describe('the charges that depend on the mission (AC-STO-004.2)', () => {
  it.each([
    [1 / TICK_RATE, 'Air, 1 minute', 70],
    [60, 'Air, 1 minute', 70],
    [60 + 1 / TICK_RATE, 'Air, 2 minutes', 140],
    [120, 'Air, 2 minutes', 140],
    [3600, 'Air, 60 minutes', 4_200],
  ])('charges air for each minute begun: %d seconds', (seconds, text, amount) => {
    expect(amountOf(statementOf('arrivalFee', openingBalance, won(seconds)), text)).toBe(amount);
  });

  it('charges for each unit lost', () => {
    const bill = (unitsLost: number) => statementOf('foundation', 413_925, won(60, { unitsLost }));
    expect(amountOf(bill(1), 'Early termination, 1 unit')).toBe(650);
    expect(amountOf(bill(4), 'Early termination, 4 units')).toBe(2_600);
  });

  it('leaves out what there was none of', () => {
    const texts = statementOf('foundation', 413_925, won(60)).lines.map(({ text }) => text);
    expect(texts.filter((text) => /shade|termination/.test(text))).toEqual([]);
  });
});

describe('interest and rounding', () => {
  it('takes 1.2% of the old balance, in whole credits', () => {
    // 1.2% of these are 4,800, 4,800.06 and 4,801.5.
    for (const [balance, interest] of [
      [400_000, 4_800],
      [400_005, 4_800],
      [400_125, 4_802],
    ] as const) {
      const statement = statementOf('foundation', balance, won(60));
      expect(amountOf(statement, 'Interest')).toBe(interest);
    }
  });

  it('charges none in mission 1', () => {
    expect(amountOf(statementOf('arrivalFee', openingBalance, won(60)), 'Interest')).toBe(
      undefined,
    );
  });

  it('rounds the new balance up to a multiple of 5, with a line only if that changes it', () => {
    for (let balance = 400_000; balance < 401_000; balance += 5) {
      const statement = statementOf('firstInstalment', balance, won(60));
      const { lines, oldBalance, newBalance } = statement;
      const rounding = amountOf(statement, 'Rounding');
      expect(newBalance % 5).toBe(0);
      if (rounding !== undefined) expect([1, 2, 3, 4]).toContain(rounding);
      // What is on the paper adds up (AC-STO-004.1).
      expect(lines.reduce((sum, { amount }) => sum + amount, oldBalance)).toBe(newBalance);
    }
  });
});

describe('the new balance (AC-STO-004.3)', () => {
  it('is always higher than the old one, also after the shortest missions possible', () => {
    let balance: number = openingBalance;
    for (const mission of MISSIONS) {
      const statement = statementOf(mission, balance, won(1 / TICK_RATE));
      expect(statement.oldBalance).toBe(balance);
      expect(statement.newBalance).toBeGreaterThan(balance);
      balance = statement.newBalance;
    }
  });
});

describe('what else it shows (AC-STO-004.4)', () => {
  it('has the mission, the time taken and the units lost and destroyed', () => {
    const statement = statementOf('arrivalFee', openingBalance, won(431.55, { unitsLost: 2 }));
    expect(statement).toMatchObject({
      mission: 'arrivalFee',
      seconds: 431.55,
      unitsLost: 2,
      enemiesDestroyed: 9,
    });
  });
});
