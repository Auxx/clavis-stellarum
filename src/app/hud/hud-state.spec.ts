import { createMission } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { placeBuilding } from '../../game/buildings/building';
import { createUnit } from '../../game/units/unit';
import { HudState, type HudSnapshot, homeOf } from './hud-state';

const NO_DEPLOY = { deploy: 'none', deployFits: false } as const;

describe('HudState', () => {
  let snapshot: HudSnapshot;
  let reads: number;
  let hud: HudState;

  beforeEach(() => {
    snapshot = { hasSelection: false, boxNext: false, home: undefined, ...NO_DEPLOY };
    reads = 0;
    hud = new HudState(() => {
      reads++;
      return snapshot;
    });
  });

  it('starts empty, and takes the first reading at once', () => {
    expect(hud.hasSelection()).toBe(false);
    snapshot = { hasSelection: true, boxNext: true, home: { x: 3, y: 4 }, ...NO_DEPLOY };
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

  it('follows the deploying of a mobile camp', () => {
    snapshot = { ...snapshot, deploy: 'previewing', deployFits: true };
    hud.update(16);
    expect(hud.deploy()).toBe('previewing');
    expect(hud.deployFits()).toBe(true);
  });

  it('keeps showing the last reading between reads', () => {
    hud.update(16);
    snapshot = { hasSelection: true, boxNext: false, home: undefined, ...NO_DEPLOY };
    hud.update(16);
    expect(hud.hasSelection()).toBe(false);
    hud.update(300);
    expect(hud.hasSelection()).toBe(true);
  });

  it('reads at once when asked, and starts counting again', () => {
    hud.update(16);
    snapshot = { hasSelection: true, boxNext: false, home: undefined, ...NO_DEPLOY };
    hud.refresh();
    expect(hud.hasSelection()).toBe(true);
    const before = reads;
    hud.update(200);
    expect(reads).toBe(before);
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
