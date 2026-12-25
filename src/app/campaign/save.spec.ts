import { TICK_RATE } from '../../game/clock';
import { DIALOGUE, type TutorialMission } from '../../game/story/dialogue';
import { statementOf } from '../../game/story/statement';
import oldSave from './testing/save-0.3.0.json';
import { type CampaignSave, readSave, SAVE_VERSION, writeSave } from './save';

/** After mission 1, with one conversation read. */
const SAVE: CampaignSave = {
  nextMission: 'firstInstalment',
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
  briefingSeen: true,
};

/** What is stored for `SAVE`, as if it came from the browser, with some of it replaced. */
const stored = (changes: Record<string, unknown> = {}): unknown => ({
  ...(structuredClone(writeSave(SAVE)) as Record<string, unknown>),
  ...changes,
});
const statement = SAVE.statements[0];

describe('what is saved (AC-SAV-001.2, AC-HUB-003.2)', () => {
  it('can be read again as it was written', () => {
    expect(readSave(stored())).toEqual({ status: 'found', save: SAVE });
  });

  it('can be read again when nothing was read yet, and after the last mission', () => {
    const save: CampaignSave = {
      ...SAVE,
      nextMission: null,
      conversationsRead: [],
      briefingSeen: false,
    };
    expect(readSave(structuredClone(writeSave(save)))).toEqual({ status: 'found', save });
  });

  it('can be read again with every statement there can be', () => {
    // Every balance is a multiple of 5, and a mission can end in any tick.
    for (const mission of Object.keys(DIALOGUE) as TutorialMission[]) {
      const balance = mission === 'arrivalFee' ? 96_400 : 410_650;
      for (let i = 0; i < 200; i++) {
        const statement = statementOf(mission, balance + 5 * i, {
          outcome: 'won',
          ticks: 1 + 7 * i * TICK_RATE + i,
          flares: i % 4,
          unitsLost: i % 7,
          enemiesDestroyed: i,
        });
        const save: CampaignSave = { ...SAVE, statements: [statement] };
        expect(readSave(structuredClone(writeSave(save)))).toEqual({ status: 'found', save });
      }
    }
  });

  it('holds no text for the player, so that it fits every language (AC-APP-007.4)', () => {
    // Everything there can be a line for: each mission, with flares and losses.
    const statements = (Object.keys(DIALOGUE) as TutorialMission[]).map((mission, index) =>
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
    const saved = strings(writeSave({ ...SAVE, statements }));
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

  it('reads a save of version 0.3.0, whose statements hold words (AC-SAV-001.7)', () => {
    const { version, ...save } = oldSave;
    expect(version).toBe(1);
    expect(readSave(oldSave)).toEqual({ status: 'found', save });
  });

  it.each<[string, unknown]>([
    ['a newer version', stored({ version: SAVE_VERSION + 1 })],
    ['a version that never was', stored({ version: 0 })],
    ['no version', stored({ version: undefined })],
    ['null', null],
    ['text', 'save'],
    ['a list', []],
    ['an empty object', {}],
    ['an unknown mission', stored({ nextMission: 'nowhere' })],
    ['a name every object has', stored({ nextMission: 'toString' })],
    ['no next mission', stored({ nextMission: undefined })],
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
    ['a briefing seen "yes"', stored({ briefingSeen: 'yes' })],
  ])("can't read %s", (_, data) => {
    expect(readSave(data)).toEqual({ status: 'unreadable' });
  });
});
