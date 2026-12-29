import { describe, expect, it } from 'vitest';
import { buildingHealthOf } from '../bonuses';
import { towersWork } from '../buildings/broadcast-tower';
import { type Building, middleOf, placeBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { canTarget } from '../combat/choose-target';
import type { Command } from '../commands';
import { announceFlare, flareStatus } from '../economy/flares';
import type { MissionEvent } from '../events';
import { CAMP_MARK, EAST_WAY, RIDGE, SOUTH_WAY, TOWER } from '../map/collateral-map';
import { distance } from '../map/map-checks';
import { isInShelter } from '../map/map-data';
import { createMission, type MissionState, tick } from '../mission';
import { COLLATERAL, COLLATERAL_HARDER } from '../scenarios/collateral';
import { SCENARIOS } from '../scenarios/scenario';
import { playCollateral } from '../testing/collateral-player';
import { countOf } from '../testing/raid-setup';
import { runTicks } from '../testing/run-ticks';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, VALUES } from '../values';
import { canSee } from '../vision';
import { PATROLS, TOWER_GUARDS } from './collateral';
import { DIALOGUE } from './dialogue';

const { collateral, encirclement, buildings: COSTS, units: UNITS } = VALUES;
const MIDDLE = middleOf({ type: 'broadcastTower', ...TOWER });
/** One tick. */
const TICK = 1 / secondsToTicks(1);

const start = () => createMission({ scenario: COLLATERAL, seed: 1 });
const at = ({ story }: MissionState, name: string) => story?.happened[name];
const current = ({ story }: MissionState) =>
  story?.goals.filter(({ done }) => !done).map(({ id }) => id);
const goal = ({ story }: MissionState, id: string) => story?.goals.find((one) => one.id === id);
const run = (state: MissionState, seconds: number) => runTicks(state, secondsToTicks(seconds));
const unitsOf = ({ units }: MissionState, faction: string, type?: string): Unit[] =>
  units.filter((unit) => unit.faction === faction && (!type || unit.type === type));
const guards = (state: MissionState) =>
  state.units.filter(({ guardPost }) => guardPost?.group === TOWER_GUARDS);
const destroy = (ones: readonly (Unit | Building)[]) => ones.forEach((one) => (one.health = 0));
const buildings = (state: MissionState, faction: string, type?: BuildingType) =>
  state.buildings.filter((one) => one.faction === faction && (!type || one.type === type));
const towerOf = (state: MissionState) =>
  state.buildings.find(({ type }) => type === 'broadcastTower') as Building;
/** The units of the raids that are on their way. */
const raiders = (state: MissionState) => {
  const ids = state.raids.active.flatMap(({ unitIds }) => unitIds);
  return state.units.filter(({ id }) => ids.includes(id));
};

function runUntil(state: MissionState, name: string, seconds: number): void {
  for (let left = secondsToTicks(seconds); left > 0 && at(state, name) === null; left--) {
    tick(state);
  }
  expect(at(state, name), name).not.toBeNull();
}

/** Where the tests put each building of blue, as the top-left tile. */
const PLACES = {
  centre: ['campCentre', 48, 26],
  fuelPlant: ['fuelPlant', 45, 24],
  refinery: ['substrateRefinery', 42, 25],
  pump: ['waterPump', 44, 20],
  barracks: ['barracks', 48, 23],
  factory: ['vehicleFactory', 48, 31],
} as const satisfies Record<string, readonly [BuildingType, number, number]>;
type Place = keyof typeof PLACES;

/** Adds finished buildings. */
const build = (state: MissionState, ...places: Place[]): Building[] =>
  places.map((place) => {
    const [type, x, y] = PLACES[place];
    return placeBuilding(state, type, 'blue', x, y, { finished: true });
  });

/** A mission with a camp of these buildings, and without the units of the start. */
function withCamp(...places: Place[]): MissionState {
  const state = start();
  state.units = state.units.filter(({ faction }) => faction === 'red');
  build(state, 'centre', ...places);
  return state;
}

/** The same without anybody or anything of El Mandato but the tower and its fuel plant. */
function withoutGuards(...places: Place[]): MissionState {
  const state = withCamp(...places);
  state.units = [];
  destroy(buildings(state, 'red').filter(({ type }) => ['gunTurret', 'wall'].includes(type)));
  tick(state);
  return state;
}

const orderTo = (type: 'attack' | 'hijack', target: Building, ...units: Unit[]): Command => ({
  type,
  faction: 'blue',
  unitIds: units.map(({ id }) => id),
  targetId: target.id,
});

