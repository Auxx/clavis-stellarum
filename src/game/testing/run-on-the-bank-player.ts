import type { ConstructibleType } from '../buildings/availability';
import { middleOf } from '../buildings/building';
import type { HubBuilding } from '../campaign/visit';
import type { Command } from '../commands';
import { distance } from '../map/map-checks';
import { DISPATCH_TOWER } from '../map/run-on-the-bank-map';
import { createMission, type MissionState, tick } from '../mission';
import { RUN_ON_THE_BANK } from '../scenarios/run-on-the-bank';
import type { Scenario } from '../scenarios/scenario';
import type { Unit } from '../units/unit';
import type { UnitType } from '../values';
import { canSee } from '../vision';

/** What is constructed, in order, each building with its top-left tile. */
const PLAN: readonly [ConstructibleType, number, number][] = [
  ['vehicleFactory', 28, 27],
  ['gunTurret', 33, 22],
  ['fuelPlant', 21, 15],
  ['gunTurret', 20, 32],
  ['gunTurret', 33, 28],
  ['waterPump', 29, 30],
  ['gunTurret', 26, 33],
  ['gunTurret', 34, 24],
];

const FACTION = 'blue';
/** Where the army waits, between the two ways in. */
const MUSTER = { x: 29, y: 31.5 };
const FIGHTERS: readonly UnitType[] = ['rifleInfantry', 'rocketInfantry', 'mainTank'];
const TOWER = middleOf({ type: 'dispatchTower', ...DISPATCH_TOWER });

interface Play {
  /** The normal version if left out. */
  scenario?: Scenario;
  /** Which mission of the campaign it is. The lowest that it can be if left out. */
  missionNumber?: number;
  /** The hub buildings that stand. */
  hubBuildings: readonly HubBuilding[];
  /** How many tanks there are at most. */
  tanks: number;
  /** Whether a shield carrier is made after the first tanks, and replaced. */
  shield?: boolean;
  ticks: number;
  seed?: number;
}

/**
 * Plays Run on the bank as somebody would who knows it, with the commands that the interface sends:
 * constructs a vehicle factory and turrets at both gaps, makes tanks and rocket infantry, and sends
 * them at whoever comes into the city. Stops when the mission is decided, or after so many ticks.
 */
export function playRunOnTheBank(
  {
    scenario = RUN_ON_THE_BANK,
    missionNumber,
    hubBuildings,
    tanks,
    shield = false,
    ticks,
    seed = 1,
  }: Play,
  afterTick: (state: MissionState) => void = () => undefined,
): MissionState {
  const state = createMission({
    scenario,
    seed,
    hubBuildings,
    ...(missionNumber !== undefined && { missionNumber }),
  });
  const own = (...types: UnitType[]): Unit[] =>
    state.units.filter(({ faction, type }) => faction === FACTION && types.includes(type));
  const order = (units: readonly Unit[]) =>
    ({ faction: FACTION, unitIds: units.map(({ id }) => id) }) as const;

  function construct(): Command[] {
    const next = PLAN.find(([type, x, y]) =>
      state.buildings.every((one) => one.type !== type || one.x !== x || one.y !== y),
    );
    if (!next) return [];
    const [buildingType, x, y] = next;
    return [{ type: 'construct', faction: FACTION, buildingType, x, y }];
  }

  function produce(): Command[] {
    const make = (type: 'barracks' | 'vehicleFactory', unitType: UnitType): Command[] =>
      state.buildings
        .filter((one) => one.type === type && one.faction === FACTION && one.finished)
        .filter(({ production }) => !production?.queue.length)
        .map(({ id }) => ({ type: 'enqueue', faction: FACTION, buildingId: id, unitType }));
    const wantsShield = shield && own('mainTank').length >= 4 && own('shieldCarrier').length === 0;
    const vehicle =
      own('harvester').length < 2 ? 'harvester' : wantsShield ? 'shieldCarrier' : 'mainTank';
    return [
      ...(own('mainTank').length < tanks || wantsShield ? make('vehicleFactory', vehicle) : []),
      ...(own('rocketInfantry').length < 4 ? make('barracks', 'rocketInfantry') : []),
    ];
  }

  /** Sends everybody at the enemy that is nearest to the tower, and back when nobody is seen. */
  function defend(): Command[] {
    const seen = state.units.filter(
      (unit) => unit.faction === 'green' && canSee(state, FACTION, unit),
    );
    const commands: Command[] = [];
    // The shield goes where the fight is, a little behind the tank that is nearest to it.
    const danger = seen
      .filter((one) => distance(one, MUSTER) < 17 || distance(one, TOWER) < 12)
      .sort((a, b) => distance(a, TOWER) - distance(b, TOWER))[0];
    for (const carrier of own('shieldCarrier')) {
      const front = danger
        ? own('mainTank').sort((a, b) => distance(a, danger) - distance(b, danger))[0]
        : undefined;
      const to = front ?? MUSTER;
      if (distance(carrier, to) > 2) {
        commands.push({ type: 'move', ...order([carrier]), x: to.x, y: to.y });
      }
    }
    for (const unit of own(...FIGHTERS)) {
      const near = seen
        .filter((one) => distance(one, MUSTER) < 17 || distance(one, TOWER) < 12)
        .sort((a, b) => distance(unit, a) - distance(unit, b))[0];
      if (near) {
        if (unit.order?.type !== 'attack') {
          commands.push({ type: 'attack', ...order([unit]), targetId: near.id });
        }
      } else if (distance(unit, MUSTER) > 5 && !unit.travel) {
        commands.push({ type: 'move', ...order([unit]), ...MUSTER });
      }
    }
    return commands;
  }

  while (state.tick < ticks && !state.result) {
    tick(state, state.tick % 20 === 0 ? [...construct(), ...produce(), ...defend()] : []);
    afterTick(state);
  }
  return state;
}
