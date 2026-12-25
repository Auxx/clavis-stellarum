import { type Building, placeBuilding } from '../../game/buildings/building';
import { TICK_RATE } from '../../game/clock';
import type { ShotFired } from '../../game/events';
import type { Faction } from '../../game/faction';
import { type MissionState, tick } from '../../game/mission';
import { coveredMissionOn } from '../../game/testing/units';
import { createUnit, type Unit } from '../../game/units/unit';
import { TURN_RATE } from '../../game/units/unit-sizes';
import { VALUES } from '../../game/values';
import { look, rememberBuildings } from '../../game/vision';
import { idleGunAngle } from './building-sprites';
import { TurretAim } from './turret-aim';

/** 40 by 20 tiles of open ground. */
const OPEN = [
  `B${'.'.repeat(39)}`,
  ...Array<string>(18).fill('.'.repeat(40)),
  `${'.'.repeat(39)}R`,
];
const TURN = Math.PI * 2;
/** Half a turn at 9 radians per second, which is a third of a second, in whole ticks. */
const HALF_TURN_TICKS = Math.ceil((Math.PI / 9) * TICK_RATE);

/** How far apart two angles are, the shorter way round. */
function apart(a: number, b: number): number {
  const difference = Math.abs(a - b) % TURN;
  return Math.min(difference, TURN - difference);
}

function setUp(faction: Faction = 'blue') {
  const state = coveredMissionOn(...OPEN);
  const enemy: Faction = faction === 'blue' ? 'red' : 'blue';
  placeBuilding(state, 'fuelPlant', faction, 36, 1, { finished: true });
  // Its middle is at (15.5, 9.5).
  const turret = placeBuilding(state, 'gunTurret', faction, 15, 9, { finished: true });
  const aim = new TurretAim();
  /** What the mission does at the end of a tick that changes nothing else, and the record of it. */
  const step = (events: MissionState['events'] = [], fogHidden = false) => {
    state.tick++;
    state.events = events;
    look(state);
    rememberBuildings(state);
    aim.record(state, 'blue', fogHidden);
  };
  const target = (x: number, y: number) => createUnit(state, 'mainTank', enemy, x, y);
  const angle = (alpha = 1) => aim.angle(turret.id, alpha);
  /** Enough ticks for the gun to point where it is to point. */
  const settle = () => {
    for (let i = 0; i < HALF_TURN_TICKS; i++) step();
  };
  const remove = (building: Building) => {
    state.buildings = state.buildings.filter((other) => other !== building);
  };
  return { state, turret, aim, step, target, angle, settle, remove };
}

function shotAt(turret: Building, target: Unit): ShotFired {
  return {
    type: 'fired',
    weapon: 'gunTurret',
    faction: turret.faction,
    shooterId: turret.id,
    targetId: target.id,
    fromX: turret.x + 0.5,
    fromY: turret.y + 0.5,
    toX: target.x,
    toY: target.y,
  };
}

function directionTo(target: { x: number; y: number }): number {
  return Math.atan2(target.y - 9.5, target.x - 15.5);
}

describe('TurretAim turns the gun of a turret (AC-APP-005.8)', () => {
  it('leaves it in its idle direction until the turret first fires (D-9.14)', () => {
    const { turret, aim, angle, step, target } = setUp();
    target(18.5, 9.5);
    expect(angle()).toBe(idleGunAngle(turret.id));
    step();
    expect(angle()).toBe(idleGunAngle(turret.id));
    expect(aim.has(turret.id)).toBe(false);
  });

  it('gets it to the target the shorter way round, at the speed of a scout vehicle', () => {
    expect(TURN_RATE.scoutVehicle).toBe(9);
    const most = TURN_RATE.scoutVehicle / TICK_RATE;
    // On all sides, so that some are to the left of the idle direction and some to the right.
    for (let i = 0; i < 8; i++) {
      const { turret, step, target, angle } = setUp();
      const to = (i / 8) * TURN;
      const tank = target(15.5 + 4 * Math.cos(to), 9.5 + 4 * Math.sin(to));
      const total = apart(angle(), to);
      let before = angle();
      step([shotAt(turret, tank)]);
      for (let ticks = 1; ticks <= HALF_TURN_TICKS; ticks++) {
        expect(apart(angle(), before)).toBeLessThanOrEqual(most + 1e-9);
        // The longer way round would leave more to go.
        expect(apart(angle(), to)).toBeCloseTo(Math.max(0, total - ticks * most));
        before = angle();
        step();
      }
      expect(apart(angle(), to)).toBeCloseTo(0);
    }
  });

  it('is blended between two ticks, also where the angles start again', () => {
    const { turret, step, target, angle, settle } = setUp();
    // Just above the way to the left, and then just below it.
    const tank = target(11.5, 9.3);
    step([shotAt(turret, tank)]);
    settle();
    const from = angle();
    tank.y = 9.7;
    step();
    expect(apart(angle(0), from)).toBeCloseTo(0);
    expect(apart(angle(1), directionTo(tank))).toBeCloseTo(0);
    expect(apart(angle(0.5), Math.PI)).toBeCloseTo(0);
    step();
    // It stands still again, so the whole of the next tick shows one direction.
    expect(apart(angle(0), angle(1))).toBeCloseTo(0);
  });

  it('turns to where the shot went, even if the shot destroyed the target', () => {
    const { state, turret, step, target, angle, settle } = setUp();
    const tank = target(15.5, 13.5);
    const shot = shotAt(turret, tank);
    state.units = [];
    step([shot]);
    settle();
    expect(apart(angle(), Math.PI / 2)).toBeCloseTo(0);
  });

  it('turns only the turret that fired, and for no other weapon', () => {
    const { state, turret, aim, step, target } = setUp();
    const other = placeBuilding(state, 'gunTurret', 'blue', 20, 9, { finished: true });
    const tank = target(15.5, 13.5);
    step([shotAt(turret, tank), { ...shotAt(turret, tank), weapon: 'mainTank', shooterId: 999 }]);
    expect(aim.has(turret.id)).toBe(true);
    expect(aim.has(other.id)).toBe(false);
    expect(aim.has(999)).toBe(false);
  });
});