/** Has a repair bot take over the tower. */
function hijackTower(state: MissionState): void {
  const bot = createUnit(state, 'repairBot', 'blue', MIDDLE.x - 2.5, MIDDLE.y);
  tick(state);
  tick(state, [orderTo('hijack', towerOf(state), bot)]);
  runUntil(state, 'hijackStarted', 3);
  for (let left = secondsToTicks(VALUES.hijack.time + 2); left > 0; left--) {
    tick(state);
    if (towerOf(state).faction === 'blue') return;
  }
  throw new Error('the tower was not hijacked');
}

/** A tower that the player holds, which nobody can destroy unless a test does. */
function held(...places: Place[]): MissionState {
  const state = withoutGuards('factory', ...places);
  hijackTower(state);
  return state;
}
const strengthen = (state: MissionState) => (towerOf(state).health = 1e9);

describe('the start of Collateral (REQ-ENC-004)', () => {
  it('can be opened by its name', () => {
    expect(SCENARIOS['collateral']).toBe(COLLATERAL);
  });

  it('has the units and what can be made', () => {
    const own = unitsOf(start(), 'blue').map(({ type }) => type);
    expect(own.sort()).toEqual([
      'mainTank',
      'mobileCamp',
      'rifleInfantry',
      'rifleInfantry',
      'rocketInfantry',
      'scoutVehicle',
    ]);
    // The same as in The hot edge, where each is listed.
    expect(COLLATERAL.canMake).toBe(SCENARIOS['hotEdge']?.canMake);
  });

  it('has a script that knows every goal and message of the dialogue', () => {
    const names = Object.keys(start().story?.happened ?? {});
    const { goals, radio } = DIALOGUE.collateral;
    expect(names).toEqual(expect.arrayContaining(goals.map(({ id }) => id)));
    expect(names).toEqual(expect.arrayContaining(radio.map(({ when }) => when)));
  });

  it('has the guards and turrets in values.md round the tower (AC-ENC-004.3)', () => {
    const state = start();
    expect(countOf(guards(state), 'rifleInfantry')).toBe(3);
    expect(countOf(guards(state), 'rocketInfantry')).toBe(2);
    expect(countOf(guards(state), 'mainTank')).toBe(2);
    expect(buildings(state, 'red', 'gunTurret')).toHaveLength(3);
    expect(buildings(state, 'red', 'broadcastTower')).toHaveLength(1);
  });

  it('has turrets and a tower that go on during a flare', () => {
    const state = withCamp();
    buildings(state, 'blue').forEach((one) => (one.health = 1e9));
    run(state, collateral.firstFlare + VALUES.flares.warning + 1);
    expect(flareStatus(state).phase).toBe('under way');
    // Turrets stop at the same shortage as the tower (D-42.1).
    expect(towersWork(state, 'red')).toBe(true);
  });
});

describe('the first two goals (AC-ENC-004.1)', () => {
  it('are a camp, which the tower sees at the mark, and a vehicle factory', () => {
    const state = start();
    tick(state);
    expect(current(state)).toEqual(['campDeployed']);
    expect(goal(state, 'campDeployed')?.place).toEqual(CAMP_MARK);
    const [camp] = unitsOf(state, 'blue', 'mobileCamp') as [Unit];
    const { x, y } = CAMP_MARK;
    Object.assign(camp, { x, y, prevX: x, prevY: y });
    tick(state, [{ type: 'deploy', faction: 'blue', unitIds: [camp.id] }]);
    runUntil(state, 'campDeployed', 6);
    expect(current(state)).toEqual(['factoryBuilt']);
    const said = DIALOGUE.collateral.radio.find(({ when }) => when === 'campDeployed');
    expect(said?.tooLate?.(state)).toBe(false);
    build(state, 'factory');
    tick(state);
    expect(current(state)).toEqual(['towerHijacked']);
    expect(goal(state, 'towerHijacked')?.place).toEqual(MIDDLE);
  });

  it('are done by a camp anywhere, but nobody says that the tower sees one that it does not', () => {
    const state = start();
    const [camp] = unitsOf(state, 'blue', 'mobileCamp') as [Unit];
    tick(state, [{ type: 'deploy', faction: 'blue', unitIds: [camp.id] }]);
    runUntil(state, 'campDeployed', 6);
    const said = DIALOGUE.collateral.radio.find(({ when }) => when === 'campDeployed');
    expect(said?.tooLate?.(state)).toBe(true);
  });
});

