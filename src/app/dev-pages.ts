import type { Type } from '@angular/core';
import { DevMinimap, minimapScenarioOf } from './minimap/dev-minimap';
import { conversationsOf, DevConversations } from './story/dev-conversations';

/** The page that takes the place of the app, if the address asks for one. */
export function devPageFor(search: string): Type<unknown> | undefined {
  if (conversationsOf(search)) return DevConversations;
  if (minimapScenarioOf(search)) return DevMinimap;
  return undefined;
}
