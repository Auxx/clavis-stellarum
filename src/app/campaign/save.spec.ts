import { TICK_RATE } from '../../game/clock';
import { type CampaignMission, turnedDownAfter, wayTo } from '../../game/campaign/missions';
import { DIALOGUE, type StoryMission } from '../../game/story/dialogue';
import { statementOf } from '../../game/story/statement';
import afterMission1 from './testing/save-0.3.0-after-mission-1.json';
import afterMission2 from './testing/save-0.3.0-after-mission-2.json';
import afterMission3 from './testing/save-0.3.0-after-mission-3.json';
import afterCollateral from './testing/save-0.5.0-after-collateral.json';
import afterHarderEdge from './testing/save-0.5.0-after-dark-edge-harder.json';
import afterMission4 from './testing/save-0.5.0-after-mission-4.json';
import afterHarderCollateral from './testing/save-0.6.0-after-collateral-harder.json';
import afterTakeover from './testing/save-0.6.0-after-hostile-takeover.json';
import afterBank from './testing/save-0.6.0-after-run-on-the-bank.json';
import afterNewRecovery from './testing/save-0.7.0-after-asset-recovery.json';
import afterHarderRecovery from './testing/save-0.7.0-after-asset-recovery-harder.json';
import afterStrike from './testing/save-0.7.0-after-big-strike.json';
import afterHarderBank from './testing/save-0.7.0-after-run-on-the-bank-harder.json';
import afterSupply from './testing/save-0.7.0-after-short-supply.json';
import {
  type CampaignSave,
  NEW_SAVE,
  readSave,
  type SavedStatement,
  SAVE_VERSION,
  writeSave,
} from './save';

/** After mission 1, with one conversation read. */
const SAVE: CampaignSave = {
  ...NEW_SAVE,
  statements: [
    {
      mission: 'arrivalFee',
      oldBalance: 96_400,
      lines: [
        { charge: 'passage', amount: 310_000 },
        { charge: 'air', count: 8, amount: 560 },
        { charge: 'pay', amount: -1_500 },
      ],
      newBalance: 405_460,
      seconds: 431.5,
      unitsLost: 1,
      enemiesDestroyed: 0,
    },
  ],
  conversationsRead: ['dietz'],
  briefingsSeen: ['firstInstalment'],
};

/** What is stored for `SAVE`, as if it came from the browser, with some of it replaced. */
const stored = (changes: Record<string, unknown> = {}): unknown => ({
  ...(structuredClone(writeSave(SAVE)) as Record<string, unknown>),
  ...changes,
});
/** A save as it comes from the browser. */
const writeSaveOf = (save: CampaignSave) =>
  structuredClone(writeSave(save)) as Record<string, unknown>;
const statement = SAVE.statements[0] as SavedStatement;
/** A statement for each of these missions. What it says doesn't matter. */
const won = (...missions: CampaignMission[]): SavedStatement[] =>
  missions.map((mission) => ({ ...statement, mission }));

/** After mission 4, with something of everything. */
const RICH: CampaignSave = {
  statements: won('arrivalFee', 'firstInstalment', 'foundation', 'darkEdge'),
  turnedDown: 'hotEdge',
  research: ['strongerWalls', 'flareProtection'],
  buildings: ['clinic'],
  visit: {
    research: 'sharperInfantry',
    building: 'market',
    upgrade: null,
    rebuild: null,
    miniGame: { game: 'implantTuning', won: true },
  },
  conversationsRead: ['dietz'],
  briefingsSeen: ['collateral', 'hotEdge'],
  upgrades: [],
  damaged: [],
};

/** After mission 6, with an upgrade and with damage from the attack that was turned down. */
const DAMAGED: CampaignSave = {
  ...NEW_SAVE,
  statements: won(
    'arrivalFee',
    'firstInstalment',
    'foundation',
    'hotEdge',
    'collateral',
    'hostileTakeover',
  ),
  turnedDown: 'runOnTheBank',
  research: ['strongerWalls', 'flareProtection', 'fasterTraining'],
  buildings: ['clinic', 'bar'],
  upgrades: ['clinic'],
  damaged: ['clinic'],
};

