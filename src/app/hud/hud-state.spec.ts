import { createMission, tick } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { placeBuilding } from '../../game/buildings/building';
import { createUnit } from '../../game/units/unit';
import {
  buildMenuOf,
  constructingOf,
  fuelOf,
  type GoalAmounts,
  goalsOf,
  hasRadar,
  HudState,
  type HudSnapshot,
  homeOf,
  bankOf,
  needsOf,
  productionOf,
  siteOf,
} from './hud-state';
import { secondsToTicks } from '../../game/clock';
import type { PendingConstruction } from '../input/placement-mode';
import { SCRIPTS } from '../../game/story/script';
import { missionWithScript } from '../../game/testing/story';
import { VALUES } from '../../game/values';

/** What these tests are not about. */
const NO_DEPLOY = {
  radar: false,
  deploy: 'none',
  deployFits: false,
  deployMechs: 0,
  needs: {},
  resources: { substrate: 0, water: 0 },
  fuel: { production: 0, need: 0 },
  waterRate: undefined,
  flare: { phase: 'none' },
  inTheOpen: 0,
  placing: undefined,
  site: undefined,
  production: undefined,
  bank: undefined,
  surge: { phase: 'none' },
  hasShield: false,
  buildMenu: false,
  constructing: undefined,
  goals: [],
} as const;

describe('HudState', () => {
  let snapshot: HudSnapshot;
  let reads: number;
  let hud: HudState;

  beforeEach(() => {
    snapshot = {
      hasSelection: false,
      hasUnits: false,
      boxNext: false,
      home: undefined,
      ...NO_DEPLOY,
    };
    reads = 0;
    hud = new HudState(() => {
      reads++;
      return snapshot;
    });
  });

  it('changes the goals only when one of them does', () => {
    const goal = { id: 'a', text: 'A', done: false, amount: '0/2', place: { x: 1, y: 2 } };
    snapshot = { ...snapshot, goals: [goal] };
    hud.refresh();
    const before = hud.goals();
    expect(before).toEqual([goal]);
    snapshot = { ...snapshot, goals: [{ ...goal, place: { x: 1, y: 2 } }] };
    hud.refresh();
    expect(hud.goals()).toBe(before);
    for (const change of [
      { amount: '1/2' },
      { done: true },
      { canEnd: true as const },
      { place: { x: 1, y: 3 } },
    ]) {
      snapshot = { ...snapshot, goals: [{ ...goal, ...change }] };
      hud.refresh();
      expect(hud.goals()).toEqual([{ ...goal, ...change }]);
    }
  });

  it('starts empty, and takes the first reading at once', () => {
    expect(hud.hasSelection()).toBe(false);
    snapshot = {
      hasSelection: true,
      hasUnits: true,
      boxNext: true,
      home: { x: 3, y: 4 },
      ...NO_DEPLOY,
    };
    hud.update(16);
    expect(hud.hasSelection()).toBe(true);
    expect(hud.boxNext()).toBe(true);
    expect(hud.home()).toEqual({ x: 3, y: 4 });
  });

  it('reads a few times a second, not every frame (A-1.11)', () => {
    hud.update(16);
    for (let i = 0; i < 10; i++) hud.update(16);
    // 176 ms in all.
    expect(reads).toBe(1);
    hud.update(100);
    expect(reads).toBe(2);
    // 4 times a second at most.
    for (let i = 0; i < 60; i++) hud.update(16);
    expect(reads).toBeLessThanOrEqual(2 + 4);
  });

  it('follows the water per second (AC-ECO-003.3)', () => {
    hud.update(16);
    expect(hud.waterRate()).toBeUndefined();
    snapshot = { ...snapshot, waterRate: 2 };
    hud.refresh();
    expect(hud.waterRate()).toBe(2);
  });

  it('follows the flare warning (AC-ECO-005.2)', () => {
    snapshot = { ...snapshot, flare: { phase: 'coming', seconds: 12, strength: 'ordinary' } };
    hud.update(16);
    expect(hud.flare()).toEqual({ phase: 'coming', seconds: 12, strength: 'ordinary' });
  });

  it('follows whether there is a radar (AC-RAD-003.1)', () => {
    snapshot = { ...snapshot, radar: true };
    hud.update(16);
    expect(hud.radar()).toBe(true);
  });

  it('follows the deploying of a mobile camp', () => {
    snapshot = { ...snapshot, deploy: 'previewing', deployFits: true };
    hud.update(16);
    expect(hud.deploy()).toBe('previewing');
    expect(hud.deployFits()).toBe(true);
  });

  it('follows whether the construction menu shows', () => {
    snapshot = { ...snapshot, buildMenu: true };
    hud.update(16);
    expect(hud.buildMenu()).toBe(true);
  });

  it('follows what the selected camp centre is constructing', () => {
    const constructing = { type: 'fuelPlant', percent: 0, count: undefined, id: 7 } as const;
    snapshot = { ...snapshot, constructing };
    hud.update(16);
    const before = hud.constructing();
    expect(before).toEqual(constructing);
    // Not changed for the same values, so that nothing is drawn again.
    snapshot = { ...snapshot, constructing: { ...constructing } };
    hud.refresh();
    expect(hud.constructing()).toBe(before);
    snapshot = { ...snapshot, constructing: { ...constructing, percent: 1 } };
    hud.refresh();
    expect(hud.constructing()?.percent).toBe(1);
  });

  it('keeps showing the last reading between reads', () => {
    hud.update(16);
    snapshot = {
      hasSelection: true,
      hasUnits: true,
      boxNext: false,
      home: undefined,
      ...NO_DEPLOY,
    };
    hud.update(16);
    expect(hud.hasSelection()).toBe(false);
    hud.update(300);
    expect(hud.hasSelection()).toBe(true);
  });

  it('reads at once when asked, and starts counting again', () => {
    hud.update(16);
    snapshot = {
      hasSelection: true,
      hasUnits: true,
      boxNext: false,
      home: undefined,
      ...NO_DEPLOY,
    };
    hud.refresh();
    expect(hud.hasSelection()).toBe(true);
    const before = reads;
    hud.update(200);
    expect(reads).toBe(before);
  });
});

