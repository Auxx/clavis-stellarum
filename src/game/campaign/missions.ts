/** Which missions the campaign offers, and when (REQ-HUB-009, D-4.1, D-4.2). */
import type { StoryMission } from '../story/dialogue';

/** The missions of the campaign, also those that aren't in the game yet. */
export const CAMPAIGN_MISSIONS = [
  'arrivalFee',
  'firstInstalment',
  'foundation',
  'hotEdge',
  'darkEdge',
  'collateral',
] as const satisfies readonly (StoryMission | 'hotEdge' | 'darkEdge' | 'collateral')[];
export type CampaignMission = (typeof CAMPAIGN_MISSIONS)[number];

/** The missions that are part of a choice, unlike those of the tutorial (AC-HUB-003.3). */
export type ChoiceMission = Exclude<
  CampaignMission,
  'arrivalFee' | 'firstInstalment' | 'foundation'
>;
const CHOICE_MISSIONS: Readonly<Record<ChoiceMission, true>> = {
  hotEdge: true,
  darkEdge: true,
  collateral: true,
};

export function isChoiceMission(mission: CampaignMission): mission is ChoiceMission {
  return Object.hasOwn(CHOICE_MISSIONS, mission);
}

/** A mission as it is offered. One that was turned down before is harder. */
export interface OfferedMission {
  mission: CampaignMission;
  harder: boolean;
}

/** What is new for mission 1, mission 2 and so on. The one turned down before comes beside it. */
const NEW_MISSIONS: readonly (readonly CampaignMission[])[] = [
  ['arrivalFee'],
  ['firstInstalment'],
  ['foundation'],
  ['hotEdge', 'darkEdge'],
  ['collateral'],
];

/** The missions to choose from after winning `won` missions. None after the last one. */
export function missionsAfter(
  won: number,
  turnedDown: CampaignMission | null,
): readonly OfferedMission[] {
  const added = NEW_MISSIONS[won];
  if (!added) return [];
  const offered = added.map((mission) => ({ mission, harder: false }));
  return turnedDown ? [...offered, { mission: turnedDown, harder: true }] : offered;
}

/**
 * The mission that is turned down by winning this one after `won` others, and comes back harder.
 * One that has come back already doesn't come back again.
 */
export function turnedDownBy(mission: CampaignMission, won: number): CampaignMission | null {
  return NEW_MISSIONS[won]?.find((other) => other !== mission) ?? null;
}
