import { createMission } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { createUnit } from '../../game/units/unit';
import { HudState, type HudSnapshot, homeOf } from './hud-state';

describe('HudState', () => {
  let snapshot: HudSnapshot;
  let reads: number;
  let hud: HudState;

  beforeEach(() => {
    snapshot = { hasSelection: false, boxNext: false, home: undefined };
    reads = 0;
    hud = new HudState(() => {
      reads++;
      return snapshot;
    });
  });

  it('starts empty, and takes the first reading at once', () => {
    expect(hud.hasSelection()).toBe(false);
    snapshot = { hasSelection: true, boxNext: true, home: { x: 3, y: 4 } };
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

  it('keeps showing the last reading between reads', () => {
    hud.update(16);
    snapshot = { hasSelection: true, boxNext: false, home: undefined };
    hud.update(16);
    expect(hud.hasSelection()).toBe(false);
    hud.update(300);
    expect(hud.hasSelection()).toBe(true);
  });

  it('reads at once when asked, and starts counting again', () => {
    hud.update(16);
    snapshot = { hasSelection: true, boxNext: false, home: undefined };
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

  it('is nothing when the faction has no camp', () => {
    const state = createMission({ scenario: TEST_MISSION, seed: 1 });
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
});