describe('the construction of a mission', () => {
  const empty = (): HudSnapshot => ({
    hasSelection: false,
    hasUnits: false,
    boxNext: false,
    home: undefined,
    ...NO_DEPLOY,
  });

  it('follows the resources, also when the same object changes', () => {
    const resources = { substrate: 10, water: 5 };
    const hud = new HudState(() => ({ ...empty(), resources }));
    hud.refresh();
    const first = hud.resources();
    expect(first).toEqual(resources);
    hud.refresh();
    // Nothing changed, so nothing is drawn again.
    expect(hud.resources()).toBe(first);
    resources.substrate = 0;
    hud.refresh();
    expect(hud.resources()).toEqual({ substrate: 0, water: 5 });
  });

  it('follows the fuel, and keeps the same value while it is unchanged (AC-ECO-004.1)', () => {
    let fuel = { production: 100, need: 50 };
    const hud = new HudState(() => ({ ...empty(), fuel }));
    hud.refresh();
    const first = hud.fuel();
    expect(first).toEqual({ production: 100, need: 50 });
    fuel = { production: 100, need: 50 };
    hud.refresh();
    expect(hud.fuel()).toBe(first);
    fuel = { production: 100, need: 130 };
    hud.refresh();
    expect(hud.fuel()).toEqual({ production: 100, need: 130 });
  });

  it('keeps the same values while nothing changes', () => {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    const hud = new HudState(() => ({
      ...empty(),
      needs: needsOf(state, 'blue'),
      placing: { type: 'fuelPlant', byTouch: true, refusal: null },
      site: { id: 1, type: 'barracks', percent: 3, cancellable: true },
      production: {
        id: 2,
        type: 'barracks',
        options: ['rifleInfantry'],
        queue: ['rifleInfantry'],
        percent: 10,
        settingPoint: false,
      },
    }));
    hud.refresh();
    const [needs, placing, site, production] = [
      hud.needs(),
      hud.placing(),
      hud.site(),
      hud.production(),
    ];
    hud.refresh();
    expect(hud.production()).toBe(production);
    expect(hud.needs()).toBe(needs);
    expect(hud.placing()).toBe(placing);
    expect(hud.site()).toBe(site);
  });
});

