import { describe, expect, it } from 'vitest';
import { type Building, middleOf, placeBuilding } from '../buildings/building';
import { mayConstruct } from '../buildings/construction';
import { forcesOf } from '../campaign/forces';
import { HUB_BUILDINGS, type HubBuilding } from '../campaign/visit';
import { secondsToTicks } from '../clock';
import { DISPATCH_TOWER, HUB_BUILDING_PLACES } from '../map/run-on-the-bank-map';
import { createMission, type MissionState, tick } from '../mission';
import { COLLATERAL } from '../scenarios/collateral';
import { RUN_ON_THE_BANK } from '../scenarios/run-on-the-bank';
import { SCENARIOS } from '../scenarios/scenario';
import { countOf } from '../testing/raid-setup';
import { playRunOnTheBank } from '../testing/run-on-the-bank-player';
import { runTicks } from '../testing/run-ticks';
import { createUnit, type Unit } from '../units/unit';
import { type BuildingType, CITY_BUILDING_TYPES, VALUES } from '../values';
import { briefingOf, DIALOGUE, OPENINGS } from './dialogue';
import { statementOf } from './statement';

const { runOnTheBank, encirclement } = VALUES;
const TIMES = runOnTheBank.waves.map(({ time }) => time);

const start = (hubBuildings: readonly HubBuilding[] = []) =>
  createMission({ scenario: RUN_ON_THE_BANK, seed: 1, hubBuildings });
const at = ({ story }: MissionState, name: string) => story?.happened[name] ?? null;
const goal = ({ story }: MissionState, id: string) => story?.goals.find((one) => one.id === id);
const current = ({ story }: MissionState) =>
  story?.goals.filter(({ done }) => !done).map(({ id }) => id);
const run = (state: MissionState, seconds: number) => runTicks(state, secondsToTicks(seconds));
const unitsOf = ({ units }: MissionState, faction: string): Unit[] =>
  units.filter((unit) => unit.faction === faction);
const destroy = (ones: readonly (Unit | Building)[]) => ones.forEach((one) => (one.health = 0));
const buildings = (state: MissionState, type?: BuildingType) =>
  state.buildings.filter((one) => one.faction === 'blue' && (!type || one.type === type));
const towerOf = (state: MissionState) => buildings(state, 'dispatchTower')[0] as Building;
const prepared = (state: MissionState) =>
  tick(state, [{ type: 'endCountdown', goal: 'cityPrepared' }]);
/** The raids of a wave. */
const wave = (state: MissionState, number: number) =>
  state.raids.active.filter((raid) => raid.number === number);
const targetsOf = (state: MissionState, number: number) =>
  wave(state, number).map(
    ({ targetId }) => state.buildings.find(({ id }) => id === targetId)?.type,
  );

/**
 * A mission whose buildings don't fall unless a test destroys them, without the units and turrets of the
 * start, in which the attack begins at once.
 */
function attacked(hubBuildings: readonly HubBuilding[] = []): MissionState {
  const state = start(hubBuildings);
  destroy(buildings(state, 'gunTurret'));
  for (const building of buildings(state)) if (building.health > 0) building.health = 1e9;
  // Somebody who can fight, far from the ways in, so that no help comes.
  for (const unit of state.units) unit.health = 1e9;
  tick(state);
  prepared(state);
  return state;
}

