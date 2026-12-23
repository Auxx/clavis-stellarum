import { describe, expect, it } from 'vitest';
import { placeBuilding } from '../buildings/building';
import type { Command } from '../commands';
import { tick } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { coveredMissionOn } from '../testing/units';
import { createUnit, type Unit } from '../units/unit';
import { VALUES } from '../values';
import { canSee } from '../vision';

/** 40 by 9 tiles of open ground, where each faction sees only what its own can see. */
const setUp = () =>
  coveredMissionOn(
    `B${'.'.repeat(39)}`,
    ...Array<string>(7).fill('.'.repeat(40)),
    `${'.'.repeat(39)}R`,
  );

const order = (unit: Unit, targetId: number): Command => ({
  type: 'attack',
  faction: unit.faction,
  unitIds: [unit.id],
  targetId,
});

describe('enemies out of sight (AC-MAP-003.4)', () => {
  it('are not attacked on order', () => {
    const state = setUp();
    const tank = createUnit(state, 'mainTank', 'blue', 5.5, 4.5);
    const unit = createUnit(state, 'harvester', 'red', 20.5, 4.5);
    const building = placeBuilding(state, 'barracks', 'red', 25, 4, { finished: true });
    tick(state);
    tick(state, [order(tank, unit.id)]);
    expect(tank).toMatchObject({ order: null, travel: null });
    tick(state, [order(tank, building.id)]);
    expect(tank).toMatchObject({ order: null, travel: null });
  });

  it('are attacked on order while anyone of the faction sees them', () => {
    const state = setUp();
    const tank = createUnit(state, 'mainTank', 'blue', 5.5, 4.5);
    createUnit(state, 'harvester', 'blue', 18.5, 4.5);
    const target = createUnit(state, 'mobileCamp', 'red', 21.5, 4.5);
    tick(state);
    tick(state, [order(tank, target.id)]);
    expect(tank.order).toMatchObject({ type: 'attack', targetId: target.id });
  });

  it('count as seen from where units are after they moved in the same tick', () => {
    const state = setUp();
    const scout = createUnit(state, 'harvester', 'blue', 14.99, 4.5);
    const tank = createUnit(state, 'mainTank', 'blue', 5.5, 4.5);
    const target = createUnit(state, 'mobileCamp', 'red', 19.5, 4.5);
    tick(state);
    expect(canSee(state, 'blue', target)).toBe(false);
    // The scout crosses into the tile from which it sees the target.
    tank.order = { type: 'attack', targetId: target.id, chase: null };
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [scout.id], x: 17.5, y: 4.5 }]);
    expect(Math.floor(scout.x)).toBe(15);
    expect(tank.order).toMatchObject({ type: 'attack' });
  });

  it('are not chosen as a target, even in range', () => {
    const state = setUp();
    // A weapon in range of what its owner doesn't see doesn't come about in the game, so
    // the unit is made blind.
    const squad = createUnit(state, 'rifleInfantry', 'blue', 5.5, 4.5);
    const target = createUnit(state, 'harvester', 'red', 8.5, 4.5);
    tick(state);
    expect(squad.targetId).toBe(target.id);
    state.vision.blue.watchers.fill(0);
    squad.nextShotTick = 0;
    tick(state);
    expect(squad.targetId).toBeNull();
  });

  it('end an attack order (AC-UNT-004.1)', () => {
    const state = setUp();
    const squad = createUnit(state, 'rifleInfantry', 'blue', 5.5, 4.5);
    // Faster than the squad, and too tough to fall before it is away.
    const target = createUnit(state, 'mainTank', 'red', 11.5, 4.5);
    tick(state);
    tick(state, [
      order(squad, target.id),
      { type: 'move', faction: 'red', unitIds: [target.id], x: 38.5, y: 4.5 },
    ]);
    expect(squad.order).toMatchObject({ type: 'attack' });
    for (let i = 0; i < 400 && squad.order; i++) {
      squad.health = VALUES.units.rifleInfantry.health;
      tick(state);
    }
    expect(squad).toMatchObject({ order: null, travel: null, targetId: null });
    expect(target.x - squad.x).toBeGreaterThan(VALUES.units.rifleInfantry.vision);
    const { x } = squad;
    runTicks(state, 40);
    expect(squad.x).toBe(x);
  });
});
