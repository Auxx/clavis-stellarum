import { describe, expect, it } from 'vitest';
import type { Building } from '../buildings/building';
import { forcesOf } from '../campaign/forces';
import { HUB_BUILDINGS, type HubBuilding } from '../campaign/visit';
import { secondsToTicks } from '../clock';
import { createMission, type MissionState, tick } from '../mission';
import { WAR_CAN_MAKE } from '../scenarios/encirclement';
import { RUN_ON_THE_BANK, RUN_ON_THE_BANK_HARDER } from '../scenarios/run-on-the-bank';
import { SCENARIOS } from '../scenarios/scenario';
import { playRunOnTheBank } from '../testing/run-on-the-bank-player';
import { runTicks } from '../testing/run-ticks';
import type { Unit } from '../units/unit';
import { type BuildingType, VALUES } from '../values';
import { DIALOGUE, radioIn } from './dialogue';

const { chimeraMutations } = VALUES;
const { harderWaves, harderPrepare } = VALUES.runOnTheBank;
const TIMES = harderWaves.map(({ time }) => time);
const NAMES = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'].map(
  (one) => `${one}WaveSetOut`,
);

const start = (hubBuildings: readonly HubBuilding[] = []) =>
  createMission({ scenario: RUN_ON_THE_BANK_HARDER, seed: 1, hubBuildings });
const at = ({ story }: MissionState, name: string) => story?.happened[name] ?? null;
const goal = ({ story }: MissionState, id: string) => story?.goals.find((one) => one.id === id);
const run = (state: MissionState, seconds: number) => runTicks(state, secondsToTicks(seconds));
const destroy = (ones: readonly (Unit | Building)[]) => ones.forEach((one) => (one.health = 0));
const buildings = (state: MissionState, type: BuildingType) =>
  state.buildings.filter((one) => one.faction === 'blue' && one.type === type);
const greens = ({ units }: MissionState) => units.filter(({ faction }) => faction === 'green');
const chimeras = (state: MissionState) => greens(state).filter(({ type }) => type === 'chimera');
/** What each part of a wave goes for. */
const targetsOf = (state: MissionState, number: number) =>
  state.raids.active
    .filter((raid) => raid.number === number)
    .map(({ targetId }) => state.buildings.find(({ id }) => id === targetId)?.type);

/** A mission without turrets in which nothing of the player's falls by itself, and the attack begins at once. */
function attacked(hubBuildings: readonly HubBuilding[] = []): MissionState {
  const state = start(hubBuildings);
  destroy(buildings(state, 'gunTurret'));
  for (const one of [...state.buildings, ...state.units]) if (one.health > 0) one.health = 1e9;
  tick(state);
  tick(state, [{ type: 'endCountdown', goal: 'cityPrepared' }]);
  return state;
}

/** Runs until this long after a wave set out. */
function runToWave(state: MissionState, number: number, seconds: number): void {
  const since = at(state, 'cityPrepared') as number;
  const until = since + secondsToTicks((TIMES[number - 1] as number) + seconds);
  runTicks(state, until - state.tick);
}

/** Whether the radio would drop what is said at this time, if its turn came now. */
function isDropped(state: MissionState, name: string): boolean {
  const entry = radioIn('runOnTheBank', true).find(({ when }) => when === name);
  if (!entry) throw new Error(`nothing is said at ${name}`);
  return entry.tooLate?.(state) ?? false;
}

/** Destroys everybody who came, and those who still wait at the edge. */
function beat(state: MissionState): void {
  destroy(greens(state));
  for (const { waiting } of state.raids.active) waiting.length = 0;
  tick(state);
}

