import { describe, expect, it } from 'vitest';
import { TICK_RATE } from '../clock';
import type { MissionResult } from '../mission-result';
import { VALUES } from '../values';
import { DIALOGUE, type StoryMission } from './dialogue';
import { type Statement, type StatementLine, statementOf } from './statement';

const MISSIONS = Object.keys(DIALOGUE) as StoryMission[];
const { openingBalance } = VALUES.statements;

/** A mission that was won in this many seconds. */
const won = (seconds: number, { flares = 0, unitsLost = 0 } = {}): MissionResult => ({
  outcome: 'won',
  ticks: Math.round(seconds * TICK_RATE),
  flares,
  unitsLost,
  enemiesDestroyed: 9,
});
/** The lines as lists, which are easier to compare: what for, how many if it says so, and how much. */
const linesOf = ({ lines }: Statement) =>
  lines.map((line) =>
    'count' in line ? [line.charge, line.count, line.amount] : [line.charge, line.amount],
  );
const lineOf = (statement: Statement, charge: StatementLine['charge']) =>
  statement.lines.find((line) => line.charge === charge);
const amountOf = (statement: Statement, charge: StatementLine['charge']) =>
  lineOf(statement, charge)?.amount;

describe('the examples of the prototype (AC-STO-004.1, 004.2)', () => {
  it('bills mission 1, from the balance brought from Earth', () => {
    const statement = statementOf(
      'arrivalFee',
      openingBalance,
      won(7.5 * 60, { flares: 2, unitsLost: 0 }),
    );
    expect(statement.oldBalance).toBe(96_400);
    expect(linesOf(statement)).toEqual([
      ['passage', 310_000],
      ['arrivalFee', 950],
      ['suitHire', 4_200],
      ['surveyRecorder', 530],
      ['air', 8, 560],
      ['shade', 2, 300],
      ['pay', -1_500],
    ]);
    expect(statement.newBalance).toBe(411_440);
  });

  it('bills mission 2', () => {
    const statement = statementOf('firstInstalment', 411_440, won(11 * 60 - 1, { flares: 1 }));
    expect(linesOf(statement)).toEqual([
      ['interest', 4_937],
      ['rocketTransport', 1_200],
      ['surveyRig', 428],
      ['air', 11, 770],
      ['shade', 1, 150],
      ['pay', -5_000],
    ]);
    expect(statement.newBalance).toBe(413_925);
  });

  it('bills mission 3, with a line for the rounding', () => {
    const statement = statementOf('foundation', 413_925, won(15 * 60 + 1, { flares: 1 }));
    expect(linesOf(statement)).toEqual([
      ['interest', 4_967],
      ['campCentre', 18_000],
      ['air', 16, 1_120],
      ['shade', 1, 150],
      ['rounding', 3],
      ['pay', -7_000],
    ]);
    expect(statement.newBalance).toBe(431_165);
  });

  it('bills The hot edge, with the pay doubled and the room that comes with it', () => {
    const statement = statementOf('hotEdge', 431_165, won(17 * 60, { flares: 4, unitsLost: 2 }));
    expect(linesOf(statement)).toEqual([
      ['interest', 5_174],
      ['twoCampCentres', 34_000],
      ['managerRoom', 3_900],
      ['roomWindow', 900],
      ['air', 17, 1_190],
      ['shade', 4, 600],
      ['termination', 2, 1_300],
      ['rounding', 1],
      ['pay', -14_000],
    ]);
    expect(statement.newBalance).toBe(464_230);
  });

  it('bills Collateral, with what the tower costs', () => {
    const statement = statementOf('collateral', 442_380, won(17 * 60, { flares: 2 }));
    expect(linesOf(statement)).toEqual([
      ['interest', 5_309],
      ['campCentre', 18_000],
      ['managerRoom', 3_900],
      ['roomWindow', 900],
      ['towerStorage', 7_500],
      ['broadcastLicence', 240],
      ['air', 17, 1_190],
      ['shade', 2, 300],
      ['rounding', 1],
      ['pay', -14_000],
    ]);
  });

  it('bills Collateral as mission 6 for what is new then too (values.md)', () => {
    const statement = statementOf('collateral', 460_000, won(17 * 60, { flares: 2 }), {
      harder: true,
    });
    expect(linesOf(statement)).toEqual([
      ['interest', 6_440],
      ['victoryBonus', -20_000],
      ['restructuring', 20_000],
      ['campCentre', 18_000],
      ['managerRoom', 5_200],
      ['roomWindow', 1_200],
      ['largerDesk', 640],
      ['towerStorage', 7_500],
      ['broadcastLicence', 240],
      ['air', 17, 1_190],
      ['shade', 2, 300],
      ['pay', -21_000],
    ]);
    expect(statement.newBalance).toBe(479_710);
    expect(statement.mission).toBe('collateral');
    // The harder versions of the edges have the same charges.
    const edge = (harder: boolean) => statementOf('hotEdge', 431_165, won(60), { harder });
    expect(edge(true)).toEqual(edge(false));
  });

  it('bills The dark edge, with one camp and the licence for its pumps', () => {
    const statement = statementOf('darkEdge', 431_165, won(17 * 60, { flares: 3, unitsLost: 2 }));
    expect(linesOf(statement)).toEqual([
      ['interest', 5_174],
      ['campCentre', 18_000],
      ['managerRoom', 3_900],
      ['roomWindow', 900],
      ['waterLicence', 9_600],
      ['air', 17, 1_190],
      ['shade', 3, 450],
      ['termination', 2, 1_300],
      ['rounding', 1],
      ['pay', -14_000],
    ]);
    expect(statement.newBalance).toBe(457_680);
  });

  it('bills Run on the bank, with a bonus that the restructuring takes back', () => {
    const statement = statementOf(
      'runOnTheBank',
      431_165,
      won(12.5 * 60, { flares: 2, unitsLost: 3 }),
    );
    expect(linesOf(statement)).toEqual([
      ['interest', 6_036],
      ['victoryBonus', -20_000],
      ['restructuring', 20_000],
      ['managerRoom', 5_200],
      ['roomWindow', 1_200],
      ['largerDesk', 640],
      ['cityDefence', 24_000],
      ['doors', 1_180],
      ['air', 13, 910],
      ['shade', 2, 300],
      ['termination', 3, 1_950],
      ['rounding', 4],
      ['pay', -21_000],
    ]);
    expect(statement.newBalance).toBe(451_585);
  });

  it('bills The big strike, with the fuel and the hole that is left of it', () => {
    const statement = statementOf('bigStrike', 431_165, won(16 * 60, { flares: 4, unitsLost: 6 }));
    expect(linesOf(statement)).toEqual([
      ['interest', 6_036],
      ['campCentre', 18_000],
      ['managerRoom', 5_200],
      ['roomWindow', 1_200],
      ['largerDesk', 640],
      ['drainLicence', 14_500],
      ['holeLease', 2_300],
      ['air', 16, 1_120],
      ['shade', 4, 600],
      ['termination', 6, 3_900],
      ['rounding', 4],
      ['pay', -21_000],
    ]);
  });

  it('bills Asset recovery, with what it takes to bring twelve workers back', () => {
    const statement = statementOf(
      'assetRecovery',
      431_165,
      won(13.5 * 60, { flares: 3, unitsLost: 4 }),
    );
    expect(linesOf(statement)).toEqual([
      ['interest', 6_036],
      ['campCentre', 18_000],
      ['managerRoom', 5_200],
      ['roomWindow', 1_200],
      ['largerDesk', 640],
      ['workerTransport', 7_200],
      ['accountReopening', 1_440],
      ['air', 14, 980],
      ['shade', 3, 450],
      ['termination', 4, 2_600],
      ['rounding', 4],
      ['pay', -21_000],
    ]);
    expect(statement.newBalance).toBe(453_915);
    // The harder version costs the same (values.md).
    const harder = statementOf('assetRecovery', 431_165, won(60), { harder: true });
    expect(harder).toEqual(statementOf('assetRecovery', 431_165, won(60), { missionNumber: 8 }));
  });

  it('bills Short supply, with what the city will take over in the end', () => {
    const statement = statementOf('shortSupply', 453_915, won(12 * 60));
    expect(linesOf(statement).slice(0, 7)).toEqual([
      ['interest', 6_355],
      ['campCentre', 18_000],
      ['managerRoom', 5_200],
      ['roomWindow', 1_200],
      ['largerDesk', 640],
      ['propertyDamage', 9_900],
      ['stocktaking', 860],
    ]);
    expect(linesOf(statement).at(-1)).toEqual(['pay', -21_000]);
  });

  it('bills Shock treatment, with the star, what nobody may say and a party', () => {
    const statement = statementOf('shockTreatment', 479_640, won(12 * 60));
    expect(linesOf(statement).slice(0, 8)).toEqual([
      ['interest', 6_715],
      ['campCentre', 18_000],
      ['managerRoom', 5_200],
      ['roomWindow', 1_200],
      ['largerDesk', 640],
      ['greatFlare', 8_800],
      ['confidentiality', 4_900],
      ['victoryParty', 260],
    ]);
    expect(linesOf(statement).at(-1)).toEqual(['pay', -21_000]);
  });
});

