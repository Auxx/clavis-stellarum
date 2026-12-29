import type { Forces } from '../../game/campaign/forces';
import type { CampaignMission, OfferedMission } from '../../game/campaign/missions';
import {
  briefingOf,
  DIALOGUE,
  type Line,
  type StoryKey,
  type StoryMission,
} from '../../game/story/dialogue';

/** A mission that the player can go on with, and what the hub needs to know of it. */
export interface NextMission extends OfferedMission {
  /** The key of its name. */
  name: StoryKey;
  /** What is said before it, which differs for the harder version (AC-HUB-009.2). */
  briefing: readonly Line[];
  /** Whether the player has heard that to the end, and can start without it (AC-HUB-003.2). */
  seen: boolean;
  /** What the informant knows of it. Left out without one (AC-HUB-011.4). */
  forces?: Forces | undefined;
}

/** The mission, if it has dialogue. Only those that aren't in the game yet have none. */
export function withDialogue(mission: CampaignMission | undefined): StoryMission | undefined {
  return mission && Object.hasOwn(DIALOGUE, mission) ? (mission as StoryMission) : undefined;
}

/** The missions on offer that are in the game. Whichever is chosen has this number in the campaign. */
export function nextMissionsOf(
  offered: readonly OfferedMission[],
  missionNumber: number,
  briefingsSeen: readonly CampaignMission[] = [],
  forcesIn: (offered: OfferedMission) => Forces | undefined = () => undefined,
): readonly NextMission[] {
  return offered.flatMap((one) => {
    const { mission, harder } = one;
    const story = withDialogue(mission);
    if (!story) return [];
    return {
      mission,
      harder,
      name: DIALOGUE[story].name,
      briefing: briefingOf(story, harder, missionNumber),
      seen: briefingsSeen.includes(mission),
      forces: forcesIn(one),
    };
  });
}