describe('the start of Run on the bank (REQ-WAR-003)', () => {
  it('is in the list by its name', () => {
    expect(SCENARIOS['runOnTheBank']).toBe(RUN_ON_THE_BANK);
  });

  it('has the camp, the units and the stock', () => {
    const state = start();
    expect(buildings(state).map(({ type }) => type)).toEqual([
      'campCentre',
      'fuelPlant',
      'fuelPlant',
      'substrateRefinery',
      'waterPump',
      'barracks',
      'gunTurret',
      'gunTurret',
      'dispatchTower',
    ]);
    expect(buildings(state).every(({ finished }) => finished)).toBe(true);
    const own = unitsOf(state, 'blue');
    expect(own).toHaveLength(8);
    expect(countOf(own, 'rifleInfantry')).toBe(3);
    expect(countOf(own, 'rocketInfantry')).toBe(1);
    expect(countOf(own, 'mainTank')).toBe(2);
    expect(countOf(own, 'repairBot')).toBe(1);
    expect(countOf(own, 'harvester')).toBe(1);
    expect(state.resources.blue).toEqual(runOnTheBank.start);
  });

  it('knows its field, so that the harvester sets out at once', () => {
    const state = start();
    const harvester = state.units.find(({ type }) => type === 'harvester') as Unit;
    let told = 0;
    let furthest = 0;
    for (let left = secondsToTicks(40); left > 0; left--) {
      tick(state);
      told += state.events.filter(({ type }) => type === 'noFieldLeft').length;
      furthest = Math.max(furthest, harvester.x);
    }
    expect(told).toBe(0);
    expect(furthest).toBeGreaterThan(45);
  });

  it('has the same units as missions 4 and 5, and what is new in 0.6.0 (AC-WAR-001.2)', () => {
    const before = createMission({ scenario: COLLATERAL, seed: 1 }).canMake;
    const { missionNumber, canMake } = start();
    expect(missionNumber).toBe(6);
    expect(canMake.units).toEqual([...before.units, 'mech', 'artillery']);
    expect(canMake.buildings).toEqual([...before.buildings, 'capacitorBank']);
  });

  it.each([7, 8])('has the shield carrier too as mission %d (AC-WAR-005.2)', (missionNumber) => {
    const sixth = start().canMake;
    const { canMake } = createMission({ scenario: RUN_ON_THE_BANK, seed: 1, missionNumber });
    expect(canMake.units).toEqual([...sixth.units, 'shieldCarrier']);
    expect(canMake.buildings).toEqual(sixth.buildings);
  });

  it.each([
    [6, 'newMeansOffered'],
    [7, 'shieldCarrierOffered'],
    [8, null],
  ])(
    'offers the radio what is new as mission %d once, with the first vehicle factory: %s (AC-WAR-005.3)',
    (missionNumber, expected) => {
      const state = createMission({ scenario: RUN_ON_THE_BANK, seed: 1, missionNumber });
      const names = ['newMeansOffered', 'shieldCarrierOffered'];
      const told: string[] = [];
      const listen = (ticks: number) => {
        for (let left = ticks; left > 0; left--) {
          tick(state);
          for (const event of state.events) {
            if (event.type === 'happened' && names.includes(event.name)) told.push(event.name);
          }
        }
      };
      listen(5);
      expect(told).toEqual([]);
      const factory = placeBuilding(state, 'vehicleFactory', 'blue', 30, 28, {
        finished: true,
      });
      listen(5);
      expect(told).toEqual(expected ? [expected] : []);
      // Another one is no news.
      destroy([factory]);
      listen(5);
      placeBuilding(state, 'vehicleFactory', 'blue', 30, 28, {
        finished: true,
      });
      listen(5);
      expect(told).toHaveLength(expected ? 1 : 0);
    },
  );

  it('has a script that knows every goal and message of the dialogue', () => {
    const names = Object.keys(start().story?.happened ?? {});
    const { goals, radio } = DIALOGUE.runOnTheBank;
    expect(names).toEqual(expect.arrayContaining(goals.map(({ id }) => id)));
    expect(names).toEqual(expect.arrayContaining(radio.map(({ when }) => when)));
  });

  it('tells the informant of all five waves (D-56.10)', () => {
    const forces = forcesOf(RUN_ON_THE_BANK);
    expect(forces?.waves).toEqual({
      count: 5,
      units: expect.arrayContaining([
        { type: 'augmentedTrooper', count: 8 },
        { type: 'rocketInfantry', count: 4 },
        { type: 'tamedBeast', count: 25 },
        { type: 'mainTank', count: 3 },
        { type: 'chimera', count: 1 },
      ]) as unknown,
    });
    expect(forces?.waves?.units).toHaveLength(5);
    expect(forces?.flares).toBe('hurtUnits');
  });
});

