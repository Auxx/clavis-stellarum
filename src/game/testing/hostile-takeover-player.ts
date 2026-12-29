import type { ConstructibleType } from '../buildings/availability';
import { type Building, middleOf } from '../buildings/building';
import type { Command } from '../commands';
import { CAMP_MARK, type Deposit, DEPOSITS } from '../map/hostile-takeover-map';
import { distance } from '../map/map-checks';
import { createMission, type MissionState, tick } from '../mission';
import { HOSTILE_TAKEOVER } from '../scenarios/hostile-takeover';
import type { Scenario } from '../scenarios/scenario';
import type { Point, Unit } from '../units/unit';
import type { UnitType } from '../values';
import { canSee } from '../vision';

/** The camp at the mark, in order, each building with its top-left tile. */
const BASE: readonly [ConstructibleType, number, number][] = [
  ['fuelPlant', 12, 26],
  ['substrateRefinery', 12, 30],
  ['vehicleFactory', 18, 25],
  ['barracks', 19, 34],
  ['gunTurret', 14, 35],
  ['fuelPlant', 9, 27],
  ['gunTurret', 25, 29],
  ['gunTurret', 25, 32],
  ['fuelPlant', 16, 36],
  ['gunTurret', 14, 37],
  ['gunTurret', 25, 30],
];

const FACTION = 'blue';
/** Where the army waits, between the camp and the clearing in the middle. */
const MUSTER = { x: 26, y: 30.5 };
const FIGHTERS: readonly UnitType[] = ['rifleInfantry', 'rocketInfantry', 'mainTank'];

interface Play {
  /** The normal version if left out. */
  scenario?: Scenario;
  /** How many tanks go for each pump, from the nearest to the farthest. */
  tanks: readonly [number, number, number];
  ticks: number;
  seed?: number;
}

/**
 * Plays Hostile takeover as somebody would who knows it, with the commands that the interface sends. It
 * deploys at the mark, and takes the pumps one after another from the nearest to the farthest: each time it
 * gathers so many tanks, clears the place, sends a repair bot and stays until those who come for the pump
 * are beaten. Then it waits at the camp for the counter-attack. Stops when the mission is decided, or after so many ticks.
 */
export function playHostileTakeover(
  { scenario = HOSTILE_TAKEOVER, tanks, ticks, seed = 1 }: Play,
  afterTick: (state: MissionState) => void = () => undefined,
): MissionState {
  const state = createMission({ scenario, seed });
  const own = (...types: UnitType[]): Unit[] =>
    state.units.filter(({ faction, type }) => faction === FACTION && types.includes(type));
  const order = (units: readonly Unit[]) =>
    ({ faction: FACTION, unitIds: units.map(({ id }) => id) }) as const;
  const move = (units: readonly Unit[], { x, y }: Point): Command[] =>
    units.length > 0 ? [{ type: 'move', ...order(units), x, y }] : [];
  const isDone = (name: string) => (state.story?.happened[name] ?? null) !== null;
  /** Whether the army is on its way to a pump, and not gathering for it any more. */
  let attacking = false;

  /** The first pump that is still Shinsei's. */
  const next = () =>
    DEPOSITS.map(({ pump }) =>
      state.buildings.find(
        ({ type, faction, x, y }) =>
          type === 'waterPump' && faction === 'green' && x === pump.x && y === pump.y,
      ),
    ).find((pump) => pump !== undefined);
  const wanted = (pump: Building | undefined) =>
    tanks[DEPOSITS.findIndex((one) => one.pump.x === pump?.x)] ?? Math.max(...tanks);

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
    const vehicle =
      own('repairBot').length === 0 && next()
        ? 'repairBot'
        : own('harvester').length < 2
          ? 'harvester'
          : 'mainTank';
    return [
      ...(vehicle !== 'mainTank' || own('mainTank').length < Math.max(...tanks)
        ? make('vehicleFactory', vehicle)
        : []),
      ...(own('rocketInfantry').length < 4 ? make('barracks', 'rocketInfantry') : []),
    ];
  }

  /** What the player sees of others and can fight, apart from the pumps, which are to be spared. */
  const enemies = (): (Unit | Building)[] =>
    [
      ...state.units.filter(({ faction }) => faction !== FACTION),
      ...state.buildings.filter(({ faction, type }) => faction === 'green' && type !== 'waterPump'),
    ].filter((one) => canSee(state, FACTION, one));
  const placeOf = (one: Unit | Building): Point => ('builtTicks' in one ? middleOf(one) : one);

  /** Those who came for a pump have set out and are gone. */
  function isVisitOver({ name, pump }: Deposit): boolean {
    if (!isDone(`${name}PumpVisited`)) return false;
    return state.raids.active.every(
      ({ entry }) => !entry || distance(entry.at, middleOf({ type: 'waterPump', ...pump })) > 1,
    );
  }

  function command(): Command[] {
    const pump = next();
    const held = DEPOSITS.find(
      (deposit) => isDone(`${deposit.name}PumpHijacked`) && !isVisitOver(deposit),
    );
    const ready = own('mainTank').filter((unit) => distance(unit, MUSTER) < 6);
    if (!pump || held) attacking = false;
    else if (ready.length >= wanted(pump) && own('repairBot').length > 0) attacking = true;
    const to = held ? { type: 'waterPump' as const, ...held.pump } : attacking ? pump : undefined;
    const goal = to && middleOf(to);
    // Beside the pump and not on it, where nobody can stand.
    const place = goal ? { x: goal.x, y: goal.y + 3 } : MUSTER;
    const seen = enemies();
    const free: Unit[] = [];
    const commands: Command[] = [];
    for (const unit of own(...FIGHTERS)) {
      const near = seen
        .map((one) => ({ one, apart: distance(unit, placeOf(one)) }))
        .filter(({ one, apart }) =>
          goal ? apart < 9 : apart < 12 && distance(placeOf(one), CAMP_MARK) < 20,
        )
        .sort((a, b) => a.apart - b.apart)[0];
      if (!near) free.push(unit);
      else if (unit.order?.type !== 'attack') {
        commands.push({ type: 'attack', ...order([unit]), targetId: near.one.id });
      }
    }
    const late = free.filter((unit) => distance(unit, place) > 5 && !unit.travel);
    return [...commands, ...move(late, place), ...hijack(pump, seen)];
  }

  /** Sends a bot to the pump once nobody is left near it. */
  function hijack(pump: Building | undefined, seen: readonly (Unit | Building)[]): Command[] {
    const [bot] = own('repairBot');
    if (!pump || !bot || !attacking || bot.order?.type === 'hijack') return [];
    const middle = middleOf(pump);
    const isThere = own('mainTank').some((unit) => distance(unit, middle) < 7);
    const isClear = seen.every((one) => distance(placeOf(one), middle) > 9);
    if (!isThere || !isClear) return [];
    return [{ type: 'hijack', ...order([bot]), targetId: pump.id }];
  }

  function orders(): Command[] {
    const [camp] = own('mobileCamp');
    if (camp) {
      if (distance(camp, CAMP_MARK) < 0.6) return [{ type: 'deploy', ...order([camp]) }];
      if (state.tick > 0) return [];
      // Not in one group, or the camp would end up beside the mark.
      return [...move([camp], CAMP_MARK), ...move(own('scoutVehicle', ...FIGHTERS), MUSTER)];
    }
    return [...construct(), ...produce(), ...command()];
  }

  while (state.tick < ticks && !state.result) {
    tick(state, state.tick % 20 === 0 ? orders() : []);
    afterTick(state);
  }
  return state;
}