describe('the tower that has to be spared (AC-ENC-004.4)', () => {
  const refused = ({ events }: MissionState): MissionEvent[] =>
    events.filter(({ type }) => type === 'attackRefused');

  it.each(['mainTank', 'rocketInfantry', 'rifleInfantry', 'arcBot'] as const)(
    'is not fired at by a %s beside it',
    (type) => {
      const state = withoutGuards();
      createUnit(state, type, 'blue', MIDDLE.x - 2.5, MIDDLE.y);
      run(state, 10);
      expect(canSee(state, 'blue', towerOf(state))).toBe(true);
      expect(towerOf(state).health).toBe(COSTS.broadcastTower.health);
    },
  );

  it('is no target for a turret, but a building beside it is', () => {
    const state = withoutGuards('fuelPlant');
    const shooter = { x: 62.5, y: 27.5, faction: 'blue' } as const;
    createUnit(state, 'scoutVehicle', 'blue', 66.5, 27.5);
    tick(state);
    const [plant] = buildings(state, 'red', 'fuelPlant') as [Building];
    expect(canTarget(state, shooter, plant)).toBe(true);
    expect(canTarget(state, shooter, towerOf(state))).toBe(false);
  });

  it('is not fired at by a turret, or by units that attack what is near it', () => {
    const state = withoutGuards('fuelPlant');
    placeBuilding(state, 'gunTurret', 'blue', TOWER.x - 2, TOWER.y, { finished: true });
    const tank = createUnit(state, 'mainTank', 'blue', 66.5, 27.5);
    const [plant] = buildings(state, 'red', 'fuelPlant') as [Building];
    tick(state);
    tick(state, [orderTo('attack', plant, tank)]);
    run(state, 60);
    expect(buildings(state, 'red', 'fuelPlant')).toEqual([]);
    expect(towerOf(state).health).toBe(COSTS.broadcastTower.health);
  });

  it('is not attacked on an order, which is refused, and the units go on as before', () => {
    const state = withoutGuards();
    const tank = createUnit(state, 'mainTank', 'blue', MIDDLE.x - 3, MIDDLE.y);
    tick(state);
    const away = { x: 70.5, y: 30.5 };
    tick(state, [{ type: 'move', faction: 'blue', unitIds: [tank.id], ...away }]);
    tick(state, [orderTo('attack', towerOf(state), tank)]);
    expect(refused(state)).toEqual([
      {
        type: 'attackRefused',
        id: towerOf(state).id,
        buildingType: 'broadcastTower',
        faction: 'blue',
        ...MIDDLE,
      },
    ]);
    run(state, 10);
    expect(distance(tank, away)).toBeLessThan(1);
    expect(towerOf(state).health).toBe(COSTS.broadcastTower.health);
  });

  it('is not attacked either when it is only remembered', () => {
    const state = withoutGuards();
    const scout = createUnit(state, 'scoutVehicle', 'blue', MIDDLE.x - 3, MIDDLE.y);
    tick(state);
    destroy([scout]);
    const tank = createUnit(state, 'mainTank', 'blue', 20.5, 28.5);
    run(state, 0.1);
    expect(canSee(state, 'blue', towerOf(state))).toBe(false);
    tick(state, [orderTo('attack', towerOf(state), tank)]);
    expect(refused(state)).toHaveLength(1);
    expect(tank.order).toBeNull();
  });

  it('can be attacked by El Mandato once it is hijacked', () => {
    const state = held();
    createUnit(state, 'mainTank', 'red', MIDDLE.x - 3, MIDDLE.y);
    run(state, 5);
    expect(towerOf(state).health).toBeLessThan(COSTS.broadcastTower.health);
  });

  it('is an ordinary building in the other missions', () => {
    for (const { map, spares } of Object.values(SCENARIOS)) {
      if (map !== COLLATERAL.map) expect(spares ?? []).not.toContain('broadcastTower');
    }
  });
});

describe('losing (AC-ENC-001.5, AC-ENC-004.4)', () => {
  it.each([
    ['before it is hijacked', () => withoutGuards()],
    ['after it was hijacked', () => held()],
  ])('happens when the tower is destroyed %s', (_, make) => {
    const state = make();
    destroy([towerOf(state)]);
    tick(state);
    expect(at(state, 'towerDestroyed')).toBe(state.tick);
    expect(at(state, 'campLost')).toBeNull();
    expect(state.result?.outcome).toBe('lost');
  });

  it('happens when no camp is left', () => {
    const state = start();
    tick(state);
    destroy(unitsOf(state, 'blue', 'mobileCamp'));
    tick(state);
    expect(state.result?.outcome).toBe('lost');
    expect(at(state, 'campLost')).toBe(state.tick);
    expect(at(state, 'towerDestroyed')).toBeNull();
  });

  it('does not happen after the last goal', () => {
    const state = held();
    strengthen(state);
    run(state, collateral.hold);
    runUntil(state, 'towerHeld', 1);
    destroy(state.buildings);
    run(state, VALUES.story.lastWords);
    for (const name of ['towerDestroyed', 'campLost']) {
      expect(at(state, name), name).toBeNull();
    }
    expect(state.result?.outcome).toBe('won');
  });
});

