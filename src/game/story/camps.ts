import { buildingsOf, hasCamp } from '../buildings/queries';
import type { MissionState } from '../mission';
import type { Unit } from '../units/unit';
import { buildingFinished, type Condition } from './triggers';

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
