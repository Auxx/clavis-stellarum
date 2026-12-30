import { distanceToBuilding, middleOf } from '../buildings/building';
import type { Faction } from '../faction';
import type { MissionState } from '../mission';
import type { Point } from '../units/unit';
import { VALUES } from '../values';
import { noCampLeft } from './camps';
import type { GoalSteps } from './goals';
import { all, type Condition } from './triggers';

/**
 * How a mission that attacks a city ends (REQ-WAR-011): its head office is destroyed, and its ruins are
 * searched. For the city of any faction.
 */

/** The faction's city has given up, because its head office was destroyed (AC-WAR-011.6). */
export function cityFell(faction: Faction): Condition {
  return ({ gaveUp }) => gaveUp.includes(faction);
}

/** The middle of the faction's head office, or of its ruin. */
function officeOf(faction: Faction): (state: MissionState) => Point | null {
  return ({ buildings, ruins }) => {
    const office = [...buildings, ...ruins].find(
      (one) => one.type === 'headOffice' && one.faction === faction,
    );
    return office ? middleOf(office) : null;
  };
}

/** A unit of the player's is near the ruins, or none is left that can move to them (AC-WAR-011.7). */
function ruinsSearched(faction: Faction): Condition {
  const { searchWithin } = VALUES.headOffice;
  return ({ ruins, units }) => {
    const own = units.filter((unit) => unit.faction === 'blue' && unit.health > 0);
    const isThere = ruins.some(
      (ruin) =>
        ruin.faction === faction &&
        own.some((unit) => distanceToBuilding(ruin, unit) <= searchWithin),
    );
    return isThere || own.every(({ deployed }) => deployed);
  };
}

/**
 * The goals of a mission against a city: the steps before, which all count as done once the city has given
 * up (AC-WAR-011.10), then to destroy the head office, and then to search its ruins.
 */
export function cityGoals(faction: Faction, before: GoalSteps = []): GoalSteps {
  const fell = cityFell(faction);
  const place = officeOf(faction);
  return [
    ...before.map((step) =>
      step.map((rule) => {
        const { orOnce } = rule;
        return {
          ...rule,
          orOnce: orOnce ? (state: MissionState) => orOnce(state) || fell(state) : fell,
        };
      }),
    ),
    [{ id: 'headOfficeDestroyed', place, done: fell }],
    [{ id: 'ruinsSearched', place, done: ruinsSearched(faction) }],
  ];
}

/** When such a mission is lost: as `lost` says, but never once the city has given up (AC-WAR-011.8). */
export function lostBeforeFall(faction: Faction, lost: Condition = noCampLeft): Condition {
  const fell = cityFell(faction);
  return all((state) => !fell(state), lost);
}
