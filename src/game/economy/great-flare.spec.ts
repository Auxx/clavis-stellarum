import { beforeEach, describe, expect, it } from 'vitest';
import { helpingTowers } from '../buildings/broadcast-tower';
import { type Building, placeBuilding } from '../buildings/building';
import { workingClinics } from '../buildings/gene-clinic';
import { radarWorks } from '../buildings/radar';
import { secondsToTicks } from '../clock';
import { armourOf } from '../combat/damage';
import { type Faction, FACTIONS } from '../faction';
import { createMission, type MissionState, tick } from '../mission';
import { runTicks } from '../testing/run-ticks';
import { missionOn } from '../testing/units';
import { standDeployed } from '../units/mech';
import { createUnit, startTravel } from '../units/unit';
import { type BuildingType, UNIT_TYPES, VALUES } from '../values';
import { tellOfFlare } from './flare-warnings';
import {
  announceFlare,
  bringFlareForward,
  flareFactor,
  flareLight,
  flareStatus,
  isFlareTold,
  isFlareOn,
  planFlare,
  unitsInTheOpen,
} from './flares';
import { factionFuel } from './fuel';
import { orderUnload } from './harvesting';
import { overchargeRefusal, surgeStatus } from './overcharge';

const { warning, length, damagePerSecond } = VALUES.greatFlares;
const LENGTH = secondsToTicks(length);

const OPEN = Array.from({ length: 44 }, (_, y) =>
  y === 0 ? `B${'.'.repeat(42)}R` : '.'.repeat(44),
);

let state: MissionState;
beforeEach(() => {
  state = missionOn(...OPEN);
  // Only the flares that a test asks for.
  state.randomFlares = false;
  state.flare = null;
});

function add(type: BuildingType, faction: Faction, x: number, y: number): Building {
  return placeBuilding(state, type, faction, x, y, { finished: true });
}

function plants(count: number, faction: Faction): void {
  for (let i = 0; i < count; i++)
    add('fuelPlant', faction, 1 + 3 * (i % 10), 30 + 3 * Math.floor(i / 10));
}

/** A great flare that starts so many ticks from now, told of already. */
function greatFlareIn(ticks: number): void {
  const startTick = state.tick + ticks;
  state.flare = { startTick, endTick: startTick + LENGTH, told: true, strength: 'great' };
}

const enemyOf = (faction: Faction): Faction => (faction === 'blue' ? 'red' : 'blue');

/** Puts a building to work, and gives what grows or shrinks while it works. */
const AT_WORK: Partial<Record<BuildingType, (faction: Faction) => () => number>> = {
  barracks: (faction) => {
    const production = { queue: ['rifleInfantry' as const], progress: 0, rally: null };
    add('barracks', faction, 10, 10).production = production;
    return () => production.progress;
  },
  vehicleFactory: (faction) => {
    const production = { queue: ['mainTank' as const], progress: 0, rally: null };
    add('vehicleFactory', faction, 10, 10).production = production;
    return () => production.progress;
  },
  waterPump: (faction) => {
    add('waterPump', faction, 10, 10);
    return () => state.resources[faction].water + state.pumpedWater[faction];
  },
  substrateRefinery: (faction) => {
    const refinery = add('substrateRefinery', faction, 20, 10);
    const harvester = createUnit(state, 'harvester', faction, 22, 12.8);
    orderUnload(state, harvester, refinery.id);
    const { harvest } = harvester;
    if (!harvest) throw new Error('no harvest');
    harvest.load = VALUES.economy.harvesterLoad;
    for (let i = 0; harvest.phase !== 'unloading'; i++) {
      if (i > 200) throw new Error('it never unloads');
      tick(state);
    }
    return () => harvest.progress;
  },
  gunTurret: (faction) => {
    add('gunTurret', faction, 10, 10);
    // It takes long to destroy, and doesn't fire back.
    const target = createUnit(state, 'harvester', enemyOf(faction), 14.5, 10.5);
    return () => target.health;
  },
};

