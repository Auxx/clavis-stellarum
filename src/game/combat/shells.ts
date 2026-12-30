import { shotDamageOf } from '../bonuses';
import { distanceToBuilding } from '../buildings/building';
import { secondsToTicks } from '../clock';
import { isEnemy } from '../enemy/gave-up';
import type { Side } from '../faction';
import type { MissionState } from '../mission';
import { isCalm, type Point, type Unit } from '../units/unit';
import { type ShellValues, VALUES, type WeaponType } from '../values';
import { isSpared } from './choose-target';
import { targetKindFor } from './damage';
import { hitUnit, shieldCoverOf, type ShieldCover } from './shields';
import { reportBuildingDamage, reportDamage } from './under-attack';
import { shellOf } from './weapons';

/**
 * A shell in the air (D-54.3). It flies to a place and not to a unit, and belongs to the mission and
 * not to who fired it. Plain data (A-1.13). Positions are in tiles.
 */
export interface Shell {
  weapon: WeaponType;
  faction: Side;
  shooterId: number;
  /** What it was fired at, which may have moved on. */
  targetId: number;
  fromX: number;
  fromY: number;
  /** Where it lands. */
  x: number;
  y: number;
  firedTick: number;
  landTick: number;
  /** What it does, as it was when it was fired, before what each target takes of it. */
  damage: number;
}

/** Adds a shell to those in the air, with its damage multiplied by a factor. */
export function fireShell(
  state: MissionState,
  shooter: Unit,
  weapon: WeaponType,
  { flightTime }: ShellValues,
  targetId: number,
  { x, y }: Point,
  factor: number,
): void {
  state.shells.push({
    weapon,
    faction: shooter.faction,
    shooterId: shooter.id,
    targetId,
    fromX: shooter.x,
    fromY: shooter.y,
    x,
    y,
    firedTick: state.tick,
    landTick: state.tick + secondsToTicks(flightTime),
    damage: shotDamageOf(state, weapon, shooter.faction) * factor,
  });
}

/**
 * Lands the shells whose time has come. Must run after `attack`, so that whoever they hit still gets
 * to fire in this tick, and before what is destroyed is removed.
 */
export function landShells(state: MissionState): void {
  if (state.shells.every(({ landTick }) => landTick > state.tick)) return;
  const landing = state.shells.filter(({ landTick }) => landTick <= state.tick);
  state.shells = state.shells.filter(({ landTick }) => landTick > state.tick);
  const cover = shieldCoverOf(state);
  for (const shell of landing) land(state, shell, cover);
}

/**
 * Damages every enemy round the place, and nothing of the shell's own side (AC-UNT-012.4). What nobody
 * takes for an enemy is spared too: a calm animal, unless the shell was meant for it, workers, and a
 * building that the mission has the player spare (AC-ENC-004.4). A shell of or at a side that has given up
 * does nothing (AC-WAR-011.6).
 */
function land(state: MissionState, shell: Shell, cover: ShieldCover | null): void {
  const { weapon, faction, shooterId, targetId, x, y, damage } = shell;
  const radius = shellOf(weapon)?.radius ?? 0;
  const { damageMultiplier } = VALUES.weapons[weapon];
  const hitIds: number[] = [];
  for (const unit of state.units) {
    if (!isEnemy(state, faction, unit.faction) || unit.health <= 0 || unit.workers) continue;
    if (Math.hypot(unit.x - x, unit.y - y) > radius) continue;
    if (isCalm(unit) && unit.id !== targetId) continue;
    hitUnit(unit, damage * damageMultiplier[targetKindFor(weapon, unit)], cover);
    hitIds.push(unit.id);
    reportDamage(state, unit);
  }
  for (const building of state.buildings) {
    if (!isEnemy(state, faction, building.faction) || building.health <= 0) continue;
    if (distanceToBuilding(building, shell) > radius) continue;
    if (isSpared(state, faction, building.type)) continue;
    building.health = Math.max(0, building.health - damage * damageMultiplier.building);
    hitIds.push(building.id);
    reportBuildingDamage(state, building);
  }
  state.events.push({ type: 'shellLanded', weapon, faction, shooterId, hitIds, x, y });
}
