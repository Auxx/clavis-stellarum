import { TestBed } from '@angular/core/testing';
import { ARRIVAL_FEE } from '../../game/scenarios/arrival-fee';
import type { Scenario } from '../../game/scenarios/scenario';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { UNIT_GALLERY } from '../../game/scenarios/unit-gallery';
import type { TutorialMission } from '../../game/story/dialogue';
import { type Statement, statementOf } from '../../game/story/statement';
import { VALUES } from '../../game/values';
import { Campaign, CAMPAIGN_SCENARIOS, practiceScenario } from './campaign';
import { type CampaignSave, writeSave } from './save';
import { SAVE_STORAGE } from './save-store';
import oldSave from './testing/save-0.3.0.json';

const { openingBalance } = VALUES.statements;

function billOf(mission: TutorialMission, oldBalance: number): Statement {
  return statementOf(mission, oldBalance, {
    outcome: 'won',
    ticks: 1200,
    flares: 0,
    unitsLost: 0,
    enemiesDestroyed: 0,
  });
}

const FIRST_BILL = billOf('arrivalFee', openingBalance);
const SECOND_BILL = billOf('firstInstalment', FIRST_BILL.newBalance);

const AFTER_FIRST: CampaignSave = {
  nextMission: 'firstInstalment',
  statements: [FIRST_BILL],
  conversationsRead: ['dietz'],
  briefingSeen: false,
};
const AFTER_LAST: CampaignSave = {
  nextMission: null,
  statements: [FIRST_BILL, SECOND_BILL, billOf('foundation', SECOND_BILL.newBalance)],
  conversationsRead: [],
  briefingSeen: false,
};

/** Every mission of the story, also those that aren't in the game yet. */
const ALL: Record<TutorialMission, Scenario> = {
  arrivalFee: ARRIVAL_FEE,
  firstInstalment: { ...ARRIVAL_FEE, name: 'second' },
  foundation: { ...ARRIVAL_FEE, name: 'third' },
};

/** Opens the game, as after loading the page. */
async function visit(stored: { data: unknown }, scenarios?: Partial<typeof ALL>) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      {
        provide: SAVE_STORAGE,
        useValue: {
          read: () => Promise.resolve(stored.data),
          write: (data: unknown) => Promise.resolve(void (stored.data = data)),
        },
      },
      ...(scenarios ? [{ provide: CAMPAIGN_SCENARIOS, useValue: scenarios }] : []),
    ],
  });
  const campaign = TestBed.inject(Campaign);
  const loaded = () => vi.waitFor(() => expect(campaign.saved()).toBeDefined());
  await loaded();
  /** Where the player is, with the name of what is played. */
  const where = () => {
    const place = campaign.place();
    return place.at === 'mission' ? place.scenario.name : place.at;
  };
  return { campaign, loaded, where };
}

type Visit = Awaited<ReturnType<typeof visit>>;

