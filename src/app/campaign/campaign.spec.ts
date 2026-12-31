import { TestBed } from '@angular/core/testing';
import { ARRIVAL_FEE } from '../../game/scenarios/arrival-fee';
import { RUN_ON_THE_BANK } from '../../game/scenarios/run-on-the-bank';
import type { Scenario } from '../../game/scenarios/scenario';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import type { CampaignMission } from '../../game/campaign/missions';
import { HUB_BUILDINGS, NO_OFFERS } from '../../game/campaign/visit';
import type { StoryMission } from '../../game/story/dialogue';
import { type Statement, statementOf } from '../../game/story/statement';
import { VALUES } from '../../game/values';
import { Campaign, CAMPAIGN_SCENARIOS } from './campaign';
import { type CampaignSave, NEW_SAVE, SAVE_VERSION, type SavedStatement, writeSave } from './save';
import { SAVE_STORAGE, SaveStore } from './save-store';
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

const { openingBalance } = VALUES.statements;

function billOf(
  mission: StoryMission,
  oldBalance: number,
  version: Parameters<typeof statementOf>[3] = {},
): Statement {
  const result = { ticks: 1200, flares: 0, unitsLost: 0, enemiesDestroyed: 0 };
  return statementOf(mission, oldBalance, { outcome: 'won', ...result }, version);
}

const FIRST_BILL = billOf('arrivalFee', openingBalance);
const SECOND_BILL = billOf('firstInstalment', FIRST_BILL.newBalance);

const AFTER_FIRST: CampaignSave = {
  ...NEW_SAVE,
  statements: [FIRST_BILL],
  conversationsRead: ['dietz'],
};
const AFTER_SECOND: CampaignSave = { ...NEW_SAVE, statements: [FIRST_BILL, SECOND_BILL] };
const THIRD_BILL = billOf('foundation', SECOND_BILL.newBalance);
const AFTER_THIRD: CampaignSave = {
  ...NEW_SAVE,
  statements: [FIRST_BILL, SECOND_BILL, THIRD_BILL],
};

const scenarioOf = (story: CampaignMission, name: string, harder = false): Scenario => ({
  ...ARRIVAL_FEE,
  name,
  story,
  ...(harder && { harder }),
});
/** The missions of the tutorial. */
const TUTORIAL = [
  ARRIVAL_FEE,
  scenarioOf('firstInstalment', 'second'),
  scenarioOf('foundation', 'third'),
];
/** Every mission of the story, also those that aren't in the game yet. */
const ALL = [
  ...TUTORIAL,
  scenarioOf('hotEdge', 'hot'),
  scenarioOf('hotEdge', 'hot, harder', true),
  scenarioOf('darkEdge', 'dark'),
  scenarioOf('darkEdge', 'dark, harder', true),
  scenarioOf('collateral', 'tower'),
];
/** The missions of the choice of mission 6 too. */
const WITH_SIXTH = [
  ...ALL,
  scenarioOf('collateral', 'tower, harder', true),
  scenarioOf('hostileTakeover', 'pumps'),
  scenarioOf('runOnTheBank', 'city'),
];
/** Those of missions 7 and 8 too. */
const WITH_EIGHTH = [
  ...WITH_SIXTH,
  scenarioOf('hostileTakeover', 'pumps, harder', true),
  scenarioOf('runOnTheBank', 'city, harder', true),
  scenarioOf('assetRecovery', 'workers'),
  scenarioOf('assetRecovery', 'workers, harder', true),
  scenarioOf('bigStrike', 'deposit'),
  scenarioOf('shortSupply', 'harvesters'),
];
/** Both of mission 9 too, of which Through the gardens has no dialogue yet. */
const WITH_NINTH = [
  ...WITH_EIGHTH,
  scenarioOf('shockTreatment', 'great flares'),
  scenarioOf('throughTheGardens', 'gardens'),
];
/** The bill of a mission that has no charges yet. */
const laterBill = (mission: CampaignMission): SavedStatement => ({ ...THIRD_BILL, mission });

