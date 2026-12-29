import { FIRST_OF_WAR, FIRST_WITH_SHIELDS } from '../campaign/missions';
import { all, type Condition, type Trigger } from './triggers';

const isMission =
  (number: number): Condition =>
  ({ missionNumber }) =>
    missionNumber === number;

/**
 * What the player can make for the first time, for the radio to explain, in every mission of the war with
 * Shinsei. It goes by the number of the mission, so each comes once in a campaign (AC-WAR-001.4,
 * AC-WAR-005.3). `factoryReady` says when there is a vehicle factory to make it in.
 */
export function newMeans(factoryReady: Condition): Trigger[] {
  return [
    { name: 'newMeansOffered', when: all(isMission(FIRST_OF_WAR), factoryReady) },
    { name: 'shieldCarrierOffered', when: all(isMission(FIRST_WITH_SHIELDS), factoryReady) },
  ];
}
