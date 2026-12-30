import type { Faction } from '../faction';
import { distanceToRect, type TileRect } from '../map/map-checks';
import type { TilePosition } from '../map/map-data';
import type { MissionState } from '../mission';
import { orderMove } from '../units/order-move';
import { settle } from '../units/unit';
import { VALUES } from '../values';
import { nearestUnit, sendPack } from './packs';

/** The packs that harvesting draws (REQ-WLD-005). Plain data (A-1.13). */
export interface HarvestPacks {
  /** The substrate that the player has unloaded since the last pack was due. */
  unloaded: number;
  /** For each pack that is due and hasn't come yet, the index of the field tile that drew it. */
  due: number[];
  /** The id of the first nipper of each pack that has come. Ids only go up. */
  firstIds: number[];
  /** The index of the field tile that the last load came from, or null before the first. */
  lastField: number | null;
}

export function createHarvestPacks(): HarvestPacks {
  return { unloaded: 0, due: [], firstIds: [], lastField: null };
}

/** Whose harvesting draws packs. */
const PLAYER: Faction = 'blue';

/** Rounding must not keep a whole amount from counting. */
const CRUMB = 1e-6;

/** Counts substrate that a harvester has unloaded, from the field tile with the index. */
export function noteUnloaded(
  { harvestPacks }: MissionState,
  faction: Faction,
  amount: number,
  field: number,
): void {
  if (!harvestPacks || faction !== PLAYER) return;
  const { substratePerPack } = VALUES.foundation;
  harvestPacks.lastField = field;
  harvestPacks.unloaded += amount;
  while (harvestPacks.unloaded > substratePerPack - CRUMB) {
    harvestPacks.unloaded = Math.max(0, harvestPacks.unloaded - substratePerPack);
    harvestPacks.due.push(field);
  }
}

/**
 * Has the packs that are due appear at the nest nearest to their field, after the harvesters
 * there (AC-WLD-005.1). They hunt only the player's units, not an opponent's harvesters. One that
 * would make too many nippers comes later, and those behind it too (AC-WLD-005.2). Must run after
 * `harvest`.
 */
export function drawPacks(state: MissionState): void {
  const { harvestPacks } = state;
  if (!harvestPacks) return;
  const { packSizes, maxNippers } = VALUES.foundation;
  while (harvestPacks.due.length > 0) {
    const size = packSizes[Math.min(harvestPacks.firstIds.length, packSizes.length - 1)] as number;
    if (countNippers(state) + size > maxNippers) return;
    const field = tileAtIndex(state, harvestPacks.due.shift() as number);
    const nest = nearestNest(state, { ...field, width: 1, height: 1 });
    if (!nest) return;
    const middle = { x: field.x + 0.5, y: field.y + 0.5 };
    const target = nearestUnit(state, middle, 'harvester', PLAYER);
    const pack = sendPack(state, nest, size, target?.id ?? null, 'harvester', { hunts: PLAYER });
    harvestPacks.firstIds.push(pack.unitIds[0] as number);
  }
}

/** How far from the edge of the field the animals stand, in tiles. */
const RING = 1.5;

/**
 * Has animals gather round a field, where they attack nobody any more and nobody attacks them
 * (AC-WLD-005.3). Those that are on the map come, and more from the nest nearest to it. No
 * more packs are drawn after that.
 */
export function gatherRound(state: MissionState, field: TileRect): void {
  state.harvestPacks = null;
  const nest = nearestNest(state, field);
  const { max } = VALUES.packs.size;
  // None come once a city has given up, so the count would never be reached.
  while (
    nest &&
    state.gaveUp.length === 0 &&
    countNippers(state) + max <= VALUES.foundation.maxNippers
  ) {
    sendPack(state, nest, max);
  }
  // They don't hunt together any more.
  state.packs = [];
  const nippers = state.units.filter(({ type, health }) => type === 'nipper' && health > 0);
  const middle = { x: field.x + field.width / 2, y: field.y + field.height / 2 };
  nippers.forEach((nipper, i) => {
    nipper.calm = true;
    nipper.targetId = null;
    settle(nipper);
    const angle = (i / nippers.length) * 2 * Math.PI;
    const x = middle.x + Math.cos(angle) * (field.width / 2 + RING);
    const y = middle.y + Math.sin(angle) * (field.height / 2 + RING);
    orderMove(state, [nipper.id], x, y);
  });
}

function countNippers({ units }: MissionState): number {
  return units.filter(({ type, health }) => type === 'nipper' && health > 0).length;
}

export function tileAtIndex({ map }: MissionState, index: number): TilePosition {
  const x = index % map.width;
  return { x, y: (index - x) / map.width };
}

function nearestNest({ map }: MissionState, field: TileRect): TilePosition | undefined {
  let nearest: TilePosition | undefined;
  for (const nest of map.nests) {
    if (!nearest || distanceToRect(nest, field) < distanceToRect(nearest, field)) nearest = nest;
  }
  return nearest;
}
