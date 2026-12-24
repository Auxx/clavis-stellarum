import { describe, expect, it } from 'vitest';
import type { Building } from '../buildings/building';
import { CONSTRUCTIBLE_TYPES } from '../buildings/availability';
import { secondsToTicks, TICK_RATE } from '../clock';
import type { Command } from '../commands';
import { flareStatus } from '../economy/flares';
import { AMBUSH, NEST, RIDGE, RIG, RIG_SIDE, VALLEY } from '../map/first-instalment-map';
import { distance, distanceToRect } from '../map/map-checks';
import { objectTiles, TileKind } from '../map/map-data';
import { createMission, type MissionState, tick } from '../mission';
import { DEV_SCENARIOS } from '../scenarios/dev-scenarios';
import { FIRST_INSTALMENT } from '../scenarios/first-instalment';
import { SCENARIOS } from '../scenarios/scenario';
import { runTicks } from '../testing/run-ticks';
import { createUnit, type Point, type Unit } from '../units/unit';
import { type UnitType, VALUES } from '../values';
import { canSee } from '../vision';
import { sendPack } from '../wildlife/packs';
import { DIALOGUE } from './dialogue';

const { rigHealth, botReplacement, reading, packs, flare, patrol, patrolDelay, help } =
  VALUES.firstInstalment;
const FULL = VALUES.buildings.surveyRig.health;

const start = () => createMission({ scenario: FIRST_INSTALMENT, seed: 1 });
const run = (state: MissionState, seconds: number) => runTicks(state, secondsToTicks(seconds));
const at = ({ story }: MissionState, name: string) => story?.happened[name] ?? null;
const goals = ({ story }: MissionState) => story?.goals.map(({ id, done }) => [id, done]);
const rigOf = (state: MissionState) =>
  state.buildings.find(({ type }) => type === 'surveyRig') as Building;
const sideOf = (state: MissionState, side: Unit['faction']) =>
  state.units.filter(({ faction }) => faction === side);
const typed = (state: MissionState, type: UnitType) =>
  state.units.filter((unit) => unit.type === type && unit.faction !== 'red');

/** Puts units on a place at once, as if they had walked there. */
function put(units: readonly Unit[], { x, y }: Point): void {
  units.forEach((unit) => Object.assign(unit, { x, y, hold: { x, y }, travel: null, order: null }));
}

/** Runs until something happens, and fails if it doesn't within so many seconds. */
function runUntil(state: MissionState, name: string, seconds: number): void {
  for (let left = secondsToTicks(seconds); left > 0 && at(state, name) === null; left--) {
    tick(state);
  }
  expect(at(state, name), name).not.toBeNull();
}

/** Leaves the player only a squad that nobody can hurt, at the start, so that a goal takes its time. */
function withGuard(state: MissionState): Unit {
  const [guard] = typed(state, 'rifleInfantry');
  if (!guard) throw new Error('no squad');
  state.units = [guard];
  guard.health = 1e9;
  return guard;
}

/** The rig is found and repaired, and the first pack is no matter. */
function repaired(): { state: MissionState; guard: Unit } {
  const state = start();
  const guard = withGuard(state);
  put([guard], RIG_SIDE);
  rigOf(state).health = FULL;
  tick(state);
  expect(at(state, 'rigRepaired')).toBe(1);
  put([guard], state.map.blueStart);
  state.units = [guard];
  return { state, guard };
}

/** Runs a number of ticks in which no pack gets anywhere. */
function runUndisturbed(state: MissionState, guard: Unit, ticks: number): void {
  for (let left = ticks; left > 0; left--) {
    state.units = [guard];
    tick(state);
  }
}

/** The reading is done, and nobody but the guard is on the map. */
function read(): { state: MissionState; guard: Unit } {
  const { state, guard } = repaired();
  runUndisturbed(state, guard, secondsToTicks(reading));
  state.units = [guard];
  expect(at(state, 'readingDone')).toBe(state.tick);
  return { state, guard };
}