describe('what is saved (AC-SAV-001.2, AC-HUB-003.2)', () => {
  it('can be read again as it was written', () => {
    expect(readSave(stored())).toEqual({ status: 'found', save: SAVE });
  });

  it('can be read again when nothing was read yet, and after the last mission', () => {
    const save: CampaignSave = {
      ...NEW_SAVE,
      statements: [...RICH.statements, ...won('hotEdge')],
      turnedDown: 'collateral',
    };
    expect(readSave(structuredClone(writeSave(save)))).toEqual({ status: 'found', save });
  });

  it('can be read again with research, buildings and what was done in this visit', () => {
    expect(readSave(structuredClone(writeSave(RICH)))).toEqual({ status: 'found', save: RICH });
  });

  it('can be read again with upgrades and damage, and an upgrade in this visit (AC-SAV-001.8)', () => {
    expect(readSave(structuredClone(writeSave(DAMAGED)))).toEqual({
      status: 'found',
      save: DAMAGED,
    });
    const upgrading: CampaignSave = {
      ...RICH,
      visit: { ...RICH.visit, building: null, upgrade: 'clinic' },
    };
    expect(readSave(structuredClone(writeSave(upgrading)))).toEqual({
      status: 'found',
      save: upgrading,
    });
  });

  it('can be read again with a building that is rebuilt in this visit (AC-SAV-001.9)', () => {
    const save: CampaignSave = { ...DAMAGED, visit: { ...DAMAGED.visit, rebuild: 'clinic' } };
    expect(readSave(structuredClone(writeSave(save)))).toEqual({ status: 'found', save });
  });

  it('can be read again with every statement there can be', () => {
    const missions = Object.keys(DIALOGUE) as StoryMission[];
    // Every balance is a multiple of 5, and a mission can end in any tick.
    for (const [index, mission] of missions.entries()) {
      // Only one of the two edges comes before Collateral, which comes before a mission 6.
      const before = missions.slice(0, index).slice(0, 4);
      if (['hostileTakeover', 'runOnTheBank'].includes(mission)) before.push('collateral');
      if (mission === 'assetRecovery') before.push('collateral', 'hostileTakeover');
      if (['bigStrike', 'shortSupply'].includes(mission)) {
        before.push('collateral', 'hostileTakeover', 'assetRecovery');
      }
      if (['shockTreatment', 'throughTheGardens'].includes(mission)) {
        before.push('collateral', 'hostileTakeover', 'assetRecovery', 'bigStrike');
      }
      const balance = mission === 'arrivalFee' ? 96_400 : 410_650;
      for (let i = 0; i < 200; i++) {
        const statement = statementOf(mission, balance + 5 * i, {
          outcome: 'won',
          ticks: 1 + 7 * i * TICK_RATE + i,
          flares: i % 4,
          unitsLost: i % 7,
          enemiesDestroyed: i,
        });
        const statements = [...won(...before), statement];
        const turnedDown = turnedDownAfter([...before, mission]);
        const save: CampaignSave = { ...SAVE, statements, turnedDown };
        expect(readSave(structuredClone(writeSave(save)))).toEqual({ status: 'found', save });
      }
    }
  });

  it('holds no text for the player, so that it fits every language (AC-APP-007.4)', () => {
    // Everything there can be a line for: each mission, with flares and losses.
    const statements = (Object.keys(DIALOGUE) as StoryMission[]).map((mission, index) =>
      statementOf(mission, 96_400 + 5 * index, {
        outcome: 'won',
        ticks: 9_000,
        flares: 2,
        unitsLost: 1,
        enemiesDestroyed: 3,
      }),
    );
    const strings = (value: unknown): string[] =>
      typeof value === 'object' && value !== null
        ? Object.values(value).flatMap(strings)
        : typeof value === 'string'
          ? [value]
          : [];
    const saved = strings(writeSave({ ...RICH, statements }));
    expect(saved).toContain('termination');
    // Only names from the code, such as "surveyRig".
    expect(saved.filter((text) => !/^[a-z][a-zA-Z]*$/.test(text))).toEqual([]);
  });

  it('has a version number (AC-SAV-001.6)', () => {
    expect(stored()).toHaveProperty('version', SAVE_VERSION);
  });
});

