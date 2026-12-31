import type { ConstructibleType } from '../buildings/availability';
import { type Building, middleOf } from '../buildings/building';
import type { Command } from '../commands';
import { distance } from '../map/map-checks';
import { CAMP_MARK, GARDEN_PLACES, type GardenPlace } from '../map/through-the-gardens-map';
import { createMission, type MissionState, tick } from '../mission';
import { THROUGH_THE_GARDENS } from '../scenarios/through-the-gardens';
import type { Point, Unit } from '../units/unit';
import type { UnitType } from '../values';
import { canSee } from '../vision';

/** Buildings in the order they are constructed, each with its top-left tile. */
type Plan = readonly (readonly [ConstructibleType, number, number])[];

/** The camp at the mark. */
const BASE: Plan = [
  ['fuelPlant', 19, 110],
  ['substrateRefinery', 18, 113],
  ['vehicleFactory', 23, 114],
  ['waterPump', 31, 107],
  ['barracks', 27, 107],
  ['fuelPlant', 19, 107],
  ['gunTurret', 24, 103],
  ['gunTurret', 29, 104],
  ['vehicleFactory', 27, 114],
  ['fuelPlant', 16, 107],
];
/** What a garden gets as soon as there is a camp centre. */
const IN_GARDENS: Readonly<Record<GardenPlace['name'], Plan>> = {
  first: [
    ['substrateRefinery', 62, 101],
    ['waterPump', 52, 96],
    ['gunTurret', 59, 93],
    ['fuelPlant', 65, 96],
    ['gunTurret', 65, 94],
  ],
  second: [
    ['substrateRefinery', 19, 82],
    ['waterPump', 29, 84],
    ['gunTurret', 24, 75],
    ['fuelPlant', 19, 77],
    ['gunTurret', 29, 77],
  ],
  third: [
    ['substrateRefinery', 64, 64],
    ['waterPump', 54, 59],
    ['gunTurret', 59, 54],
    ['fuelPlant', 66, 57],
    ['gunTurret', 64, 54],
    ['gunTurret', 56, 57],
  ],
};

const FACTION = 'blue';
/** Where the army waits at first, in front of the camp. */
const MUSTER = { x: 27.5, y: 101.5 };
/** In front of the way into the city from the east. */
const AT_CITY = { x: 50.5, y: 32.5 };
/** Somebody within so many tiles of a building of the player's is after it. */
const DEFENDED = 11;
const FIGHTERS: readonly UnitType[] = ['rifleInfantry', 'rocketInfantry', 'mainTank'];

interface Play {
  /** How many tanks go for each garden, in the order they are taken, and how many for the city. */
  tanks: readonly number[];
  /** The gardens in the order they are taken, or fewer of them. From the nearest to the farthest if not said. */
  order?: readonly GardenPlace['name'][];
  /** Has the army fire at the gene clinic of a garden before anybody else, so that guards are left to fall back. */
  clinicFirst?: true;
  ticks: number;
  seed?: number;
}

/**
 * Plays Through the gardens as somebody would who knows it, with the commands that the interface sends. For each
 * garden it gathers so many tanks, destroys what is there, and brings a mobile camp. From the last one it goes for the
 * head office. On its way it fires at whatever of Shinsei's it sees. Stops when the mission is decided, or after so many ticks.
 */