describe('the start of the harder Run on the bank (REQ-WAR-010)', () => {
  it('is the harder version of the same mission, with the same map and start', () => {
    expect(SCENARIOS['runOnTheBankHarder']).toBe(RUN_ON_THE_BANK_HARDER);
    const { name, harder, sends, ...rest } = RUN_ON_THE_BANK_HARDER;
    const { name: normalName, sends: normalSends, ...normal } = RUN_ON_THE_BANK;
    expect([name, harder, normalName]).toEqual(['runOnTheBankHarder', true, 'runOnTheBank']);
    expect(rest).toEqual(normal);
    expect(sends).not.toEqual(normalSends);
  });

  it.each([7, 8])('can make the shield carrier as mission %d', (missionNumber) => {
    const state = createMission({ scenario: RUN_ON_THE_BANK_HARDER, seed: 1, missionNumber });
    expect(state.canMake.units).toEqual([...WAR_CAN_MAKE.units, 'shieldCarrier']);
  });

  it('is mission 7 outside the campaign (AC-WAR-005.6)', () => {
    expect(start().missionNumber).toBe(7);
  });

  it('gives 180 seconds to prepare', () => {
    const state = start();
    tick(state);
    expect(goal(state, 'cityPrepared')?.canEnd).toBe(true);
    run(state, harderPrepare - 1);
    expect(at(state, 'cityPrepared')).toBeNull();
    run(state, 1.1);
    expect(at(state, 'cityPrepared')).not.toBeNull();
    expect(at(state, 'firstWaveSetOut')).not.toBeNull();
  });

  it('tells the informant of all six waves, as in values.md (D-56.10)', () => {
    const forces = forcesOf(RUN_ON_THE_BANK_HARDER);
    expect(forces?.waves).toEqual({
      count: 6,
      units: [
        { type: 'rocketInfantry', count: 8 },
        { type: 'mainTank', count: 8 },
        { type: 'augmentedTrooper', count: 15 },
        { type: 'tamedBeast', count: 38 },
        { type: 'chimera', count: 2 },
      ],
    });
    expect(forces?.flares).toBe('hurtUnits');
  });
});

describe('the six waves (AC-WAR-010.1)', () => {
  it('come at their times with their units, and from their sides', () => {
    const state = attacked();
    const began = at(state, 'cityPrepared') as number;
    const { width, height } = state.map;
    const seen = new Set<number>();
    const sides = TIMES.map(() => new Set<string>());
    const counts = TIMES.map((): Record<string, number> => ({}));
    for (let left = secondsToTicks((TIMES.at(-1) as number) + 40); left > 0; left--) {
      tick(state);
      for (const { number, unitIds } of state.raids.active) {
        for (const unit of state.units) {
          if (seen.has(unit.id) || !unitIds.includes(unit.id)) continue;
          seen.add(unit.id);
          const side =
            unit.x > width - 3 ? 'east' : unit.y > height - 3 ? 'south' : `${unit.x},${unit.y}`;
          sides[number - 1]?.add(side);
          const count = counts[number - 1] as Record<string, number>;
          count[unit.type] = (count[unit.type] ?? 0) + 1;
          // So that the second one can come.
          if (unit.type === 'chimera') unit.health = 0;
        }
      }
    }
    NAMES.forEach((name, index) => {
      const late = (at(state, name) as number) - began - secondsToTicks(TIMES[index] as number);
      expect(Math.abs(late), name).toBeLessThanOrEqual(1);
    });
    expect(sides.map((one) => [...one].sort())).toEqual([
      ['east'],
      ['south'],
      ['east', 'south'],
      ['east'],
      ['east', 'south'],
      ['east', 'south'],
    ]);
    expect(counts).toEqual(
      harderWaves.map(({ units }) =>
        Object.fromEntries(Object.entries(units).filter(([, count]) => count > 0)),
      ),
    );
  });

  it('are counted to six, and the last one wins the mission', () => {
    const state = attacked();
    TIMES.forEach((_, index) => {
      runToWave(state, index + 1, 8);
      expect(goal(state, 'cityHeld')?.count).toEqual({ now: index, needed: 6 });
      expect(at(state, 'cityHeld')).toBeNull();
      // What is said about a wave is still sent while it is there (AC-STO-002.5).
      if (index > 0) expect(isDropped(state, NAMES[index] as string)).toBe(false);
      beat(state);
      expect(goal(state, 'cityHeld')?.count).toEqual({ now: index + 1, needed: 6 });
    });
    expect(at(state, 'cityHeld')).not.toBeNull();
    expect(isDropped(state, 'sixthWaveSetOut')).toBe(true);
    run(state, VALUES.story.lastWords + 1);
    expect(state.result?.outcome).toBe('won');
  });

  it('are each announced on the radio', () => {
    const whens = DIALOGUE.runOnTheBank.radio.map(({ when }) => when);
    // The first by what is said when goal 1 is done.
    expect(whens).toEqual(expect.arrayContaining(['cityPrepared', ...NAMES.slice(1)]));
  });

  it('are still five in the normal version, whose last has nobody after it', () => {
    const state = createMission({ scenario: RUN_ON_THE_BANK, seed: 1 });
    tick(state);
    tick(state, [{ type: 'endCountdown', goal: 'cityPrepared' }]);
    for (const one of state.buildings) one.health = 1e9;
    expect(goal(state, 'cityHeld')?.count?.needed).toBe(5);
    for (let left = secondsToTicks((TIMES.at(-1) as number) + 5); left > 0; left--) {
      tick(state);
      destroy(greens(state));
    }
    expect(at(state, 'fifthWaveSetOut')).not.toBeNull();
    expect(at(state, 'sixthWaveSetOut')).toBeNull();
    expect(at(state, 'secondChimeraSeen')).toBeNull();
  });
});

