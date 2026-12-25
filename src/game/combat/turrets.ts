import { type Building, middleOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { flareFactor } from '../economy/flares';
import { fuelBalance, turretsActive } from '../economy/fuel';
import { FACTIONS } from '../faction';
import type { MissionState } from '../mission';
import { isUnit, type Unit } from '../units/unit';
import type { UnitIndex } from '../units/unit-index';
import { chooseTarget } from './choose-target';
import { damageToUnit } from './damage';
import { reportDamage } from './under-attack';
import { ticksBetweenShots } from './weapons';

/** A gun turret that is about to fire, and at what. */
export interface TurretShot {
  turret: Building;
  target: Unit;
}

/**
 * The shots that finished gun turrets fire in this tick: at enemy units in range, chosen
 * as units do and never at buildings. There are none while less than half of a faction's
 * fuel need is covered (AC-ECO-004.4). Changes nothing, so that units can choose too
 * before anyone fires. A turret fires without waiting for its gun to turn, which is only
 * shown (D-9.20, D-16.5).
 */
export function aimTurrets(state: MissionState, index: UnitIndex): TurretShot[] {
  const shots: TurretShot[] = [];
  if (!state.buildings.some(({ type }) => type === 'gunTurret')) return shots;
  for (const faction of FACTIONS) {
    const own = buildingsOf(state, faction);
    const loaded = own.filter(
      ({ type, finished, health, nextShotTick }) =>
        type === 'gunTurret' && finished && health > 0 && state.tick >= nextShotTick,
    );
    if (loaded.length === 0 || !turretsActive(fuelBalance(state, own, flareFactor(state))))
      continue;
    for (const turret of loaded) {
      const target = chooseTarget(state, index, { ...middleOf(turret), faction }, 'gunTurret');
      // A gun turret never chooses a building, but the type doesn't say so.
      if (target && isUnit(target)) shots.push({ turret, target });
    }
  }
  return shots;
}

/** Fires a shot from `aimTurrets`, and records it for the interface. */
export function fireTurret(state: MissionState, { turret, target }: TurretShot): void {
  const { id, faction } = turret;
  const from = middleOf(turret);
  target.health = Math.max(0, target.health - damageToUnit(state, 'gunTurret', faction, target));
  turret.nextShotTick = state.tick + ticksBetweenShots('gunTurret');
  state.events.push({
    type: 'fired',
    weapon: 'gunTurret',
    faction,
    shooterId: id,
    targetId: target.id,
    fromX: from.x,
    fromY: from.y,
    toX: target.x,
    toY: target.y,
  });
  reportDamage(state, target);
}
