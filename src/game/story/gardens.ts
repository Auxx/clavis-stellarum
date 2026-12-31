import { type Building, middleOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { buildingsOfOutpost, fallBack } from '../enemy/guards';
import type { Faction } from '../faction';
import type { TilePosition } from '../map/map-data';
import type { MissionState } from '../mission';
import type { Point } from '../units/unit';
import { VALUES } from '../values';
import { sendPack } from '../wildlife/packs';
import type { GoalRule } from './goals';
import { after, all, type Condition, happened, type Trigger } from './triggers';

/**
 * Gardens that are taken one after another (REQ-WAR-013): a garden is taken once its gene clinic is destroyed or
 * hijacked and a camp centre of the player's stands there. Its living guards fall back towards the city, and packs
 * come for the camp.
 */

/** A garden on the way to a city. */
export interface Garden {
  /** Also the name of its guard group, whose middle is the garden's. */
  name: string;
  /** Where the packs that come for it appear. At least one. */
  nests: readonly TilePosition[];
}

/** The gardens of a mission, and the city behind them. */
export interface GardenWay {
  /** Whose gardens they are. */
  faction: Faction;
  /** From the player's side towards the city. */
  gardens: readonly Garden[];
  /** The guard group of the city. */
  last: string;
}

/** What every pack is called that comes for a garden, to tell it from those that come for harvesters. */
export const GARDEN_PACK = 'gardenPack';

/** The player of the missions with a story. */
const PLAYER: Faction = 'blue';

const { takenWithin, packs } = VALUES.throughTheGardens;

/** The middle of a garden, or null if there is no group of its name. */
function middleOfGarden({ guardGroups }: MissionState, name: string): Point | null {
  return guardGroups.find((group) => group.name === name) ?? null;
}

/** Whether a gene clinic still belongs to the group of a name. One that is hijacked doesn't. */
function hasClinic(state: MissionState, name: string): boolean {
  return buildingsOfOutpost(state, name).some(
    ({ type, health }) => type === 'geneClinic' && health > 0,
  );
}

/** The player's buildings that still stand within `takenWithin` of a place, or anywhere, the nearest first. */
function playersBuildings(state: MissionState, from: Point, within = Infinity): Building[] {
  const away = (building: Building) => {
    const { x, y } = middleOf(building);
    return Math.hypot(x - from.x, y - from.y);
  };
  return buildingsOf(state, PLAYER)
    .filter((building) => building.health > 0 && away(building) <= within)
    .sort((a, b) => away(a) - away(b));
}

/** The player has a finished camp centre in a garden. */
function hasCamp(state: MissionState, name: string): boolean {
  const middle = middleOfGarden(state, name);
  return (
    middle !== null &&
    playersBuildings(state, middle, takenWithin).some(
      ({ type, finished }) => type === 'campCentre' && finished,
    )
  );
}

/**
 * Whether a garden is taken: it was, according to what happened, or it is right now, because goals are looked at
 * before the triggers of a tick.
 */
function isTaken(state: MissionState, name: string): boolean {
  if ((state.story?.happened[`${name}Taken`] ?? null) !== null) return true;
  return hasCamp(state, name) && !hasClinic(state, name);
}

/** The guard group that the guards of a garden fall back to. */
function refugeOf(state: MissionState, { gardens, last }: GardenWay, index: number) {
  const next = gardens.slice(index + 1).find(({ name }) => hasClinic(state, name));
  return next?.name ?? last;
}

/** How many gardens were taken before one: in an earlier tick, or in the same one and earlier in the way. */
function takenBefore(state: MissionState, { gardens }: GardenWay, index: number): number {
  const tickOf = (name: string) => state.story?.happened[`${name}Taken`] ?? null;
  const own = tickOf((gardens[index] as Garden).name) as number;
  return gardens.filter(({ name }, other) => {
    const at = tickOf(name);
    return at !== null && (at < own || (at === own && other < index));
  }).length;
}

/** Sends the packs for a garden that was taken, for the camp there, or for what the player has nearest. */
function sendPacks(state: MissionState, way: GardenWay, index: number): void {
  const { name, nests } = way.gardens[index] as Garden;
  const middle = middleOfGarden(state, name) as Point;
  const sizes = packs.sizes[Math.min(takenBefore(state, way, index), packs.sizes.length - 1)];
  const centre = playersBuildings(state, middle, takenWithin).find(
    ({ type }) => type === 'campCentre',
  );
  const target = centre ?? playersBuildings(state, middle)[0];
  sizes?.forEach((size, i) => {
    const nest = nests[i % nests.length] as TilePosition;
    sendPack(state, nest, size, target?.id ?? null, null, {
      hunts: PLAYER,
      name: GARDEN_PACK,
    });
  });
}

/**
 * What happens in the gardens of a way, for each of them: its clinic is lost, and its guards fall back; it is
 * taken; and packs come for it.
 */
export function gardenTriggers(way: GardenWay): Trigger[] {
  const { gardens } = way;
  const clinicLost =
    (name: string): Condition =>
    (state) =>
      middleOfGarden(state, name) !== null && !hasClinic(state, name);
  return [
    ...gardens.map(({ name }, index): Trigger => ({
      name: `${name}ClinicLost`,
      when: clinicLost(name),
      then: (state) => fallBack(state, name, refugeOf(state, way, index)),
    })),
    ...gardens.map(({ name }): Trigger => ({
      name: `${name}Taken`,
      when: all(happened(`${name}ClinicLost`), (state) => hasCamp(state, name)),
    })),
    ...gardens.map(({ name }, index): Trigger => ({
      name: `${name}Packs`,
      when: after(packs.delay, `${name}Taken`),
      then: (state) => sendPacks(state, way, index),
    })),
  ];
}

/** The gardens that the player has no finished camp centre in, and that aren't taken yet. */
export function gardensWithoutCamp(state: MissionState, { gardens }: GardenWay): string[] {
  return gardens
    .map(({ name }) => name)
    .filter((name) => !isTaken(state, name) && !hasCamp(state, name));
}

/** The goal to take all gardens of a way, in any order (AC-WAR-013.4). Its marks are at those not taken yet. */
export function gardensGoal({ gardens }: GardenWay): GoalRule {
  const open = (state: MissionState): Point[] =>
    gardens.flatMap(({ name }) => {
      const middle = middleOfGarden(state, name);
      return middle && !isTaken(state, name) ? [middle] : [];
    });
  return {
    id: 'gardensTaken',
    count: (state) => gardens.filter(({ name }) => isTaken(state, name)).length,
    needed: gardens.length,
    place: (state) => open(state)[0] ?? null,
    otherPlaces: (state) => open(state).slice(1),
  };
}
