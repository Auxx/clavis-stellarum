import { describe, expect, it } from 'vitest';
import { damagePerShot } from '../combat/damage';
import { orderAttack } from '../combat/attack';
import { bringFlareForward } from '../economy/flares';
import type { Faction } from '../faction';
import { type MissionState, tick } from '../mission';
import { setup as raidSetup, startRaid } from '../testing/raid-setup';
import { addGuard, addGuardGroup } from '../testing/guards';
import { runTicks } from '../testing/run-ticks';
import { coveredMissionOn, missionOn } from '../testing/units';
import { createUnit, type Unit } from '../units/unit';
import { BUILDING_TYPES, type BuildingType, VALUES } from '../values';
import { canSee, isRevealed, isTileInSight, look } from '../vision';
import { CONSTRUCTIBLE_TYPES } from './availability';
import { type Building, placeBuilding } from './building';

const ROWS = [
  `B${'.'.repeat(49)}`,
  ...Array<string>(28).fill('.'.repeat(50)),
  `${'.'.repeat(49)}R`,
];
const { vision } = VALUES.buildings.broadcastTower;
const { range, damageFactor } = VALUES.broadcastTower;

const put = (
  state: MissionState,
  type: BuildingType,
  x: number,
  y: number,
  faction: Faction = 'red',
): Building => placeBuilding(state, type, faction, x, y, { finished: true });

/** Red's tower on 20..21 x 14..15, with a plant far away that covers its need. */
function withTower(state: MissionState) {
  const tower = put(state, 'broadcastTower', 20, 14);
  const plant = put(state, 'fuelPlant', 40, 25);
  look(state);
  return { state, tower, plant };
}
const covered = () => withTower(coveredMissionOn(...ROWS));

/** Whether a side sees the farthest tile to the left of the tower. */
const seesFar = (state: MissionState, faction: Faction = 'red') =>
  isTileInSight(state, faction, 20 - vision, 14);

describe('the values of the broadcast tower', () => {
  it('are those in values.md', () => {
    expect(VALUES.buildings.broadcastTower).toEqual({
      substrate: 0,
      buildTime: 0,
      health: 900,
      fuelProduced: 0,
      fuelNeeded: 20,
      size: { width: 2, height: 2 },
      vision: 12,
    });
    expect(VALUES.broadcastTower).toEqual({ range: 8, damageFactor: 1.15 });
  });

  it('let it see farther than any other building (AC-BLD-007.1)', () => {
    for (const type of BUILDING_TYPES) {
      if (type !== 'broadcastTower') expect(VALUES.buildings[type].vision).toBeLessThan(vision);
    }
  });

  it('leave it out of what can be constructed (REQ-BLD-007)', () => {
    expect(CONSTRUCTIBLE_TYPES).not.toContain('broadcastTower');
  });
});

