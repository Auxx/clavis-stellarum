import type { ConstructibleType } from '../buildings/availability';
import { type Building, middleOf } from '../buildings/building';
import { secondsToTicks } from '../clock';
import type { Command } from '../commands';
import { canTarget } from '../combat/choose-target';
import { distance } from '../map/map-checks';
import { CAMP_MARK, CITY_PLACES, WAITING_PLACES } from '../map/shock-treatment-map';
import { createMission, type MissionState, tick } from '../mission';
import { SHOCK_TREATMENT } from '../scenarios/shock-treatment';
import type { Point, Unit } from '../units/unit';
import { type UnitType, VALUES } from '../values';

/** The camp at the mark, in order, each building with its top-left tile. */
const BASE: readonly [ConstructibleType, number, number][] = [
  ['fuelPlant', 47, 12],
  ['substrateRefinery', 39, 11],
  ['vehicleFactory', 47, 16],
  ['fuelPlant', 47, 9],
  ['barracks', 40, 16],
  ['waterPump', 50, 11],
];

const FACTION = 'blue';
const FIGHTERS: readonly UnitType[] = ['rifleInfantry', 'rocketInfantry', 'mainTank'];
/** Where the mechs that hold the camp deploy, south of it. */
const POSTS: readonly Point[] = [
  { x: 43.5, y: 19.5 },
  { x: 46.5, y: 21.5 },
];
/** They wait in the west, because raids leave the city through the way in the east. */
const SHADE: Point = { x: WAITING_PLACES.west.x + 0.5, y: WAITING_PLACES.west.y + 0.5 };

export interface Play {
  /** How many tanks go for the city, those of the start included. */
  tanks: number;
  /** When they set out from the shade: so many seconds from when the first great flare starts. */
  attackAt: number;
  /** How many mechs stay at the camp. */
  mechs?: number;
  ticks: number;
  seed?: number;
}

/**
 * Plays Shock treatment as somebody would who knows it, with the commands that the interface sends. It deploys
 * at the mark, makes mechs for the camp and then tanks, waits with all of them in the shade near the
 * north-west way in, and goes for the head office through it at the time it is told. On its way it fires at
 * whoever is near. Stops when the mission is decided, or after so many ticks.
 */
export function playShockTreatment(
  { tanks, attackAt, mechs = POSTS.length, ticks, seed = 1 }: Play,
  afterTick: (state: MissionState) => void = () => undefined,
): MissionState {
  const state = createMission({ scenario: SHOCK_TREATMENT, seed });
  const own = (...types: UnitType[]): Unit[] =>
    state.units.filter(({ faction, type }) => faction === FACTION && types.includes(type));
  const order = (units: readonly Unit[]) =>
    ({ faction: FACTION, unitIds: units.map(({ id }) => id) }) as const;
  const move = (units: readonly Unit[], { x, y }: Point): Command[] =>
    units.length > 0 ? [{ type: 'move', ...order(units), x, y }] : [];
  const placeOf = (one: Unit | Building): Point => ('builtTicks' in one ? middleOf(one) : one);

  function construct(): Command[] {
    const missing = BASE.find(([type, x, y]) =>
      state.buildings.every((one) => one.type !== type || one.x !== x || one.y !== y),
    );
    if (!missing) return [];
    const [buildingType, x, y] = missing;
    return [{ type: 'construct', faction: FACTION, buildingType, x, y }];
  }

  function produce(): Command[] {
    const factory = state.buildings.find(
      (one) => one.type === 'vehicleFactory' && one.faction === FACTION && one.finished,
    );
    if (!factory || factory.production?.queue.length) return [];
    const made = own('mainTank').length;
    const unitType =
      own('harvester').length < 3 && made < tanks
        ? 'harvester'
        : own('mech').length < mechs
          ? 'mech'
          : made < tanks && !isAttacking()
            ? 'mainTank'
            : null;
    if (!unitType) return [];
    return [{ type: 'enqueue', faction: FACTION, buildingId: factory.id, unitType }];
  }

  /** When the camp centre was finished, or null. */
  const deployedAt = () => state.story?.happened['campDeployed'] ?? null;
  function isAttacking(): boolean {
    const since = deployedAt();
    return (
      since !== null &&
      state.tick >= since + secondsToTicks(VALUES.shockTreatment.firstFlare + attackAt)
    );
  }

  function holdCamp(): Command[] {
    return own('mech').flatMap((mech, index): Command[] => {
      const post = POSTS[index];
      if (!post || mech.deployed) return [];
      if (distance(mech, post) < 0.6) return [{ type: 'deploy', ...order([mech]) }];
      return mech.travel ? [] : move([mech], post);
    });
  }

  function command(): Command[] {
    const army = own(...FIGHTERS);
    if (!isAttacking()) {
      return move(
        army.filter((unit) => distance(unit, SHADE) > 5 && !unit.travel && !unit.order),
        SHADE,
      );
    }
    const office = state.buildings.find(
      ({ type, faction }) => type === 'headOffice' && faction === 'green',
    );
    const { headOffice } = CITY_PLACES;
    // In front of its north side, or beside its ruins.
    const place = { x: headOffice.x + 2, y: headOffice.y - 1 };
    const commands: Command[] = [];
    const free: Unit[] = [];
    for (const unit of army) {
      const foes = [
        ...state.units.filter(({ faction }) => faction !== FACTION),
        ...state.buildings.filter(
          ({ faction, type }) => faction === 'green' && type === 'gunTurret',
        ),
      ];
      const near = office
        ? foes
            .map((one) => ({ one, apart: distance(unit, placeOf(one)) }))
            .filter(({ one, apart }) => apart < 7 && canTarget(state, unit, one))
            .sort((a, b) => a.apart - b.apart)[0]
        : undefined;
      const target =
        near?.one ?? (office && distance(unit, middleOf(office)) < 8 ? office : undefined);
      if (!target) free.push(unit);
      else if (unit.order?.type !== 'attack' || (near && unit.order.targetId === office?.id)) {
        commands.push({ type: 'attack', ...order([unit]), targetId: target.id });
      }
    }
    const late = free.filter((unit) => distance(unit, place) > 2.5 && !unit.travel);
    return [...commands, ...move(late, place)];
  }

  function orders(): Command[] {
    const [camp] = own('mobileCamp');
    if (camp) {
      if (distance(camp, CAMP_MARK) < 0.6) return [{ type: 'deploy', ...order([camp]) }];
      return state.tick > 0 ? [] : [...move([camp], CAMP_MARK), ...move(own(...FIGHTERS), SHADE)];
    }
    return [...construct(), ...produce(), ...holdCamp(), ...command()];
  }

  while (state.tick < ticks && !state.result) {
    tick(state, state.tick % 20 === 0 ? orders() : []);
    afterTick(state);
  }
  return state;
}