describe('the raids at the camp (AC-ENC-004.2)', () => {
  it('set out 240 seconds after the camp centre stands, and then every 180', () => {
    const state = withCamp();
    tick(state);
    const stood = at(state, 'campDeployed') as number;
    const sent: number[] = [];
    for (let left = secondsToTicks(collateral.firstRaid + 2 * collateral.raidInterval + 5); left;) {
      tick(state);
      left--;
      if (at(state, 'raidSent') === state.tick) sent.push(state.tick - stood);
      // So that nobody reaches the camp.
      if (state.tick % 100 === 0) destroy(raiders(state));
    }
    expect(sent).toEqual([240, 420, 600].map(secondsToTicks));
    expect(at(state, 'firstRaidSetOut')).toBe(stood + secondsToTicks(collateral.firstRaid));
  });

  it('come from the north with the units in values.md, and go for the camp', () => {
    const state = withCamp();
    run(state, collateral.firstRaid + 3);
    const units = raiders(state);
    for (const [type, count] of Object.entries(collateral.raid)) {
      expect(countOf(units, type), type).toBe(count);
    }
    expect(units.every(({ x, y }) => y < 12 && x < 52)).toBe(true);
    const [centre] = buildings(state, 'blue', 'campCentre') as [Building];
    strengthenAll(state);
    runTicks(state, secondsToTicks(40));
    expect(centre.health).toBeLessThan(1e9);
  });

  it('stop once the tower is hijacked', () => {
    const state = held();
    strengthen(state);
    // Without the waves there would be the second raid in this time.
    const waves = collateral.waveTimes.length;
    let numbers = 0;
    for (let left = secondsToTicks(collateral.hold - 5); left > 0; left--) {
      tick(state);
      expect(at(state, 'raidSent')).toBeNull();
      numbers = Math.max(numbers, ...state.raids.active.map(({ number }) => number));
    }
    expect(numbers).toBe(waves);
  });

  const strengthenAll = (state: MissionState) =>
    buildings(state, 'blue').forEach((one) => (one.health = 1e9));
});

describe('hijacking the tower (AC-ENC-004.1)', () => {
  it('does the goal in the tick that it changes sides', () => {
    const state = withoutGuards('factory');
    tick(state);
    expect(current(state)).toEqual(['towerHijacked']);
    hijackTower(state);
    expect(at(state, 'towerHijacked')).toBe(state.tick);
    expect(goal(state, 'towerHeld')).toMatchObject({ place: MIDDLE });
  });

  it('counts at once when it was done before the factory', () => {
    const state = withoutGuards();
    hijackTower(state);
    expect(current(state)).toEqual(['factoryBuilt']);
    expect(at(state, 'towerHijacked')).toBeNull();
    // Nobody comes yet, and nobody sees the camp any more.
    run(state, collateral.firstRaid + 5);
    expect(state.raids.active).toEqual([]);
    build(state, 'factory');
    tick(state);
    expect(at(state, 'factoryBuilt')).toBe(state.tick);
    tick(state);
    expect(current(state)).toEqual(['towerHeld']);
  });

  it('is spoken of when the last bot is destroyed, and not when it takes the tower', () => {
    const state = withoutGuards('factory');
    const bots = [20.5, 22.5].map((x) => createUnit(state, 'repairBot', 'blue', x, 28.5));
    tick(state);
    destroy(bots.slice(0, 1));
    run(state, 0.1);
    expect(at(state, 'lastBotLost')).toBeNull();
    destroy(bots);
    run(state, 0.1);
    expect(at(state, 'lastBotLost')).not.toBeNull();
    expect(at(held(), 'lastBotLost')).toBeNull();
  });

  it('is spoken of when a guard is destroyed near the tower, and not far from it', () => {
    const state = withCamp();
    tick(state);
    const far = createUnit(state, 'rifleInfantry', 'red', RIDGE.x + 9, RIDGE.y);
    const near = createUnit(state, 'rifleInfantry', 'red', RIDGE.x, RIDGE.y);
    destroy([far]);
    run(state, 0.1);
    expect(at(state, 'guardLostAtTower')).toBeNull();
    destroy([near]);
    run(state, 0.1);
    expect(at(state, 'guardLostAtTower')).not.toBeNull();
    const said = DIALOGUE.collateral.radio.find(({ when }) => when === 'guardLostAtTower');
    expect(said?.tooLate?.(state)).toBe(false);
    destroy(buildings(state, 'red', 'fuelPlant'));
    tick(state);
    expect(said?.tooLate?.(state)).toBe(true);
  });

  it('is not spoken of as a help to the guards once the tower is without fuel (D-44.5)', () => {
    const state = withCamp();
    destroy(buildings(state, 'red', 'fuelPlant'));
    run(state, 0.1);
    destroy(guards(state));
    run(state, 0.1);
    expect(at(state, 'guardLostAtTower')).toBeNull();
  });

  it('ends what is said about repair bots', () => {
    const state = held();
    const bot = createUnit(state, 'repairBot', 'blue', 20.5, 28.5);
    tick(state);
    destroy([bot]);
    run(state, 0.1);
    expect(at(state, 'lastBotLost')).toBeNull();
  });
});