describe('what a broadcast tower sees (AC-BLD-007.1, 007.3)', () => {
  it('is all within its vision, for red only', () => {
    const { state } = covered();
    expect(seesFar(state)).toBe(true);
    expect(isTileInSight(state, 'red', 20 - vision - 1, 14)).toBe(false);
    expect(seesFar(state, 'blue')).toBe(false);
  });

  it('is nothing without fuel, not even its own tiles, and comes back with the fuel', () => {
    const { state, plant } = covered();
    state.buildings = state.buildings.filter((building) => building !== plant);
    tick(state);
    expect(seesFar(state)).toBe(false);
    expect(isTileInSight(state, 'red', 20, 14)).toBe(false);
    expect(isRevealed(state, 'red', { x: 20 - vision, y: 14 })).toBe(true);
    put(state, 'fuelPlant', 44, 25);
    tick(state);
    expect(seesFar(state)).toBe(true);
    // Counted once, so that it goes again.
    state.buildings = [];
    tick(state);
    expect(state.vision.red.watchers.every((count) => count === 0)).toBe(true);
  });

  it('goes only below half of the need, as gun turrets stop (AC-ECO-004.4)', () => {
    const { state } = covered();
    // With 9 pumps the need is 200, of which one plant covers exactly half.
    for (let i = 0; i < 9; i++) put(state, 'waterPump', 24 + i * 2, 1);
    tick(state);
    expect(seesFar(state)).toBe(true);
    put(state, 'waterPump', 44, 1);
    tick(state);
    expect(seesFar(state)).toBe(false);
  });

  it('goes for a flare that takes the fuel, and comes back when it ends', () => {
    const { state } = covered();
    for (let i = 0; i < 7; i++) put(state, 'waterPump', 24 + i * 2, 1);
    bringFlareForward(state, 1);
    const { startTick, endTick } = state.flare as { startTick: number; endTick: number };
    while (state.tick < endTick + 5) {
      tick(state);
      const isFlare = state.tick >= startTick && state.tick < endTick;
      expect(seesFar(state), `tick ${state.tick}`).toBe(!isFlare);
    }
  });

  it('stays through a flare with fuel to spare', () => {
    const { state } = covered();
    bringFlareForward(state, 0.1);
    runTicks(state, 10);
    expect(seesFar(state)).toBe(true);
  });

  it('has a guard go after an enemy that only the tower sees', () => {
    const run = (hasFuel: boolean) => {
      const { state, plant, tower } = covered();
      if (!hasFuel) state.buildings = [tower];
      const group = addGuardGroup(state, 'tower', { x: 21, y: 15 });
      const guard = addGuard(state, group, 'mainTank', 24.5, 15.5);
      const x = 21 - VALUES.guards.alertRange + 0.5;
      const intruder = createUnit(state, 'rifleInfantry', 'blue', x, 15.5);
      expect(guard.x - intruder.x).toBeGreaterThan(VALUES.units.mainTank.vision + 1);
      expect(plant.faction).toBe('red');
      tick(state);
      return { guard, intruder };
    };
    const { guard, intruder } = run(true);
    expect(guard.order).toMatchObject({ type: 'attack', targetId: intruder.id });
    expect(run(false).guard.order).toBeNull();
  });

  it('has raiders attack a target that only the tower sees', () => {
    const state = raidSetup({ covered: true });
    const target = put(state, 'fuelPlant', 20, 12, 'blue');
    put(state, 'fuelPlant', 54, 3);
    put(state, 'broadcastTower', 24, 16);
    const raiders = startRaid(state, 0);
    // Past the marker of their way, but far from the target.
    for (const raid of state.raids.active) raid.passed = raiders.map(({ id }) => id);
    tick(state);
    for (const raider of raiders) {
      expect(raider.x - target.x).toBeGreaterThan(VALUES.units.rifleInfantry.vision + 5);
      expect(raider.order).toMatchObject({ type: 'attack', targetId: target.id });
    }
  });
});