/** Lets what was saved arrive. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('Campaign', () => {
  /** How to get to a place, from the start screen. */
  const TO: Record<string, { save?: CampaignSave; go: (campaign: Campaign) => void }> = {
    'the start screen': { go: () => undefined },
    'the start screen with a save': { save: AFTER_FIRST, go: () => undefined },
    'the briefing of mission 1': { go: (campaign) => campaign.startNew() },
    'mission 1': {
      go: (campaign) => {
        campaign.startNew();
        campaign.startMission();
      },
    },
    'mission 1 of a new campaign beside a save': {
      save: AFTER_FIRST,
      go: (campaign) => {
        campaign.startNew();
        campaign.startMission();
      },
    },
    'the statement of mission 1': {
      go: (campaign) => {
        campaign.startNew();
        campaign.startMission();
        campaign.won(FIRST_BILL);
      },
    },
    'the hub': { save: AFTER_FIRST, go: (campaign) => campaign.resume() },
    'mission 2': {
      save: AFTER_FIRST,
      go: (campaign) => {
        campaign.resume();
        campaign.startMission();
      },
    },
    'the statement of mission 2': {
      save: AFTER_FIRST,
      go: (campaign) => {
        campaign.resume();
        campaign.startMission();
        campaign.won(SECOND_BILL);
      },
    },
    'the statement of mission 3': {
      save: { ...AFTER_LAST, nextMission: 'foundation', statements: [FIRST_BILL, SECOND_BILL] },
      go: (campaign) => {
        campaign.resume();
        campaign.startMission();
        campaign.won(billOf('foundation', SECOND_BILL.newBalance));
      },
    },
    'the hub after mission 3': { save: AFTER_LAST, go: (campaign) => campaign.resume() },
    'the practice battle': { go: (campaign) => campaign.practise(TEST_MISSION) },
    'the practice battle with a save': {
      save: AFTER_FIRST,
      go: (campaign) => campaign.practise(TEST_MISSION),
    },
  };

  type Step = 'startNew' | 'resume' | 'startMission' | 'restart' | 'leaveMission' | 'toStart';

  // Leaving is one step, from the pause menu, from the result of a loss and from a statement.
  it.each<[from: string, step: Step, to: string]>([
    ['the start screen', 'startNew', 'briefing'],
    ['the start screen', 'resume', 'start'],
    ['the start screen with a save', 'resume', 'hub'],
    ['the start screen with a save', 'startNew', 'briefing'],
    ['the briefing of mission 1', 'startMission', 'arrival-fee'],
    ['the briefing of mission 1', 'toStart', 'start'],
    ['mission 1', 'restart', 'arrival-fee'],
    ['mission 1', 'leaveMission', 'briefing'],
    ['mission 1 of a new campaign beside a save', 'leaveMission', 'briefing'],
    ['the statement of mission 1', 'leaveMission', 'hub'],
    ['the hub', 'startMission', 'second'],
    ['the hub', 'toStart', 'start'],
    ['mission 2', 'restart', 'second'],
    ['mission 2', 'leaveMission', 'hub'],
    ['the statement of mission 2', 'leaveMission', 'hub'],
    ['the statement of mission 3', 'leaveMission', 'hub'],
    ['the hub after mission 3', 'startMission', 'hub'],
    ['the hub after mission 3', 'toStart', 'start'],
    ['the practice battle', 'restart', TEST_MISSION.name],
    ['the practice battle', 'leaveMission', 'start'],
    ['the practice battle with a save', 'leaveMission', 'start'],
  ])('leads from %s by %s to %s (REQ-STO-001)', async (from, step, to) => {
    const way = TO[from];
    if (!way) throw new Error(`no way to ${from}`);
    const data = way.save && writeSave(way.save);
    const { campaign, where } = await visit({ data }, ALL);
    way.go(campaign);
    const before = campaign.place();
    campaign[step]();
    expect(where()).toBe(to);
    if (step === 'restart') expect(campaign.place()).not.toBe(before);
  });

  it('goes on to the next mission after each, with the debt so far (AC-STO-001.2)', async () => {
    const { campaign, where } = await visit({ data: undefined }, ALL);
    campaign.startNew();
    let balance: number = openingBalance;
    for (const mission of ['arrivalFee', 'firstInstalment', 'foundation'] as const) {
      expect(campaign.next()).toBe(mission);
      expect(campaign.briefingSeen()).toBe(false);
      campaign.startMission();
      expect(where()).toBe(ALL[mission].name);
      expect(campaign.place()).toMatchObject({ balance });
      const bill = billOf(mission, balance);
      campaign.won(bill);
      balance = bill.newBalance;
      campaign.leaveMission();
      expect(campaign.lastWon()).toBe(mission);
    }
    // The hub stays open, with no next mission (AC-STO-001.5).
    expect(campaign.next()).toBeUndefined();
    expect(where()).toBe('hub');
  });

  it('keeps everything after a loss (AC-STO-001.3)', async () => {
    const { campaign } = await visit({ data: writeSave(AFTER_FIRST) }, ALL);
    campaign.resume();
    campaign.startMission();
    campaign.leaveMission();
    expect(campaign.next()).toBe('firstInstalment');
    expect(campaign.lastWon()).toBe('arrivalFee');
  });

  it('remembers a briefing that was seen to the end once (AC-HUB-003.2)', async () => {
    const stored = { data: undefined as unknown };
    let { campaign } = await visit(stored, ALL);
    campaign.startNew();
    campaign.startMission();
    campaign.leaveMission();
    expect(campaign.briefingSeen()).toBe(true);
    // A new campaign tells it anew.
    campaign.startNew();
    expect(campaign.briefingSeen()).toBe(false);

    stored.data = writeSave(AFTER_FIRST);
    ({ campaign } = await visit(stored, ALL));
    campaign.resume();
    expect(campaign.briefingSeen()).toBe(false);
    campaign.startMission();
    await settle();
    // Also after a reload, which leads back to before the mission (AC-SAV-001.4).
    ({ campaign } = await visit(stored, ALL));
    campaign.resume();
    expect(campaign.briefingSeen()).toBe(true);
    expect(campaign.next()).toBe('firstInstalment');
  });

  describe('saving (REQ-SAV-001)', () => {
    it('saves when a mission is won, before anything else is pressed (AC-SAV-001.1)', async () => {
      const stored = { data: undefined as unknown };
      const { campaign } = await visit(stored, ALL);
      campaign.startNew();
      campaign.startMission();
      await settle();
      expect(stored.data).toBeUndefined();
      campaign.won(FIRST_BILL);
      await settle();
      expect(stored.data).toEqual(
        writeSave({ ...AFTER_FIRST, conversationsRead: [], briefingSeen: false }),
      );
    });

    it('starts over with conversations and the briefing after each mission (AC-SAV-001.2)', async () => {
      const stored = { data: writeSave({ ...AFTER_FIRST, briefingSeen: true }) };
      const { campaign } = await visit(stored, ALL);
      campaign.resume();
      campaign.startMission();
      campaign.won(SECOND_BILL);
      await settle();
      expect(stored.data).toEqual(
        writeSave({
          nextMission: 'foundation',
          statements: [FIRST_BILL, SECOND_BILL],
          conversationsRead: [],
          briefingSeen: false,
        }),
      );
    });

    it('saves each conversation once (AC-SAV-001.1)', async () => {
      const stored = { data: writeSave(AFTER_FIRST) };
      const { campaign } = await visit(stored, ALL);
      campaign.resume();
      for (const person of ['roux', 'dietz', 'roux'] as const) campaign.talked(person);
      await settle();
      expect(stored.data).toEqual(
        writeSave({ ...AFTER_FIRST, conversationsRead: ['dietz', 'roux'] }),
      );
    });

    it('leaves the old save until mission 1 of the new campaign is won (AC-SAV-002.3)', async () => {
      const old = writeSave(AFTER_LAST);
      const stored = { data: old };
      const { campaign, loaded } = await visit(stored, ALL);
      campaign.startNew();
      campaign.startMission();
      campaign.leaveMission();
      campaign.toStart();
      await loaded();
      expect(stored.data).toBe(old);
      expect(campaign.saved()).toEqual({ status: 'found', save: AFTER_LAST });
      campaign.startNew();
      campaign.startMission();
      campaign.won(FIRST_BILL);
      await settle();
      expect(stored.data).toEqual(writeSave({ ...AFTER_FIRST, conversationsRead: [] }));
    });

    it('never changes the save for a practice battle (AC-SAV-002.4)', async () => {
      const old = writeSave(AFTER_FIRST);
      const stored = { data: old };
      const { campaign } = await visit(stored, ALL);
      // A story mission that is played for development too.
      campaign.practise(ARRIVAL_FEE);
      campaign.won(FIRST_BILL);
      campaign.leaveMission();
      await settle();
      expect(stored.data).toBe(old);
      expect(campaign.place()).toEqual({ at: 'start' });
    });
  });

  it('names what a save goes on with (AC-SAV-002.1)', async () => {
    const next = async (save: CampaignSave) =>
      (await visit({ data: writeSave(save) }, ALL)).campaign.savedNext();
    expect(await next(AFTER_FIRST)).toBe('firstInstalment');
    expect(await next(AFTER_LAST)).toBeUndefined();
  });

  it('continues a save of version 0.3.0, and saves it again (AC-SAV-001.6)', async () => {
    const stored: { data: unknown } = { data: oldSave };
    const { campaign } = await visit(stored, ALL);
    campaign.resume();
    expect(campaign.next()).toBe('foundation');
    expect(campaign.lastWon()).toBe('firstInstalment');
    expect(campaign.balance()).toBe(416_605);
    expect(campaign.conversationsRead()).toEqual(['roux']);
    expect(campaign.briefingSeen()).toBe(true);
    campaign.startMission();
    const bill = billOf('foundation', campaign.balance());
    campaign.won(bill);
    await settle();
    const again = (await visit(stored, ALL)).campaign;
    again.resume();
    expect(again.balance()).toBe(bill.newBalance);
  });

  it("can't continue a save that can't be read (AC-SAV-001.6)", async () => {
    const stored = { data: 'broken' };
    const { campaign, where } = await visit(stored, ALL);
    campaign.resume();
    expect(where()).toBe('start');
    expect(stored.data).toBe('broken');
  });

  describe('while missions are missing', () => {
    async function endWithTheFirst(): Promise<{ stored: { data: unknown }; end: Visit }> {
      const stored = { data: undefined as unknown };
      const end = await visit(stored, { arrivalFee: ARRIVAL_FEE });
      end.campaign.startNew();
      end.campaign.startMission();
      end.campaign.won(FIRST_BILL);
      end.campaign.leaveMission();
      await settle();
      return { stored, end };
    }

    it('ends after the last one there is', async () => {
      const { campaign, where } = (await endWithTheFirst()).end;
      expect(campaign.next()).toBeUndefined();
      campaign.startMission();
      expect(where()).toBe('hub');
    });

    it('goes on from the same save once the next one is there', async () => {
      const { stored } = await endWithTheFirst();
      const { campaign } = await visit(stored, ALL);
      campaign.resume();
      expect(campaign.next()).toBe('firstInstalment');
    });
  });

  it('has mission 1 in the game', async () => {
    const { campaign, where } = await visit({ data: undefined });
    campaign.startNew();
    campaign.startMission();
    expect(where()).toBe('arrival-fee');
  });
});

describe('practiceScenario', () => {
  it('is the test mission, unless the address names a development scenario', () => {
    expect(practiceScenario('')).toBe(TEST_MISSION);
    expect(practiceScenario('?scenario=unit-gallery')).toBe(UNIT_GALLERY);
    expect(practiceScenario('?scenario=nothing')).toBe(TEST_MISSION);
    expect(practiceScenario('?scenario=constructor')).toBe(TEST_MISSION);
  });
});
