import type { Type } from '@angular/core';
import { asksForChoice, DevMissionChoice } from './hub/dev-mission-choice';
import { DevMinimap, minimapScenarioOf } from './minimap/dev-minimap';
import { conversationsOf, DevConversations } from './story/dev-conversations';

/** The page that takes the place of the app, if the address asks for one. */
export function devPageFor(search: string): Type<unknown> | undefined {
  if (conversationsOf(search)) return DevConversations;
  if (minimapScenarioOf(search)) return DevMinimap;
  if (asksForChoice(search)) return DevMissionChoice;
  return undefined;
}