describe('the buildings of the city (AC-WAR-003.4)', () => {
  it('are the Dispatch tower, and the hub buildings that the mission was started with', () => {
    const state = start(['market', 'clinic']);
    const inCity = buildings(state).filter(({ type }) =>
      CITY_BUILDING_TYPES.some((one) => one === type),
    );
    expect(inCity.map(({ type, x, y, finished }) => ({ type, x, y, finished }))).toEqual([
      { type: 'dispatchTower', ...DISPATCH_TOWER, finished: true },
      { type: 'market', ...HUB_BUILDING_PLACES.market, finished: true },
      { type: 'clinic', ...HUB_BUILDING_PLACES.clinic, finished: true },
    ]);
  });

  it('are in no other mission, whatever the hub has', () => {
    for (const scenario of Object.values(SCENARIOS).filter(
      ({ story }) => story !== 'runOnTheBank',
    )) {
      const state = createMission({ scenario, seed: 1, hubBuildings: HUB_BUILDINGS });
      const types: string[] = state.buildings.map(({ type }) => type);
      expect(CITY_BUILDING_TYPES.filter((type) => types.includes(type))).toEqual([]);
    }
  });

  it('can be repaired by a repair bot', () => {
    const state = start(['bar']);
    const [bar] = buildings(state, 'bar') as [Building];
    bar.health = 300;
    const { x, y } = HUB_BUILDING_PLACES.bar;
    const bot = createUnit(state, 'repairBot', 'blue', x - 1, y + 1);
    tick(state);
    tick(state, [{ type: 'repair', faction: 'blue', unitIds: [bot.id], targetId: bar.id }]);
    run(state, 5);
    expect(bar.health).toBeGreaterThan(300);
  });

  it('cannot be constructed or hijacked', () => {
    const state = start(HUB_BUILDINGS);
    for (const type of CITY_BUILDING_TYPES) {
      expect(mayConstruct(state, 'blue', type as never), type).toBe(false);
      const [building] = buildings(state, type) as [Building];
      const { x, y } = middleOf(building);
      const bot = createUnit(state, 'repairBot', 'green', x - 2.5, y);
      tick(state);
      const targetId = building.id;
      tick(state, [{ type: 'hijack', faction: 'green', unitIds: [bot.id], targetId }]);
      expect(bot.order?.type, type).not.toBe('hijack');
    }
  });
});

describe('preparing (AC-WAR-003.1, 003.2)', () => {
  it('takes 240 seconds, and then the attack begins', () => {
    const state = start();
    tick(state);
    expect(current(state)).toEqual(['cityPrepared']);
    expect(goal(state, 'cityPrepared')?.canEnd).toBe(true);
    run(state, runOnTheBank.prepare - 1);
    expect(at(state, 'cityPrepared')).toBeNull();
    run(state, 2);
    expect(at(state, 'cityPrepared')).not.toBeNull();
    expect(current(state)).toEqual(['cityHeld']);
    expect(at(state, 'firstWaveSetOut')).not.toBeNull();
  });

  it('can be ended early, and then the attack begins at once', () => {
    const state = start();
    run(state, 10);
    prepared(state);
    expect(at(state, 'cityPrepared')).toBe(state.tick);
    run(state, 1);
    expect(wave(state, 1)).toHaveLength(1);
  });

  it('is not ended by the name of another goal, or a second time', () => {
    const state = start();
    tick(state, [{ type: 'endCountdown', goal: 'cityHeld' }]);
    run(state, 1);
    expect(at(state, 'cityPrepared')).toBeNull();
    prepared(state);
    const done = at(state, 'cityPrepared');
    prepared(state);
    expect(at(state, 'cityPrepared')).toBe(done);
    expect(goal(state, 'cityHeld')?.done).toBe(false);
  });
});