describe('loading (AC-SAV-001.6)', () => {
  it('finds nothing where nothing was stored', () => {
    expect(readSave(undefined)).toEqual({ status: 'none' });
  });

  // Written by the code of 0.3.0. Their statements hold words (D-38.11).
  it.each([
    [1, afterMission1, ['dietz', 'penrose'], []],
    [2, afterMission2, ['roux'], ['foundation']],
    [3, afterMission3, ['brandt'], []],
  ])(
    'reads what 0.3.0 saved after mission %i, with nothing chosen yet (AC-SAV-001.7, AC-HUB-006.6)',
    (count, old, conversationsRead, briefingsSeen) => {
      expect(old.version).toBe(1);
      expect(old.statements).toHaveLength(count);
      expect(readSave(old)).toEqual({
        status: 'found',
        save: { ...NEW_SAVE, statements: old.statements, conversationsRead, briefingsSeen },
      });
    },
  );

  // Written by the code of 0.5.0.
  it.each([
    ['mission 4', 4, afterMission4],
    ['Collateral', 5, afterCollateral],
    ['the harder edge', 5, afterHarderEdge],
  ])(
    'reads what 0.5.0 saved after %s, with nothing upgraded or damaged (AC-SAV-001.7, 001.8)',
    (_, count, old) => {
      const { version, ...saved } = old;
      expect(version).toBe(2);
      expect(saved.statements).toHaveLength(count);
      expect(readSave(old)).toEqual({
        status: 'found',
        save: {
          ...saved,
          upgrades: [],
          damaged: [],
          visit: { ...saved.visit, upgrade: null, rebuild: null },
        },
      });
    },
  );

  // Written by the code of 0.6.0.
  it.each([
    ['Hostile takeover', afterTakeover, ['clinic']],
    ['Run on the bank', afterBank, ['market']],
    ['the harder Collateral', afterHarderCollateral, []],
  ])(
    'reads what 0.6.0 saved after %s, with nothing being rebuilt (AC-SAV-001.7, 001.9)',
    (_, old, damaged) => {
      const { version, ...saved } = old;
      expect(version).toBe(3);
      expect(saved.statements).toHaveLength(6);
      expect(saved.damaged).toEqual(damaged);
      expect(readSave(old)).toEqual({
        status: 'found',
        save: { ...saved, visit: { ...saved.visit, rebuild: null } },
      });
    },
  );

  // Written by the code of 0.7.0, which still remembered what was turned down for mission 8.
  it.each([
    ['The big strike', afterStrike, 'shortSupply'],
    ['Short supply', afterSupply, 'bigStrike'],
    ['Asset recovery', afterNewRecovery, 'bigStrike'],
    ['the harder Asset recovery', afterHarderRecovery, 'bigStrike'],
    ['the harder Run on the bank', afterHarderBank, 'bigStrike'],
  ])(
    'reads what 0.7.0 saved after %s, without what never comes back (AC-SAV-001.7, 001.10)',
    (_, old, turnedDown) => {
      const { version, ...saved } = old;
      expect(version).toBe(4);
      expect(saved.statements).toHaveLength(8);
      expect(saved.turnedDown).toBe(turnedDown);
      expect(readSave(old)).toEqual({ status: 'found', save: { ...saved, turnedDown: null } });
    },
  );

  it('reads what 0.7.0 saved before mission 8, with the mission that comes back', () => {
    expect(readSave({ ...writeSaveOf(DAMAGED), version: 4 })).toEqual({
      status: 'found',
      save: DAMAGED,
    });
  });

  it('has a higher version than 0.7.0 with mission 9 in it, so that 0.7.0 refuses it', () => {
    const save: CampaignSave = {
      ...DAMAGED,
      statements: [...DAMAGED.statements, ...won('assetRecovery', 'bigStrike', 'shockTreatment')],
      turnedDown: null,
    };
    expect(readSave(writeSaveOf(save))).toEqual({ status: 'found', save });
    expect(writeSaveOf(save)).toHaveProperty('version', 5);
  });

  it("can't read an old save with a mission out of turn", () => {
    const statements = afterMission2.statements.slice(1);
    expect(readSave({ ...afterMission2, statements })).toEqual({ status: 'unreadable' });
  });

  it('takes no time that a player would notice after mission 9, whether it can be played or not', () => {
    const save: CampaignSave = {
      ...DAMAGED,
      statements: [...DAMAGED.statements, ...won('assetRecovery', 'bigStrike', 'shockTreatment')],
      turnedDown: null,
      research: ['strongerWalls', 'flareProtection', 'tougherInfantry', 'fasterPumps'],
      buildings: ['clinic', 'market', 'bar'],
      upgrades: [],
      damaged: ['clinic', 'market'],
    };
    const start = performance.now();
    expect(readSave(writeSave(save)).status).toBe('found');
    expect(readSave(writeSave({ ...save, damaged: ['bar'] })).status).toBe('unreadable');
    // A few milliseconds. The rest is for a machine that is busy.
    expect(performance.now() - start).toBeLessThan(500);
  });

  it("can't read an old save that lacks something", () => {
    expect(readSave({ ...afterMission2, briefingSeen: undefined })).toEqual({
      status: 'unreadable',
    });
  });

  it.each<[string, unknown]>([
    ['a newer version', stored({ version: SAVE_VERSION + 1 })],
    ['a version that never was', stored({ version: 0 })],
    ['no version', stored({ version: undefined })],
    ['null', null],
    ['text', 'save'],
    ['a list', []],
    ['an empty object', {}],
    ['a version in words', stored({ version: '2' })],
    ['an unknown mission turned down', stored({ turnedDown: 'nowhere' })],
    ['a name every object has', stored({ research: ['toString'] })],
    ['nothing about research', stored({ research: undefined })],
    ['nothing about this visit', stored({ visit: undefined })],
    ['a mission out of turn', stored({ statements: won('foundation') })],
    ['more research than the visits allow', stored({ research: ['strongerWalls'] })],
    ['nothing about upgrades', stored({ upgrades: undefined })],
    ['nothing about damage', stored({ damaged: undefined })],
    ['damage to an unknown building', stored({ damaged: ['castle'] })],
    ['an upgrade before there are buildings', stored({ upgrades: ['clinic'] })],
    ['nothing about rebuilding', stored({ visit: { ...NEW_SAVE.visit, rebuild: undefined } })],
    ['rebuilding what is not damaged', stored({ visit: { ...NEW_SAVE.visit, rebuild: 'clinic' } })],
    ['damage before there was an attack', stored({ damaged: ['clinic'] })],
    ['a building before one could be chosen', stored({ buildings: ['clinic'] })],
    [
      'a boost before there are mini games',
      stored({ visit: { ...NEW_SAVE.visit, miniGame: { game: 'supplyHack', won: true } } }),
    ],
    ['no statements', stored({ statements: undefined })],
    ['an empty list of statements', stored({ statements: [] })],
    [
      'a statement of an unknown mission',
      stored({ statements: [{ ...statement, mission: 'nowhere' }] }),
    ],
    ['a debt that is no number', stored({ statements: [{ ...statement, newBalance: NaN }] })],
    [
      'a line without an amount',
      stored({ statements: [{ ...statement, lines: [{ charge: 'pay' }] }] }),
    ],
    ['a line for nothing', stored({ statements: [{ ...statement, lines: [{ amount: 5 }] }] })],
    [
      'a line for something unknown',
      stored({ statements: [{ ...statement, lines: [{ charge: 'love', amount: 5 }] }] }),
    ],
    [
      'air without its minutes',
      stored({ statements: [{ ...statement, lines: [{ charge: 'air', amount: 5 }] }] }),
    ],
    ['fewer than no units lost', stored({ statements: [{ ...statement, unitsLost: -1 }] })],
    ['an unknown person', stored({ conversationsRead: ['nobody'] })],
    ['an unknown briefing', stored({ briefingsSeen: ['nowhere'] })],
  ])("can't read %s", (_, data) => {
    expect(readSave(data)).toEqual({ status: 'unreadable' });
  });
});

// Here, because the game's own tests have no clock (A-1.32).
describe('the way to a mission', () => {
  it('takes no time that a player would notice, also for the last mission and for none', () => {
    const start = performance.now();
    expect(wayTo({ mission: 'throughTheGardens', harder: false })).toHaveLength(8);
    expect(wayTo({ mission: 'goals', harder: false })).toBeUndefined();
    // Less than a millisecond. The rest is for a machine that is busy.
    expect(performance.now() - start).toBeLessThan(100);
  });
});