describe('TurretAim follows the target between two shots', () => {
  it('follows it while it moves', () => {
    const { turret, step, target, angle, settle } = setUp();
    const tank = target(18.5, 9.5);
    step([shotAt(turret, tank)]);
    settle();
    for (let i = 0; i < 10; i++) {
      tank.y += 0.1;
      step();
      expect(apart(angle(), directionTo(tank))).toBeCloseTo(0);
    }
  });

  /** Fires at a tank, lets something happen, and moves the tank: the gun must not go with it. */
  function expectStill(change: (scene: ReturnType<typeof setUp>, tank: Unit) => void): void {
    const scene = setUp();
    const { turret, step, target, angle, settle } = scene;
    const tank = target(18.5, 9.5);
    step([shotAt(turret, tank)]);
    settle();
    expect(apart(angle(), 0)).toBeCloseTo(0);
    change(scene, tank);
    settle();
    expect(apart(angle(), 0)).toBeCloseTo(0);
    expect(angle(0)).toBe(angle(1));
  }

  it('stops when the target is destroyed', () => {
    expectStill(({ state }, tank) => {
      tank.y = 12.5;
      state.units = [];
    });
    expectStill((_, tank) => {
      tank.y = 12.5;
      tank.health = 0;
    });
  });

  it('stops when the target is out of range, also a range set in the mission', () => {
    expectStill((_, tank) => {
      tank.x = 15.5;
      tank.y = 9.5 + VALUES.weapons.gunTurret.range + 0.1;
    });
    expectStill(({ state }, tank) => {
      tank.x = 15.5;
      tank.y = 13.5;
      state.ranges.gunTurret = 3;
    });
  });

  it("stops when the turret's faction doesn't see the target", () => {
    expectStill(({ state }, tank) => {
      // It reaches farther than it sees.
      state.ranges.gunTurret = 20;
      tank.x = 15.5;
      tank.y = 9.5 + VALUES.buildings.gunTurret.vision + 1.5;
    });
  });

  it('stops when the turret is dark for want of fuel', () => {
    expectStill(({ state }, tank) => {
      state.buildings = state.buildings.filter(({ type }) => type !== 'fuelPlant');
      tank.y = 12.5;
    });
  });

  it('does not go back to a target that it lost, until it fires at it again', () => {
    const { turret, step, target, angle, settle } = setUp();
    const tank = target(18.5, 9.5);
    step([shotAt(turret, tank)]);
    settle();
    tank.x = 30.5;
    step();
    tank.x = 15.5;
    tank.y = 13.5;
    settle();
    expect(apart(angle(), 0)).toBeCloseTo(0);
    step([shotAt(turret, tank)]);
    settle();
    expect(apart(angle(), Math.PI / 2)).toBeCloseTo(0);
  });

  it('turns to the next target with the next shot', () => {
    const { turret, step, target, angle, settle } = setUp();
    const first = target(18.5, 9.5);
    const second = target(15.5, 5.5);
    step([shotAt(turret, first)]);
    settle();
    step([shotAt(turret, second)]);
    settle();
    expect(apart(angle(), -Math.PI / 2)).toBeCloseTo(0);
    second.x = 16.5;
    step();
    expect(apart(angle(), directionTo(second))).toBeCloseTo(0);
  });

  it('keeps pointing at a target in a real fight', () => {
    const { state, aim, turret, target } = setUp();
    const tank = target(19.5, 9.5);
    tank.health = 1e6;
    for (let i = 0; i < TICK_RATE * 3; i++) {
      tick(state);
      aim.record(state, 'blue');
      if (i >= HALF_TURN_TICKS) {
        expect(apart(aim.angle(turret.id, 1), directionTo(tank))).toBeLessThan(0.01);
      }
    }
  });
});

