import type { ConstructibleType } from '../buildings/availability';
import { type Building, middleOf } from '../buildings/building';
import type { Command } from '../commands';
import { CAMP_MARK, SETTLEMENTS } from '../map/asset-recovery-map';
import { distance } from '../map/map-checks';
import { createMission, type MissionState, tick } from '../mission';
import { ASSET_RECOVERY } from '../scenarios/asset-recovery';
import type { Scenario } from '../scenarios/scenario';
import type { Point, Unit } from '../units/unit';
import type { UnitType } from '../values';
import { canSee } from '../vision';

/** The camp at the mark, in order, each building with its top-left tile. */
const BASE: readonly [ConstructibleType, number, number][] = [
  ['fuelPlant', 13, 39],
  ['substrateRefinery', 13, 43],
  ['vehicleFactory', 18, 45],
  ['waterPump', 14, 34],
  ['barracks', 21, 37],
  ['fuelPlant', 10, 38],
  ['gunTurret', 26, 39],
  ['gunTurret', 26, 43],
  ['fuelPlant', 9, 35],
  ['gunTurret', 26, 41],
  ['gunTurret', 22, 34],
];

const FACTION = 'blue';
/** Where the army waits, in front of the camp. */
const MUSTER = { x: 28, y: 42.5 };
const FIGHTERS: readonly UnitType[] = ['rifleInfantry', 'rocketInfantry', 'mainTank'];
/** From where a scout vehicle sees each settlement and its guards leave it alone. */
const LOOKOUTS: readonly (readonly Point[])[] = [
  [
    { x: 30.5, y: 12.5 },
    { x: 79.5, y: 13.5 },
  ],
  [{ x: 44.5, y: 71.5 }],
];

interface Play {
  /** How many tanks go for each settlement, from the nearest to the farthest. */
  tanks: readonly [number, number, number];
  ticks: number;
  seed?: number;
  scenario?: Scenario;
  /** Whether the army goes with a group once it has joined, which is so if left out, or only ever waits at its settlement. */
  escorts?: boolean;
}

/**
 * Plays Asset recovery as somebody would who knows it, with the commands that the interface sends. It
 * deploys at the mark and sends the scout vehicles to where the settlements can be seen. Then it fetches the groups
 * one after another from the nearest to the farthest: each time it gathers so many tanks, clears the settlement,
 * stands beside the workers and goes with them to the camp. There it waits for the last attack. Stops
 * when the mission is decided, or after so many ticks.
 */
export function playAssetRecovery(
  { tanks, ticks, seed = 1, scenario = ASSET_RECOVERY, escorts = true }: Play,
  afterTick: (state: MissionState) => void = () => undefined,
): MissionState {
  const state = createMission({ scenario, seed });
  const own = (...types: UnitType[]): Unit[] =>
    state.units.filter(({ faction, type }) => faction === FACTION && types.includes(type));
  const order = (units: readonly Unit[]) =>
    ({ faction: FACTION, unitIds: units.map(({ id }) => id) }) as const;
  const move = (units: readonly Unit[], { x, y }: Point): Command[] =>
    units.length > 0 ? [{ type: 'move', ...order(units), x, y }] : [];
  const scouts = own('scoutVehicle').map(({ id }) => id);
  /** Which of its lookouts each scout vehicle has reached. */
  const reached = scouts.map(() => 0);
  /** The settlement for whose group the army is on its way, or null while it gathers. */
  let fetching: number | null = null;

  /** The first group that isn't in the camp, whoever has it, and which settlement it is from. */
  function next(): { group: Unit; index: number } | undefined {
    for (const [index, { home }] of SETTLEMENTS.entries()) {
      const group = state.units.find(
        ({ workers }) => workers && Math.floor(workers.home.x) === home.x,
      );
      if (group) return { group, index };
    }
    return undefined;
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

  function search(): Command[] {
    return scouts.flatMap((id, index) => {
      const scout = state.units.find((unit) => unit.id === id);
      const lookouts = LOOKOUTS[index] ?? [];
      const to = lookouts[reached[index] ?? 0];
      if (!scout || !to) return [];
      if (distance(scout, to) < 1.5) reached[index] = (reached[index] ?? 0) + 1;
      else if (!scout.travel) return move([scout], to);
      return [];
    });
  }

  const placeOf = (one: Unit | Building): Point => ('builtTicks' in one ? middleOf(one) : one);

  function command(): Command[] {
    const going = next();
    const ready = own('mainTank').filter((unit) => distance(unit, MUSTER) < 6);
    // It gathers anew for each, and again once it has no tank left.
    if (going?.index !== fetching || own('mainTank').length === 0) fetching = null;
    if (going && ready.length >= (tanks[going.index] ?? 0)) fetching = going.index;
    const goal = fetching === null ? undefined : going?.group;
    const place = (escorts ? goal : goal?.workers?.home) ?? MUSTER;
    const seen = [
      ...state.units.filter(({ faction, workers }) => faction !== FACTION && !workers),
      ...state.buildings.filter(({ faction }) => faction === 'green'),
    ].filter((one) => canSee(state, FACTION, one));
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
    // Right beside the workers, so that they come over.
    const late = free.filter((unit) => distance(unit, place) > (goal ? 1.8 : 5) && !unit.travel);
    return [...commands, ...move(late, place)];
  }

  function orders(): Command[] {
    const [camp] = own('mobileCamp');
    if (camp) {
      if (distance(camp, CAMP_MARK) < 0.6) return [{ type: 'deploy', ...order([camp]) }];
      if (state.tick > 0) return search();
      // Not in one group, or the camp would end up beside the mark.
      return [...move([camp], CAMP_MARK), ...move(own(...FIGHTERS), MUSTER)];
    }
    return [...construct(), ...produce(), ...search(), ...command()];
  }

  while (state.tick < ticks && !state.result) {
    tick(state, state.tick % 20 === 0 ? orders() : []);
    afterTick(state);
  }
  return state;
}
