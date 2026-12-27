import type { ConstructibleType } from '../buildings/availability';
import { type Building, middleOf } from '../buildings/building';
import type { Command } from '../commands';
import { CAMP_MARK, RIDGE, TOWER } from '../map/collateral-map';
import { distance } from '../map/map-checks';
import { createMission, type MissionState, tick } from '../mission';
import type { Scenario } from '../scenarios/scenario';
import type { Point, Unit } from '../units/unit';
import type { UnitType } from '../values';
import { canSee } from '../vision';

type Plan = readonly [ConstructibleType, number, number][];

/** The camp at the mark, in order, each building with its top-left tile. */
const BASE: Plan = [
  ['fuelPlant', 45, 24],
  ['substrateRefinery', 42, 25],
  ['waterPump', 44, 20],
  ['barracks', 48, 23],
  ['fuelPlant', 45, 30],
  ['vehicleFactory', 48, 31],
  ['gunTurret', 47, 21],
  ['gunTurret', 50, 22],
];

const FACTION = 'blue';
/** Where the army waits, between the camp and the edge that the raids come from. */
const MUSTER = { x: 48, y: 19 };
/** Where it gathers again, below the south way and out of the reach of the turrets there. */
const FOOT = { x: 63, y: 43 };
const FIGHTERS: readonly UnitType[] = ['rifleInfantry', 'rocketInfantry', 'mainTank'];
const TOWER_MIDDLE = middleOf({ type: 'broadcastTower', ...TOWER });

/**
 * Plays Collateral as somebody would who knows it, with the commands that the interface sends. It
 * deploys at the mark, gathers so many tanks, goes up the south way, clears the ridge, hijacks the
 * tower with one of two repair bots and stays there. Stops when the mission is decided, or after so
 * many ticks.
 */
export function playCollateral(
  scenario: Scenario,
  { tanks, ticks }: { tanks: number; ticks: number },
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
  const tower = () => state.buildings.find(({ type }) => type === 'broadcastTower');
  /** The army has left the camp, for the foot of the way and then for the ridge. */
  let step: 'gather' | 'approach' | 'attack' = 'gather';

  function construct(): Command[] {
    const next = BASE.find(([type, x, y]) =>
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
    const isHeld = tower()?.faction === FACTION;
    const vehicle =
      own('harvester').length < 2
        ? 'harvester'
        : own('mainTank').length >= tanks - 1 && own('repairBot').length < 2 && !isHeld
          ? 'repairBot'
          : 'mainTank';
    return [
      ...(vehicle !== 'mainTank' || own('mainTank').length < tanks
        ? make('vehicleFactory', vehicle)
        : []),
      ...(own('rocketInfantry').length < 5 ? make('barracks', 'rocketInfantry') : []),
    ];
  }

  /** What the player sees of others and can fight, apart from walls and the tower. */
  function enemies(): (Unit | Building)[] {
    return [
      ...state.units.filter(({ faction }) => faction !== FACTION),
      ...state.buildings.filter(
        ({ faction, type }) => faction === 'red' && type !== 'wall' && type !== 'broadcastTower',
      ),
    ].filter((one) => canSee(state, FACTION, one));
  }
  const placeOf = (one: Unit | Building): Point => ('builtTicks' in one ? middleOf(one) : one);

  function command(): Command[] {
    const army = own(...FIGHTERS);
    const isAt = (place: Point) =>
      own('mainTank').filter((unit) => distance(unit, place) < 5).length >= tanks - 1;
    if (step === 'gather' && own('mainTank').length >= tanks && own('repairBot').length > 1) {
      step = 'approach';
    } else if (step === 'approach' && isAt(FOOT)) step = 'attack';
    const place = { gather: MUSTER, approach: FOOT, attack: RIDGE }[step];
    const seen = enemies();
    const free: Unit[] = [];
    const commands: Command[] = [];
    for (const unit of army) {
      const near = seen
        .map((one) => ({ one, apart: distance(unit, placeOf(one)) }))
        .filter(({ one, apart }) => apart < 9 && (step !== 'gather' || placeOf(one).x < 53))
        .sort((a, b) => a.apart - b.apart)[0];
      if (!near) free.push(unit);
      else if (unit.order?.type !== 'attack') {
        commands.push({ type: 'attack', ...order([unit]), targetId: near.one.id });
      }
    }
    const late = free.filter((unit) => distance(unit, place) > 4 && !unit.travel);
    return [...commands, ...move(late, place), ...hijack(seen)];
  }

  /** Sends one bot to the tower once nobody is left near it. */
  function hijack(seen: readonly (Unit | Building)[]): Command[] {
    const target = tower();
    const bots = own('repairBot');
    const isClear =
      step === 'attack' && seen.every((one) => distance(placeOf(one), TOWER_MIDDLE) > 9);
    if (!target || target.faction === FACTION) return [];
    if (!isClear)
      return move(
        bots.filter(({ travel }) => !travel && step !== 'gather'),
        FOOT,
      );
    if (bots.some(({ order: given }) => given?.type === 'hijack')) return [];
    return [{ type: 'hijack', ...order(bots.slice(0, 1)), targetId: target.id }];
  }

  function orders(): Command[] {
    const [camp] = own('mobileCamp');
    if (camp) {
      if (distance(camp, CAMP_MARK) < 0.6) return [{ type: 'deploy', ...order([camp]) }];
      if (state.tick > 0) return [];
      // Not in one group, or the camp would end up beside the mark.
      return [...move([camp], CAMP_MARK), ...move(own('scoutVehicle', ...FIGHTERS), MUSTER)];
    }
    return [...construct(), ...produce(), ...(isDone('campDeployed') ? command() : [])];
  }

  while (state.tick < ticks && !state.result) {
    tick(state, state.tick % 20 === 0 ? orders() : []);
    afterTick(state);
  }
  return state;
}