export function playThroughTheGardens(
  { tanks, order: names = ['first', 'second', 'third'], clinicFirst, ticks, seed = 1 }: Play,
  afterTick: (state: MissionState) => void = () => undefined,
): MissionState {
  const state = createMission({ scenario: THROUGH_THE_GARDENS, seed });
  const own = (...types: UnitType[]): Unit[] =>
    state.units.filter(({ faction, type }) => faction === FACTION && types.includes(type));
  const ordered = (units: readonly Unit[]) =>
    ({ faction: FACTION, unitIds: units.map(({ id }) => id) }) as const;
  const move = (units: readonly Unit[], { x, y }: Point): Command[] =>
    units.length > 0 ? [{ type: 'move', ...ordered(units), x, y }] : [];
  const placeOf = (one: Unit | Building): Point => ('builtTicks' in one ? middleOf(one) : one);
  const isDone = (name: string) => (state.story?.happened[name] ?? null) !== null;
  const middleOfGarden = (name: string): Point => {
    const { x, y } = (GARDEN_PLACES.find((one) => one.name === name) as GardenPlace).middle;
    return { x: x + 0.5, y: y + 0.5 };
  };
  const centreIn = (name: string): Building | undefined =>
    state.buildings.find(
      (one) =>
        one.type === 'campCentre' &&
        one.faction === FACTION &&
        distance(middleOf(one), middleOfGarden(name)) < 8,
    );
  /** Whether the army is on its way, and not gathering. */
  let going: number | null = null;

  function construct(): Command[] {
    const commands: Command[] = [];
    // Each camp constructs for itself.
    const plans = [BASE, ...names.filter((name) => centreIn(name)).map((name) => IN_GARDENS[name])];
    for (const plan of plans) {
      const missing = plan.find(([type, x, y]) =>
        state.buildings.every((one) => one.type !== type || one.x !== x || one.y !== y),
      );
      if (!missing) continue;
      const [buildingType, x, y] = missing;
      commands.push({ type: 'construct', faction: FACTION, buildingType, x, y });
    }
    return commands;
  }

  const stage = () => {
    const index = names.findIndex((name) => !isDone(`${name}Taken`));
    return index < 0 ? names.length : index;
  };
  const refineries = () =>
    state.buildings.filter(
      ({ type, faction, finished }) =>
        type === 'substrateRefinery' && faction === FACTION && finished,
    ).length;

  function produce(): Command[] {
    const make = (type: 'barracks' | 'vehicleFactory', next: () => UnitType | null): Command[] =>
      state.buildings
        .filter((one) => one.type === type && one.faction === FACTION && one.finished)
        .filter(({ production }) => !production?.queue.length)
        .flatMap(({ id }) => {
          const unitType = next();
          return unitType ? [{ type: 'enqueue', faction: FACTION, buildingId: id, unitType }] : [];
        });
    const queued = state.buildings.flatMap(({ faction, production }) =>
      faction === FACTION ? (production?.queue ?? []) : [],
    );
    const count = (type: UnitType) =>
      own(type).length + queued.filter((unit) => unit === type).length;
    const vehicle = (): UnitType | null => {
      const wanted = tanks[stage()] ?? 0;
      let type: UnitType;
      if (count('harvester') < 2 * Math.min(3, refineries())) type = 'harvester';
      else if (count('mainTank') < Math.min(wanted, 3)) type = 'mainTank';
      else if (stage() < names.length && count('mobileCamp') < 1) type = 'mobileCamp';
      else if (count('mainTank') < Math.max(...tanks)) type = 'mainTank';
      else return null;
      queued.push(type);
      return type;
    };
    return [
      ...make('vehicleFactory', vehicle),
      ...make('barracks', () => (count('rocketInfantry') < 5 ? 'rocketInfantry' : null)),
    ];
  }

  /** Where the army gathers: in the garden that was taken last, or in front of the camp. */
  function muster(): Point {
    const last = names.slice(0, stage()).at(-1);
    if (!last) return MUSTER;
    const { x, y } = middleOfGarden(last);
    return { x: x + 1, y: y - 7 };
  }

  function command(): Command[] {
    const index = stage();
    const from = muster();
    if (index !== going || own('mainTank').length === 0) going = null;
    const ready = own('mainTank').filter((unit) => distance(unit, from) < 8);
    if (ready.length >= (tanks[index] ?? 0)) going = index;
    const name = names[index];
    let place = from;
    if (going !== null) {
      const office = state.buildings.find(({ type }) => type === 'headOffice');
      if (name) place = { x: middleOfGarden(name).x - 3, y: middleOfGarden(name).y };
      else if (!office) place = state.story?.goals.find(({ done }) => !done)?.place ?? place;
      else {
        const isIn = own('mainTank').some(({ y }) => y < AT_CITY.y + 3);
        place = isIn ? { x: office.x + 2, y: office.y + 6.5 } : AT_CITY;
      }
    }
    const seen = [
      ...state.units.filter(({ faction }) => faction !== FACTION),
      ...state.buildings.filter(({ faction }) => faction === 'green'),
    ].filter((one) => canSee(state, FACTION, one) && !isDone('headOfficeDestroyed'));
    const commands: Command[] = [];
    const free: Unit[] = [];
    // Slabs are left alone.
    const foes = seen.filter(({ type }) => type !== 'slab');
    // Whoever comes for the camps, unless the army is in the middle of an attack.
    const isFree = going === null || (name !== undefined && isDone(`${name}ClinicLost`));
    const raiders = foes.filter(
      (one) =>
        !('builtTicks' in one) &&
        state.buildings.some(
          (own) => own.faction === FACTION && distance(middleOf(own), one) < DEFENDED,
        ),
    );
    const rank = ({ type }: Unit | Building) => (clinicFirst && type === 'geneClinic' ? 0 : 1);
    for (const unit of own(...FIGHTERS)) {
      const near = foes
        .map((one) => ({ one, apart: distance(unit, placeOf(one)) }))
        .filter(
          ({ one, apart }) => apart < 9 || (isFree && apart < 50 && raiders.includes(one as Unit)),
        )
        .sort((a, b) => rank(a.one) - rank(b.one) || a.apart - b.apart)[0];
      if (!near) free.push(unit);
      else if (unit.order?.type !== 'attack') {
        commands.push({ type: 'attack', ...ordered([unit]), targetId: near.one.id });
      }
    }
    const late = free.filter((unit) => distance(unit, place) > 5 && !unit.travel);
    return [...commands, ...move(late, place), ...bringCamp(name, foes)];
  }

  /** Sends the mobile camp to a garden once its clinic is gone and nobody is left there. */
  function bringCamp(
    name: GardenPlace['name'] | undefined,
    foes: readonly (Unit | Building)[],
  ): Command[] {
    const [camp] = own('mobileCamp');
    if (!name || !camp || !isDone(`${name}ClinicLost`) || centreIn(name)) return [];
    const to = middleOfGarden(name);
    if (distance(camp, to) < 0.6) return [{ type: 'deploy', ...ordered([camp]) }];
    if (camp.travel || foes.some((one) => distance(placeOf(one), to) < 12)) return [];
    return move([camp], to);
  }

  function orders(): Command[] {
    const [camp] = own('mobileCamp');
    if (camp && !isDone('campDeployed')) {
      if (distance(camp, CAMP_MARK) < 0.6) return [{ type: 'deploy', ...ordered([camp]) }];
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