describe('the statement of the harder Hostile takeover (values.md)', () => {
  it('has the complaints on top of what the normal one costs, and no victory bonus', () => {
    const bill = (harder: boolean) =>
      statementOf('hostileTakeover', 460_000, won(60), { harder, missionNumber: 7 });
    expect(amountOf(bill(true), 'patientComplaints')).toBe(4_100);
    expect(amountOf(bill(false), 'patientComplaints')).toBeUndefined();
    expect(bill(true).lines.filter(({ charge }) => charge !== 'patientComplaints')).toEqual(
      bill(false).lines,
    );
    // Without a number it is mission 7, the only one that it can be.
    expect(statementOf('hostileTakeover', 460_000, won(60), { harder: true })).toEqual(bill(true));
    expect(amountOf(bill(true), 'victoryBonus')).toBeUndefined();
  });
});

describe('the statement of the harder Run on the bank (values.md)', () => {
  it.each([7, 8])('has its own share and the animals as mission %d, and no bonus', (number) => {
    const bill = statementOf('runOnTheBank', 460_000, won(60), {
      harder: true,
      missionNumber: number,
    });
    expect(amountOf(bill, 'cityDefence')).toBe(28_000);
    expect(amountOf(bill, 'doors')).toBe(1_180);
    expect(amountOf(bill, 'animalRemoval')).toBe(2_600);
    expect(amountOf(bill, 'victoryBonus')).toBeUndefined();
    expect(bill.newBalance).toBeGreaterThan(bill.oldBalance);
  });
});