describe('holding the tower (AC-ENC-004.5)', () => {
  it('wins after 240 seconds, also with raiders that are still there', () => {
    const state = held();
    strengthen(state);
    run(state, 1);
    expect(goal(state, 'towerHeld')?.ticksLeft).toBe(secondsToTicks(collateral.hold - 1));
    const since = at(state, 'towerHijacked') as number;
    run(state, collateral.hold - 1 - TICK);
    expect(at(state, 'towerHeld')).toBeNull();
    runUntil(state, 'towerHeld', 1);
    expect(state.tick - since).toBe(secondsToTicks(collateral.hold));
    expect(raiders(state).length).toBeGreaterThan(0);
    run(state, VALUES.story.lastWords);
    expect(state.result?.outcome).toBe('won');
  });

  it('brings three waves from two sides, each with the units in values.md', () => {
    const state = held();
    strengthen(state);
    const since = at(state, 'towerHijacked') as number;
    const sides: string[][] = [];
    collateral.waveTimes.forEach((time, index) => {
      runTicks(state, since + secondsToTicks(time) - state.tick);
      expect(at(state, `wave${index + 1}Sent`)).toBe(state.tick);
      run(state, 4);
      const units = raiders(state);
      for (const [type, count] of Object.entries(collateral.wave)) {
        expect(countOf(units, type), type).toBe(count);
      }
      const isSouth = ({ y }: Unit) => y > SOUTH_WAY.y;
      const isEast = ({ x }: Unit) => x > EAST_WAY.x;
      expect(units.every((unit) => isSouth(unit) !== isEast(unit))).toBe(true);
      sides.push([
        ...(units.some(isSouth) ? ['south'] : []),
        ...(units.some(isEast) ? ['east'] : []),
      ]);
      destroy(units);
      tick(state);
    });
    expect(sides).toEqual([['south'], ['east'], ['south', 'east']]);
  });

  it('has every wave go for the tower, which El Mandato destroy and never take back', () => {
    for (const [index, time] of collateral.waveTimes.entries()) {
      const state = held();
      strengthen(state);
      const since = at(state, 'towerHijacked') as number;
      runTicks(state, since + secondsToTicks(time) - state.tick);
      const { health } = towerOf(state);
      for (let left = secondsToTicks(4); left > 0; left--) {
        tick(state);
        for (const raid of state.raids.active) {
          if (raid.number <= index)
            destroy(state.units.filter(({ id }) => raid.unitIds.includes(id)));
        }
      }
      run(state, 55);
      expect(towerOf(state).health, `wave ${index + 1}`).toBeLessThan(health);
      expect(towerOf(state).faction).toBe('blue');
    }
  });

  it('does not take a raid at the camp that is still there for a wave', () => {
    const state = withoutGuards('factory');
    run(state, collateral.firstRaid - 1);
    hijackTower(state);
    strengthen(state);
    const [raid] = state.raids.active;
    expect(raid?.number).toBe(1);
    // In sight, wherever they are.
    const [raider] = raiders(state) as [Unit];
    createUnit(state, 'scoutVehicle', 'blue', raider.x + 1, raider.y).health = 1e9;
    run(state, 0.2);
    expect(canSee(state, 'blue', raider)).toBe(true);
    expect(at(state, 'firstWaveSeen')).toBeNull();
  });

  it('is lost by somebody who leaves the tower alone', () => {
    const state = held();
    run(state, collateral.hold);
    expect(state.result?.outcome).toBe('lost');
  });

  it('is spoken of when the tower is weak, and not any more once it is repaired', () => {
    const state = held();
    const said = DIALOGUE.collateral.radio.find(({ when }) => when === 'towerWeak');
    const { health } = COSTS.broadcastTower;
    towerOf(state).health = health / 2;
    tick(state);
    expect(at(state, 'towerWeak')).toBeNull();
    towerOf(state).health = health / 2 - 1;
    tick(state);
    expect(at(state, 'towerWeak')).toBe(state.tick);
    expect(said?.tooLate?.(state)).toBe(false);
    towerOf(state).health = health;
    expect(said?.tooLate?.(state)).toBe(true);
  });

  it('is weak below half of the higher health that tougher buildings give it', () => {
    const state = held();
    state.bonuses = ['tougherBuildings'];
    const half = buildingHealthOf(state, 'broadcastTower', 'blue') / 2;
    expect(half).toBeGreaterThan(COSTS.broadcastTower.health / 2);
    towerOf(state).health = half;
    tick(state);
    expect(at(state, 'towerWeak')).toBeNull();
    towerOf(state).health = half - 1;
    tick(state);
    expect(at(state, 'towerWeak')).toBe(state.tick);
  });
});