describe('a great flare and the fuel (AC-ECO-007.1)', () => {
  describe.each([1, 20])('with %i fuel plants', (count) => {
    describe.each(FACTIONS)('of %s', (faction) => {
      it.each(Object.entries(AT_WORK))('stops a %s until the tick it ends in', (_, putToWork) => {
        plants(count, faction);
        const idle = putToWork(faction);
        const before = idle();
        greatFlareIn(4);
        runTicks(state, 3);
        const stopped = idle();
        expect(stopped).not.toBe(before);
        for (let i = 0; i < LENGTH; i++) {
          tick(state);
          expect(idle()).toBe(stopped);
        }
        expect(isFlareOn(state)).toBe(true);
        tick(state);
        expect(isFlareOn(state)).toBe(false);
        expect(idle()).not.toBe(stopped);
      });

      it('leaves no production, and all of it afterwards', () => {
        plants(count, faction);
        add('waterPump', faction, 10, 10);
        greatFlareIn(1);
        tick(state);
        expect(factionFuel(state, faction)).toEqual({ production: 0, need: 20, efficiency: 0 });
        runTicks(state, LENGTH - 1);
        expect(factionFuel(state, faction)).toEqual({ production: 0, need: 20, efficiency: 0 });
        tick(state);
        expect(factionFuel(state, faction)).toEqual({
          production: 100 * count,
          need: 20,
          efficiency: 1,
        });
      });

      it('makes a radar dark', () => {
        plants(count, faction);
        add('radar', faction, 10, 10);
        greatFlareIn(2);
        const works = Array.from({ length: LENGTH + 2 }, () => {
          tick(state);
          return radarWorks(state, faction);
        });
        expect(works).toEqual([true, ...Array.from({ length: LENGTH }, () => false), true]);
      });
    });

    it.each([
      ['gene clinic', 'geneClinic', 'green', workingClinics],
      ['broadcast tower', 'broadcastTower', 'red', helpingTowers],
    ] as const)('stops what a %s does', (_, type, faction, working) => {
      plants(count, faction);
      add(type, faction, 10, 10);
      greatFlareIn(2);
      tick(state);
      expect(working(state)).toHaveLength(1);
      tick(state);
      expect(working(state)).toEqual([]);
      runTicks(state, LENGTH - 1);
      expect(working(state)).toEqual([]);
      tick(state);
      expect(working(state)).toHaveLength(1);
    });
  });

  it('is of the same strength for a fuel rig', () => {
    add('fuelRig', 'blue', 10, 10);
    greatFlareIn(1);
    tick(state);
    expect(factionFuel(state, 'blue').production).toBe(0);
  });
});

describe('what goes on during a great flare (AC-ECO-007.1)', () => {
  beforeEach(() => {
    // Something that lacks fuel, so that a rule that asks for it would show.
    plants(1, 'blue');
    add('gunTurret', 'blue', 1, 40);
    greatFlareIn(1);
  });

  it('a deployed mech and a tank fire', () => {
    const mech = createUnit(state, 'mech', 'blue', 10.5, 10.5);
    standDeployed(state, mech);
    createUnit(state, 'mainTank', 'blue', 10.5, 20.5);
    const targets = [10.5, 20.5].map((y) => createUnit(state, 'harvester', 'red', 13.5, y));
    runTicks(state, secondsToTicks(5));
    expect(isFlareOn(state)).toBe(true);
    for (const { health } of targets) expect(health).toBeLessThan(VALUES.units.harvester.health);
  });

  it('a shield takes hits, stays up and fills again', () => {
    const carrier = createUnit(state, 'shieldCarrier', 'blue', 10.5, 10.5);
    const { shield } = carrier;
    if (!shield) throw new Error('no shield');
    const shooter = createUnit(state, 'mainTank', 'red', 14.5, 10.5);
    tick(state);
    state.units.splice(state.units.indexOf(shooter), 1);
    const left = shield.strength;
    expect(left).toBeLessThan(VALUES.shields.strength);
    expect(carrier.health).toBe(VALUES.units.shieldCarrier.health);
    runTicks(state, secondsToTicks(VALUES.shields.rest + 5));
    expect(isFlareOn(state)).toBe(true);
    expect(shield.strength).toBeGreaterThan(left);
  });

  it('a harvester drives on to its refinery, and waits there with its load', () => {
    const refinery = add('substrateRefinery', 'blue', 20, 10);
    const harvester = createUnit(state, 'harvester', 'blue', 22, 22.5);
    orderUnload(state, harvester, refinery.id);
    if (!harvester.harvest) throw new Error('no harvest');
    harvester.harvest.load = VALUES.economy.harvesterLoad;
    const { substrate } = state.resources.blue;
    runTicks(state, LENGTH);
    expect(isFlareOn(state)).toBe(true);
    expect(harvester.y).toBeLessThan(14);
    expect(state.resources.blue.substrate).toBe(substrate);
    runTicks(state, secondsToTicks(20));
    expect(state.resources.blue.substrate).toBe(substrate + VALUES.economy.harvesterLoad);
  });

  it('a unit moves as fast as ever', () => {
    const tank = createUnit(state, 'mainTank', 'blue', 5.5, 10.5);
    startTravel(tank, 25.5, 10.5);
    runTicks(state, secondsToTicks(4));
    const during = tank.x - 5.5;
    state.flare = null;
    const other = createUnit(state, 'mainTank', 'blue', 5.5, 20.5);
    startTravel(other, 25.5, 20.5);
    runTicks(state, secondsToTicks(4));
    expect(during).toBeGreaterThan(1);
    expect(during).toBeCloseTo(other.x - 5.5);
  });

  it('a bank keeps its charge, full or not, and gets no more', () => {
    const banks = [10, 14].map((x, i) => {
      const bank = add('capacitorBank', 'blue', x, 10);
      bank.charge = (VALUES.overcharge.capacity * (i + 1)) / 2;
      return bank;
    });
    runTicks(state, LENGTH);
    expect(banks.map(({ charge }) => charge)).toEqual([
      VALUES.overcharge.capacity / 2,
      VALUES.overcharge.capacity,
    ]);
    runTicks(state, 1);
    expect(banks[0]?.charge).toBeGreaterThan(VALUES.overcharge.capacity / 2);
  });
});

