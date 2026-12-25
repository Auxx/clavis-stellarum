import type { ConstructibleType } from '../buildings/availability';
import { type Building, middleOf } from '../buildings/building';
import type { Command } from '../commands';
import { CAMP_MARKS, ICE, OUTPOST } from '../map/dark-edge-map';
import { distance } from '../map/map-checks';
import { createMission, type MissionState, tick } from '../mission';
import type { Scenario } from '../scenarios/scenario';
import type { Point, Unit } from '../units/unit';
import type { UnitType } from '../values';
import { canSee } from '../vision';

type Plan = readonly [ConstructibleType, number, number][];

/** The camp at the west mark, in order, each building with its top-left tile. */
const BASE: Plan = [
  ['fuelPlant', 34, 21],
  ['substrateRefinery', 33, 24],
  ['waterPump', 45, 26],
  ['barracks', 37, 22],
  ['fuelPlant', 34, 29],
  ['vehicleFactory', 37, 29],
  ['gunTurret', 42, 24],
  ['gunTurret', 42, 28],
];
const PUMPS: Plan = [
  ['waterPump', 45, 23],
  ['waterPump', 45, 29],
  ['fuelPlant', 34, 27],
];

const FACTION = 'blue';
const [MARK] = CAMP_MARKS;
/** Where the army waits between the camp and the ice. */
const MUSTER = { x: 43, y: 26 };
const FIGHTERS: readonly UnitType[] = ['rifleInfantry', 'rocketInfantry', 'mainTank'];

/**
 * Plays The dark edge as somebody would who knows it, with the commands that the interface sends. It
 * deploys at the west mark, clears the ice with some tanks, builds the pumps behind two turrets, and
 * takes the outpost with more tanks. Stops when the mission is decided, or after so many ticks.
 */
export function playDarkEdge(
  scenario: Scenario,
  { forIce, forOutpost, ticks }: { forIce: number; forOutpost: number; ticks: number },
  afterTick: (state: MissionState) => void = () => undefined,
): MissionState {
  const state = createMission({ scenario, seed: 1 });
  const own = (...types: UnitType[]): Unit[] =>
    state.units.filter(({ faction, type }) => faction === FACTION && types.includes(type));
  const order = (units: readonly Unit[]) =>
    ({ faction: FACTION, unitIds: units.map(({ id }) => id) }) as const;
  const move = (units: readonly Unit[], { x, y }: Point): Command[] =>
    units.length > 0 ? [{ type: 'move', ...order(units), x, y }] : [];
  const isDone = (name: string) => (state.story?.happened[name] ?? null) !== null;
  /** Whether the army is on its way to the goal, and not gathering for it any more. */
  let attacking: string | null = null;

  function construct(): Command[] {
    const next = [...BASE, ...(isDone('iceCleared') ? PUMPS : [])].find(([type, x, y]) =>
      state.buildings.every((one) => one.type !== type || one.x !== x || one.y !== y),
    );
    if (!next) return [];
    const [buildingType, x, y] = next;
    return [{ type: 'construct', faction: FACTION, buildingType, x, y }];
  }

  function produce(): Command[] {
    const make = (type: 'barracks' | 'vehicleFactory', unitType: UnitType): Command[] =>
      state.buildings
        .filter((one) => one.type === type && one.faction === FACTION)
        .filter(({ production }) => !production?.queue.length)
        .map(({ id }) => ({ type: 'enqueue', faction: FACTION, buildingId: id, unitType }));
    const vehicle = own('harvester').length < 2 ? 'harvester' : 'mainTank';
    return [
      ...(own('mainTank').length < forOutpost ? make('vehicleFactory', vehicle) : []),
      ...(own('rocketInfantry').length < 4 ? make('barracks', 'rocketInfantry') : []),
    ];
  }

  /** What the player sees of others and can fight, apart from walls. */
  function enemies(): (Unit | Building)[] {
    return [
      ...state.units.filter(({ faction }) => faction !== FACTION),
      ...state.buildings.filter(({ faction, type }) => faction === 'red' && type !== 'wall'),
    ].filter((one) => canSee(state, FACTION, one));
  }
  const placeOf = (one: Unit | Building): Point => ('builtTicks' in one ? middleOf(one) : one);

  function command(): Command[] {
    const army = own(...FIGHTERS);
    const goal = isDone('iceCleared') ? 'outpostDestroyed' : 'iceCleared';
    const place = goal === 'iceCleared' ? ICE : OUTPOST;
    const wanted = goal === 'iceCleared' ? forIce : forOutpost;
    const isReady =
      own('mainTank').length >= wanted && (goal === 'iceCleared' || isDone('pumpsBuilt'));
    if (isReady) attacking = goal;
    else if (attacking !== goal) attacking = null;
    const seen = enemies();
    const free: Unit[] = [];
    const commands: Command[] = [];
    for (const unit of army) {
      const near = seen
        .map((one) => ({ one, apart: distance(unit, placeOf(one)) }))
        // While it gathers it leaves the slabs alone, and El Mandato on the ice.
        .filter(({ one, apart }) =>
          attacking
            ? apart < 10
            : apart < 8 && distance(placeOf(one), MARK) < 13 && !('grazing' in one && one.grazing),
        )
        .sort((a, b) => a.apart - b.apart)[0];
      if (!near) free.push(unit);
      else if (unit.order?.type !== 'attack') {
        commands.push({ type: 'attack', ...order([unit]), targetId: near.one.id });
      }
    }
    const to = attacking ? place : MUSTER;
    // Together, at the speed of the slowest: nobody goes ahead by much.
    const late = free.filter((unit) => distance(unit, to) > 4 && !unit.travel);
    return [...commands, ...move(late, to)];
  }

  function orders(): Command[] {
    const [camp] = own('mobileCamp');
    if (camp) {
      if (distance(camp, MARK) < 0.6) return [{ type: 'deploy', ...order([camp]) }];
      if (state.tick > 0) return [];
      // Not in one group, or the camp would end up beside the mark.
      return [...move([camp], MARK), ...move(own('repairBot', ...FIGHTERS), { x: 34, y: 27 })];
    }
    return [...construct(), ...produce(), ...command()];
  }

  while (state.tick < ticks && !state.result) {
    tick(state, state.tick % 20 === 0 ? orders() : []);
    afterTick(state);
  }
  return state;
}