describe('the start of mission 2 (REQ-TUT-003)', () => {
  it('can be opened by its name, and is a mission of the campaign', () => {
    expect(DEV_SCENARIOS['first-instalment']).toBe(FIRST_INSTALMENT);
    expect(SCENARIOS['first-instalment']).toBe(FIRST_INSTALMENT);
  });

  it('has the units of the requirement, a slab, and nothing that can be made', () => {
    const state = start();
    expect(sideOf(state, 'blue').map(({ type }) => type)).toEqual([
      'scoutVehicle',
      'rifleInfantry',
      'rifleInfantry',
      'rocketInfantry',
      'rocketInfantry',
      'repairBot',
    ]);
    expect(sideOf(state, 'wildlife').map(({ type }) => type)).toEqual(['slab']);
    expect(sideOf(state, 'red')).toEqual([]);
    expect(state.canMake).toEqual({ buildings: [], units: [] });
  });

  it('has a script that knows every goal and message of the dialogue', () => {
    const names = Object.keys(start().story?.happened ?? {});
    const { goals: said, radio } = DIALOGUE.firstInstalment;
    expect(names).toEqual(expect.arrayContaining(said.map(({ id }) => id)));
    expect(names).toEqual(expect.arrayContaining(radio.map(({ when }) => when)));
  });

  it('leaves the player alone who does nothing', () => {
    const state = start();
    run(state, 120);
    expect(state.result).toBeUndefined();
    expect(state.flare).toBeNull();
    expect(sideOf(state, 'blue')).toHaveLength(6);
    expect(goals(state)).toEqual([['depositFound', false]]);
  });
});

describe('the survey rig (AC-TUT-003.2, 003.8)', () => {
  it("is the player's, starts at 30% health, and is on no menu", () => {
    const rig = rigOf(start());
    expect(rig).toMatchObject({ faction: 'blue', finished: true, health: FULL * rigHealth });
    expect(rigHealth).toBe(0.3);
    expect(CONSTRUCTIBLE_TYPES).not.toContain('surveyRig');
    expect(VALUES.buildings.surveyRig).toMatchObject({ fuelNeeded: 0, vision: 6 });
  });

  it('is repaired by a repair bot that is ordered to, and then drills', () => {
    const state = start();
    const [bot] = typed(state, 'repairBot') as [Unit];
    const rig = rigOf(state);
    put([bot], { x: RIG.x - 6, y: RIG.y });
    tick(state, [{ type: 'repair', faction: 'blue', unitIds: [bot.id], targetId: rig.id }]);
    // Nobody else is there, so the pack is after the bot.
    state.units = state.units.filter(({ type }) => type !== 'nipper');
    run(state, 30);
    expect(rig.health).toBeGreaterThan(FULL * 0.5);
    expect(goals(state)?.at(-1)).toEqual(['rigRepaired', false]);
    expect(rig.drilling).toBeUndefined();
    runUntil(state, 'rigRepaired', 60);
    expect(rig.health).toBe(FULL);
    expect(rig.drilling).toBe(true);
  });

  it('stops drilling once it has a reading', () => {
    const { state } = read();
    expect(rigOf(state).drilling).toBe(false);
  });
});

describe('the way to the rig', () => {
  it('"Find the fuel deposit" is done within 5 tiles of the rig (AC-TUT-003.1)', () => {
    const state = start();
    const guard = withGuard(state);
    put([guard], { x: RIG.x - 5.1, y: RIG.y });
    tick(state);
    expect(goals(state)).toEqual([['depositFound', false]]);
    // It is a search, so its place isn't shown.
    expect(state.story?.goals[0]?.place).toBeNull();
    put([guard], { x: RIG.x - 4.9, y: RIG.y });
    tick(state);
    expect(goals(state)).toEqual([
      ['depositFound', true],
      ['rigRepaired', false],
    ]);
    expect(state.story?.goals[1]?.place).toEqual(RIG);
  });

  it('sends a pack of 4 at the units on their way, and not at the rig (AC-TUT-003.1, 003.2)', () => {
    const state = start();
    const guard = withGuard(state);
    put([guard], { x: AMBUSH.x - 10.1, y: AMBUSH.y });
    tick(state);
    expect(state.packs).toEqual([]);
    put([guard], AMBUSH);
    tick(state);
    expect(typed(state, 'nipper')).toHaveLength(4);
    expect(state.packs[0]?.targetId).toBe(guard.id);
    // They reach the unit before the rig, which none of them touches.
    guard.nextShotTick = Infinity;
    run(state, 15);
    expect(guard.health).toBeLessThan(1e9);
    expect(rigOf(state).health).toBe(FULL * rigHealth);
    expect(at(state, 'firstPackSeen')).not.toBeNull();
    expect(at(state, 'firstPackDead')).toBeNull();
    guard.nextShotTick = 0;
    runUntil(state, 'firstPackDead', 60);
    expect(typed(state, 'nipper')).toEqual([]);
    expect(at(state, 'secondPackSeen')).toBeNull();
  });

  it('speaks of the slab when it is seen, and again when it is provoked', () => {
    const state = start();
    const guard = withGuard(state);
    const slab = createUnit(state, 'slab', 'wildlife', 28.5, 16.5);
    tick(state);
    expect(at(state, 'slabSeen')).toBeNull();
    put([guard], { x: slab.x, y: slab.y + 5 });
    tick(state);
    run(state, 1);
    expect(at(state, 'slabSeen')).not.toBeNull();
    expect(at(state, 'slabProvoked')).toBeNull();
    put([guard], { x: slab.x, y: slab.y + 1.5 });
    tick(state);
    expect(at(state, 'slabProvoked')).toBe(state.tick);
  });
});

