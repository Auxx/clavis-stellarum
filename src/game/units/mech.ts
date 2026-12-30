import { isOnRuin } from '../buildings/ruins';
import { cutsOffTooMuch, pushAside } from '../buildings/push-aside';
import { secondsToTicks, TICK_RATE } from '../clock';
import type { TileRect } from '../map/map-checks';
import { tileAt, TileKind } from '../map/map-data';
import type { MissionState } from '../mission';
import { blockRect, freeRect, isBlocked } from '../path/blocked-grid';
import { VALUES } from '../values';
import { type FactionUnit, settle, type Unit } from './unit';

/** How long a mech takes to deploy, in ticks. */
export const DEPLOY_TICKS = secondsToTicks(VALUES.mech.deployTime);

/** Where a mech would deploy, and whether it can. */
export interface MechPlace {
  mech: Unit;
  /** The tile that it stands on, and would take. */
  tile: TileRect;
  fits: boolean;
}

/** The tile that a unit stands on. */
export function tileUnder({ x, y }: Pick<Unit, 'x' | 'y'>): TileRect {
  return { x: Math.floor(x), y: Math.floor(y), width: 1, height: 1 };
}

/** Whether a mech is still turning into a turret, and so can't fire (AC-UNT-011.4). */
export function isDeploying({ deployed }: Pick<Unit, 'deployed'>, tick: number): boolean {
  return deployed !== undefined && tick < deployed.readyTick;
}

/**
 * Where each of some mechs would deploy, all at once (AC-UNT-011.2, 011.3). One can't on ice, substrate,
 * a fuel deposit, shelter, a nest or the ruin of a head office, or on the tile of one before it in the list. Neither can one that, with those before
 * it, would close the last way between two parts of the map.
 */
export function checkMechs(state: MissionState, mechs: readonly Unit[]): MechPlace[] {
  const { map, blocked } = state;
  const { maxPocket } = VALUES.construction;
  const taken: TileRect[] = [];
  const places = mechs.map((mech): MechPlace => {
    const tile = tileUnder(mech);
    const { x, y } = tile;
    const fits =
      !isBlocked(blocked, x, y) &&
      tileAt(map, x, y) === TileKind.Ground &&
      !isOnRuin(state, x, y) &&
      !taken.some((other) => other.x === x && other.y === y);
    if (fits) taken.push(tile);
    return { mech, tile, fits };
  });
  if (taken.length === 0 || !cutsOffTooMuch(blocked, taken, maxPocket)) return places;
  // Together they close a way, so they are looked at one after the other.
  taken.length = 0;
  for (const place of places) {
    if (!place.fits) continue;
    if (cutsOffTooMuch(blocked, [...taken, place.tile], maxPocket)) place.fits = false;
    else taken.push(place.tile);
  }
  return places;
}

/**
 * Has mechs begin to turn into turrets where they stand, and moves other units off their tiles
 * (AC-UNT-011.2 to 011.4). Those that can't are skipped. Events say both.
 */
export function deployMechs(state: MissionState, mechs: readonly FactionUnit[]): void {
  const [one] = mechs;
  if (!one) return;
  const { faction } = one;
  const places = checkMechs(state, mechs);
  const fitting = places.filter(({ fits }) => fits);
  for (const { mech, tile } of fitting) {
    takeTile(state, mech, tile, state.tick + DEPLOY_TICKS);
    mech.turretAngle = mech.prevTurretAngle = mech.hullAngle;
    state.events.push({ type: 'mechDeploys', faction, x: mech.x, y: mech.y });
  }
  // Only once all of them have their place, or one would push away the next.
  if (fitting.length > 0) {
    pushAside(
      state,
      fitting.map(({ tile }) => tile),
    );
  }
  const refused = places.find(({ fits }) => !fits);
  if (!refused) return;
  const { x, y } = refused.mech;
  const count = places.length - fitting.length;
  state.events.push({ type: 'mechsNotDeployed', faction, count, x, y });
}

/**
 * Makes a mech one that has been deployed from the start of a mission. Says whether it could: not where
 * something blocks its tile.
 */
export function standDeployed(state: MissionState, mech: Unit): boolean {
  const tile = tileUnder(mech);
  if (isBlocked(state.blocked, tile.x, tile.y)) return false;
  takeTile(state, mech, tile, 0);
  return true;
}

/** From here on it takes no orders, and its tile is blocked. */
function takeTile(state: MissionState, mech: Unit, tile: TileRect, readyTick: number): void {
  settle(mech);
  mech.targetId = null;
  mech.deployed = { readyTick };
  mech.hold = { x: tile.x + 0.5, y: tile.y + 0.5 };
  // Its new gun is loaded as soon as it is ready.
  mech.nextShotTick = readyTick;
  blockRect(state.blocked, tile);
}

/** Frees the tile of a deployed mech that is destroyed. */
export function freeTile(state: MissionState, mech: Unit): void {
  freeRect(state.blocked, tileUnder(mech));
}

/** Brings a deployed mech to the middle of its tile, at the speed at which it walks. */
export function stepToPlace(mech: Unit): void {
  const { hold } = mech;
  const dx = hold.x - mech.x;
  const dy = hold.y - mech.y;
  const distance = Math.hypot(dx, dy);
  const step = VALUES.units.mech.speed / TICK_RATE;
  if (distance <= step) {
    mech.x = hold.x;
    mech.y = hold.y;
  } else {
    mech.x += (dx / distance) * step;
    mech.y += (dy / distance) * step;
  }
}