describe('the damage of a great flare (AC-ECO-007.4)', () => {
  const LIGHT = UNIT_TYPES.filter((type) => armourOf(type) === 'light' && type !== 'workers');

  function burnt(type: (typeof UNIT_TYPES)[number], isProtected: boolean) {
    const mission = createMission({
      scenario: {
        name: 'test',
        map: { name: 'test', rows: OPEN },
        units: [],
        uncovered: true,
        flares: 'announced',
        flaresHurtUnits: true,
        ...(isProtected ? { bonuses: ['flareProtection'] as const } : {}),
      },
      seed: 1,
    });
    const unit = createUnit(mission, type, 'blue', 10.5, 10.5);
    const { health } = unit;
    mission.flare = { startTick: 1, endTick: 1 + LENGTH, told: true, strength: 'great' };
    runTicks(mission, LENGTH + 5);
    expect(mission.units).toContain(unit);
    return { lost: health - unit.health, left: unit.health };
  }

  it.each(LIGHT)('leaves a full %s alive after a whole one (AC-ECO-006.5)', (type) => {
    const { lost, left } = burnt(type, false);
    expect(lost).toBeCloseTo(length * damagePerSecond);
    expect(left).toBeGreaterThan(0);
  });

  it.each(LIGHT)('takes half as much from a %s with flare protection', (type) => {
    expect(burnt(type, true).lost).toBeCloseTo((length * damagePerSecond) / 2);
  });

  it('takes nothing from a heavy unit', () => {
    expect(burnt('mainTank', false).lost).toBe(0);
  });
});

describe('a great flare and overcharging (AC-ECO-007.6)', () => {
  const BLACKOUT = secondsToTicks(VALUES.overcharge.blackout);
  const fullBank = (x: number) => {
    const bank = add('capacitorBank', 'blue', x, 10);
    bank.charge = VALUES.overcharge.capacity;
    return bank;
  };
  const overcharge = ({ id }: Building) =>
    ({ type: 'overcharge', faction: 'blue', buildingId: id }) as const;

  it('ends an overcharge in a blackout, after which there is still no fuel', () => {
    plants(20, 'blue');
    add('waterPump', 'blue', 20, 10);
    const banks = [fullBank(10), fullBank(14)];
    greatFlareIn(10);
    tick(state, [overcharge(banks[0] as Building)]);
    runTicks(state, 8);
    expect(surgeStatus(state, 'blue').phase).toBe('overcharge');
    tick(state);
    expect(surgeStatus(state, 'blue')).toEqual({
      phase: 'blackout',
      seconds: VALUES.overcharge.blackout,
    });
    expect(banks.map(({ charge }) => charge)).toEqual([0, 0]);
    runTicks(state, BLACKOUT);
    expect(surgeStatus(state, 'blue')).toEqual({ phase: 'none' });
    expect(isFlareOn(state)).toBe(true);
    expect(factionFuel(state, 'blue').production).toBe(0);
  });

  it('lets none be started while it lasts', () => {
    const bank = fullBank(10);
    greatFlareIn(2);
    tick(state);
    expect(overchargeRefusal(state, bank)).toBeNull();
    for (const ticks of [1, LENGTH - 2]) {
      runTicks(state, ticks);
      expect(overchargeRefusal(state, bank)).toBe('flare');
    }
    // Its last tick.
    tick(state, [overcharge(bank)]);
    expect(surgeStatus(state, 'blue')).toEqual({ phase: 'none' });
    expect(isFlareOn(state)).toBe(true);
    expect(bank.charge).toBe(VALUES.overcharge.capacity);
    tick(state, [overcharge(bank)]);
    // It was asked for in the first tick after it.
    expect(surgeStatus(state, 'blue').phase).toBe('overcharge');
  });
});