describe('the waves (AC-WAR-003.5)', () => {
  it('come at their times with their units, and from their sides', () => {
    const state = attacked();
    const began = at(state, 'cityPrepared') as number;
    const names = ['first', 'second', 'third', 'fourth', 'fifth'].map((one) => `${one}WaveSetOut`);
    const { width, height } = state.map;
    const seen = new Map<number, Unit>();
    const sides = TIMES.map(() => new Set<string>());
    const counts = TIMES.map(() => ({}) as Record<string, number>);
    for (let left = secondsToTicks((TIMES.at(-1) ?? 0) + 40); left > 0; left--) {
      tick(state);
      for (const { number, unitIds } of state.raids.active) {
        for (const unit of state.units.filter(({ id }) => unitIds.includes(id))) {
          if (seen.has(unit.id)) continue;
          seen.set(unit.id, unit);
          sides[number - 1]?.add(
            unit.x > width - 3 ? 'east' : unit.y > height - 3 ? 'south' : 'elsewhere',
          );
          const count = counts[number - 1] ?? {};
          count[unit.type] = (count[unit.type] ?? 0) + 1;
        }
      }
    }
    names.forEach((name, index) => {
      const late = (at(state, name) as number) - began - secondsToTicks(TIMES[index] ?? 0);
      expect(Math.abs(late), name).toBeLessThanOrEqual(1);
    });
    expect(sides.map((one) => [...one].sort())).toEqual([
      ['east'],
      ['south'],
      ['east'],
      ['east', 'south'],
      ['east'],
    ]);
    expect(counts).toEqual(
      runOnTheBank.waves.map(({ units }) =>
        Object.fromEntries(Object.entries(units).filter(([, count]) => count > 0)),
      ),
    );
  });

  it('are announced on the radio before anybody can be seen', () => {
    // The first is announced by what is said when goal 1 is done.
    const whens = DIALOGUE.runOnTheBank.radio.map(({ when }) => when);
    expect(whens).toEqual(
      expect.arrayContaining([
        'cityPrepared',
        'secondWaveSetOut',
        'thirdWaveSetOut',
        'fourthWaveSetOut',
        'fifthWaveSetOut',
      ]),
    );
    const state = attacked();
    tick(state);
    expect(at(state, 'firstWaveSetOut')).not.toBeNull();
    expect(at(state, 'beastSeen')).toBeNull();
  });

  it('are counted once they are beaten, and the last one wins the mission', () => {
    const state = attacked();
    const left = () => goal(state, 'cityHeld')?.count;
    expect(left()).toEqual({ now: 0, needed: 5 });
    TIMES.forEach((time, index) => {
      run(state, time - (TIMES[index - 1] ?? 0) + 8);
      expect(left()?.now).toBe(index);
      destroy(unitsOf(state, 'green'));
      for (const { waiting } of state.raids.active) waiting.length = 0;
      run(state, 0.2);
      expect(left()?.now).toBe(index + 1);
    });
    expect(at(state, 'cityHeld')).not.toBeNull();
    run(state, VALUES.story.lastWords + 1);
    expect(state.result?.outcome).toBe('won');
  });

  it('has a chimera with thick skin and fast healing in the last', () => {
    const state = attacked();
    run(state, (TIMES.at(-1) ?? 0) + 5);
    const [chimera] = state.units.filter(({ type }) => type === 'chimera');
    expect(chimera?.living?.mutations).toEqual(['thickSkin', 'fastHealing']);
  });
});

