import type { ConstructibleType } from '../buildings/availability';
import { type Building, middleOf } from '../buildings/building';
import type { Command } from '../commands';
import { CAMP_MARK, HARVESTED_FIELDS, SHINSEI_CAMP } from '../map/short-supply-map';
import { distance } from '../map/map-checks';
import { createMission, type MissionState, tick } from '../mission';
import { SHORT_SUPPLY } from '../scenarios/short-supply';
import type { Point, Unit } from '../units/unit';
import type { UnitType } from '../values';
import { canSee } from '../vision';

/** The camp at the mark, in order, each building with its top-left tile. */
const BASE: readonly [ConstructibleType, number, number][] = [
  ['fuelPlant', 14, 53],
  ['substrateRefinery', 13, 57],
  ['vehicleFactory', 19, 58],
  ['waterPump', 17, 47],
  ['barracks', 22, 51],
  ['fuelPlant', 11, 53],
  ['gunTurret', 26, 53],
  ['gunTurret', 26, 57],
  ['fuelPlant', 11, 50],
  ['gunTurret', 25, 50],
  ['gunTurret', 26, 60],
];

const FACTION = 'blue';
/** Where the army waits, in front of the camp. */
const MUSTER = { x: 27.5, y: 55.5 };
const FIGHTERS: readonly UnitType[] = ['rifleInfantry', 'rocketInfantry', 'mainTank'];

interface Play {
  /** How many tanks go for each refinery, from the nearest to the farthest, and for the camp. */
  tanks: readonly [number, number, number, number];
  ticks: number;
  seed?: number;
}

/**
 * Plays Short supply as somebody would who knows it, with the commands that the interface sends. It
 * deploys at the mark, and goes for the refineries from the nearest to the farthest, and then for the camp:
 * each time it gathers so many tanks first, and goes back for more when all are lost. On its way it fires at
 * whatever of Shinsei's it sees. Stops when the mission is decided, or after so many ticks.
 */
export function playShortSupply(
  { tanks, ticks, seed = 1 }: Play,
  afterTick: (state: MissionState) => void = () => undefined,
): MissionState {
  const state = createMission({ scenario: SHORT_SUPPLY, seed });
  const own = (...types: UnitType[]): Unit[] =>
    state.units.filter(({ faction, type }) => faction === FACTION && types.includes(type));
  const order = (units: readonly Unit[]) =>
    ({ faction: FACTION, unitIds: units.map(({ id }) => id) }) as const;
  const move = (units: readonly Unit[], { x, y }: Point): Command[] =>
    units.length > 0 ? [{ type: 'move', ...order(units), x, y }] : [];
  const placeOf = (one: Unit | Building): Point => ('builtTicks' in one ? middleOf(one) : one);
  /** Which target the army is on its way to, or null while it gathers. */
  let going: number | null = null;

  /** The refinery nearest to the start that still stands, or what is left in the camp. */
  function next(): { place: Point; index: number } {
    for (const [index, { refinery }] of HARVESTED_FIELDS.entries()) {
      const stands = state.buildings.some(
        ({ faction, x, y }) => faction === 'green' && x === refinery.x && y === refinery.y,
      );
      // Beside it, because nobody can walk onto a building.
      if (stands) return { place: { x: refinery.x - 2, y: refinery.y + 1 }, index };
    }
    const factory = state.buildings.find(
      ({ faction, type }) => faction === 'green' && type === 'vehicleFactory',
    );
    const harvester = state.units.find(
      ({ faction, type }) => faction === 'green' && type === 'harvester',
    );
    const place = factory
      ? { x: factory.x - 2, y: factory.y + 1 }
      : (harvester ?? { x: SHINSEI_CAMP.x, y: SHINSEI_CAMP.y });
    return { place, index: HARVESTED_FIELDS.length };
  }

  function construct(): Command[] {
    const missing = BASE.find(([type, x, y]) =>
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
    return [
      ...(vehicle !== 'mainTank' || own('mainTank').length < Math.max(...tanks)
        ? make('vehicleFactory', vehicle)
        : []),
      ...(own('rocketInfantry').length < 4 ? make('barracks', 'rocketInfantry') : []),
    ];
  }

  function command(): Command[] {
    const goal = next();
    const ready = own('mainTank').filter((unit) => distance(unit, MUSTER) < 6);
    // It gathers anew for each, and again once it has no tank left.
    if (goal.index !== going || own('mainTank').length === 0) going = null;
    if (ready.length >= (tanks[goal.index] ?? 0)) going = goal.index;
    const place = going === null ? MUSTER : goal.place;
    const seen = [
      ...state.units.filter(({ faction }) => faction !== FACTION),
      ...state.buildings.filter(({ faction }) => faction === 'green'),
    ].filter((one) => canSee(state, FACTION, one));
    const commands: Command[] = [];
    const free: Unit[] = [];
    for (const unit of own(...FIGHTERS)) {
      const near = seen
        .map((one) => ({ one, apart: distance(unit, placeOf(one)) }))
        .filter(({ one, apart }) =>
          going === null ? apart < 12 && distance(placeOf(one), CAMP_MARK) < 20 : apart < 9,
        )
        .sort((a, b) => a.apart - b.apart)[0];
      if (!near) free.push(unit);
      else if (unit.order?.type !== 'attack') {
        commands.push({ type: 'attack', ...order([unit]), targetId: near.one.id });
      }
    }
    const late = free.filter((unit) => distance(unit, place) > 5 && !unit.travel);
    return [...commands, ...move(late, place)];
  }

  function orders(): Command[] {
    const [camp] = own('mobileCamp');
    if (camp) {
      if (distance(camp, CAMP_MARK) < 0.6) return [{ type: 'deploy', ...order([camp]) }];
      if (state.tick > 0) return [];
      // Not in one group, or the camp would end up beside the mark.
      return [...move([camp], CAMP_MARK), ...move(own(...FIGHTERS), MUSTER)];
    }
    return [...construct(), ...produce(), ...command()];
  }

  while (state.tick < ticks && !state.result) {
    tick(state, state.tick % 20 === 0 ? orders() : []);
    afterTick(state);
  }
  return state;
}
