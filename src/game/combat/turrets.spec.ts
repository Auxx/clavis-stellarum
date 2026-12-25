import { describe, expect, it } from 'vitest';
import { type Building, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { ShotFired } from '../events';
import type { Faction } from '../faction';
import { type MissionState, tick } from '../mission';
import { missionOn } from '../testing/units';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, type UnitType, VALUES } from '../values';
import { damagePerShot } from './damage';

/** 40 by 9 tiles of open ground. */
const OPEN = [`B${'.'.repeat(39)}`, ...Array<string>(7).fill('.'.repeat(40)), `${'.'.repeat(39)}R`];

const RANGE = VALUES.weapons.gunTurret.range;
const SHOT_TICKS = secondsToTicks(VALUES.weapons.gunTurret.timeBetweenShots);

function setUp() {
  const state = missionOn(...OPEN);
  const place = (
    type: BuildingType,
    x: number,
    y: number,
    faction: Faction = 'blue',
    finished = true,
  ): Building => placeBuilding(state, type, faction, x, y, { finished });
  const add = (type: UnitType, faction: Faction, x: number, y = 4.5): Unit =>
    createUnit(state, type, faction, x, y);
  return { state, place, add };
}

/** The shots of the gun turrets, counted over some ticks. */
function shotsOver(state: MissionState, ticks: number): ShotFired[] {
  const shots: ShotFired[] = [];
  for (let i = 0; i < ticks; i++) {
    tick(state);
    for (const event of state.events) {
      if (event.type === 'fired' && event.weapon === 'gunTurret') shots.push(event);
    }
  }
  return shots;
}

/** Fuel for a turret. A fuel plant makes 100 and a turret needs 20. */
function fuel(place: ReturnType<typeof setUp>['place'], faction: Faction = 'blue'): void {
  place('fuelPlant', 30, 1, faction);
}

describe('gun turrets (REQ-BLD-001)', () => {
  it('fire at an enemy unit in range, from the middle of the turret', () => {
    const { state, place, add } = setUp();
    fuel(place);
    const turret = place('gunTurret', 10, 4);
    const target = add('rifleInfantry', 'red', 10.5 + RANGE - 0.1);
    const [shot, ...more] = shotsOver(state, 1);
    expect(more).toEqual([]);
    expect(shot).toEqual({
      type: 'fired',
      weapon: 'gunTurret',
      faction: 'blue',
      shooterId: turret.id,
      targetId: target.id,
      fromX: 10.5,
      fromY: 4.5,
      toX: target.x,
      toY: target.y,
    });
    expect(target.health).toBeCloseTo(
      VALUES.units.rifleInfantry.health - damagePerShot(state, 'gunTurret', 'blue', 'infantry'),
    );
  });

  it('fire at a steady rate, and not at units out of range or of their own faction', () => {
    const { state, place, add } = setUp();
    fuel(place);
    place('gunTurret', 10, 4);
    add('rifleInfantry', 'red', 10.5 + RANGE + 0.5);
    add('rifleInfantry', 'blue', 12.5);
    expect(shotsOver(state, 100)).toEqual([]);
    const near = add('mainTank', 'red', 12.5);
    near.health = 1e6;
    const ticks = SHOT_TICKS * 5;
    expect(shotsOver(state, ticks)).toHaveLength(5);
  });

  it('choose targets as units do: the one they do most damage to, then the nearest', () => {
    const { state, place, add } = setUp();
    fuel(place);
    place('gunTurret', 10, 4);
    // The turret does the same damage to both kinds of armour, so the nearest goes first.
    const far = add('mainTank', 'red', 14.5);
    const near = add('rifleInfantry', 'red', 12.5);
    const [shot] = shotsOver(state, 1);
    expect(shot?.targetId).toBe(near.id);
    expect(far.health).toBe(VALUES.units.mainTank.health);
  });

  it('never fire at buildings', () => {
    const { state, place } = setUp();
    fuel(place);
    place('gunTurret', 10, 4);
    const barracks = place('barracks', 12, 4, 'red');
    expect(shotsOver(state, 100)).toEqual([]);
    expect(barracks.health).toBe(VALUES.buildings.barracks.health);
  });

  it('do not fire while they rise, and do when they are done', () => {
    const { state, place, add } = setUp();
    fuel(place);
    const turret = place('gunTurret', 10, 4, 'blue', false);
    add('mainTank', 'red', 12.5).health = 1e6;
    const rising = secondsToTicks(VALUES.buildings.gunTurret.buildTime);
    // Fuel is counted for finished buildings only, and this turret is not one yet.
    expect(shotsOver(state, rising - 2)).toEqual([]);
    expect(turret.finished).toBe(false);
    expect(shotsOver(state, 3 + SHOT_TICKS).length).toBeGreaterThan(0);
    expect(turret.finished).toBe(true);
  });

  it('do not fire at dead units, and a destroyed turret does not fire', () => {
    const { state, place, add } = setUp();
    fuel(place);
    const turret = place('gunTurret', 10, 4);
    const target = add('rifleInfantry', 'red', 12.5);
    target.health = 1;
    expect(shotsOver(state, 1)).toHaveLength(1);
    expect(state.units).toEqual([]);
    expect(shotsOver(state, 10)).toEqual([]);
    add('rifleInfantry', 'red', 12.5);
    turret.health = 0;
    expect(shotsOver(state, 10)).toEqual([]);
  });

  it('fire in the tick they are destroyed in, as units do (D-16.6)', () => {
    const { state, place, add } = setUp();
    fuel(place);
    const turret = place('gunTurret', 10, 4);
    const tank = add('mainTank', 'red', 12.5);
    turret.health = 1;
    tank.health = 1;
    expect(shotsOver(state, 1)).toHaveLength(1);
    expect(state.buildings).not.toContain(turret);
    expect(state.units).toEqual([]);
  });

  it('count a shot at a harvester as damage that raises its alert', () => {
    const { state, place, add } = setUp();
    fuel(place);
    place('gunTurret', 10, 4);
    const harvester = add('harvester', 'red', 12.5);
    tick(state);
    expect(state.events).toContainEqual(
      expect.objectContaining({ type: 'underAttack', kind: 'unit', id: harvester.id }),
    );
  });
});