describe('the production of a mission', () => {
  it.each([
    ['the progress', { percent: 11 }],
    ['which building it is', { id: 3 }],
    ['the queue', { queue: ['rifleInfantry', 'rifleInfantry'] }],
    ['whether it waits for a rally point', { settingPoint: true }],
  ] as const)('follows %s when nothing else changes (AC-BLD-003.4)', (_, change) => {
    let production: HudSnapshot['production'] = {
      id: 2,
      type: 'barracks',
      options: ['rifleInfantry'],
      queue: ['rifleInfantry'],
      percent: 10,
      settingPoint: false,
    };
    const hud = new HudState(() => ({
      hasSelection: true,
      hasUnits: true,
      boxNext: false,
      home: undefined,
      ...NO_DEPLOY,
      production,
    }));
    hud.refresh();
    production = { ...production, ...change };
    hud.refresh();
    expect(hud.production()).toEqual(production);
  });
});

describe('hasShield (AC-UNT-017.5)', () => {
  it('stays as it was while an overcharge lasts, so that its notice is not read out twice', () => {
    let snapshot: HudSnapshot = {
      hasSelection: false,
      hasUnits: false,
      boxNext: false,
      home: undefined,
      ...NO_DEPLOY,
    };
    const hud = new HudState(() => snapshot);
    const show = (change: Partial<HudSnapshot>) => {
      snapshot = { ...snapshot, ...change };
      hud.refresh();
      return hud.hasShield();
    };
    expect(show({ hasShield: true })).toBe(true);
    expect(show({ hasShield: false })).toBe(false);
    show({ surge: { phase: 'overcharge', seconds: 9 } });
    expect(show({ hasShield: true })).toBe(false);
    expect(show({ surge: { phase: 'none' } })).toBe(true);
  });
});

describe('bankOf (REQ-BLD-008)', () => {
  const { capacity } = VALUES.overcharge;
  function setUp(charge: number, options = { finished: true }) {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    const bank = placeBuilding(state, 'capacitorBank', 'blue', 6, 37, options);
    bank.charge = charge;
    return { state, bank, read: () => bankOf(state, 'blue', new Set([bank.id])) };
  }

  it('says how full it is, and never 100 before it is', () => {
    const { bank, read } = setUp(capacity - 1);
    expect(read()).toEqual({
      id: bank.id,
      percent: 99,
      refusal: 'not full',
      seconds: 0,
      flareComing: false,
      greatFlare: false,
      shieldsDark: 0,
    });
    bank.charge = capacity;
    expect(read()).toMatchObject({ percent: 100, refusal: null });
  });

  it('tells of a flare once it was announced, and of what is under way', () => {
    const { state, read } = setUp(capacity);
    state.flare = { startTick: 100, endTick: 700, told: false, strength: 'ordinary' };
    expect(read()?.flareComing).toBe(false);
    state.flare.told = true;
    expect(read()).toMatchObject({ flareComing: true, refusal: null });
    expect(read()?.greatFlare).toBe(false);
    state.flare.strength = 'great';
    expect(read()).toMatchObject({ flareComing: true, greatFlare: true });
    state.surges.blue = { kind: 'overcharge', endTick: 61 };
    expect(read()).toMatchObject({ refusal: 'under way', seconds: 4 });
    state.surges.blue = { kind: 'blackout', endTick: 61 };
    expect(read()).toMatchObject({ refusal: 'blackout', seconds: 4 });
  });

  it('says how long shields go dark, if the player has a shield carrier (AC-UNT-017.5)', () => {
    const { state, read } = setUp(capacity);
    createUnit(state, 'shieldCarrier', 'red', 8, 30);
    expect(read()?.shieldsDark).toBe(0);
    createUnit(state, 'shieldCarrier', 'blue', 8, 34);
    expect(read()?.shieldsDark).toBe(VALUES.shields.dark);
  });

  it("is for one finished bank of the player's only", () => {
    const { state, bank } = setUp(capacity);
    const plant = placeBuilding(state, 'fuelPlant', 'blue', 9, 37, { finished: true });
    expect(bankOf(state, 'blue', new Set())).toBeUndefined();
    expect(bankOf(state, 'blue', new Set([plant.id]))).toBeUndefined();
    expect(bankOf(state, 'blue', new Set([bank.id, plant.id]))).toBeUndefined();
    expect(bankOf(state, 'red', new Set([bank.id]))).toBeUndefined();
    expect(setUp(0, { finished: false }).read()).toBeUndefined();
  });
});