describe('what the waves head for (AC-WAR-003.6)', () => {
  it('is a hub building, and another for each half of a wave', () => {
    const state = attacked(['clinic', 'workshop', 'market', 'bar']);
    run(state, 1);
    const [first] = targetsOf(state, 1);
    expect(HUB_BUILDINGS).toContain(first);
    run(state, TIMES[3] ?? 0);
    const fourth = targetsOf(state, 4);
    expect(new Set(fourth).size).toBe(2);
    for (const type of fourth) expect(HUB_BUILDINGS).toContain(type);
  });

  it('is the tower if there is no hub building', () => {
    const state = attacked();
    run(state, 1);
    expect(targetsOf(state, 1)).toEqual(['dispatchTower']);
  });

  it('is always the tower for the last wave', () => {
    const state = attacked(HUB_BUILDINGS);
    run(state, (TIMES.at(-1) ?? 0) + 1);
    expect(targetsOf(state, 5)).toEqual(['dispatchTower']);
  });

  it('is the next hub building nearest to the one that fell, and the tower at the end', () => {
    const state = attacked(HUB_BUILDINGS);
    run(state, 1);
    const fallen: string[] = [];
    while (fallen.length < HUB_BUILDINGS.length) {
      const [raid] = wave(state, 1);
      const target = state.buildings.find(({ id }) => id === raid?.targetId) as Building;
      const from = middleOf(target);
      const others = buildings(state).filter(
        (one) => one !== target && HUB_BUILDINGS.some((type) => type === one.type),
      );
      const apart = (one: Building) => {
        const { x, y } = middleOf(one);
        return Math.hypot(x - from.x, y - from.y);
      };
      const nearest = others.sort((a, b) => apart(a) - apart(b))[0];
      fallen.push(target.type);
      destroy([target]);
      run(state, 0.2);
      expect(targetsOf(state, 1)).toEqual([nearest?.type ?? 'dispatchTower']);
    }
    expect([...fallen].sort()).toEqual([...HUB_BUILDINGS].sort());
  });
});

describe('losing and winning (AC-WAR-003.7, 003.8)', () => {
  it('is lost with the Dispatch tower', () => {
    const state = start(['clinic']);
    tick(state);
    destroy([towerOf(state)]);
    tick(state);
    expect(state.result?.outcome).toBe('lost');
    expect(at(state, 'towerDestroyed')).toBe(state.tick);
  });

  it('goes on without a camp centre, a building or a unit', () => {
    const state = start(HUB_BUILDINGS);
    tick(state);
    destroy(state.buildings.filter(({ type }) => type !== 'dispatchTower'));
    destroy(state.units);
    run(state, 5);
    expect(state.result).toBeUndefined();
    expect(at(state, 'campCentreLost')).not.toBeNull();
  });

  it('is not lost after the last goal', () => {
    const state = attacked();
    TIMES.forEach((time, index) => {
      run(state, time - (TIMES[index - 1] ?? 0) + 5);
      destroy(unitsOf(state, 'green'));
      for (const { waiting } of state.raids.active) waiting.length = 0;
    });
    run(state, 0.5);
    expect(at(state, 'cityHeld')).not.toBeNull();
    destroy([towerOf(state)]);
    run(state, VALUES.story.lastWords + 1);
    expect(state.result?.outcome).toBe('won');
    expect(at(state, 'towerDestroyed')).toBeNull();
  });

  it('has the hub buildings that were destroyed in its result, and says so once (AC-HUB-012.1)', () => {
    const state = start(HUB_BUILDINGS);
    tick(state);
    destroy(buildings(state, 'market'));
    tick(state);
    const told = at(state, 'hubBuildingLost');
    expect(told).toBe(state.tick);
    destroy(buildings(state, 'clinic'));
    tick(state);
    expect(at(state, 'hubBuildingLost')).toBe(told);
    destroy([towerOf(state)]);
    tick(state);
    expect(state.result?.hubBuildingsDestroyed).toEqual(['market', 'clinic']);
  });

  it('leaves them out of the result if all stand', () => {
    const state = start(HUB_BUILDINGS);
    tick(state);
    destroy([towerOf(state)]);
    tick(state);
    expect(state.result).toBeDefined();
    expect(state.result).not.toHaveProperty('hubBuildingsDestroyed');
  });
});