describe('a lost repair bot (AC-TUT-003.3)', () => {
  const bots = (state: MissionState) => typed(state, 'repairBot');

  it('is replaced after 20 seconds from the edge, as often as needed', () => {
    const state = start();
    // They get through, as if the first pack had come and gone.
    if (state.story) state.story.happened['firstPackSent'] = 0;
    for (let time = 0; time < 3; time++) {
      const [bot] = bots(state) as [Unit];
      bot.health = 0;
      tick(state);
      expect(bots(state)).toEqual([]);
      run(state, botReplacement - 0.1);
      expect(state.arrivals).toEqual([]);
      run(state, 0.3);
      expect(bots(state)).toHaveLength(1);
      expect(bots(state)[0]?.x).toBeLessThan(2);
      // Only one.
      run(state, botReplacement * 2);
      expect(bots(state)).toHaveLength(1);
    }
  });

  it('is replaced by one that goes to the rig and repairs it by itself', () => {
    const state = start();
    const guard = withGuard(state);
    put([guard], RIG_SIDE);
    tick(state);
    state.units = [guard];
    runUntil(state, 'rigRepaired', 20 + 60 + 90);
    expect(at(state, 'botSent')).toBeNull();
  });

  it('is not replaced once the rig is repaired', () => {
    const { state } = repaired();
    run(state, botReplacement * 2);
    expect(bots(state)).toEqual([]);
    expect(at(state, 'botSent')).toBeNull();
  });
});

describe('protecting the rig (AC-TUT-003.4)', () => {
  it('counts down 4 minutes', () => {
    const { state } = repaired();
    expect(reading).toBe(240);
    expect(state.story?.goals.at(-1)).toMatchObject({
      id: 'readingDone',
      ticksLeft: secondsToTicks(240),
      place: RIG,
    });
    const done = read().state;
    expect(at(done, 'readingDone')).toBe(1 + secondsToTicks(240));
    expect(at(done, 'readingHalfway')).toBe(1 + secondsToTicks(120));
  });

  it('brings packs of 4, 5 and 6 at their times, which go for the rig', () => {
    const { state, guard } = repaired();
    expect(packs).toEqual([
      { time: 20, size: 4 },
      { time: 90, size: 5 },
      { time: 170, size: 6 },
    ]);
    for (const { time, size } of packs) {
      while (state.tick < secondsToTicks(time)) tick(state);
      expect(typed(state, 'nipper')).toEqual([]);
      tick(state);
      expect(typed(state, 'nipper')).toHaveLength(size);
      expect(state.packs[0]?.targetId).toBe(rigOf(state).id);
      state.units = [guard];
    }
  });

  it('has the packs run past units that leave them alone, and bite the rig', () => {
    const { state } = repaired();
    // On both sides of the way, not on it.
    const bystanders = [
      createUnit(state, 'repairBot', 'blue', NEST.x - 2, 14.5),
      createUnit(state, 'repairBot', 'blue', NEST.x + 5, 14.5),
    ];
    const rig = rigOf(state);
    sendPack(state, NEST, 6, rig.id);
    let nearest = Infinity;
    for (let left = secondsToTicks(15); left > 0; left--) {
      tick(state);
      for (const nipper of typed(state, 'nipper')) {
        for (const unit of bystanders) nearest = Math.min(nearest, distance(nipper, unit));
      }
    }
    // Near enough to see them.
    expect(nearest).toBeLessThan(VALUES.units.nipper.vision);
    for (const { health } of bystanders) expect(health).toBe(VALUES.units.repairBot.health);
    expect(rig.health).toBeLessThan(FULL);
  });

  it('speaks of the second pack when the player sees it', () => {
    const { state } = repaired();
    run(state, packs[0]?.time ?? 0);
    tick(state);
    expect(at(state, 'rigPack1Sent')).not.toBeNull();
    expect(at(state, 'secondPackSeen')).toBeNull();
    runUntil(state, 'secondPackSeen', 15);
  });

  it('announces one flare, 120 seconds after the repair', () => {
    const { state, guard } = repaired();
    expect(flare).toBe(120);
    runUndisturbed(state, guard, secondsToTicks(120) - 1);
    expect(state.flare).toBeNull();
    tick(state);
    expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: VALUES.flares.warning });
    expect(read().state.flaresBegun).toBe(1);
  });
});

