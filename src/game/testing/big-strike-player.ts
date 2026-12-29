import type { ConstructibleType } from '../buildings/availability';

import type { Command } from '../commands';
import { isFull, overchargeRefusal } from '../economy/overcharge';
import { flareStatus } from '../economy/flares';
import { CAMP_MARK, DEPOSIT_PARTS } from '../map/big-strike-map';
import { distance } from '../map/map-checks';
import { createMission, type MissionState, tick } from '../mission';
import { BIG_STRIKE } from '../scenarios/big-strike';
import type { Point, Unit } from '../units/unit';
import type { UnitType } from '../values';
import { canSee } from '../vision';

type Plan = readonly (readonly [ConstructibleType, number, number])[];

/** The camp at the mark, in order, each building with its top-left tile. */
const BASE: Plan = [
  ['fuelPlant', 18, 30],
  ['substrateRefinery', 17, 26],
  ['vehicleFactory', 26, 30],
  ['barracks', 24, 38],
  ['gunTurret', 16, 25],
  ['waterPump', 18, 39],
];
/** What comes after the first fuel rigs. */
const LATER: Plan = [
  ['capacitorBank', 14, 32],
  ['gunTurret', 31, 32],
  ['gunTurret', 31, 36],
  ['fuelPlant', 14, 35],
  ['gunTurret', 31, 29],
  ['gunTurret', 25, 42],
  ['gunTurret', 30, 39],
];
/** The top-left tile of each fuel rig. */
const RIGS: Plan = DEPOSIT_PARTS.map(({ x, y }) => ['fuelRig', x - 0.5, y - 0.5] as const);

const FACTION = 'blue';
/** Where the army waits while the deposit is drained, and for the last attack. */
const AT_RIGS = { x: 53, y: 33 };
const AT_CAMP = { x: 29, y: 35 };
/** Where the infantry waits before that, against the nippers that come for the harvesters. */
const AT_FIELD = { x: 17.5, y: 23.5 };
const FIGHTERS: readonly UnitType[] = ['rifleInfantry', 'rocketInfantry', 'mainTank'];

interface Play {
  /** How many fuel rigs there are at once. */
  rigs: 1 | 2 | 3;
  /** The most tanks at once. */
  tanks?: number;
  ticks: number;
  seed?: number;
}

/**
 * Plays The big strike as somebody would who knows it, with the commands that the interface sends. It deploys at
 * the mark, clears the deposit with its first units, and builds so many fuel rigs, each again when it is lost. The army
 * stands at the deposit until that is empty, and then in front of the camp. Infantry stays with the harvesters until then.
 * Stops when the mission is decided, or after so many ticks.
 */
export function playBigStrike(
  { rigs, tanks = 12, ticks, seed = 1 }: Play,
  afterTick: (state: MissionState) => void = () => undefined,
): MissionState {
  const state = createMission({ scenario: BIG_STRIKE, seed });
  const own = (...types: UnitType[]): Unit[] =>
    state.units.filter(({ faction, type }) => faction === FACTION && types.includes(type));
  const order = (units: readonly Unit[]) =>
    ({ faction: FACTION, unitIds: units.map(({ id }) => id) }) as const;
  const move = (units: readonly Unit[], { x, y }: Point): Command[] =>
    units.length > 0 ? [{ type: 'move', ...order(units), x, y }] : [];
  const isDrained = () => state.map.fuelLeft === 0;

  function construct(): Command[] {
    const wanted = [...BASE, ...(isDrained() ? [] : RIGS.slice(0, rigs)), ...LATER];
    const missing = wanted.find(([type, x, y]) =>
      state.buildings.every((one) => one.type !== type || one.x !== x || one.y !== y),
    );
    if (!missing) return [];
    const [buildingType, x, y] = missing;
    return [{ type: 'construct', faction: FACTION, buildingType, x, y }];
  }

  function produce(): Command[] {
    const make = (type: 'barracks' | 'vehicleFactory', unitType: UnitType): Command[] =>
      state.buildings
        .filter((one) => one.type === type && one.faction === FACTION && one.finished)
        .filter(({ production }) => !production?.queue.length)
        .map(({ id }) => ({ type: 'enqueue', faction: FACTION, buildingId: id, unitType }));
    const vehicle = own('harvester').length < 2 ? 'harvester' : 'mainTank';
    // Not before the fuel rigs, which cost as much as a tank and a half.
    const waits =
      own('mainTank').length >= 3 &&
      !isDrained() &&
      state.buildings.filter(({ type }) => type === 'fuelRig').length < rigs;
    return [
      ...(own('mainTank').length < tanks && !waits ? make('vehicleFactory', vehicle) : []),
      ...(own('rocketInfantry').length < 5 ? make('barracks', 'rocketInfantry') : []),
    ];
  }

  /** Overcharges with every full bank while there is a fight and no flare is near. */
  function overcharge(isFighting: boolean): Command[] {
    if (!isFighting || flareStatus(state).phase !== 'none') return [];
    const bank = state.buildings.find(
      (one) => one.type === 'capacitorBank' && isFull(one) && !overchargeRefusal(state, one),
    );
    return bank ? [{ type: 'overcharge', faction: FACTION, buildingId: bank.id }] : [];
  }

  function command(): Command[] {
    const seen = state.units.filter(
      (unit) => unit.faction !== FACTION && canSee(state, FACTION, unit),
    );
    const placeOf = ({ type }: Unit) =>
      isDrained() ? AT_CAMP : type === 'mainTank' ? AT_RIGS : AT_FIELD;
    const commands: Command[] = [];
    const free = own(...FIGHTERS).filter((unit) => {
      const near = seen
        .map((one) => ({ one, apart: distance(unit, one) }))
        .filter(({ one, apart }) => apart < 12 && distance(one, placeOf(unit)) < 14)
        .sort((a, b) => a.apart - b.apart)[0];
      if (!near) return true;
      if (unit.order?.type !== 'attack') {
        commands.push({ type: 'attack', ...order([unit]), targetId: near.one.id });
      }
      return false;
    });
    for (const unit of free) {
      const place = placeOf(unit);
      if (distance(unit, place) > 4 && !unit.travel) commands.push(...move([unit], place));
    }
    return [...commands, ...overcharge(commands.length > 0 && seen.length > 0)];
  }

  function orders(): Command[] {
    const [camp] = own('mobileCamp');
    if (camp) {
      if (distance(camp, CAMP_MARK) < 0.6) return [{ type: 'deploy', ...order([camp]) }];
      // Not in one group, or the camp would end up beside the mark.
      return state.tick > 0
        ? []
        : [...move([camp], CAMP_MARK), ...move(own(...FIGHTERS, 'repairBot'), AT_CAMP)];
    }
    return [...construct(), ...produce(), ...command()];
  }

  while (state.tick < ticks && !state.result) {
    tick(state, state.tick % 20 === 0 ? orders() : []);
    afterTick(state);
  }
  return state;
}