describe('a player with nobody left who can fight (AC-WAR-003.7)', () => {
  /** Nobody who can fight, and nothing in stock. */
  function broke(...lost: BuildingType[]): MissionState {
    const state = start();
    tick(state);
    destroy(unitsOf(state, 'blue'));
    destroy(buildings(state).filter(({ type }) => lost.includes(type)));
    Object.assign(state.resources.blue, { substrate: 0, water: 0 });
    return state;
  }
  const fighters = (state: MissionState) =>
    unitsOf(state, 'blue').filter(({ type }) => type === 'rocketInfantry');

  it('gets what the next building costs while a camp centre stands', () => {
    const state = broke('waterPump');
    run(state, encirclement.advance + 2);
    expect(state.resources.blue.substrate).toBe(VALUES.buildings.waterPump.substrate);
    expect(fighters(state)).toEqual([]);
  });

  it('gets what a squad costs without one, if the barracks stands', () => {
    const state = broke('campCentre', 'waterPump');
    run(state, encirclement.advance + 2);
    const { water = 0 } = VALUES.units.rocketInfantry;
    expect(state.resources.blue.water).toBeGreaterThanOrEqual(water);
  });

  it('gets two squads by the road when nothing can make anybody, again and again', () => {
    const state = broke('campCentre', 'barracks');
    run(state, encirclement.advance + VALUES.story.arrivalPatience + 2);
    expect(fighters(state)).toHaveLength(2);
    destroy(unitsOf(state, 'blue'));
    run(state, encirclement.advance + VALUES.story.arrivalPatience + 2);
    expect(fighters(state)).toHaveLength(2);
  });

  it('gets nothing while a tank is left', () => {
    const state = broke('campCentre', 'barracks');
    createUnit(state, 'mainTank', 'blue', 20.5, 24.5);
    run(state, 2 * encirclement.advance);
    expect(fighters(state)).toEqual([]);
  });
});

describe('the edges of never being stuck (AC-WAR-003.7)', () => {
  /** Nobody who can fight, no camp centre and no pump, and nothing in stock. */
  function helpless(): MissionState {
    const state = start();
    tick(state);
    destroy(unitsOf(state, 'blue'));
    destroy(buildings(state, 'campCentre'));
    destroy(buildings(state, 'waterPump'));
    Object.assign(state.resources.blue, { substrate: 0, water: 0 });
    return state;
  }
  const rockets = (state: MissionState) => countOf(unitsOf(state, 'blue'), 'rocketInfantry');
  const helpComes = encirclement.advance + VALUES.story.arrivalPatience + 2;

  it('gives nothing for a squad that is paid already', () => {
    const state = helpless();
    const [barracks] = buildings(state, 'barracks') as [Building];
    // Not made in time, because its time starts over again and again.
    barracks.production = { ...barracks.production, queue: ['rocketInfantry'] } as never;
    for (let left = secondsToTicks(encirclement.advance + 2); left > 0; left--) {
      tick(state);
      Object.assign(barracks.production as object, { queue: ['rocketInfantry'], ticks: 0 });
      destroy(unitsOf(state, 'blue'));
    }
    expect(state.resources.blue.water).toBe(0);
  });

  it('sends nobody while a mobile camp is left, which can make everything', () => {
    const state = helpless();
    destroy(buildings(state, 'barracks'));
    createUnit(state, 'mobileCamp', 'blue', 20.5, 24.5);
    run(state, helpComes);
    expect(rockets(state)).toBe(0);
  });

  it('counts a deployed mech as nobody, because it cannot go where it is needed', () => {
    const state = helpless();
    destroy(buildings(state, 'barracks'));
    const mech = createUnit(state, 'mech', 'blue', 20.5, 24.5);
    mech.deployed = { readyTick: 0 };
    run(state, helpComes);
    expect(rockets(state)).toBe(2);
  });

  it('sends nobody once the city is held', () => {
    const state = helpless();
    destroy(buildings(state, 'barracks'));
    const { story } = state;
    if (!story) throw new Error('no story');
    story.happened['cityHeld'] = state.tick;
    run(state, 1);
    expect(at(state, 'helpless')).toBeNull();
  });
});