describe('the patrol (AC-TUT-003.5)', () => {
  it('comes from the east, 30 seconds after two rocket squads arrive in the west', () => {
    const { state } = read();
    expect(patrolDelay).toBe(30);
    expect(goals(state)?.at(-1)).toEqual(['patrolDefeated', false]);
    expect(state.story?.goals.at(-1)?.count).toEqual({ now: 0, needed: 3 });
    expect(patrol).toEqual(['mainTank', 'rifleInfantry', 'rifleInfantry']);
    expect(help).toEqual(['rocketInfantry', 'rocketInfantry']);
    run(state, 0.2);
    const rockets = typed(state, 'rocketInfantry');
    expect(rockets).toHaveLength(2);
    for (const { x } of rockets) expect(x).toBeLessThan(3);
    run(state, patrolDelay - 0.3);
    expect(sideOf(state, 'red')).toEqual([]);
    run(state, 0.3);
    const red = sideOf(state, 'red');
    expect(red.map(({ type }) => type).sort()).toEqual([...patrol].sort());
    for (const { x } of red) expect(x).toBeGreaterThan(state.map.width - 3);
    // The count doesn't take those for destroyed who were still on their way.
    expect(state.story?.goals.at(-1)?.count?.now).toBe(0);
  });

  it('comes although somebody watches both roads from the east (AC-TUT-001.5)', () => {
    const { state } = read();
    const { width } = state.map;
    for (const y of [5.5, 25.5]) {
      createUnit(state, 'rifleInfantry', 'blue', width - 2.5, y).nextShotTick = Infinity;
    }
    run(state, patrolDelay + VALUES.story.arrivalPatience - 0.1);
    expect(sideOf(state, 'red')).toEqual([]);
    run(state, 0.3);
    expect(sideOf(state, 'red')).toHaveLength(patrol.length);
  });

  it('attacks what it meets, and then the rig', () => {
    const { state } = read();
    run(state, patrolDelay + 0.2);
    // Somebody on both roads, near where they meet.
    const met = createUnit(state, 'harvester', 'blue', 70.5, 14.5);
    met.health = 100;
    const rig = rigOf(state);
    for (let left = secondsToTicks(60); left > 0 && met.health > 0; left--) tick(state);
    expect(met.health).toBe(0);
    expect(rig.health).toBe(FULL);
    state.units = state.units.filter(({ type }) => type !== 'rocketInfantry');
    runUntil(state, 'rigDestroyed', 90);
    expect(state.result?.outcome).toBe('lost');
  });

  it('is defeated once all of it is destroyed, which the goal counts', () => {
    const { state } = read();
    run(state, patrolDelay + 0.2);
    sideOf(state, 'red').forEach((unit, i) => {
      expect(state.story?.goals.at(-1)?.count).toEqual({ now: i, needed: 3 });
      expect(at(state, 'patrolDefeated')).toBeNull();
      unit.health = 0;
      tick(state);
    });
    expect(at(state, 'patrolDefeated')).toBe(state.tick);
    expect(goals(state)?.at(-1)).toEqual(['ridgeReached', false]);
    expect(state.story?.goals.at(-1)?.place).toEqual(RIDGE);
  });
});