describe('TurretAim tells nothing that the player does not know', () => {
  /** A red turret that blue remembers but doesn't see now. A blue tank in its reach moves. */
  function setUpRemembered() {
    const scene = setUp('red');
    const { state, step, target } = scene;
    const scout = createUnit(state, 'mainTank', 'blue', 15.5, 12.5);
    step();
    state.units = state.units.filter((unit) => unit !== scout);
    step();
    const tank = target(21.5, 9.5);
    /** One tick in which blue sees nothing, as in the range where a turret outreaches a unit. */
    const unseen = (events: MissionState['events'] = []) => {
      state.tick++;
      state.events = events;
      state.vision.blue.watchers.fill(0);
      scene.aim.record(state, 'blue');
    };
    const settleUnseen = () => {
      for (let i = 0; i < HALF_TURN_TICKS; i++) unseen();
    };
    expect(state.vision.blue.remembered.some(({ id }) => id === scene.turret.id)).toBe(true);
    return { ...scene, tank, unseen, settleUnseen };
  }

  it('turns the gun of an unseen turret to where its shot went, and follows nothing', () => {
    const { turret, tank, unseen, settleUnseen, angle } = setUpRemembered();
    unseen([shotAt(turret, tank)]);
    settleUnseen();
    expect(apart(angle(), 0)).toBeCloseTo(0);
    tank.y = 12.5;
    settleUnseen();
    expect(apart(angle(), 0)).toBeCloseTo(0);
    // The next shot shows, and so does the way it goes.
    unseen([shotAt(turret, tank)]);
    settleUnseen();
    expect(apart(angle(), directionTo(tank))).toBeCloseTo(0);
  });

  it('follows the target of an enemy turret that the player sees', () => {
    const { turret, target, step, settle, angle } = setUp('red');
    const tank = target(18.5, 9.5);
    step([shotAt(turret, tank)]);
    settle();
    tank.y = 11.5;
    step();
    settle();
    expect(apart(angle(), directionTo(tank))).toBeCloseTo(0);
  });

  it('follows the target of an unseen turret with the fog hidden (AC-APP-006.4)', () => {
    const { state, turret, tank, aim, angle } = setUpRemembered();
    const shown = (events: MissionState['events'] = []) => {
      state.events = events;
      state.vision.blue.watchers.fill(0);
      aim.record(state, 'blue', true);
    };
    shown([shotAt(turret, tank)]);
    tank.y = 12.5;
    for (let i = 0; i < HALF_TURN_TICKS; i++) shown();
    expect(apart(angle(), directionTo(tank))).toBeCloseTo(0);
  });

  it('looks the same whether an unseen turret was destroyed or not', () => {
    // At any time after its shot, also while the gun is still turning.
    for (const ticks of [0, 2, HALF_TURN_TICKS]) {
      const ways = [true, false].map((destroyed) => {
        const { turret, tank, unseen, remove, angle } = setUpRemembered();
        unseen([shotAt(turret, tank)]);
        for (let i = 0; i < ticks; i++) unseen();
        if (destroyed) remove(turret);
        const seen: number[] = [];
        for (let i = 0; i < HALF_TURN_TICKS * 2; i++) {
          unseen();
          seen.push(angle(0.5));
        }
        return seen;
      });
      expect(ways[0]).toEqual(ways[1]);
    }
  });

  it('keeps the direction of a turret that was destroyed out of sight', () => {
    const { turret, tank, unseen, settleUnseen, remove, angle } = setUpRemembered();
    unseen([shotAt(turret, tank)]);
    settleUnseen();
    remove(turret);
    settleUnseen();
    expect(apart(angle(), 0)).toBeCloseTo(0);
  });

  it('forgets a turret once it is neither there nor remembered', () => {
    const { state, aim, turret, tank, unseen, remove } = setUpRemembered();
    unseen([shotAt(turret, tank)]);
    remove(turret);
    unseen();
    expect(aim.has(turret.id)).toBe(true);
    state.vision.blue.remembered = [];
    unseen();
    expect(aim.has(turret.id)).toBe(false);
  });

  it('forgets at once a turret that was destroyed as it fired', () => {
    const { turret, aim, step, target, remove } = setUp();
    const shot = shotAt(turret, target(18.5, 9.5));
    remove(turret);
    step([shot]);
    expect(aim.has(turret.id)).toBe(false);
  });

  it('does not grow during a long mission', () => {
    const { state, aim, step, target, remove } = setUp();
    const tank = target(18.5, 14.5);
    for (let i = 0; i < 50; i++) {
      const [x, y] = [1 + (i % 35), 12 + 2 * Math.floor(i / 35)];
      const next = placeBuilding(state, 'gunTurret', 'blue', x, y, { finished: true });
      step([shotAt(next, tank)]);
      expect(aim.has(next.id)).toBe(true);
      remove(next);
      step();
    }
    expect(aim.size).toBe(0);
  });
});