describe('the damage of units near a broadcast tower (AC-BLD-007.2, 007.3)', () => {
  const PLAIN = damagePerShot({ bonuses: [] }, 'mainTank', 'red', 'heavy');

  /** What the first shot of a tank at a place takes off a tank 3 tiles above it. */
  function shotFrom(
    state: MissionState,
    x: number,
    y: number,
    faction: Faction = 'red',
    before?: (shooter: Unit, target: Unit) => void,
  ): number {
    const shooter = createUnit(state, 'mainTank', faction, x, y);
    const target = createUnit(state, 'mainTank', faction === 'red' ? 'blue' : 'red', x, y - 3);
    // Fires only later, so that this is the only shot at first.
    target.nextShotTick = state.tick + 100;
    const { health } = target;
    before?.(shooter, target);
    tick(state);
    return health - target.health;
  }
  const open = () => withTower(missionOn(...ROWS));

  it('is 15% more for red', () => {
    expect(shotFrom(open().state, 25, 15)).toBeCloseTo(PLAIN * 1.15, 8);
  });

  it('is more up to 8 tiles from the edge of the tower, and not beyond', () => {
    expect(shotFrom(open().state, 22 + range, 15)).toBeCloseTo(PLAIN * damageFactor, 8);
    expect(shotFrom(open().state, 22 + range + 0.01, 15)).toBeCloseTo(PLAIN, 8);
    expect(shotFrom(open().state, 20 - range, 15)).toBeCloseTo(PLAIN * damageFactor, 8);
  });

  it('is judged by where the shooter is, and not the target', () => {
    // The target is 6 tiles from the edge of the tower, and the shooter 9.
    expect(shotFrom(open().state, 21, 25)).toBeCloseTo(PLAIN, 8);
  });

  it('is no more with two towers', () => {
    const { state } = open();
    put(state, 'broadcastTower', 24, 18);
    expect(shotFrom(state, 26, 16)).toBeCloseTo(PLAIN * damageFactor, 8);
  });

  it('is more near the second of two towers', () => {
    const { state } = open();
    put(state, 'broadcastTower', 36, 14);
    expect(shotFrom(state, 40, 15)).toBeCloseTo(PLAIN * damageFactor, 8);
  });

  it('is more against buildings too', () => {
    const { state } = open();
    const target = put(state, 'barracks', 26, 14, 'blue');
    const shooter = createUnit(state, 'mainTank', 'red', 24, 15);
    orderAttack(state, shooter, target);
    tick(state);
    expect(VALUES.buildings.barracks.health - target.health).toBeCloseTo(PLAIN * damageFactor, 8);
  });

  it('is as ever for blue, and for wildlife', () => {
    expect(shotFrom(open().state, 25, 15, 'blue')).toBeCloseTo(PLAIN, 8);
    const { state } = open();
    const target = createUnit(state, 'mainTank', 'blue', 25, 15);
    createUnit(state, 'nipper', 'wildlife', 25.9, 15);
    const bite = damagePerShot({ bonuses: [] }, 'nipper', 'wildlife', 'heavy');
    tick(state);
    expect(VALUES.units.mainTank.health - target.health).toBeCloseTo(bite, 8);
  });

  it("is as ever for red's gun turrets, which are no units", () => {
    const { state } = open();
    put(state, 'gunTurret', 25, 14);
    const target = createUnit(state, 'harvester', 'blue', 28, 15);
    tick(state);
    const shot = damagePerShot({ bonuses: [] }, 'gunTurret', 'red', 'heavy');
    expect(VALUES.units.harvester.health - target.health).toBeCloseTo(shot, 8);
  });

  it('is as ever without fuel, and while the tower is rising', () => {
    const { state, tower } = open();
    state.buildings = [tower];
    expect(shotFrom(state, 25, 15)).toBeCloseTo(PLAIN, 8);
    const rising = open();
    rising.tower.finished = false;
    expect(shotFrom(rising.state, 25, 15)).toBeCloseTo(PLAIN, 8);
  });

  it('is more for all who fire in the tick in which the tower falls, and as ever after it', () => {
    for (const isFirst of [true, false]) {
      const { state, tower } = open();
      tower.health = 1;
      const destroy = () => {
        const gunner = createUnit(state, 'rocketInfantry', 'blue', 17, 15);
        orderAttack(state, gunner, tower);
      };
      // Whoever comes first in the state fires first.
      if (isFirst) destroy();
      const shot = shotFrom(state, 26, 15, 'red', () => {
        if (!isFirst) destroy();
      });
      expect(state.buildings).not.toContain(tower);
      expect(shot, `destroyed first: ${isFirst}`).toBeCloseTo(PLAIN * damageFactor, 8);
      expect(shotFrom(state, 26, 24)).toBeCloseTo(PLAIN, 8);
    }
  });
});

describe('a broadcast tower that is hijacked (AC-BLD-007.4)', () => {
  function hijacked(hasFuel = true) {
    const { state, tower } = covered();
    if (hasFuel) put(state, 'fuelPlant', 2, 25, 'blue');
    const bot = createUnit(state, 'repairBot', 'blue', 19.4, 15);
    look(state);
    tick(state, [{ type: 'hijack', faction: 'blue', unitIds: [bot.id], targetId: tower.id }]);
    while (tower.faction === 'red') {
      expect(state.tick).toBeLessThan(200);
      tick(state);
    }
    return { state, tower };
  }

  it('shows the player what is around it at once, and red no more', () => {
    const { state } = hijacked();
    expect(seesFar(state, 'blue')).toBe(true);
    expect(seesFar(state, 'red')).toBe(false);
    tick(state);
    expect(seesFar(state, 'blue')).toBe(true);
    const enemy = createUnit(state, 'mainTank', 'red', 21 + vision, 15);
    look(state);
    expect(canSee(state, 'blue', enemy)).toBe(true);
  });

  it("shows nothing without the player's own fuel", () => {
    const { state } = hijacked(false);
    expect(seesFar(state, 'blue')).toBe(false);
    put(state, 'fuelPlant', 2, 25, 'blue');
    tick(state);
    expect(seesFar(state, 'blue')).toBe(true);
  });

  it('makes nobody fight better', () => {
    const plain = damagePerShot({ bonuses: [] }, 'mainTank', 'red', 'heavy');
    for (const faction of ['blue', 'red'] as const) {
      const { state } = hijacked();
      const shooter = createUnit(state, 'mainTank', faction, 25, 15);
      const other = faction === 'red' ? 'blue' : 'red';
      const target = createUnit(state, 'mainTank', other, 25, 12);
      tick(state);
      expect(shooter.nextShotTick).toBeGreaterThan(state.tick);
      expect(VALUES.units.mainTank.health - target.health, faction).toBeCloseTo(plain, 8);
    }
  });
});