describe('the two chimeras (AC-WAR-010.2)', () => {
  it('come in the fourth and the last wave if the first is dead, both with their mutations', () => {
    const state = attacked();
    runToWave(state, 4, 5);
    const [first, ...others] = chimeras(state) as [Unit, ...Unit[]];
    expect(others).toEqual([]);
    expect(first.living?.mutations).toEqual(chimeraMutations);
    beat(state);
    runToWave(state, 6, 5);
    const [second, ...more] = chimeras(state) as [Unit, ...Unit[]];
    expect(more).toEqual([]);
    expect(second.id).not.toBe(first.id);
    expect(second.living?.mutations).toEqual(chimeraMutations);
  });

  it('are one if the first is alive, and the last wave is beaten without the second', () => {
    const state = attacked();
    runToWave(state, 4, 5);
    const [first] = chimeras(state) as [Unit];
    first.health = 1e9;
    runToWave(state, 6, 30);
    expect(chimeras(state)).toEqual([first]);
    expect(at(state, 'secondChimeraSeen')).toBeNull();
    const last = state.raids.active.filter(({ number }) => number === 6);
    expect(last.every(({ waiting }) => waiting.length === 0)).toBe(true);
    beat(state);
    run(state, 0.1);
    expect(at(state, 'cityHeld')).not.toBeNull();
  });

  it('are each spoken about once, when they are seen', () => {
    const state = attacked();
    /** Puts the chimera beside the Dispatch tower, which sees it. */
    const show = () => {
      const [chimera] = chimeras(state) as [Unit];
      const [tower] = buildings(state, 'dispatchTower') as [Building];
      Object.assign(chimera, { x: tower.x - 1.5, y: tower.y + 1.5 });
      run(state, 0.5);
    };
    runToWave(state, 4, 5);
    show();
    const first = at(state, 'chimeraSeen');
    expect(first).not.toBeNull();
    expect(at(state, 'secondChimeraSeen')).toBeNull();
    beat(state);
    runToWave(state, 6, 5);
    show();
    expect(at(state, 'chimeraSeen')).toBe(first);
    expect(at(state, 'secondChimeraSeen')).not.toBeNull();
    expect(isDropped(state, 'secondChimeraSeen')).toBe(false);
  });

  it('are spoken about as the first if nobody saw that one', () => {
    const state = attacked();
    runToWave(state, 4, 0.2);
    // Gone before anybody sees it.
    beat(state);
    expect(at(state, 'chimeraSeen')).toBeNull();
    runToWave(state, 6, 5);
    const [chimera] = chimeras(state) as [Unit];
    const [tower] = buildings(state, 'dispatchTower') as [Building];
    Object.assign(chimera, { x: tower.x - 1.5, y: tower.y + 1.5 });
    run(state, 0.5);
    expect(at(state, 'chimeraSeen')).not.toBeNull();
    expect(at(state, 'secondChimeraSeen')).toBeNull();
  });
});