describe('needsOf', () => {
  it('leaves out what only another faction constructs (AC-BLD-008.1)', () => {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    expect(needsOf(state, 'blue').capacitorBank).toBe('vehicleFactory');
    expect(needsOf(state, 'red')).not.toHaveProperty('capacitorBank');
  });

  it('says which building each one still needs (AC-BLD-002.2)', () => {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    expect(needsOf(state, 'blue').fuelPlant).toBe('campCentre');
    placeBuilding(state, 'campCentre', 'blue', 3, 37, { finished: true });
    expect(needsOf(state, 'blue')).toMatchObject({
      fuelPlant: null,
      barracks: 'fuelPlant',
      gunTurret: 'barracks',
    });
    // Each faction has needs of its own.
    state.buildings = state.buildings.filter(({ faction }) => faction === 'blue');
    expect(needsOf(state, 'red').fuelPlant).toBe('campCentre');
  });
});

describe('what a mission offers (AC-TUT-001.2)', () => {
  const state = createMission({
    scenario: {
      ...TEST_MISSION,
      canMake: { buildings: ['barracks', 'fuelPlant'], units: ['rocketInfantry'] },
    },
    seed: 1,
  });

  it('leaves the other buildings out of the menu', () => {
    expect(Object.keys(needsOf(state, 'blue')).sort()).toEqual(['barracks', 'fuelPlant']);
  });

  it('leaves the other units out of the panel of a building that makes them', () => {
    const barracks = placeBuilding(state, 'barracks', 'blue', 6, 37, { finished: true });
    const panel = productionOf(state, 'blue', new Set([barracks.id]), false);
    expect(panel?.options).toEqual(['rocketInfantry']);
  });

  it('follows a change of what is needed when fewer buildings are listed', () => {
    let needs: HudSnapshot['needs'] = { fuelPlant: null, barracks: null };
    const hud = new HudState(() => ({
      hasSelection: false,
      hasUnits: false,
      boxNext: false,
      home: undefined,
      ...NO_DEPLOY,
      needs,
    }));
    hud.refresh();
    needs = { fuelPlant: null };
    hud.refresh();
    expect(hud.needs()).toEqual({ fuelPlant: null });
  });
});

describe('fuelOf', () => {
  it("is the production against the need of the faction's finished buildings (AC-ECO-004.1)", () => {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    state.buildings = [];
    expect(fuelOf(state, 'blue')).toEqual({ production: 0, need: 0 });
    placeBuilding(state, 'fuelPlant', 'blue', 3, 37, { finished: true });
    placeBuilding(state, 'barracks', 'blue', 6, 37, { finished: true });
    placeBuilding(state, 'waterPump', 'blue', 9, 37, { finished: false });
    placeBuilding(state, 'fuelPlant', 'red', 3, 40, { finished: true });
    expect(fuelOf(state, 'blue')).toEqual({
      production: VALUES.buildings.fuelPlant.fuelProduced,
      need: VALUES.buildings.barracks.fuelNeeded,
    });
  });
});

describe('fuelOf during a flare (AC-ECO-005.3)', () => {
  it('cuts production, and restores it when the flare is over', () => {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    state.buildings = [];
    placeBuilding(state, 'fuelPlant', 'blue', 3, 37, { finished: true });
    placeBuilding(state, 'barracks', 'blue', 6, 37, { finished: true });
    const full = VALUES.buildings.fuelPlant.fuelProduced;
    state.tick = secondsToTicks(VALUES.flares.first);
    expect(fuelOf(state, 'blue').production).toBe(full * VALUES.flares.fuelFraction);
    state.tick = secondsToTicks(VALUES.flares.first + VALUES.flares.length);
    expect(fuelOf(state, 'blue').production).toBe(full);
  });
});