describe('gun turrets and fuel (AC-ECO-004.4)', () => {
  /** A turret with a fuel plant and an enemy in range, with `others` more turrets elsewhere. */
  function withTurrets(others: number) {
    const { state, place, add } = setUp();
    fuel(place);
    place('gunTurret', 10, 4);
    const extra: Building[] = [];
    for (let i = 0; i < others; i++) extra.push(place('gunTurret', 2 + i * 2, 8));
    add('mainTank', 'red', 12.5).health = 1e6;
    return { state, extra };
  }

  it('stop firing when less than half of the need is covered', () => {
    // 11 turrets need 220, and the plant gives 100.
    const { state } = withTurrets(10);
    expect(shotsOver(state, 50)).toEqual([]);
  });

  it('go on firing at exactly half', () => {
    // 10 turrets need 200.
    const { state } = withTurrets(9);
    expect(shotsOver(state, 50).length).toBeGreaterThan(0);
  });

  it('start again when the need is covered', () => {
    const { state, extra } = withTurrets(10);
    expect(shotsOver(state, 50)).toEqual([]);
    (extra[0] as Building).health = 0;
    tick(state);
    expect(shotsOver(state, 50).length).toBeGreaterThan(0);
  });

  it.each(['blue', 'red'] as const)(
    'stop when a flare leaves less than half of the need of %s covered, and start again after it (AC-ECO-005.3, 005.4)',
    (faction) => {
      const { state, place, add } = setUp();
      fuel(place, faction);
      // 6 turrets need 120: the plant's 100 covers more than half, and 50 covers less.
      place('gunTurret', 10, 4, faction);
      for (let i = 0; i < 5; i++) place('gunTurret', 2 + i * 2, 8, faction);
      add('mainTank', faction === 'blue' ? 'red' : 'blue', 12.5).health = 1e6;
      const { first, length } = VALUES.flares;
      expect(shotsOver(state, 50).length).toBeGreaterThan(0);
      state.tick = secondsToTicks(first) - 1;
      // Not for the whole flare, in which the tank would destroy turrets and lower the need.
      expect(shotsOver(state, 50)).toEqual([]);
      state.tick = secondsToTicks(first + length) - 1;
      expect(shotsOver(state, 50).length).toBeGreaterThan(0);
    },
  );

  it('count the fuel of their own faction only', () => {
    const { state, place, add } = setUp();
    place('fuelPlant', 30, 1, 'red');
    place('gunTurret', 10, 4);
    add('mainTank', 'red', 12.5).health = 1e6;
    expect(shotsOver(state, 50)).toEqual([]);
  });
});
