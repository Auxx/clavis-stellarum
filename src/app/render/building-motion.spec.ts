import { placeBuilding } from '../../game/buildings/building';
import { secondsToTicks, TICK_RATE } from '../../game/clock';
import type { Faction } from '../../game/faction';
import { createMission } from '../../game/mission';
import { TEST_MISSION } from '../../game/scenarios/test-mission';
import { VALUES } from '../../game/values';
import { BuildingMotion, ROUND_SECONDS, type WorkingType } from './building-motion';

const FINISHED = { finished: true };

function setUp() {
  const mission = createMission({ scenario: TEST_MISSION, seed: 1 });
  mission.buildings = [];
  const motion = new BuildingMotion();
  const turn = (type: WorkingType, faction: Faction = 'blue', alpha = 1, id = 0) =>
    motion.turn(type, faction, id, alpha);
  /** How far one kind gets in some ticks, as a share of a round. Keep it under a whole one. */
  const gain = (type: WorkingType, faction: Faction = 'blue', ticks = TICK_RATE) => {
    const before = turn(type, faction);
    for (let i = 0; i < ticks; i++) motion.record(mission);
    return (turn(type, faction) - before + 1) % 1;
  };
  const flare = () => (mission.tick = secondsToTicks(VALUES.flares.first));
  return { mission, motion, turn, gain, flare };
}

describe('BuildingMotion (AC-APP-005.11)', () => {
  it('goes at full speed with enough fuel', () => {
    const { mission, gain } = setUp();
    placeBuilding(mission, 'fuelPlant', 'blue', 20, 20, FINISHED);
    placeBuilding(mission, 'waterPump', 'blue', 24, 20, FINISHED);
    expect(gain('fuelPlant')).toBeCloseTo(1 / ROUND_SECONDS.fuelPlant);
    expect(gain('waterPump')).toBeCloseTo(1 / ROUND_SECONDS.waterPump);
  });

  it('slows pumps by the share of the fuel they get, and not the plants', () => {
    const { mission, gain } = setUp();
    placeBuilding(mission, 'fuelPlant', 'blue', 20, 20, FINISHED);
    const pump = placeBuilding(mission, 'waterPump', 'blue', 24, 20, FINISHED);
    let need = 0;
    while (need <= VALUES.buildings.fuelPlant.fuelProduced) {
      // Where they stand doesn't matter.
      if (need > 0) mission.buildings.push({ ...pump });
      need += VALUES.buildings.waterPump.fuelNeeded;
    }
    const share = VALUES.buildings.fuelPlant.fuelProduced / need;
    expect(gain('waterPump')).toBeCloseTo(share / ROUND_SECONDS.waterPump);
    expect(gain('fuelPlant')).toBeCloseTo(1 / ROUND_SECONDS.fuelPlant);
  });

  it('slows plants during a flare by what it takes of their fuel', () => {
    const { mission, gain, flare } = setUp();
    placeBuilding(mission, 'fuelPlant', 'blue', 20, 20, FINISHED);
    flare();
    expect(gain('fuelPlant')).toBeCloseTo(VALUES.flares.fuelFraction / ROUND_SECONDS.fuelPlant);
  });

  it('stops pumps without any fuel, where they are', () => {
    const { mission, turn, gain } = setUp();
    const plant = placeBuilding(mission, 'fuelPlant', 'blue', 20, 20, FINISHED);
    placeBuilding(mission, 'waterPump', 'blue', 24, 20, FINISHED);
    gain('waterPump');
    const before = turn('waterPump');
    expect(before).toBeGreaterThan(0);
    mission.buildings = mission.buildings.filter((building) => building !== plant);
    expect(gain('waterPump')).toBe(0);
    expect(turn('waterPump')).toBe(before);
    expect(turn('waterPump', 'blue', 0.3)).toBe(before);
  });

  it('counts the fuel of each faction for its own pumps', () => {
    const { mission, gain } = setUp();
    placeBuilding(mission, 'fuelPlant', 'blue', 20, 20, FINISHED);
    placeBuilding(mission, 'waterPump', 'blue', 24, 20, FINISHED);
    placeBuilding(mission, 'waterPump', 'red', 28, 20, FINISHED);
    expect(gain('waterPump', 'red')).toBe(0);
    expect(gain('waterPump', 'blue')).toBeGreaterThan(0);
  });

  it('turns the dish of a radar at full speed or not at all (AC-RAD-001.3)', () => {
    const { mission, turn, gain, flare } = setUp();
    placeBuilding(mission, 'fuelPlant', 'blue', 20, 20, FINISHED);
    placeBuilding(mission, 'radar', 'blue', 24, 20, FINISHED);
    expect(gain('radar')).toBeCloseTo(1 / ROUND_SECONDS.radar);
    expect(gain('radar', 'red')).toBe(0);
    const pump = placeBuilding(mission, 'waterPump', 'blue', 28, 20, FINISHED);
    // The plant makes 100, and the radar and four pumps need 120.
    for (let i = 0; i < 3; i++) mission.buildings.push({ ...pump });
    const before = turn('radar');
    expect(gain('radar')).toBe(0);
    expect(turn('radar', 'blue', 0.3)).toBe(before);
    mission.buildings = mission.buildings.filter(({ type }) => type !== 'waterPump');
    expect(gain('radar')).toBeGreaterThan(0);
    // The plant still makes enough for it, but no radar works in a flare.
    flare();
    expect(gain('radar')).toBe(0);
  });

  it('turns the drill of a fuel rig at full speed until the deposit is empty (AC-BLD-010.3)', () => {
    const { mission, gain, flare } = setUp();
    expect(gain('fuelRig')).toBe(0);
    mission.map.fuelLeft = 10;
    const full = 1 / ROUND_SECONDS.fuelRig;
    expect(gain('fuelRig')).toBeCloseTo(full);
    flare();
    expect(gain('fuelRig')).toBeCloseTo(full);
    mission.map.fuelLeft = 0;
    expect(gain('fuelRig')).toBe(0);
  });

  it('never jumps when the speed changes, however long it has run', () => {
    const { mission, turn, motion, flare } = setUp();
    placeBuilding(mission, 'fuelPlant', 'blue', 20, 20, FINISHED);
    for (let i = 0; i < 1000; i++) motion.record(mission);
    const before = turn('fuelPlant');
    flare();
    motion.record(mission);
    // A frame at the start of the way is where the last one ended.
    expect(turn('fuelPlant', 'blue', 0)).toBeCloseTo(before);
    const step = VALUES.flares.fuelFraction / TICK_RATE / ROUND_SECONDS.fuelPlant;
    expect(turn('fuelPlant')).toBeCloseTo((before + step) % 1);
    expect(turn('fuelPlant', 'blue', 0.5)).toBeCloseTo((before + step / 2) % 1);
  });

  it('has buildings of a kind out of step', () => {
    const { turn } = setUp();
    const starts = [1, 2, 3, 4].map((id) => turn('fuelPlant', 'blue', 1, id)).sort();
    for (let i = 1; i < starts.length; i++) {
      expect((starts[i] ?? 0) - (starts[i - 1] ?? 0)).toBeGreaterThan(0.1);
    }
  });
});