describe('what the waves head for (AC-WAR-010.3)', () => {
  it('is another hub building for each half of the third and the fifth wave', () => {
    const state = attacked(HUB_BUILDINGS);
    for (const number of [3, 5]) {
      runToWave(state, number, 0.2);
      const targets = targetsOf(state, number);
      expect(new Set(targets).size, `wave ${number}`).toBe(2);
      for (const type of targets) expect(HUB_BUILDINGS).toContain(type);
    }
  });

  it('is the Dispatch tower for both halves of the last, and not for the one before', () => {
    const state = attacked(HUB_BUILDINGS);
    runToWave(state, 5, 0.2);
    expect(targetsOf(state, 5)).not.toContain('dispatchTower');
    runToWave(state, 6, 0.2);
    expect(targetsOf(state, 6)).toEqual(['dispatchTower', 'dispatchTower']);
  });
});

describe('the harder Run on the bank, played to its end (AC-WAR-005.1, AC-WAR-005.5)', () => {
  const THREE: readonly HubBuilding[] = ['clinic', 'workshop', 'market'];
  const played = (
    options: Partial<Parameters<typeof playRunOnTheBank>[0]>,
    afterTick?: (state: MissionState) => void,
  ) =>
    playRunOnTheBank(
      {
        scenario: RUN_ON_THE_BANK_HARDER,
        hubBuildings: [],
        tanks: 8,
        ticks: secondsToTicks(16 * 60),
        ...options,
      },
      afterTick,
    );

  it.each([
    { name: 'no hub building', options: {}, carriers: 0 },
    { name: 'three hub buildings', options: { hubBuildings: THREE }, carriers: 0 },
    { name: 'a shield carrier', options: { shield: true }, carriers: 1 },
  ])(
    'is won with $name and no research or boost, in 12 to 15 minutes',
    ({ options, carriers }) => {
      let most = 0;
      const state = played(options, ({ units }) => {
        most = Math.max(most, units.filter(({ type }) => type === 'shieldCarrier').length);
      });
      expect(most).toBe(carriers);
      const minutes = state.tick / secondsToTicks(60);
      expect(state.result?.outcome).toBe('won');
      expect(state.bonuses).toEqual([]);
      expect(minutes).toBeGreaterThan(12);
      expect(minutes).toBeLessThan(15);
      expect(at(state, 'secondChimeraSeen')).not.toBeNull();
      expect(at(state, 'shieldCarrierOffered')).not.toBeNull();
      expect(at(state, 'newMeansOffered')).toBeNull();
    },
    20_000,
  );

  it('is lost by somebody who makes no tanks', () => {
    expect(played({ tanks: 0 }).result?.outcome).toBe('lost');
  }, 20_000);

  it('explains the shield carrier only as mission 7 (AC-WAR-005.3)', () => {
    const state = played({ missionNumber: 8, ticks: secondsToTicks(150) });
    expect(
      state.buildings.some(({ type, finished }) => type === 'vehicleFactory' && finished),
    ).toBe(true);
    expect(at(state, 'shieldCarrierOffered')).toBeNull();
    expect(at(state, 'newMeansOffered')).toBeNull();
  });
});
