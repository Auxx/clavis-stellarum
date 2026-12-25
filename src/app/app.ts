import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import type { CampaignMission } from '../game/campaign/missions';
import { DIALOGUE, type StoryMission } from '../game/story/dialogue';
import { Campaign, practiceScenario } from './campaign/campaign';
import { SaveStore } from './campaign/save-store';
import { MissionGoal } from './hud/mission-goal';
import { Texts } from './i18n/texts';
import { BriefingScreen } from './screens/briefing-screen';
import { buildingStatesOf } from './hub/city-buildings';
import { HubScreen } from './screens/hub-screen';
import { MissionScreen } from './screens/mission-screen';
import { PRESS_DELAY_MS } from './screens/result-screen';
import { StartScreen } from './screens/start-screen';
import { devPageFor } from './story/dev-conversations';

/** The mission, if it has dialogue. Only those that aren't in the game yet have none. */
function withDialogue(mission: CampaignMission | undefined): StoryMission | undefined {
  return mission && Object.hasOwn(DIALOGUE, mission) ? (mission as StoryMission) : undefined;
}

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BriefingScreen, HubScreen, MissionGoal, MissionScreen, NgComponentOutlet, StartScreen],
  styleUrl: './app.css',
  templateUrl: './app.html',
  host: {
    '(wheel)': 'preventPinch($event)',
    '(gesturestart)': '$event.preventDefault()',
    '(gesturechange)': '$event.preventDefault()',
  },
})
export class App {
  /** A page for development, in place of the app. Never in the production build. */
  protected readonly devPage = devPageFor(window.location.search);
  protected readonly campaign = inject(Campaign);
  protected readonly store = inject(SaveStore);
  protected readonly texts = inject(Texts);
  protected readonly pressDelayMs = PRESS_DELAY_MS;
  protected readonly savedNextName = computed(() => {
    const mission = withDialogue(this.campaign.savedMissions()[0]?.mission);
    return mission && this.texts.text(`${mission}.name`);
  });
  protected readonly next = computed(() => withDialogue(this.campaign.next()));
  /** Whether that is one that was turned down before. */
  protected readonly harder = computed(() => this.campaign.missions()[0]?.harder ?? false);
  /** What the city shows of the buildings that the player chose. */
  protected readonly buildings = computed(() =>
    buildingStatesOf(this.campaign.buildings(), this.campaign.visit().building),
  );
  protected readonly lastWon = computed(() => withDialogue(this.campaign.lastWon()));
  protected readonly briefingSeen = computed(() => {
    const next = this.next();
    return next !== undefined && this.campaign.briefingsSeen().includes(next);
  });

  protected practise(): void {
    this.campaign.practise(practiceScenario(window.location.search));
  }

  /**
   * Stops a touchpad pinch from zooming the page (AC-APP-003.5). Browsers report
   * it as Ctrl + wheel, except Safari, which has its own gesture events. CSS
   * `touch-action` only covers touchscreens.
   */
  protected preventPinch(event: WheelEvent): void {
    if (event.ctrlKey) event.preventDefault();
  }
}
