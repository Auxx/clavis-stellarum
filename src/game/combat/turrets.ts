import { middleOf } from '../buildings/building';
import { buildingsOf } from '../buildings/queries';
import { fuelBalance, turretsActive } from '../economy/fuel';
import { FACTIONS, type Faction } from '../faction';
import type { MissionState } from '../mission';
import { indexUnits, type UnitIndex } from '../units/unit-index';
import { chooseTarget } from './choose-target';
import { damageToUnit } from './damage';
import { reportDamage } from './under-attack';
import { ticksBetweenShots } from './weapons';

/**
 * Has finished gun turrets fire at enemy units in range, choosing as units do and never
 * at buildings. They stop while less than half of their faction's fuel need is covered
 * (AC-ECO-004.4). A turret doesn't aim, so it has no direction to turn (D-9.14). Must run
 * after movement.
 */
export function fireTurrets(state: MissionState): void {
  if (!state.buildings.some(({ type }) => type === 'gunTurret')) return;
  const index = indexUnits(state);
  for (const faction of FACTIONS) fireTurretsOf(state, index, faction);
}

function fireTurretsOf(state: MissionState, index: UnitIndex, faction: Faction): void {
  const own = buildingsOf(state, faction);
  const loaded = own.filter(
    ({ type, finished, health, nextShotTick }) =>
      type === 'gunTurret' && finished && health > 0 && state.tick >= nextShotTick,
  );
  if (loaded.length === 0 || !turretsActive(fuelBalance(own, 1))) return;
  for (const turret of loaded) {
    const middle = middleOf(turret);
    const target = chooseTarget(state, index, { ...middle, faction }, 'gunTurret');
    // A gun turret never chooses a building, but the type doesn't say so.
    if (!target || !('hullAngle' in target)) continue;
    target.health = Math.max(0, target.health - damageToUnit('gunTurret', faction, target));
    turret.nextShotTick = state.tick + ticksBetweenShots('gunTurret');
    state.events.push({
      type: 'fired',
      weapon: 'gunTurret',
      faction,
      shooterId: turret.id,
      targetId: target.id,
      fromX: middle.x,
      fromY: middle.y,
      toX: target.x,
      toY: target.y,
    });
    reportDamage(state, target);
  }
}