describe('the flares of Collateral (AC-ENC-001.2)', () => {
  it('come 300 seconds after the camp centre stands, and then every 240', () => {
    const state = withCamp();
    buildings(state, 'blue').forEach((one) => (one.health = 1e9));
    tick(state);
    const stood = at(state, 'campDeployed') as number;
    const called: number[] = [];
    for (let i = secondsToTicks(collateral.firstFlare + collateral.flareInterval + 5); i > 0; i--) {
      const before = flareStatus(state).phase;
      tick(state);
      if (before === 'none' && flareStatus(state).phase === 'coming') {
        called.push(state.tick - stood);
      }
    }
    expect(called).toEqual([300, 540].map(secondsToTicks));
  });

  it('do not reach the posts of the infantry on the ridge (D-44.4)', () => {
    const state = start();
    const infantry = guards(state).filter(({ type }) => type !== 'mainTank');
    expect(infantry).toHaveLength(5);
    expect(infantry.every((unit) => isInShelter(state.map, unit))).toBe(true);
  });

  it('are not announced any more after the last goal', () => {
    const state = held();
    strengthen(state);
    buildings(state, 'blue').forEach((one) => (one.health = 1e9));
    runUntil(state, 'towerHeld', collateral.hold + 1);
    const story = state.story as NonNullable<MissionState['story']>;
    // One would be due in the next second.
    story.happened['campDeployed'] = state.tick - secondsToTicks(collateral.firstFlare) + 10;
    state.flare = null;
    run(state, 1);
    expect(flareStatus(state).phase).toBe('none');
  });

  it('hurt light units in the open', () => {
    const state = withCamp();
    buildings(state, 'blue').forEach((one) => (one.health = 1e9));
    const squad = createUnit(state, 'rifleInfantry', 'blue', 20.5, 28.5);
    run(state, collateral.firstFlare + VALUES.flares.warning + 3);
    expect(squad.health).toBeLessThan(UNITS.rifleInfantry.health);
  });
});