describe('what is said', () => {
  it('drops the talk of the start once the attack begins, so that the first wave is announced in time (AC-WAR-003.5)', () => {
    const entry = DIALOGUE.runOnTheBank.radio.find(({ when }) => when === 'missionStarted');
    const state = start();
    tick(state);
    expect(entry?.tooLate?.(state)).toBe(false);
    prepared(state);
    expect(entry?.tooLate?.(state)).toBe(true);
  });

  it('warns of the tower just below half its health', () => {
    const state = start();
    tick(state);
    const { health } = VALUES.buildings.dispatchTower;
    towerOf(state).health = health / 2;
    tick(state);
    expect(at(state, 'towerWeak')).toBeNull();
    towerOf(state).health = health / 2 - 1;
    tick(state);
    expect(at(state, 'towerWeak')).toBe(state.tick);
  });
});

describe('the flares', () => {
  it('are announced 330 seconds after the start, and 240 after that', () => {
    const state = start();
    for (const building of buildings(state)) building.health = 1e9;
    const called: number[] = [];
    let before: number | null = null;
    for (
      let left = secondsToTicks(runOnTheBank.firstFlare + runOnTheBank.flareInterval + 5);
      left;
    ) {
      tick(state);
      left--;
      const now = at(state, 'flareCalled');
      if (now !== null && now !== before) called.push(now);
      before = now;
    }
    expect(called.map((one) => Math.round(one / secondsToTicks(1)))).toEqual([330, 570]);
  });
});

describe('played to the end (D-11.5, AC-WAR-001.3)', () => {
  it.each<{ name: string; hubBuildings: HubBuilding[] }>([
    { name: 'no hub building', hubBuildings: [] },
    { name: 'two hub buildings', hubBuildings: ['clinic', 'market'] },
  ])('is won with $name, in 12 to 15 minutes', ({ hubBuildings }) => {
    const state = playRunOnTheBank({ hubBuildings, tanks: 8, ticks: secondsToTicks(16 * 60) });
    const minutes = state.tick / secondsToTicks(60);
    expect(state.result?.outcome).toBe('won');
    expect(minutes).toBeGreaterThan(12);
    expect(minutes).toBeLessThan(15);
  });

  it('is won as mission 7 too, with a shield carrier and what goes by that number (AC-WAR-005.2)', () => {
    let carriers = 0;
    const state = playRunOnTheBank(
      {
        missionNumber: 7,
        hubBuildings: [],
        tanks: 8,
        shield: true,
        ticks: secondsToTicks(16 * 60),
      },
      ({ units }) => {
        carriers = Math.max(carriers, countOf(units, 'shieldCarrier'));
      },
    );
    expect(carriers).toBe(1);
    expect(state.result?.outcome).toBe('won');
    expect(state.tick / secondsToTicks(60)).toBeLessThan(15);
    expect(at(state, 'shieldCarrierOffered')).not.toBeNull();
    expect(at(state, 'newMeansOffered')).toBeNull();
    expect(goal(state, 'cityHeld')?.count).toEqual({ now: 5, needed: 5 });
    expect(at(state, 'sixthWaveSetOut')).toBeNull();
    // Nobody is promoted twice, and there is no second bonus (AC-WAR-005.4).
    const { result } = state;
    if (!result) throw new Error('no result');
    const charges = (missionNumber: number) =>
      statementOf('runOnTheBank', 460_000, result, { missionNumber }).lines.map(
        ({ charge }) => charge,
      );
    expect(charges(6)).toContain('victoryBonus');
    expect(charges(7)).not.toContain('victoryBonus');
    const opening = OPENINGS[7] ?? [];
    expect(opening.length).toBeGreaterThan(0);
    expect(briefingOf('runOnTheBank', false, 7)).toEqual([
      ...opening,
      ...DIALOGUE.runOnTheBank.briefing,
    ]);
  });
});