describe('homeOf', () => {
  it('is the mobile camp when there is no camp centre (AC-MAP-002.5)', () => {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    expect(homeOf(state, 'blue')).toEqual({ x: 8.5, y: 32.5 });
  });

  it("is red's camp centre in the test mission", () => {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    expect(homeOf(state, 'red')).toEqual({ x: 55.5, y: 32.5 });
  });

  it('is nothing when the faction has no camp', () => {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    state.buildings = [];
    expect(homeOf(state, 'red')).toBeUndefined();
    state.units = state.units.filter(({ type }) => type !== 'mobileCamp');
    expect(homeOf(state, 'blue')).toBeUndefined();
  });

  it('follows the camp as it moves, and takes the first one', () => {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    const [camp] = state.units.filter(({ type }) => type === 'mobileCamp');
    if (!camp) throw new Error('no camp');
    createUnit(state, 'mobileCamp', 'blue', 30, 30);
    camp.x = 12;
    camp.y = 20;
    expect(homeOf(state, 'blue')).toEqual({ x: 12, y: 20 });
  });

  describe('with camp centres', () => {
    it('is the first camp centre, and the mobile camp only if there is none (AC-MAP-002.5)', () => {
      const state = createMission({ scenario: TEST_MISSION, seed: 1 });
      const first = placeBuilding(state, 'campCentre', 'blue', 3, 37, { finished: true });
      placeBuilding(state, 'campCentre', 'blue', 30, 49, { finished: true });
      // The middle of its 3 × 3 tiles, and not the mobile camp that is still there.
      expect(homeOf(state, 'blue')).toEqual({ x: first.x + 1.5, y: first.y + 1.5 });
    });

    it('counts a camp centre that is still rising', () => {
      const state = createMission({ scenario: TEST_MISSION, seed: 1 });
      state.units = state.units.filter(({ type }) => type !== 'mobileCamp');
      placeBuilding(state, 'campCentre', 'blue', 8, 31, { finished: false });
      expect(homeOf(state, 'blue')).toEqual({ x: 9.5, y: 32.5 });
    });

    it('ignores other buildings and other factions', () => {
      const state = createMission({ scenario: TEST_MISSION, seed: 1 });
      state.buildings = [];
      state.units = state.units.filter(({ type }) => type !== 'mobileCamp');
      placeBuilding(state, 'fuelPlant', 'blue', 3, 37, { finished: true });
      placeBuilding(state, 'campCentre', 'red', 50, 40, { finished: true });
      expect(homeOf(state, 'blue')).toBeUndefined();
      expect(homeOf(state, 'red')).toEqual({ x: 51.5, y: 41.5 });
    });

    it('follows the camp centre that is left when the first one is destroyed', () => {
      const state = createMission({ scenario: TEST_MISSION, seed: 1 });
      const first = placeBuilding(state, 'campCentre', 'blue', 3, 37, { finished: true });
      placeBuilding(state, 'campCentre', 'blue', 30, 49, { finished: true });
      state.buildings = state.buildings.filter((building) => building !== first);
      expect(homeOf(state, 'blue')).toEqual({ x: 31.5, y: 50.5 });
    });
  });
});

describe('siteOf', () => {
  function setUp() {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    const centre = placeBuilding(state, 'campCentre', 'blue', 3, 37, { finished: false });
    const plant = placeBuilding(state, 'fuelPlant', 'blue', 30, 49, { finished: false });
    const enemy = placeBuilding(state, 'fuelPlant', 'red', 50, 40, { finished: false });
    return { state, centre, plant, enemy };
  }
  const siteWith = (state: ReturnType<typeof setUp>['state'], ...ids: number[]) =>
    siteOf(state, 'blue', new Set(ids));

  it('has the progress of a selected unfinished building, which can be cancelled', () => {
    const { state, plant } = setUp();
    plant.builtTicks = secondsToTicks(VALUES.buildings.fuelPlant.buildTime) / 4;
    expect(siteWith(state, plant.id)).toEqual({
      id: plant.id,
      type: 'fuelPlant',
      percent: 25,
      cancellable: true,
    });
  });

  it('goes by the shorter time with grid rerouting (REQ-HUB-008)', () => {
    const { state, plant } = setUp();
    state.bonuses = ['gridRerouting'];
    plant.builtTicks = 80;
    expect(siteWith(state, plant.id)).toMatchObject({ percent: 50 });
  });

  it('cannot cancel a camp centre that is deploying (AC-BLD-001.3)', () => {
    const { state, centre } = setUp();
    expect(siteWith(state, centre.id)).toMatchObject({ percent: 0, cancellable: false });
  });

  it("has nothing for a finished building, an enemy's or nothing selected", () => {
    const { state, plant, enemy } = setUp();
    expect(siteWith(state)).toBeUndefined();
    expect(siteWith(state, enemy.id)).toBeUndefined();
    plant.finished = true;
    expect(siteWith(state, plant.id)).toBeUndefined();
  });
});