describe('the ridge (AC-TUT-003.6)', () => {
  const seesCamp = (state: MissionState) =>
    state.bystanders.filter((unit) => canSee(state, 'blue', unit)).length;

  it('has a camp of at least 40 tanks behind it, which are only there to be seen', () => {
    const state = start();
    expect(state.bystanders.filter(({ type }) => type === 'mainTank')).toHaveLength(40);
    const ids = [...state.units, ...state.bystanders, ...state.buildings].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    const tiles = state.bystanders.map(({ x, y }) => ({ x: Math.floor(x), y: Math.floor(y) }));
    expect(new Set(tiles.map(({ x, y }) => `${x},${y}`)).size).toBe(tiles.length);
    for (const { x, y } of tiles) {
      expect(distanceToRect({ x, y }, VALLEY)).toBe(0);
      expect(state.blocked.tiles[y * state.map.width + x], `${x}, ${y}`).toBe(0);
    }
    // No system knows of them, so they cost no time and never act.
    const before = JSON.stringify(state.bystanders);
    run(state, 10);
    expect(JSON.stringify(state.bystanders)).toBe(before);
  });

  it('uncovers the camp for good, and wins the mission within 30 seconds', () => {
    const { state, guard } = read();
    run(state, patrolDelay + 0.2);
    for (const unit of sideOf(state, 'red')) unit.health = 0;
    tick(state);
    put([guard], { x: RIDGE.x - 3.1, y: RIDGE.y });
    tick(state);
    expect(at(state, 'ridgeReached')).toBeNull();
    expect(seesCamp(state)).toBe(0);
    put([guard], { x: RIDGE.x - 2.9, y: RIDGE.y });
    tick(state);
    expect(at(state, 'ridgeReached')).toBe(state.tick);
    tick(state);
    expect(seesCamp(state)).toBe(state.bystanders.length);
    put([guard], state.map.blueStart);
    run(state, 5);
    expect(seesCamp(state)).toBe(state.bystanders.length);
    const camp = state.buildings.filter(({ faction }) => faction === 'red');
    const known = state.vision.blue.remembered.map(({ id }) => id);
    expect(known.sort()).toEqual(camp.map(({ id }) => id).sort());
    expect(state.result).toBeUndefined();
    run(state, 25);
    expect(state.result?.outcome).toBe('won');
  });

  it('counts at once if somebody was there before (AC-TUT-001.4)', () => {
    const { state, guard } = read();
    put([guard], RIDGE);
    tick(state);
    expect(at(state, 'ridgeVisited')).toBe(state.tick);
    expect(at(state, 'ridgeReached')).toBeNull();
    put([guard], state.map.blueStart);
    run(state, patrolDelay + 0.2);
    for (const unit of sideOf(state, 'red')) unit.health = 0;
    tick(state);
    expect(at(state, 'ridgeReached')).toBe(state.tick);
    // Nobody is sent to where they have been.
    const entry = DIALOGUE.firstInstalment.radio.find(({ when }) => when === 'patrolDefeated');
    expect(entry?.tooLate?.(state)).toBe(true);
  });
});

describe('losing mission 2 (AC-TUT-003.7)', () => {
  it('takes the rig', () => {
    const state = start();
    rigOf(state).health = 0;
    tick(state);
    expect(state.result?.outcome).toBe('lost');
    expect(at(state, 'rigDestroyed')).toBe(state.tick);
    expect(at(state, 'everyUnitLost')).toBeNull();
  });

  it('takes every unit that can fight, so a repair bot alone loses', () => {
    const state = start();
    const [last, ...others] = sideOf(state, 'blue').filter(({ type }) => type !== 'repairBot');
    for (const unit of others) unit.health = 0;
    tick(state);
    expect(state.result).toBeUndefined();
    (last as Unit).health = 0;
    tick(state);
    expect(sideOf(state, 'blue').map(({ type }) => type)).toEqual(['repairBot']);
    expect(state.result?.outcome).toBe('lost');
    expect(at(state, 'everyUnitLost')).toBe(state.tick);
    expect(at(state, 'rigDestroyed')).toBeNull();
  });

  it('counts reinforcements that are still on their way', () => {
    const { state, guard } = read();
    // They are called at the end of the same tick, and not on the map yet.
    expect(state.arrivals).toContainEqual(expect.objectContaining({ faction: 'blue' }));
    guard.health = 0;
    tick(state);
    expect(state.result).toBeUndefined();
    run(state, 1);
    expect(sideOf(state, 'blue').map(({ type }) => type)).toEqual(help);
    expect(state.result).toBeUndefined();
  });

  it('is over once the last goal is done', () => {
    const { state, guard } = read();
    run(state, patrolDelay + 0.2);
    for (const unit of sideOf(state, 'red')) unit.health = 0;
    put([guard], RIDGE);
    tick(state);
    expect(at(state, 'ridgeReached')).toBe(state.tick);
    rigOf(state).health = 0;
    state.units = [];
    run(state, VALUES.story.lastWords);
    expect(state.result?.outcome).toBe('won');
    expect(at(state, 'rigDestroyed')).toBeNull();
    expect(at(state, 'everyUnitLost')).toBeNull();
  });
});

