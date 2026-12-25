import type { ConstructibleType } from '../buildings/availability';
import type { Command } from '../commands';
import { flareStatus } from '../economy/flares';
import { EAST_SITE, WAY_SHELTERS } from '../map/hot-edge-map';
import { distance } from '../map/map-checks';
import { objectTiles, TileKind } from '../map/map-data';
import { createMission, type MissionState, tick } from '../mission';
import type { Scenario } from '../scenarios/scenario';
import type { Point, Unit } from '../units/unit';
import type { UnitType } from '../values';
import { canSee } from '../vision';

type Plan = readonly [ConstructibleType, number, number][];

/** What the goals need at the first camp, in order, each building with its top-left tile. */
const WEST_BASE: Plan = [
  ['fuelPlant', 4, 20],
  ['substrateRefinery', 13, 20],
  ['waterPump', 12, 27],
  ['barracks', 4, 24],
  ['vehicleFactory', 13, 23],
  ['fuelPlant', 3, 16],
];
const WEST_TURRETS: Plan = [
  ['gunTurret', 9, 30],
  ['gunTurret', 13, 30],
  ['gunTurret', 16, 30],
  ['gunTurret', 11, 30],
];
const EAST_BASE: Plan = [
  ['fuelPlant', 96, 18],
  ['gunTurret', 92, 30],
  ['gunTurret', 95, 30],
  ['gunTurret', 97, 29],
];

const FACTION = 'blue';
const LIGHT: readonly UnitType[] = ['rifleInfantry', 'rocketInfantry', 'scoutVehicle'];

/**
 * Plays The hot edge as somebody would who knows it, with the commands that the interface sends. It
 * sets up a camp, waits for some tanks, and takes them, the units of the start and the second camp round
 * the outpost: the light units from shade to shade between two flares, then the tanks, and the
 * camp once the way is clear. Then it holds both camps with turrets, and with whoever is there. Stops when
 * the mission is decided, or after so many ticks.
 */
export function playHotEdge(
  scenario: Scenario,
  { tanks, ticks }: { tanks: number; ticks: number },
  afterTick: (state: MissionState) => void = () => undefined,
): MissionState {
  const state = createMission({ scenario, seed: 1 });
  const { map } = state;
  const shades = WAY_SHELTERS.map((index) => {
    const object = map.objects[index];
    if (!object) throw new Error('no such shelter');
    return objectTiles(object)
      .filter(({ kind }) => kind === TileKind.Shelter)
      .map(({ x, y }) => ({ x: x + 0.5, y: y + 0.5 }))
      .reverse();
  });
  const own = (...types: UnitType[]): Unit[] =>
    state.units.filter(({ faction, type }) => faction === FACTION && types.includes(type));
  const order = (units: readonly Unit[]) =>
    ({ faction: FACTION, unitIds: units.map(({ id }) => id) }) as const;
  const move = (units: readonly Unit[], { x, y }: Point): Command => ({
    type: 'move',
    ...order(units),
    x,
    y,
  });
  const isDone = (name: string) => (state.story?.happened[name] ?? null) !== null;
  /** Who goes east: those of the start, and the tanks made until they set out. */
  const escortIds = new Set(own(...LIGHT).map(({ id }) => id));
  /** The shelter that the escort is at or on its way to. After the last one comes the site. */
  let stage = -1;

  /** Has the light units of the escort each go to a tile of the shade. */
  const intoShade = (shade: readonly Point[], light: readonly Unit[]): Command[] =>
    light.map((unit, i) => move([unit], shade[i % shade.length] as Point));

  function construct(): Command[] {
    const next = [
      ...WEST_BASE,
      ...(isDone('secondCampDeployed') ? EAST_BASE : []),
      ...WEST_TURRETS,
    ].find(([type, x, y]) =>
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
      ...(own('mainTank').length < tanks + 3 ? make('vehicleFactory', vehicle) : []),
      ...(own('rocketInfantry').length < 5 && isDone('siteReached')
        ? make('barracks', 'rocketInfantry')
        : []),
    ];
  }

  function travel(): Command[] {
    const camps = own('mobileCamp');
    const escort = state.units.filter(({ id }) => escortIds.has(id));
    const light = escort.filter(({ type }) => LIGHT.includes(type));
    const heavy = escort.filter(({ type }) => !LIGHT.includes(type));
    if (stage < 0) {
      if (camps.length === 0) return [];
      stage = 0;
      return intoShade(shades[0] ?? [], light);
    }
    const shade = shades[stage];
    if (!shade) {
      const [camp] = camps;
      if (!camp || isDone('secondCampDeployed')) return [];
      return distance(camp, EAST_SITE) < 0.6
        ? [{ type: 'deploy', ...order([camp]) }]
        : [move([camp], EAST_SITE)];
    }
    const place = shade[0] as Point;
    const isNear = (unit: Unit) => distance(unit, place) < 5;
    if (stage === 0 && heavy.length < tanks) {
      for (const { id } of own('mainTank')) escortIds.add(id);
    }
    const late = escort.filter((unit) => !isNear(unit));
    if (late.length > 0) {
      return late.filter(({ travel }) => !travel).map((unit) => move([unit], place));
    }
    if (heavy.length < tanks && stage === 0) return [];
    if (!camps.every(isNear)) {
      return camps.filter(({ travel }) => !travel).map((camp) => move([camp], place));
    }
    if (flareStatus(state).phase !== 'none') return [];
    stage++;
    const next = shades[stage];
    if (!next) return [move(escort, { x: EAST_SITE.x, y: EAST_SITE.y + 5 })];
    return [...intoShade(next, light), move(heavy, next[0] as Point)];
  }

  /** Everybody goes for enemies in sight nearby, and carries on when they are gone. */
  function fight(): { commands: Command[]; busy: boolean } {
    const enemies = state.units.filter(
      (unit) => unit.faction === 'red' && canSee(state, FACTION, unit),
    );
    const turrets = state.buildings.filter(
      (one) => one.faction === 'red' && one.type === 'gunTurret' && canSee(state, FACTION, one),
    );
    let busy = false;
    const commands = own('mainTank', 'rocketInfantry', 'rifleInfantry').flatMap((unit) => {
      const near = [...enemies, ...turrets]
        .map((one) => ({ one, apart: distance(unit, one) }))
        .filter(({ apart }) => apart < 9)
        .sort((a, b) => a.apart - b.apart)[0];
      if (!near) return [];
      if (escortIds.has(unit.id)) busy = true;
      if (unit.order?.type === 'attack') return [];
      return [{ type: 'attack', ...order([unit]), targetId: near.one.id } as const];
    });
    return { commands, busy };
  }

  function orders(): Command[] {
    if (state.tick === 0) return [{ type: 'deploy', ...order(own('mobileCamp')) }];
    const { commands, busy } = fight();
    if (busy) return [...construct(), ...produce(), ...commands];
    // Whoever has fought goes back to the others.
    const shade = shades[stage];
    const strays = state.units.filter(
      (unit) =>
        escortIds.has(unit.id) &&
        stage > 0 &&
        !unit.travel &&
        !unit.order &&
        shade &&
        distance(unit, shade[0] as Point) >= 5,
    );
    const back = shade && strays.length > 0 ? [move(strays, shade[0] as Point)] : [];
    return [...construct(), ...produce(), ...commands, ...back, ...travel()];
  }

  while (state.tick < ticks && !state.result) {
    tick(state, state.tick % 20 === 0 ? orders() : []);
    afterTick(state);
  }
  return state;
}