describe('productionOf', () => {
  function barracks() {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    state.buildings = [];
    const building = placeBuilding(state, 'barracks', 'blue', 3, 37, { finished: true });
    return { state, building, selected: new Set([building.id]) };
  }

  it('says what the selected production building makes and has queued (AC-BLD-003.1)', () => {
    const { state, building, selected } = barracks();
    expect(productionOf(state, 'blue', selected, false)).toEqual({
      id: building.id,
      type: 'barracks',
      options: ['rifleInfantry', 'rocketInfantry'],
      queue: [],
      percent: 0,
      settingPoint: false,
    });
    const factory = placeBuilding(state, 'vehicleFactory', 'blue', 10, 37, { finished: true });
    expect(productionOf(state, 'blue', new Set([factory.id]), true)).toMatchObject({
      options: [
        'mainTank',
        'harvester',
        'mobileCamp',
        'scoutVehicle',
        'repairBot',
        'arcBot',
        'mech',
        'artillery',
        'shieldCarrier',
      ],
      settingPoint: true,
    });
  });

  it('gives the progress of the first unit in whole percent (AC-BLD-003.4)', () => {
    const { state, building, selected } = barracks();
    const ticks = secondsToTicks(VALUES.units.rocketInfantry.buildTime);
    building.production = {
      queue: ['rocketInfantry', 'rifleInfantry'],
      progress: ticks / 4 + 0.3,
      rally: null,
    };
    const shown = productionOf(state, 'blue', selected, false);
    expect(shown?.queue).toEqual(['rocketInfantry', 'rifleInfantry']);
    expect(shown?.percent).toBe(25);
  });

  it('copies the queue, which the mission changes by itself', () => {
    const { state, building, selected } = barracks();
    building.production = { queue: ['rifleInfantry'], progress: 0, rally: null };
    const shown = productionOf(state, 'blue', selected, false);
    building.production.queue.push('rifleInfantry');
    expect(shown?.queue).toEqual(['rifleInfantry']);
  });

  it('is nothing for what is not a finished production building of the faction', () => {
    const { state, selected } = barracks();
    expect(productionOf(state, 'red', selected, false)).toBeUndefined();
    expect(productionOf(state, 'blue', new Set(), false)).toBeUndefined();
    const unfinished = placeBuilding(state, 'barracks', 'blue', 10, 37, { finished: false });
    expect(productionOf(state, 'blue', new Set([unfinished.id]), false)).toBeUndefined();
  });
});