describe('playing mission 2 with orders', () => {
  // Dietz says to stay close to the rig.
  const POST = RIG_SIDE;

  /**
   * Sends all units to the rig, into the shade for the flare, at the patrol and on to the ridge.
   * `isLeft` says which types are left after a careless start. A slow player gives the first order
   * against the patrol 8 seconds after it was seen, and sends everyone at the same target.
   */
  function play(isLeft: (type: UnitType) => boolean = () => true, { slow = false } = {}) {
    const state = start();
    state.units = state.units.filter(({ type, faction }) => faction !== 'blue' || isLeft(type));
    const shade = state.map.objects
      .filter(({ kind }) => kind === 'wreck')
      .flatMap((wreck) => objectTiles(wreck).filter(({ kind }) => kind === TileKind.Shelter));
    const move = (units: readonly Unit[], { x, y }: Point): Command => {
      return { type: 'move', faction: 'blue', unitIds: units.map(({ id }) => id), x, y };
    };
    let commands = [move(sideOf(state, 'blue'), POST)];
    let sent: 'post' | 'shade' | 'ridge' = 'post';
    while (!state.result && state.tick < 15 * 60 * TICK_RATE) {
      tick(state, commands);
      commands = [];
      const own = sideOf(state, 'blue');
      const wanted =
        at(state, 'patrolDefeated') !== null
          ? 'ridge'
          : flareStatus(state).phase === 'none'
            ? 'post'
            : 'shade';
      if (wanted !== sent) {
        if (wanted === 'shade') {
          own.forEach((unit, i) => {
            const { x, y } = shade[i] ?? POST;
            commands.push(move([unit], { x: x + 0.5, y: y + 0.5 }));
          });
        } else commands.push(move(own, wanted === 'ridge' ? RIDGE : POST));
        sent = wanted;
      }
      // Rockets on the tank and the others on the infantry, as Dietz says.
      const seen = at(state, 'patrolSeen');
      if (seen === null || state.tick % 40 !== 0) continue;
      if (slow && state.tick < seen + secondsToTicks(8)) continue;
      const foes = sideOf(state, 'red');
      const tank = foes.find(({ type }) => type === 'mainTank');
      const squad = foes.find(({ type }) => type !== 'mainTank');
      for (const isRocket of [true, false]) {
        const target = isRocket || slow ? (tank ?? squad) : (squad ?? tank);
        const unitIds = own
          .filter(({ type }) => (type === 'rocketInfantry') === isRocket)
          .map(({ id }) => id);
        if (target)
          commands.push({ type: 'attack', faction: 'blue', unitIds, targetId: target.id });
      }
    }
    return { state, minutes: state.tick / TICK_RATE / 60 };
  }

  it('wins with a few losses, and hears every message but those of a loss and the slab', () => {
    const { state, minutes } = play();
    expect(state.result?.outcome).toBe('won');
    expect(state.result?.unitsLost).toBeLessThanOrEqual(2);
    // 19 nippers and the patrol.
    expect(state.result?.enemiesDestroyed).toBe(22);
    // Without a pause and by the shortest way, less than the 8 to 12 of a new player.
    expect(minutes).toBeGreaterThan(6);
    expect(minutes).toBeLessThan(10);
    for (const { when, onLoss } of DIALOGUE.firstInstalment.radio) {
      if (onLoss || when === 'slabProvoked') continue;
      expect(at(state, when), when).not.toBeNull();
    }
  });

  it('is also won by a player who is slow and ignores what beats what', () => {
    expect(play(undefined, { slow: true }).state.result?.outcome).toBe('won');
  });

  it.each(['rifleInfantry', 'rocketInfantry'] as const)(
    'can still be won without any %s from the start',
    (missing) => {
      expect(play((type) => type !== missing).state.result?.outcome).toBe('won');
    },
  );

  it('is lost soon by somebody who has next to nothing left', () => {
    const { state, minutes } = play((type) => type === 'scoutVehicle');
    expect(state.result?.outcome).toBe('lost');
    expect(minutes).toBeLessThan(5);
  });
});