describe('the schedule of great flares (AC-ECO-007.2)', () => {
  it.each([false, true])(
    'warns 60 seconds ahead of one that comes by itself, with a radar: %s',
    (radar) => {
      state.randomFlares = true;
      if (radar) {
        plants(1, 'blue');
        add('radar', 'blue', 10, 10);
      }
      bringFlareForward(state, warning + 10, 'great');
      runTicks(state, secondsToTicks(10) - 1);
      expect(radarWorks(state, 'blue')).toBe(radar);
      expect(flareStatus(state)).toEqual({ phase: 'later', seconds: 61, strength: 'great' });
      tick(state);
      expect(flareStatus(state)).toEqual({ phase: 'coming', seconds: 60, strength: 'great' });
      runTicks(state, secondsToTicks(warning) - 1);
      expect(flareFactor(state)).toBe(1);
      tick(state);
      expect(flareStatus(state)).toEqual({ phase: 'under way', seconds: 75, strength: 'great' });
      expect(flareFactor(state)).toBe(0);
      runTicks(state, LENGTH);
      expect(flareFactor(state)).toBe(1);
      // Those that come at random are ordinary.
      expect(state.flare?.strength).toBe('ordinary');
    },
  );

  it('plans one as long ahead as it is told', () => {
    planFlare(state, 'great');
    expect(state.flare).toEqual({
      startTick: secondsToTicks(60),
      endTick: secondsToTicks(135),
      told: false,
      strength: 'great',
    });
  });

  it('plans one farther ahead, and says how long it is until then (AC-ECO-007.3)', () => {
    state.flaresHurtUnits = true;
    createUnit(state, 'rifleInfantry', 'blue', 20.5, 20.5);
    planFlare(state, 'great', 225);
    expect(flareStatus(state)).toEqual({ phase: 'later', seconds: 225, strength: 'great' });
    // Nobody has to go to the shade yet.
    expect(isFlareTold(state)).toBe(false);
    expect(unitsInTheOpen(state, 'blue')).toBe(0);
    runTicks(state, secondsToTicks(100));
    expect(flareStatus(state)).toEqual({ phase: 'later', seconds: 125, strength: 'great' });
    tellOfFlare(state);
    expect(isFlareTold(state)).toBe(true);
    expect(unitsInTheOpen(state, 'blue')).toBe(1);
  });

  it('says nothing of an ordinary one before it is announced', () => {
    planFlare(state, 'ordinary', 100);
    expect(flareStatus(state)).toEqual({ phase: 'none' });
  });

  it('lights the map more slowly than an ordinary one (AC-ECO-007.5)', () => {
    /** The most that the light changes in a tick, over a whole flare. */
    const steepest = (strength: 'ordinary' | 'great') => {
      planFlare(state, strength, 1);
      let most = 0;
      let before = flareLight(state);
      let highest = 0;
      let falls = false;
      while (state.flare) {
        tick(state);
        const light = flareLight(state);
        most = Math.max(most, Math.abs(light - before));
        highest = Math.max(highest, light);
        // Up once and down once, without a flicker.
        if (light < before) falls = true;
        else if (falls) expect(light).toBe(before);
        before = light;
      }
      expect(highest).toBe(1);
      expect(before).toBe(0);
      return most;
    };
    expect(steepest('ordinary')).toBeCloseTo(1 / secondsToTicks(VALUES.flares.fade));
    expect(steepest('great')).toBeCloseTo(1 / secondsToTicks(VALUES.greatFlares.fade));
    expect(VALUES.greatFlares.fade).toBeGreaterThan(VALUES.flares.fade);
  });

  it('has an ordinary one that is announced meanwhile wait until it is over', () => {
    planFlare(state, 'great');
    announceFlare(state);
    runTicks(state, secondsToTicks(135) - 1);
    expect(state.flare?.strength).toBe('great');
    tick(state);
    expect(state.flare).toEqual({
      startTick: secondsToTicks(135 + VALUES.flares.warning),
      endTick: secondsToTicks(135 + VALUES.flares.warning + VALUES.flares.length),
      told: true,
      strength: 'ordinary',
    });
  });

  it('leaves flares ordinary that nobody asked to be great', () => {
    planFlare(state);
    expect(state.flare?.strength).toBe('ordinary');
    state.flare = null;
    announceFlare(state);
    expect(state.flare).toMatchObject({ strength: 'ordinary' });
    bringFlareForward(state, 100);
    expect(state.flare).toMatchObject({ strength: 'ordinary' });
    expect(missionOn(...OPEN).flare?.strength).toBe('ordinary');
  });
});