describe('Collateral, harder (REQ-WAR-004)', () => {
  const startHarder = () => createMission({ scenario: COLLATERAL_HARDER, seed: 1 });
  const groupOf = (state: MissionState, group: string) =>
    state.units.filter(({ guardPost }) => guardPost?.group === group);
  const onlyRed = () => {
    const state = startHarder();
    state.units = state.units.filter(({ faction }) => faction === 'red');
    build(state, 'centre');
    return state;
  };

  it('has the map, the goals and the units of the start of the normal version', () => {
    const [normal, harder] = [start(), startHarder()];
    expect(SCENARIOS['collateralHarder']).toBe(COLLATERAL_HARDER);
    expect(COLLATERAL_HARDER.map).toBe(COLLATERAL.map);
    expect(COLLATERAL_HARDER.story).toBe(COLLATERAL.story);
    expect([normal.harder, harder.harder]).toEqual([false, true]);
    const own = (state: MissionState) =>
      unitsOf(state, 'blue').map(({ type, x, y }) => [type, x, y]);
    expect(own(harder)).toEqual(own(normal));
  });

  it('has the mech, artillery and capacitor bank to make too (AC-WAR-001.2)', () => {
    const { canMake } = startHarder();
    const before = start().canMake;
    expect(canMake.units).toEqual([...before.units, 'mech', 'artillery']);
    expect(canMake.buildings).toEqual([...before.buildings, 'capacitorBank']);
  });

  it('has two more turrets, and a deployed mech at each way in (AC-WAR-004.1)', () => {
    const state = startHarder();
    expect(buildings(state, 'red', 'gunTurret')).toHaveLength(5);
    const mechs = unitsOf(state, 'red', 'mech');
    expect(mechs).toHaveLength(2);
    for (const { deployed } of mechs) expect(deployed).toBeDefined();
    for (const way of [SOUTH_WAY, EAST_WAY]) {
      const { range } = VALUES.weapons.deployedMech;
      expect(mechs.filter((mech) => distance(mech, way) <= range)).toHaveLength(1);
    }
  });

  it('has the fuel for the tower and all turrets during a flare too', () => {
    const state = onlyRed();
    announceFlare(state);
    run(state, VALUES.flares.warning + 1);
    expect(flareStatus(state).phase).toBe('under way');
    expect(towersWork(state, 'red')).toBe(true);
  });

  it('has two patrols that go round and round, unhurt by flares (AC-WAR-004.2, 004.6)', () => {
    const state = onlyRed();
    buildings(state, 'blue').forEach((one) => (one.health = 1e9));
    const visited = new Map(PATROLS.map((name) => [name, new Set<number>()]));
    for (let i = secondsToTicks(10 * 60); i > 0; i--) {
      tick(state);
      // No raid, so that there is nothing but the flares.
      if (state.tick % 20 === 0) destroy(raiders(state));
      for (const { name, patrol } of state.guardGroups) {
        if (patrol) visited.get(name)?.add(patrol.next);
      }
    }
    expect(state.guardGroups.filter(({ patrol }) => patrol)).toHaveLength(2);
    for (const { name, patrol } of state.guardGroups) {
      if (patrol) expect(visited.get(name)?.size, name).toBe(patrol.way.length);
    }
    for (const name of PATROLS) {
      const types = groupOf(state, name).map(({ type }) => type);
      expect(types.sort()).toEqual(['rifleInfantry', 'rocketInfantry', 'scoutVehicle']);
      for (const { type, health } of groupOf(state, name)) {
        expect(health, `${name}, ${type}`).toBe(UNITS[type].health);
      }
    }
  });

  it('has a patrol that can be fought alone (AC-WAR-004.2)', () => {
    const state = onlyRed();
    const [south] = state.guardGroups.filter(({ name }) => name === PATROLS[0]);
    while ((south?.y ?? 0) < 42) tick(state);
    const { x = 0, y = 0 } = south ?? {};
    const tank = createUnit(state, 'mainTank', 'blue', x, y + 2.5);
    run(state, 2);
    const orders = (group: string) =>
      groupOf(state, group).filter(({ order }) => order?.type === 'attack');
    expect(orders(PATROLS[0] as string).length).toBeGreaterThan(0);
    expect([orders(PATROLS[1] as string), orders(TOWER_GUARDS)]).toEqual([[], []]);
    expect(tank.health).toBeLessThan(UNITS.mainTank.health);
  });

  it('sends larger raids and waves, with the units in values.md (AC-WAR-004.3)', () => {
    const { harderRaid, harderWave, waveTimes } = collateral;
    const raided = onlyRed();
    run(raided, collateral.firstRaid + 3);
    for (const [type, count] of Object.entries(harderRaid)) {
      expect(countOf(raiders(raided), type), type).toBe(count);
    }
    const state = onlyRed();
    state.units = [];
    build(state, 'factory');
    destroy(buildings(state, 'red').filter(({ type }) => type === 'gunTurret'));
    hijackTower(state);
    strengthen(state);
    const since = at(state, 'towerHijacked') as number;
    for (const time of waveTimes) {
      runTicks(state, since + secondsToTicks(time + 4) - state.tick);
      for (const [type, count] of Object.entries(harderWave)) {
        expect(countOf(raiders(state), type), `${time}, ${type}`).toBe(count);
      }
      destroy(raiders(state));
      tick(state);
    }
  });

  it('speaks of a patrol and a mech when they are seen, and of the first mech that falls', () => {
    const state = onlyRed();
    run(state, 0.1);
    for (const name of ['patrolSeen', 'mechSeen', 'mechDestroyed']) {
      expect(at(state, name), name).toBeNull();
    }
    const [mech] = unitsOf(state, 'red', 'mech') as [Unit];
    createUnit(state, 'scoutVehicle', 'blue', mech.x + 2, mech.y + 5).health = 1e9;
    run(state, 0.1);
    expect(at(state, 'mechSeen')).not.toBeNull();
    const [walker] = groupOf(state, PATROLS[1] as string) as [Unit];
    createUnit(state, 'scoutVehicle', 'blue', walker.x, walker.y + 5).health = 1e9;
    run(state, 0.1);
    expect(at(state, 'patrolSeen')).not.toBeNull();
    const said = DIALOGUE.collateral.radio.find(({ when }) => when === 'patrolSeen');
    expect(said?.tooLate?.(state)).toBe(false);
    destroy([mech, ...PATROLS.flatMap((name) => groupOf(state, name))]);
    run(state, 0.1);
    expect(at(state, 'mechDestroyed')).not.toBeNull();
    expect(said?.tooLate?.(state)).toBe(true);
  });
});

