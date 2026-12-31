/** What the radio speaks of in both attacks on Shinsei's city (AC-WAR-011.9). What is said is in `CITY_RADIO`. */
import { buildingsOf } from '../buildings/queries';
import type { MissionState } from '../mission';
import type { BuildingType, RaidForce } from '../values';
import { VALUES } from '../values';
import { canSee } from '../vision';
import { chimeraSeen } from './chimeras';
import { cityFell } from './city-falls';
import { garrisonOf } from './garrison';
import { all, type Condition, not, type Trigger } from './triggers';

const theirs = (state: MissionState, type: BuildingType) => buildingsOf(state, 'green', type);

/** Shinsei have no radar any more: it was destroyed or hijacked. Also for the dialogue. */
export const radarGone: Condition = (state) => theirs(state, 'radar').length === 0;

/** The chimera is dead, or there never was one. Also for the dialogue. */
export const chimeraGone: Condition = ({ units }) =>
  units.every(({ type, health }) => type !== 'chimera' || health <= 0);

/** Shinsei's city has given up. Also for the dialogue. */
export const shinseiFell: Condition = cityFell('green');

/** The head office stands with less than half of its health. Also for the dialogue. */
export const officeWeak: Condition = (state) =>
  theirs(state, 'headOffice').some(
    ({ health }) => health > 0 && health * 2 < VALUES.buildings.headOffice.health,
  );

/** Whether a raid can set out without giving Shinsei too many units at once (AC-WAR-011.12). */
export const hasRoomFor =
  (force: RaidForce): Condition =>
  ({ units, raids }) => {
    const there = units.filter(({ faction, health }) => faction === 'green' && health > 0).length;
    const inside = raids.active.reduce((sum, { waiting }) => sum + waiting.length, 0);
    const more = Object.values(force).reduce((sum, count) => sum + count, 0);
    return there + inside + more <= VALUES.shinseiCity.mostUnits;
  };

/** The triggers for that. `parts` are the guard groups of the city. */
export function cityTriggers(parts: readonly string[]): Trigger[] {
  return [
    {
      name: 'citySeen',
      when: (state) => garrisonOf(state, parts).some((one) => canSee(state, 'blue', one)),
    },
    {
      name: 'radarSeen',
      when: (state) => theirs(state, 'radar').some((one) => canSee(state, 'blue', one)),
    },
    { name: 'radarLost', when: all(radarGone, not(shinseiFell)) },
    { name: 'chimeraSeen', when: chimeraSeen },
    { name: 'officeWeak', when: officeWeak },
  ];
}
