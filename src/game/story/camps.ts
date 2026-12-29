import { buildingsOf, hasCamp } from '../buildings/queries';
import type { MissionState } from '../mission';
import type { Unit } from '../units/unit';
import { all, buildingFinished, buildingLost, type Condition, not } from './triggers';

export const mobileCamps = ({ units }: MissionState): Unit[] =>
  units.filter(({ faction, type }) => faction === 'blue' && type === 'mobileCamp');

/**
 * The player has neither a camp centre nor a mobile camp, and won't get one. Also with a mobile camp
 * in the making that never gets done: without a camp centre nobody can construct the fuel plant that
 * the factory needs.
 */
export const noCampLeft: Condition = (state) => {
  if (!hasCamp(state, 'blue')) return true;
  return (
    buildingsOf(state, 'blue', 'campCentre').length === 0 &&
    mobileCamps(state).length === 0 &&
    !buildingFinished('fuelPlant')(state)
  );
};

/** The player has a camp centre, also one that is still rising. Also for the dialogue. */
export const campCentreStands: Condition = (state) =>
  buildingsOf(state, 'blue', 'campCentre').length > 0;

/** The last camp centre of the player's was destroyed in this tick. */
export const campCentreLost: Condition = all(
  buildingLost('blue', 'campCentre'),
  not(campCentreStands),
);
