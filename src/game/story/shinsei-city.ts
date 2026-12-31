/** What both missions against Shinsei's city share beside how they end: who can be sent out, and what is seen there. */
import { buildingsOf } from '../buildings/queries';
import { buildingsOfOutpost } from '../enemy/guards';
import type { MissionState } from '../mission';
import { type RaidForce, VALUES } from '../values';
import { canSee } from '../vision';
import { chimeraSeen } from './chimeras';
import { cityFell } from './city-falls';
import { all, type Condition, not, type Trigger } from './triggers';

/** Shinsei's city has given up. Also for the dialogue, where most of what was said before no longer matters. */
export const shinseiGaveUp: Condition = cityFell('green');

const officeOf = (state: MissionState) => buildingsOf(state, 'green', 'headOffice')[0];
const radarStands: Condition = (state) => buildingsOf(state, 'green', 'radar').length > 0;

/** Shinsei have no radar left: it was destroyed or hijacked. Also for the dialogue. */
export const radarGone: Condition = not(radarStands);
/** The chimera of the city is destroyed. Also for the dialogue. */
export const chimeraGone: Condition = ({ units }) => units.every(({ type }) => type !== 'chimera');

/** Shinsei wouldn't have more units at once with this raid than they may (AC-WAR-011.12). */
export function hasRoomFor(state: MissionState, raid: RaidForce): boolean {
  const coming = Object.values(raid).reduce((sum, count) => sum + count, 0);
  const waiting = state.raids.active.reduce((sum, one) => sum + one.waiting.length, 0);
  const own = state.units.filter(({ faction, health }) => faction === 'green' && health > 0);
  return own.length + waiting + coming <= VALUES.headOffice.mostUnits;
}

/**
 * What the radio speaks of in the city, in both missions. `groups` are the guard groups of the city, whose
 * buildings are those of it.
 */
export function cityTriggers(groups: readonly string[]): Trigger[] {
  const inCity = (state: MissionState) => groups.flatMap((name) => buildingsOfOutpost(state, name));
  return [
    {
      name: 'citySeen',
      when: all(not(shinseiGaveUp), (state) =>
        inCity(state).some((building) => canSee(state, 'blue', building)),
      ),
    },
    {
      name: 'radarSeen',
      when: all(not(shinseiGaveUp), (state) =>
        buildingsOf(state, 'green', 'radar').some((radar) => canSee(state, 'blue', radar)),
      ),
    },
    { name: 'radarLost', when: all(not(shinseiGaveUp), radarGone) },
    { name: 'chimeraSeen', when: all(not(shinseiGaveUp), chimeraSeen) },
    {
      name: 'headOfficeWeak',
      when: (state) => {
        const office = officeOf(state);
        return !!office && office.health * 2 < VALUES.buildings.headOffice.health;
      },
    },
  ];
}