describe('goalsOf (REQ-STO-003)', () => {
  afterEach(() => {
    delete SCRIPTS['test'];
  });

  const amounts: GoalAmounts = {
    percent: (share) => `${share * 100} percent`,
    harvestersLeft: (count) => `${count} harvesters`,
  };
  const setUp = () =>
    missionWithScript({
      goals: [
        [
          { id: 'plain', done: () => false, place: () => ({ x: 3, y: 4 }) },
          { id: 'counted', count: () => 1, needed: 2 },
          { id: 'timed', seconds: 65 },
        ],
      ],
    });

  it('has the text, the amount and the place of each goal, in order', () => {
    const goals = goalsOf(
      setUp(),
      { plain: 'Go there', counted: 'Get two', timed: 'Wait' },
      amounts,
    );
    expect(goals).toEqual([
      { id: 'plain', text: 'Go there', done: false, amount: undefined, place: { x: 3, y: 4 } },
      { id: 'counted', text: 'Get two', done: false, amount: '1/2', place: undefined },
      { id: 'timed', text: 'Wait', done: false, amount: '1:05', place: undefined },
    ]);
  });

  it('has the share of a goal that is told in percent (AC-WAR-007.4)', () => {
    const state = missionWithScript({ goals: [[{ id: 'drained', percent: () => 45 }]] });
    expect(goalsOf(state, {}, amounts)[0]?.amount).toBe('45 percent');
  });

  it('says which countdown the player can end, until it is done (AC-WAR-003.2)', () => {
    const state = missionWithScript({ goals: [[{ id: 'timed', seconds: 65, canEnd: true }]] });
    expect(goalsOf(state, {}, amounts)[0]?.canEnd).toBe(true);
    const [timed] = state.story?.goals ?? [];
    if (!timed) throw new Error('no goal');
    timed.done = true;
    expect(goalsOf(state, {}, amounts)[0]).not.toHaveProperty('canEnd');
  });

  it('counts a second that has started as a whole one', () => {
    const state = setUp();
    const timed = state.story?.goals[2];
    if (!timed) throw new Error('no goal');
    timed.ticksLeft = 1;
    expect(goalsOf(state, {}, amounts)[2]?.amount).toBe('0:01');
  });

  it('has every goal that came up, also those that are done', () => {
    const state = setUp();
    const [first] = state.story?.goals ?? [];
    if (!first) throw new Error('no goal');
    first.done = true;
    expect(goalsOf(state, {}, amounts).map(({ done }) => done)).toEqual([true, false, false]);
  });

  it('is empty for a mission without a story', () => {
    expect(goalsOf(createMission({ scenario: TEST_MISSION, seed: 1 }), {}, amounts)).toEqual([]);
  });

  it('says how many harvesters are left, until there are none (AC-WAR-008.8)', () => {
    let harvesters = 2;
    const state = missionWithScript({
      goals: [[{ id: 'cut', harvestersLeft: () => harvesters, done: () => false }]],
    });
    expect(goalsOf(state, {}, amounts)[0]?.amount).toBe('2 harvesters');
    harvesters = 0;
    tick(state);
    expect(goalsOf(state, {}, amounts)[0]).toMatchObject({ done: false, amount: undefined });
  });
});

describe('buildMenuOf', () => {
  function setUp() {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    state.buildings = [];
    const centre = placeBuilding(state, 'campCentre', 'blue', 3, 37, { finished: true });
    return { state, centre };
  }
  const shows = (state: ReturnType<typeof setUp>['state'], ...ids: number[]) =>
    buildMenuOf(state, 'blue', new Set(ids));

  it('shows with a finished camp centre of the player selected (AC-BLD-002.1)', () => {
    const { state, centre } = setUp();
    expect(shows(state, centre.id)).toBe(true);
  });

  it('does not show unless the camp centre is the only thing selected', () => {
    const { state, centre } = setUp();
    const second = placeBuilding(state, 'campCentre', 'blue', 10, 37, { finished: true });
    expect(shows(state)).toBe(false);
    expect(shows(state, centre.id, second.id)).toBe(false);
    expect(shows(state, centre.id, state.units[0]?.id ?? -1)).toBe(false);
  });

  it('does not show for a camp centre that is still rising, which shows its progress', () => {
    const { state } = setUp();
    const rising = placeBuilding(state, 'campCentre', 'blue', 10, 37, { finished: false });
    expect(shows(state, rising.id)).toBe(false);
    expect(siteOf(state, 'blue', new Set([rising.id]))).toBeDefined();
  });

  it("does not show for red's camp centre", () => {
    const { state } = setUp();
    const enemy = placeBuilding(state, 'campCentre', 'red', 50, 40, { finished: true });
    expect(shows(state, enemy.id)).toBe(false);
  });

  it('does not show for a camp centre that has been destroyed', () => {
    const { state, centre } = setUp();
    centre.health = 0;
    expect(shows(state, centre.id)).toBe(false);
    state.buildings = [];
    expect(shows(state, centre.id)).toBe(false);
  });

  it('does not show for any other building', () => {
    const { state } = setUp();
    const barracks = placeBuilding(state, 'barracks', 'blue', 10, 37, { finished: true });
    expect(shows(state, barracks.id)).toBe(false);
  });
});