describe('a player who has nothing left (AC-TUT-001.5, AC-ENC-004.6)', () => {
  const wait = encirclement.advance + 1;
  const poor = (state: MissionState) => {
    state.resources.blue = { substrate: 0, water: 0 };
    return state;
  };
  /** Runs with nobody to harvest, and gives what the player is given. */
  const given = (state: MissionState) => {
    destroy(unitsOf(state, 'blue', 'harvester'));
    run(state, 0.1);
    poor(state);
    run(state, wait);
    return state.resources.blue;
  };

  it('is given what each step to another repair bot costs, and can make one', () => {
    const state = withCamp();
    const steps = [
      ['fuelPlant', COSTS.fuelPlant],
      ['refinery', COSTS.substrateRefinery],
      ['factory', COSTS.vehicleFactory],
    ] as const;
    for (const [place, { substrate }] of steps) {
      expect(given(state).substrate, place).toBe(substrate);
      build(state, place);
    }
    expect(given(state)).toMatchObject({
      substrate: UNITS.repairBot.substrate,
      water: UNITS.repairBot.water,
    });
    const [factory] = buildings(state, 'blue', 'vehicleFactory') as [Building];
    const order = { type: 'enqueue', faction: 'blue', buildingId: factory.id } as const;
    tick(state, [{ ...order, unitType: 'repairBot' }]);
    run(state, 2 * UNITS.repairBot.buildTime + 1);
    expect(unitsOf(state, 'blue', 'repairBot')).toHaveLength(1);
  });

  it('is given the means to fight, when there is a bot but nobody to clear its way', () => {
    const state = withCamp('fuelPlant', 'refinery', 'factory');
    createUnit(state, 'repairBot', 'blue', 46.5, 28.5);
    expect(given(state).substrate).toBe(COSTS.waterPump.substrate);
    build(state, 'pump');
    expect(given(state).substrate).toBe(COSTS.barracks.substrate);
  });

  it('is given nothing with a bot and somebody to fight', () => {
    const state = withCamp('fuelPlant', 'refinery', 'factory');
    createUnit(state, 'repairBot', 'blue', 46.5, 28.5);
    createUnit(state, 'rifleInfantry', 'blue', 46.5, 30.5);
    expect(given(state).substrate).toBe(0);
  });

  it('is given the means for the factory, also with the tower hijacked before', () => {
    const state = withoutGuards('fuelPlant', 'refinery');
    hijackTower(state);
    expect(given(state).substrate).toBe(COSTS.vehicleFactory.substrate);
  });

  it('is given nothing while the tower is theirs', () => {
    const state = held();
    strengthen(state);
    expect(given(state).substrate).toBe(0);
  });
});

describe('playing Collateral with orders (AC-ENC-001.8)', () => {
  /** What only happens to somebody who does worse. */
  const NOT_HEARD = ['lastBotLost', 'towerWeak'];
  /** What is only new in mission 7, which Collateral never is. */
  const NEVER = 'shieldCarrierOffered';
  /** What there is only in the harder version. */
  const ONLY_HARDER = ['newMeansOffered', 'patrolSeen', 'mechSeen', 'mechDestroyed', NEVER];

  it('wins without research, boosts or hub buildings, and hears the messages', () => {
    const state = playCollateral(COLLATERAL, { tanks: 5, ticks: secondsToTicks(25 * 60) });
    expect(state.result?.outcome).toBe('won');
    expect(state.bonuses).toEqual([]);
    const minutes = (state.result?.ticks ?? NaN) / secondsToTicks(60);
    // Somebody who gives perfect orders needs less than the 15 to 20 minutes (AC-ENC-001.3).
    expect(minutes).toBeGreaterThan(8);
    expect(minutes).toBeLessThan(20);
    for (const { when, onLoss } of DIALOGUE.collateral.radio) {
      if (ONLY_HARDER.includes(when)) expect(at(state, when), when).toBeNull();
      else if (!onLoss && !NOT_HEARD.includes(when)) {
        expect(at(state, when), when).not.toBeNull();
      }
    }
  });

  it('wins the harder version so too, with more tanks, and hears what is new (AC-WAR-001.1)', () => {
    const state = playCollateral(COLLATERAL_HARDER, { tanks: 7, ticks: secondsToTicks(25 * 60) });
    expect(state.result?.outcome).toBe('won');
    expect(state.bonuses).toEqual([]);
    const minutes = (state.result?.ticks ?? NaN) / secondsToTicks(60);
    expect(minutes).toBeGreaterThan(8);
    expect(minutes).toBeLessThan(20);
    for (const { when, onLoss } of DIALOGUE.collateral.radio) {
      if (when === NEVER) expect(at(state, when), when).toBeNull();
      else if (!onLoss && !NOT_HEARD.includes(when)) {
        expect(at(state, when), when).not.toBeNull();
      }
    }
  });

  it('loses the harder version with what is enough for the normal one', () => {
    const state = playCollateral(COLLATERAL_HARDER, { tanks: 5, ticks: secondsToTicks(25 * 60) });
    expect(state.result?.outcome).toBe('lost');
  });

  it('is lost by somebody who goes up the ridge with too few', () => {
    const state = playCollateral(COLLATERAL, { tanks: 2, ticks: secondsToTicks(25 * 60) });
    expect(state.result?.outcome).toBe('lost');
  });
});