describe('what goes by the number of the mission (AC-WAR-005.4)', () => {
  const WAR = [
    ['hostileTakeover', false],
    ['runOnTheBank', false],
    ['collateral', true],
  ] as const;
  const bill = (mission: StoryMission, harder: boolean, missionNumber?: number) =>
    statementOf(mission, 460_000, won(60), { harder, missionNumber });

  it.each(WAR)('is the victory bonus of %s (harder: %s) only as mission 6', (mission, harder) => {
    const sixth = bill(mission, harder, 6);
    expect(amountOf(sixth, 'victoryBonus')).toBe(-20_000);
    expect(amountOf(sixth, 'restructuring')).toBe(20_000);
    // The earliest that it can be, as in a play test.
    expect(bill(mission, harder)).toEqual(sixth);
    for (const number of [7, 8]) {
      const later = bill(mission, harder, number);
      expect(later.lines).toEqual(
        sixth.lines.filter(({ charge }) => !['victoryBonus', 'restructuring'].includes(charge)),
      );
      // The two cancel each other out, so the debt grows as much (AC-STO-004.3).
      expect(later.newBalance).toBe(sixth.newBalance);
      expect(later.newBalance).toBeGreaterThan(later.oldBalance);
    }
  });

  it('is nothing before mission 6', () => {
    for (const mission of ['foundation', 'hotEdge', 'collateral'] as const) {
      expect(amountOf(bill(mission, false), 'victoryBonus')).toBeUndefined();
    }
  });
});

describe('the charges that depend on the mission (AC-STO-004.2)', () => {
  it.each([
    [1 / TICK_RATE, 1, 70],
    [60, 1, 70],
    [60 + 1 / TICK_RATE, 2, 140],
    [120, 2, 140],
    [3600, 60, 4_200],
  ])('charges air for each minute begun: %d seconds', (seconds, count, amount) => {
    const statement = statementOf('arrivalFee', openingBalance, won(seconds));
    expect(lineOf(statement, 'air')).toEqual({ charge: 'air', count, amount });
  });

  it('charges for each unit lost', () => {
    const bill = (unitsLost: number) => statementOf('foundation', 413_925, won(60, { unitsLost }));
    expect(lineOf(bill(1), 'termination')).toMatchObject({ count: 1, amount: 650 });
    expect(lineOf(bill(4), 'termination')).toMatchObject({ count: 4, amount: 2_600 });
  });

  it('leaves out what there was none of', () => {
    const statement = statementOf('foundation', 413_925, won(60));
    expect(lineOf(statement, 'shade')).toBeUndefined();
    expect(lineOf(statement, 'termination')).toBeUndefined();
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
      expect(amountOf(statement, 'interest')).toBe(interest);
    }
  });

  it('charges none in mission 1', () => {
    expect(amountOf(statementOf('arrivalFee', openingBalance, won(60)), 'interest')).toBe(
      undefined,
    );
  });

  it('rounds the new balance up to a multiple of 5, with a line only if that changes it', () => {
    for (let balance = 400_000; balance < 401_000; balance += 5) {
      const statement = statementOf('firstInstalment', balance, won(60));
      const { lines, oldBalance, newBalance } = statement;
      const rounding = amountOf(statement, 'rounding');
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