describe('constructingOf (AC-BLD-002.11, AC-BLD-002.14, D-22.7)', () => {
  function setUp() {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    state.buildings = [];
    const centre = placeBuilding(state, 'campCentre', 'blue', 3, 37, { finished: true });
    const start = (type: 'fuelPlant' | 'wall', x: number) =>
      placeBuilding(state, type, 'blue', x, 37, { finished: false, campId: centre.id });
    return { state, centre, start };
  }
  const of = (
    state: ReturnType<typeof setUp>['state'],
    ids: number[],
    pending: PendingConstruction[] = [],
  ) => constructingOf(state, 'blue', new Set(ids), pending);
  const half = (type: 'fuelPlant' | 'wall') => secondsToTicks(VALUES.buildings[type].buildTime) / 2;

  it('says what the selected camp centre is constructing, and how far it is', () => {
    const { state, centre, start } = setUp();
    expect(of(state, [centre.id])).toBeUndefined();
    const plant = start('fuelPlant', 8);
    plant.builtTicks = half('fuelPlant');
    expect(of(state, [centre.id])).toEqual({
      type: 'fuelPlant',
      percent: 50,
      count: undefined,
      id: plant.id,
    });
  });

  it('goes by the shorter time with a boost (REQ-HUB-008)', () => {
    const { state, centre, start } = setUp();
    state.bonuses = ['gridRerouting'];
    start('fuelPlant', 8).builtTicks = half('fuelPlant') / VALUES.bonuses.gridRerouting;
    expect(of(state, [centre.id])).toMatchObject({ percent: 50 });
  });

  it('is nothing once it is finished or destroyed', () => {
    const { state, centre, start } = setUp();
    const plant = start('fuelPlant', 8);
    plant.health = 0;
    expect(of(state, [centre.id])).toBeUndefined();
    plant.health = 1;
    plant.finished = true;
    expect(of(state, [centre.id])).toBeUndefined();
  });

  it('counts the walls of a line that are left, and fills up for each (D-47.1)', () => {
    const { state, centre, start } = setUp();
    const [first, second, third] = [start('wall', 8), start('wall', 9), start('wall', 10)];
    first.builtTicks = half('wall');
    // The last one, which is there as long as the line is, so that cancelling never misses.
    expect(of(state, [centre.id])).toEqual({ type: 'wall', percent: 50, count: 3, id: third.id });
    first.finished = true;
    expect(of(state, [centre.id])).toEqual({ type: 'wall', percent: 0, count: 2, id: third.id });
    second.health = 0;
    expect(of(state, [centre.id])).toMatchObject({ count: 1 });
  });

  it('is nothing unless a camp centre is the only thing selected', () => {
    const { state, centre, start } = setUp();
    start('fuelPlant', 8);
    expect(of(state, [])).toBeUndefined();
    expect(of(state, [centre.id, state.units[0]?.id ?? -1])).toBeUndefined();
  });

  it('only counts the selected camp centre when there are several', () => {
    const { state, centre, start } = setUp();
    const second = placeBuilding(state, 'campCentre', 'blue', 30, 37, { finished: true });
    start('fuelPlant', 8);
    placeBuilding(state, 'wall', 'blue', 30, 49, { finished: false, campId: second.id });
    expect(of(state, [centre.id])).toMatchObject({ type: 'fuelPlant', count: undefined });
    expect(of(state, [second.id])).toMatchObject({ type: 'wall', count: 1 });
  });

  it('has one that is waiting for the next tick at 0%, without an id (D-22.7)', () => {
    const { state, centre } = setUp();
    const second = placeBuilding(state, 'campCentre', 'blue', 30, 37, { finished: true });
    const pending: PendingConstruction[] = [{ campId: centre.id, type: 'fuelPlant' }];
    expect(of(state, [centre.id], pending)).toEqual({
      type: 'fuelPlant',
      percent: 0,
      count: undefined,
      id: undefined,
    });
    expect(of(state, [second.id], pending)).toBeUndefined();
    expect(of(state, [centre.id], [{ campId: centre.id, type: 'wall', walls: 4 }])).toMatchObject({
      type: 'wall',
      count: 4,
    });
  });
});

describe('hasRadar (AC-RAD-003.1)', () => {
  it('needs a finished one of the faction, whether it works or not', () => {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
    const { x, y } = state.map.blueStart;
    placeBuilding(state, 'radar', 'red', x + 6, y + 6, { finished: true });
    expect(hasRadar(state, 'blue')).toBe(false);
    const radar = placeBuilding(state, 'radar', 'blue', x + 2, y + 6, { finished: false });
    expect(hasRadar(state, 'blue')).toBe(false);
    // Without a fuel plant.
    radar.finished = true;
    expect(hasRadar(state, 'blue')).toBe(true);
  });
});