/** Opens the game, as after loading the page. */
async function visit(stored: { data: unknown }, scenarios?: readonly Scenario[]) {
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

/** Opens the game with this save and all its missions, and goes on. */
async function openedAt(data: unknown) {
  const stored = { data };
  const opened = await visit(stored);
  opened.campaign.resume();
  return { ...opened, stored };
}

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
        campaign.won(FIRST_BILL, []);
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
        campaign.won(SECOND_BILL, []);
      },
    },
    'the statement of mission 3': {
      save: AFTER_SECOND,
      go: (campaign) => {
        campaign.resume();
        campaign.startMission();
        campaign.won(THIRD_BILL, []);
      },
    },
    'the hub after mission 3': { save: AFTER_THIRD, go: (campaign) => campaign.resume() },
    'the artwork': { go: (campaign) => campaign.showArtwork() },
    'the practice battle': { go: (campaign) => campaign.practise(TEST_MISSION) },
    'the practice battle with a save': {
      save: AFTER_FIRST,
      go: (campaign) => campaign.practise(TEST_MISSION),
    },
  };

  type Step =
    'showArtwork' | 'startNew' | 'resume' | 'startMission' | 'restart' | 'leaveMission' | 'toStart';

  // Leaving is one step, from the pause menu, from the result of a loss and from a statement.
  it.each<[from: string, step: Step, to: string]>([
    ['the start screen', 'startNew', 'briefing'],
    ['the start screen', 'resume', 'start'],
    ['the start screen', 'showArtwork', 'artwork'],
    ['the artwork', 'toStart', 'start'],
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
    const { campaign, where } = await visit({ data }, TUTORIAL);
    way.go(campaign);
    const before = campaign.place();
    campaign[step]();
    expect(where()).toBe(to);
    if (step === 'restart') expect(campaign.place()).not.toBe(before);
  });

  it('goes on to the next mission after each, with the debt so far (AC-STO-001.2)', async () => {
    const { campaign, where } = await visit({ data: undefined }, TUTORIAL);
    campaign.startNew();
    let balance: number = openingBalance;
    for (const [index, mission] of (
      ['arrivalFee', 'firstInstalment', 'foundation'] as const
    ).entries()) {
      expect(campaign.next()).toBe(mission);
      expect(campaign.briefingsSeen()).toEqual([]);
      campaign.startMission();
      expect(where()).toBe(TUTORIAL[index]?.name);
      expect(campaign.place()).toMatchObject({ balance });
      const bill = billOf(mission, balance);
      campaign.won(bill, []);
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
    expect(campaign.briefingsSeen()).toEqual(['arrivalFee']);
    // A new campaign tells it anew.
    campaign.startNew();
    expect(campaign.briefingsSeen()).toEqual([]);

    stored.data = writeSave(AFTER_FIRST);
    ({ campaign } = await visit(stored, ALL));
    campaign.resume();
    expect(campaign.briefingsSeen()).toEqual([]);
    campaign.startMission();
    await settle();
    // Also after a reload, which leads back to before the mission (AC-SAV-001.4).
    ({ campaign } = await visit(stored, ALL));
    campaign.resume();
    expect(campaign.briefingsSeen()).toEqual(['firstInstalment']);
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
      campaign.won(FIRST_BILL, []);
      await settle();
      expect(stored.data).toEqual(writeSave({ ...AFTER_FIRST, conversationsRead: [] }));
    });

    it('starts over with conversations and the briefing after each mission (AC-SAV-001.2)', async () => {
      const stored = { data: writeSave({ ...AFTER_FIRST, briefingsSeen: ['firstInstalment'] }) };
      const { campaign } = await visit(stored, ALL);
      campaign.resume();
      campaign.startMission();
      campaign.won(SECOND_BILL, []);
      await settle();
      expect(stored.data).toEqual(writeSave(AFTER_SECOND));
    });

    it('asks to keep the data for good when mission 1 is won, and only then (AC-OFF-003.4)', async () => {
      const { campaign } = await visit({ data: undefined }, ALL);
      const keep = vi.spyOn(TestBed.inject(SaveStore), 'keepForGood').mockResolvedValue();
      campaign.practise(TEST_MISSION);
      campaign.won(FIRST_BILL, []);
      campaign.startNew();
      campaign.startMission();
      expect(keep).not.toHaveBeenCalled();
      campaign.won(FIRST_BILL, []);
      expect(keep).toHaveBeenCalledTimes(1);
      campaign.leaveMission();
      campaign.startMission();
      campaign.won(SECOND_BILL, []);
      expect(keep).toHaveBeenCalledTimes(1);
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
      const old = writeSave(AFTER_THIRD);
      const stored = { data: old };
      const { campaign, loaded } = await visit(stored, ALL);
      campaign.startNew();
      campaign.startMission();
      campaign.leaveMission();
      campaign.toStart();
      await loaded();
      expect(stored.data).toBe(old);
      expect(campaign.saved()).toEqual({ status: 'found', save: AFTER_THIRD });
      campaign.startNew();
      campaign.startMission();
      campaign.won(FIRST_BILL, []);
      await settle();
      expect(stored.data).toEqual(writeSave({ ...AFTER_FIRST, conversationsRead: [] }));
    });

    it('never changes the save for a practice battle (AC-SAV-002.4)', async () => {
      const old = writeSave(AFTER_FIRST);
      const stored = { data: old };
      const { campaign } = await visit(stored, ALL);
      // A story mission that is played for development too.
      campaign.practise(ARRIVAL_FEE, ['strongerWalls']);
      expect(campaign.place()).toMatchObject({ bonuses: ['strongerWalls'], practice: true });
      campaign.won(FIRST_BILL, []);
      campaign.leaveMission();
      await settle();
      expect(stored.data).toBe(old);
      expect(campaign.place()).toEqual({ at: 'start' });
    });
  });

  describe('importing a save (AC-SAV-003.5)', () => {
    it.each(['the start screen', 'the start screen with a save', 'the hub'])(
      'takes the place of what was saved, and the start screen offers it, from %s',
      async (from) => {
        const way = TO[from];
        if (!way) throw new Error(`no way to ${from}`);
        const stored = { data: way.save && writeSave(way.save) };
        const { campaign, where } = await visit(stored, ALL);
        way.go(campaign);
        await campaign.importSave(AFTER_SECOND);
        expect(where()).toBe('start');
        // At once, so that the buttons of the start screen don't go away and come back.
        expect(campaign.saved()).toEqual({ status: 'found', save: AFTER_SECOND });
        expect(campaign.savedMissions().map(({ mission }) => mission)).toEqual(['foundation']);
        expect(stored.data).toEqual(writeSave(AFTER_SECOND));
        campaign.resume();
        expect(campaign.lastWon()).toBe('firstInstalment');
      },
    );

    it('asks anew about going on without a choice, after as many missions (AC-HUB-005.3)', async () => {
      const { campaign } = await visit({ data: writeSave(AFTER_SECOND) }, ALL);
      campaign.resume();
      campaign.warn();
      expect(campaign.warned()).toBe(true);
      await campaign.importSave({ ...AFTER_SECOND, conversationsRead: ['roux'] });
      campaign.resume();
      expect(campaign.warned()).toBe(false);
    });

    it('leaves the player where they went while it was stored', async () => {
      const { campaign, where } = await visit({ data: writeSave(AFTER_FIRST) }, ALL);
      const importing = campaign.importSave(AFTER_SECOND);
      campaign.resume();
      campaign.startMission();
      await importing;
      expect(where()).toBe('third');
    });

    it('is offered also when the start screen was still loading the save before', async () => {
      const { campaign } = await visit({ data: writeSave(AFTER_FIRST) }, ALL);
      campaign.toStart();
      await campaign.importSave(AFTER_SECOND);
      await settle();
      expect(campaign.saved()).toEqual({ status: 'found', save: AFTER_SECOND });
    });

    it('is refused in a mission, which would go on in a campaign that is gone (AC-SAV-003.6)', async () => {
      const stored = { data: writeSave(AFTER_FIRST) };
      const { campaign, where } = await visit(stored, ALL);
      campaign.resume();
      campaign.startMission();
      await settle();
      const before = stored.data;
      await campaign.importSave(AFTER_THIRD);
      expect(where()).toBe('second');
      expect(stored.data).toBe(before);
    });
  });

  it('names what a save goes on with (AC-SAV-002.1)', async () => {
    const next = async (save: CampaignSave, scenarios: readonly Scenario[]) =>
      (await visit({ data: writeSave(save) }, scenarios)).campaign
        .savedMissions()
        .map(({ mission }) => mission);
    expect(await next(AFTER_FIRST, ALL)).toEqual(['firstInstalment']);
    expect(await next(AFTER_THIRD, ALL)).toEqual(['hotEdge', 'darkEdge']);
    expect(await next(AFTER_THIRD, TUTORIAL)).toEqual([]);
  });

  // Written by the code of 0.3.0.
  it.each([
    [1, afterMission1, 412_090, ['firstInstalment'], []],
    [2, afterMission2, 416_605, ['foundation'], ['flareProtection', 'strongerWalls']],
    [3, afterMission3, 436_475, ['hotEdge', 'darkEdge'], ['flareProtection', 'strongerWalls']],
  ])(
    'continues what 0.3.0 saved after mission %i, in the right visit (AC-SAV-001.7, AC-HUB-006.6)',
    async (_, old, debt, missions, research) => {
      const stored: { data: unknown } = { data: old };
      const { campaign, where } = await visit(stored, ALL);
      campaign.resume();
      expect(where()).toBe('hub');
      expect(campaign.balance()).toBe(debt);
      expect(campaign.missions().map(({ mission }) => mission)).toEqual(missions);
      expect(campaign.offers().research).toEqual(research);
      expect(campaign.research()).toEqual([]);
      await settle();
      // Nothing is written until the game saves anyway.
      expect(stored.data).toBe(old);
      campaign.startMission();
      campaign.won(laterBill(campaign.next() ?? 'arrivalFee'), []);
      await settle();
      const again = (await visit(stored, ALL)).campaign;
      again.resume();
      expect(again.balance()).toBe(THIRD_BILL.newBalance);
      expect(stored.data).toHaveProperty('version', SAVE_VERSION);
    },
  );

  describe('a save of 0.5.0 (AC-SAV-001.8)', () => {
    const resumed = async (data: unknown, scenarios = WITH_SIXTH) => {
      const stored = { data };
      const { campaign } = await visit(stored, scenarios);
      campaign.resume();
      return { campaign, stored };
    };

    it('goes on in its visit after mission 4, which offers the bar and an upgrade at once (AC-HUB-011.1)', async () => {
      const { campaign, stored } = await resumed(afterMission4);
      expect(campaign.visit()).toEqual({ ...afterMission4.visit, upgrade: null, rebuild: null });
      expect(campaign.offers().buildings).toEqual(['workshop', 'market', 'bar']);
      expect(campaign.offers().upgrades).toEqual(['clinic']);
      expect(campaign.boosts().implantTuning).toBe('implantTuning');
      campaign.chooseBuilding('bar');
      await settle();
      expect(stored.data).toMatchObject({
        version: SAVE_VERSION,
        visit: { building: 'bar', upgrade: null },
      });
      campaign.chooseUpgrade('clinic');
      await settle();
      expect(stored.data).toMatchObject({ visit: { building: null, upgrade: 'clinic' } });
      expect((await resumed(stored.data)).campaign.visit().upgrade).toBe('clinic');
    });

    it.each([
      ['Collateral', afterCollateral, ['hostileTakeover', 'runOnTheBank']],
      ['the harder edge', afterHarderEdge, ['hostileTakeover', 'collateral']],
    ])('goes on after %s with mission 6', async (_, old, missions) => {
      const { campaign } = await resumed(old);
      expect(campaign.missions().map(({ mission }) => mission)).toEqual(missions);
      const { research, buildings, upgrades, miniGames } = campaign.offers();
      expect(research).toEqual(['sharperInfantry', 'largerLoads', 'fasterPumps']);
      expect(buildings).toEqual(['workshop', 'bar']);
      expect(upgrades).toEqual(['clinic', 'market']);
      expect(miniGames).toEqual(['supplyHack', 'implantTuning']);
    });

    it('offers nothing after mission 5 if no mission 6 is in the game (AC-HUB-005.6)', async () => {
      const { campaign, stored } = await resumed(afterCollateral, ALL);
      expect(campaign.missions()).toEqual([]);
      expect(campaign.offers()).toEqual(NO_OFFERS);
      // The visit is still there for a later version.
      expect((await resumed(stored.data)).campaign.offers()).not.toEqual(NO_OFFERS);
    });

    it('saves what mission 6 damaged, and offers nothing while no mission 7 is in the game (AC-HUB-012.1, 005.6)', async () => {
      for (const [mission, destroyed, damaged] of [
        ['runOnTheBank', ['market'], ['market']],
        ['runOnTheBank', [], []],
        ['hostileTakeover', [], ['clinic']],
      ] as const) {
        const { campaign, stored } = await resumed(afterCollateral);
        campaign.chooseUpgrade('clinic');
        campaign.startMission(mission);
        campaign.won(laterBill(mission), destroyed);
        await settle();
        const again = (await resumed(stored.data)).campaign;
        expect(again.damaged()).toEqual(damaged);
        expect(again.upgrades()).toEqual(['clinic']);
        // The stronger boost of an upgrade, unless it is damaged (AC-HUB-010.3, 012.3).
        const isDamaged = again.damaged().includes('clinic');
        const boost = isDamaged ? 'implantTuning' : 'strongerImplantTuning';
        expect(again.boosts()).toMatchObject({ supplyHack: 'supplyHack', implantTuning: boost });
        expect(again.missions()).toEqual([]);
        expect(again.offers()).toEqual(NO_OFFERS);
        expect(again.visit()).toEqual(NEW_SAVE.visit);
      }
    });
  });

  describe('a save of 0.6.0 (AC-SAV-001.9, AC-HUB-013.7)', () => {
    const resumed = async (data: unknown, scenarios?: readonly Scenario[]) => {
      const stored = { data };
      const { campaign, where } = await visit(stored, scenarios);
      campaign.resume();
      return { campaign, stored, where };
    };

    it.each([
      ['Hostile takeover', afterTakeover, ['assetRecovery', 'runOnTheBank'], ['clinic']],
      ['Run on the bank', afterBank, ['assetRecovery', 'hostileTakeover'], ['market']],
      ['the harder Collateral', afterHarderCollateral, ['runOnTheBank', 'hostileTakeover'], []],
    ])('goes on after %s, and offers to rebuild at once', async (_, old, missions, damaged) => {
      const { campaign } = await resumed(old, WITH_EIGHTH);
      expect(campaign.missions().map(({ mission }) => mission)).toEqual(missions);
      expect(campaign.damaged()).toEqual(damaged);
      // The other one of the two (D-5.27).
      expect(campaign.atRisk()).toBe(damaged[0] === 'clinic' ? 'market' : 'clinic');
      expect(campaign.offers().rebuilds).toEqual(damaged);
      expect(campaign.offers().buildings).toEqual(['workshop', 'bar']);
      expect(campaign.visit()).toEqual(NEW_SAVE.visit);
    });

    it('saves what is rebuilt, which can be changed, and is whole after the next mission', async () => {
      const { campaign, stored } = await resumed(afterTakeover, WITH_EIGHTH);
      campaign.chooseBuilding('bar');
      campaign.chooseRebuild('clinic');
      await settle();
      const { campaign: again, stored: after, where } = await resumed(stored.data, WITH_EIGHTH);
      expect(again.visit()).toEqual({ ...NEW_SAVE.visit, rebuild: 'clinic' });
      expect(again.boosts().implantTuning).toBe('implantTuning');
      again.startMission('runOnTheBank');
      expect(where()).toBe('city, harder');
      // Not there yet (AC-HUB-013.3).
      expect(again.place()).toMatchObject({ hubBuildings: ['market'] });
      again.won(laterBill('runOnTheBank'), []);
      await settle();
      const last = (await resumed(after.data, WITH_EIGHTH)).campaign;
      expect(last.damaged()).toEqual([]);
      expect(last.buildings()).toEqual(['clinic', 'market']);
      expect(last.boosts().implantTuning).toBe('strongerImplantTuning');
    });

    it('goes on until mission 8, after which nothing is offered while no mission 9 is in the game (AC-HUB-005.6)', async () => {
      const { campaign, stored } = await resumed(afterTakeover, WITH_EIGHTH);
      for (const mission of ['assetRecovery', 'bigStrike'] as const) {
        campaign.startMission(mission);
        campaign.won(laterBill(mission), []);
        campaign.leaveMission();
      }
      await settle();
      const again = await resumed(stored.data, WITH_EIGHTH);
      expect(again.where()).toBe('hub');
      expect(again.campaign.wonMissions()).toHaveLength(8);
      expect(again.campaign.missions()).toEqual([]);
      expect(again.campaign.offers()).toEqual(NO_OFFERS);
      expect(again.campaign.damaged()).toEqual(['clinic', 'market']);
      again.campaign.chooseRebuild('clinic');
      expect(await again.campaign.startMiniGame('supplyHack')).toBe(false);
      expect(again.campaign.visit()).toEqual(NEW_SAVE.visit);
      expect(again.stored.data).toMatchObject({ visit: NEW_SAVE.visit });
    });

    it('is not offered a harder version that is not in the game, although it has dialogue', async () => {
      const { campaign } = await resumed(afterHarderCollateral, WITH_SIXTH);
      // Run on the bank is new here, and Hostile takeover is harder.
      expect(campaign.missions()).toEqual([{ mission: 'runOnTheBank', harder: false }]);
      const after = (await resumed(afterTakeover, WITH_SIXTH)).campaign;
      expect(after.missions()).toEqual([]);
      expect(after.offers()).toEqual(NO_OFFERS);
    });
  });

  describe('a save of 0.7.0 (AC-SAV-001.10)', () => {
    const resumed = async (data: unknown, scenarios: readonly Scenario[] = WITH_NINTH) => {
      const stored = { data };
      const { campaign, where } = await visit(stored, scenarios);
      campaign.resume();
      return { campaign, stored, where };
    };
    const BOTH = [
      { mission: 'shockTreatment', harder: false },
      { mission: 'throughTheGardens', harder: false },
    ];

    it.each([
      [
        'The big strike',
        afterStrike,
        { research: 'tougherVehicles', build: 'workshop', rebuilds: ['market'] },
      ],
      [
        'Short supply',
        afterSupply,
        { research: 'productivePlants', build: 'market', rebuilds: ['clinic'] },
      ],
      [
        'Asset recovery',
        afterNewRecovery,
        { research: 'strongerTurrets', build: 'bar', rebuilds: [] },
      ],
      [
        'the harder Asset recovery',
        afterHarderRecovery,
        // Everything that its buildings give is researched.
        { research: null, build: 'workshop', rebuilds: ['bar'] },
      ],
      [
        'the harder Run on the bank',
        afterHarderBank,
        { research: 'sharperInfantry', build: 'bar', rebuilds: ['market', 'workshop'] },
      ],
    ] as const)(
      'offers mission 9, research, a build and a mini game at once after %s',
      async (_, old, { research, build, rebuilds }) => {
        const { campaign, stored } = await resumed(old);
        expect(campaign.missionNumber()).toBe(9);
        expect(campaign.missions()).toEqual(BOTH);
        expect(campaign.offers().rebuilds).toEqual(rebuilds);
        expect(campaign.offers().research.length > 0).toBe(research !== null);
        if (research) campaign.chooseResearch(research);
        campaign.chooseBuilding(build);
        expect(await campaign.startMiniGame('supplyHack')).toBe(true);
        campaign.winMiniGame();
        await settle();
        const again = (await resumed(stored.data)).campaign;
        expect(again.visit()).toEqual({
          ...NEW_SAVE.visit,
          research,
          building: build,
          miniGame: { game: 'supplyHack', won: true },
        });
        expect(again.missions()).toEqual(BOTH);
      },
    );

    it.each(['shockTreatment', 'throughTheGardens'] as const)(
      'ends after %s, with the visit still open in the save (AC-HUB-005.6)',
      async (mission) => {
        const { campaign, stored } = await resumed(afterStrike);
        campaign.chooseRebuild('market');
        campaign.startMission(mission);
        expect(campaign.place()).toMatchObject({ missionNumber: 9, practice: false });
        campaign.won(laterBill(mission), []);
        campaign.leaveMission();
        await settle();
        const again = await resumed(stored.data);
        expect(again.where()).toBe('hub');
        expect(again.campaign.wonMissions()).toHaveLength(9);
        expect(again.campaign.missions()).toEqual([]);
        expect(again.campaign.offers()).toEqual(NO_OFFERS);
        expect(again.campaign.damaged()).toEqual([]);
        again.campaign.chooseResearch('fasterPumps');
        expect(again.campaign.visit()).toEqual(NEW_SAVE.visit);
        expect(stored.data).toMatchObject({ version: SAVE_VERSION, visit: NEW_SAVE.visit });
      },
    );

    it('offers one of them alone while the other is not in the game', async () => {
      const { campaign } = await resumed(afterStrike, WITH_NINTH.slice(0, -1));
      expect(campaign.missions()).toEqual([BOTH[0]]);
      expect(campaign.offers()).not.toEqual(NO_OFFERS);
    });
  });

  it.each([
    ['Collateral', afterCollateral],
    ['the harder edge', afterHarderEdge],
  ])(
    'goes from mission 6 to the end of mission 9 on every way after %s, in the missions of the game (AC-HUB-005.6)',
    async (_, old) => {
      /** What a save goes on with, one for each way so far. */
      let saves: unknown[] = [old];
      for (const number of [6, 7, 8, 9]) {
        const after: unknown[] = [];
        for (const data of saves) {
          const offered = (await openedAt(data)).campaign.missions();
          // Through the gardens isn't in the game yet: 0.8.0-13.
          expect(offered).toHaveLength(number === 9 ? 1 : 2);
          for (const { mission, harder } of offered) {
            // The page is loaded anew before each mission.
            const { campaign, stored } = await openedAt(data);
            expect(campaign.missionNumber()).toBe(number);
            campaign.startMission(mission);
            const place = campaign.place();
            if (place.at !== 'mission') throw new Error('no mission');
            expect(place).toMatchObject({ missionNumber: number, practice: false });
            expect(place.scenario.story).toBe(mission);
            expect(place.scenario.harder ?? false).toBe(harder);
            const bill = billOf(mission as StoryMission, campaign.balance(), {
              harder,
              missionNumber: number,
            });
            expect(bill.lines.length).toBeGreaterThan(0);
            campaign.won(bill, []);
            campaign.leaveMission();
            await settle();
            expect(campaign.balance()).toBe(bill.newBalance);
            after.push(stored.data);
          }
        }
        saves = after;
      }
      expect(saves).toHaveLength(2 ** 3);
      for (const data of saves) {
        const { campaign, where } = await openedAt(data);
        expect(where()).toBe('hub');
        expect(campaign.wonMissions()).toHaveLength(9);
        expect(campaign.missions()).toEqual([]);
        expect(campaign.offers()).toEqual(NO_OFFERS);
      }
    },
  );

  it('has the informant tell of the version on offer, once the bar is upgraded (AC-HUB-011.4)', async () => {
    const wave = { rifleInfantry: 1, rocketInfantry: 0, mainTank: 0 };
    const scenarios = WITH_SIXTH.map((scenario) => ({
      ...scenario,
      sends: scenario.harder ? { waves: [wave] } : {},
    }));
    const { campaign } = await visit({ data: writeSave(AFTER_THIRD) }, scenarios);
    campaign.resume();
    /** How many waves the informant tells of in each mission on offer, by its name. */
    const told = () =>
      Object.fromEntries(
        campaign
          .missions()
          .map((offered) => [offered.mission, campaign.forcesIn(offered)?.waves.count]),
      );
    const win = (mission: CampaignMission) => {
      campaign.startMission(mission);
      campaign.won(laterBill(mission), []);
    };
    campaign.chooseBuilding('bar');
    win('hotEdge');
    campaign.chooseUpgrade('bar');
    expect(told()).toEqual({ collateral: undefined, darkEdge: undefined });
    win('darkEdge');
    expect(told()).toEqual({ hostileTakeover: 0, collateral: 1 });
  });

  it('offers the bar after mission 3 (AC-HUB-011.1)', async () => {
    const { campaign } = await visit({ data: writeSave(AFTER_THIRD) }, ALL);
    campaign.resume();
    expect(campaign.offers().buildings).toEqual(HUB_BUILDINGS);
  });

  describe('a visit (REQ-HUB-005 to 009)', () => {
    /** The hub after mission 3, and what reloading the page leads to. */
    async function afterThird(scenarios = ALL) {
      const stored = { data: writeSave(AFTER_THIRD) };
      const open = async () => {
        await settle();
        const opened = await visit(stored, scenarios);
        opened.campaign.resume();
        return opened;
      };
      return { stored, open, ...(await open()) };
    }

    it('saves each choice, which can be changed after a loss (AC-SAV-001.1, AC-HUB-005.4)', async () => {
      const { campaign, open } = await afterThird();
      campaign.chooseResearch('strongerWalls');
      campaign.chooseBuilding('clinic');
      let again = (await open()).campaign;
      expect(again.visit()).toMatchObject({ research: 'strongerWalls', building: 'clinic' });
      again.startMission('hotEdge');
      again.leaveMission();
      again.chooseResearch('flareProtection');
      again.chooseBuilding('market');
      again = (await open()).campaign;
      expect(again.visit()).toMatchObject({ research: 'flareProtection', building: 'market' });
      expect(again.research()).toEqual([]);
      again.startMission('hotEdge');
      again.won(laterBill('hotEdge'), []);
      again = (await open()).campaign;
      expect(again.research()).toEqual(['flareProtection']);
      expect(again.buildings()).toEqual(['market']);
      expect(again.visit()).toEqual(NEW_SAVE.visit);
    });

    it('remembers in this visit that the player was asked about going on without (AC-HUB-005.3)', async () => {
      const { campaign } = await visit({ data: writeSave(AFTER_SECOND) }, ALL);
      campaign.resume();
      expect(campaign.warned()).toBe(false);
      campaign.warn();
      campaign.startMission();
      campaign.leaveMission();
      // Not again after a lost mission, but in the next visit, and in a new campaign.
      expect(campaign.warned()).toBe(true);
      campaign.startMission();
      campaign.won(THIRD_BILL, []);
      expect(campaign.warned()).toBe(false);
      campaign.warn();
      campaign.startNew();
      expect(campaign.warned()).toBe(false);
    });

    it('has stored the start of a mini game when it may show (AC-HUB-008.4)', async () => {
      const { campaign, stored, open } = await afterThird();
      expect(await campaign.startMiniGame('implantTuning')).toBe(false);
      expect(await campaign.startMiniGame('supplyHack')).toBe(true);
      expect(stored.data).toMatchObject({ visit: { miniGame: { won: false } } });
      // The page is closed during the game.
      const { campaign: again, where } = await open();
      expect(again.offers().miniGames).toEqual([]);
      expect(await again.startMiniGame('supplyHack')).toBe(false);
      again.startMission('hotEdge');
      expect(where()).toBe('hot');
      expect(again.place()).toMatchObject({ bonuses: [] });
    });

    it('keeps a boost after a lost mission, and not after a won one (AC-HUB-008.3)', async () => {
      const { campaign, open } = await afterThird();
      await campaign.startMiniGame('supplyHack');
      campaign.winMiniGame();
      const again = (await open()).campaign;
      again.startMission('hotEdge');
      expect(again.place()).toMatchObject({ bonuses: ['supplyHack'] });
      again.restart();
      expect(again.place()).toMatchObject({ bonuses: ['supplyHack'] });
      again.leaveMission();
      again.startMission('darkEdge');
      expect(again.place()).toMatchObject({ bonuses: ['supplyHack'] });
      again.won(laterBill('darkEdge'), []);
      again.leaveMission();
      again.startMission();
      expect(again.place()).toMatchObject({ bonuses: [] });
    });

    it('starts a mission with the hub buildings that are finished (AC-WAR-003.4)', async () => {
      const { campaign } = await afterThird();
      campaign.chooseBuilding('market');
      campaign.startMission('hotEdge');
      // It is finished after the next mission.
      expect(campaign.place()).toMatchObject({ hubBuildings: [] });
      campaign.won(laterBill('hotEdge'), []);
      campaign.leaveMission();
      campaign.startMission();
      expect(campaign.place()).toMatchObject({ hubBuildings: ['market'] });
      campaign.practise(TEST_MISSION);
      expect(campaign.place()).toMatchObject({ hubBuildings: [] });
      campaign.practise(TEST_MISSION, [], ['bar']);
      expect(campaign.place()).toMatchObject({ hubBuildings: ['bar'] });
    });

    it('plays a mission with its number, also when it is played again (D-58.2)', async () => {
      const { campaign, open } = await afterThird(WITH_EIGHTH);
      const number = (played: Campaign) => {
        const place = played.place();
        return place.at === 'mission' ? place.missionNumber : undefined;
      };
      for (const mission of ['hotEdge', 'darkEdge', 'collateral'] as const) {
        campaign.startMission(mission);
        campaign.won(laterBill(mission), []);
        campaign.leaveMission();
      }
      // Run on the bank is mission 7 here, and not the earliest that it can be.
      campaign.startMission('runOnTheBank');
      expect(number(campaign)).toBe(7);
      campaign.restart();
      expect(number(campaign)).toBe(7);
      campaign.leaveMission();
      campaign.startMission('runOnTheBank');
      expect(number(campaign)).toBe(7);
      // After closing the page too.
      const again = (await open()).campaign;
      again.startMission('runOnTheBank');
      expect(number(again)).toBe(7);
      // Its statement doesn't count until the next mission.
      again.won(laterBill('runOnTheBank'), []);
      expect(number(again)).toBe(7);
      expect(again.missionNumber()).toBe(8);
    });

    it('plays a play test as the earliest mission that it can be (AC-WAR-005.6)', async () => {
      const { campaign } = await afterThird();
      campaign.practise(RUN_ON_THE_BANK);
      expect(campaign.place()).toMatchObject({ missionNumber: 6 });
      campaign.practise({ ...RUN_ON_THE_BANK, harder: true });
      expect(campaign.place()).toMatchObject({ missionNumber: 7 });
      campaign.practise(TEST_MISSION);
      expect(campaign.place()).toMatchObject({ missionNumber: null });
    });

    it("starts a mission with all research, this visit's too (AC-HUB-006.3)", async () => {
      const { campaign } = await visit({ data: writeSave(AFTER_SECOND) }, ALL);
      campaign.resume();
      campaign.chooseResearch('strongerWalls');
      campaign.startMission();
      expect(campaign.place()).toMatchObject({ bonuses: ['strongerWalls'] });
      campaign.won(THIRD_BILL, []);
      campaign.leaveMission();
      campaign.chooseResearch('flareProtection');
      campaign.startMission();
      expect(campaign.place()).toMatchObject({ bonuses: ['strongerWalls', 'flareProtection'] });
      // Neither a practice battle nor a new campaign has any of it (AC-HUB-006.5).
      campaign.practise(TEST_MISSION);
      expect(campaign.place()).toMatchObject({ bonuses: undefined });
      campaign.startNew();
      campaign.startMission();
      expect(campaign.place()).toMatchObject({ bonuses: [] });
    });

    it.each([
      ['hotEdge', 'hot', 'darkEdge', 'dark, harder'],
      ['darkEdge', 'dark', 'hotEdge', 'hot, harder'],
    ] as const)(
      'offers Collateral and the harder other one after %s (AC-HUB-009.2)',
      async (mission, name, other, harderName) => {
        const { campaign, open, where } = await afterThird();
        campaign.startMission(mission);
        expect(where()).toBe(name);
        campaign.won(laterBill(mission), []);
        const { campaign: again, where: whereNow } = await open();
        expect(again.wonMissions()).toEqual([
          'arrivalFee',
          'firstInstalment',
          'foundation',
          mission,
        ]);
        expect(again.missions()).toEqual([
          { mission: 'collateral', harder: false },
          { mission: other, harder: true },
        ]);
        again.startMission(mission);
        expect(whereNow()).toBe('hub');
        again.startMission(other);
        expect(whereNow()).toBe(harderName);
        again.won(laterBill(other), []);
        again.leaveMission();
        // The story goes on in a later version (AC-HUB-005.6).
        expect(again.missions()).toEqual([]);
        expect(again.offers()).toEqual(NO_OFFERS);
      },
    );

    it('lets the player take the other mission after losing one (AC-HUB-009.3)', async () => {
      const { campaign, where } = await afterThird();
      campaign.startMission('hotEdge');
      campaign.leaveMission();
      expect(campaign.missions().map(({ mission }) => mission)).toEqual(['hotEdge', 'darkEdge']);
      expect(campaign.briefingsSeen()).toEqual(['hotEdge']);
      campaign.startMission('darkEdge');
      expect(where()).toBe('dark');
      expect(campaign.briefingsSeen()).toEqual(['hotEdge', 'darkEdge']);
    });

    it('has no choice while only one of the missions is in the game', async () => {
      const { campaign } = await afterThird([...TUTORIAL, scenarioOf('darkEdge', 'dark')]);
      expect(campaign.missions()).toEqual([{ mission: 'darkEdge', harder: false }]);
      expect(campaign.next()).toBe('darkEdge');
    });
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
      const end = await visit(stored, [ARRIVAL_FEE]);
      end.campaign.startNew();
      end.campaign.startMission();
      end.campaign.won(FIRST_BILL, []);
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
