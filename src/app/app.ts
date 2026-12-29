import { NgComponentOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { filter, firstValueFrom, skipWhile } from 'rxjs';
import type { MiniGame } from '../game/campaign/visit';
import { Campaign } from './campaign/campaign';
import { SaveStore } from './campaign/save-store';
import { MissionGoal } from './hud/mission-goal';
import { Texts } from './i18n/texts';
import { Install } from './offline/install';
import { RELOAD, Updates } from './offline/updates';
import { ArtworkScreen } from './screens/artwork-screen';
import { BriefingScreen } from './screens/briefing-screen';
import { buildingStatesOf } from './hub/city-buildings';
import { nextMissionsOf, withDialogue } from './hub/next-mission';
import { HubScreen } from './screens/hub-screen';
import { MissionScreen } from './screens/mission-screen';
import { PRESS_DELAY_MS } from './screens/result-screen';
import { StartScreen } from './screens/start-screen';
import { TEST_MODE } from './screens/test-mode';
import { SettingsDialog } from './settings/settings-dialog';
import { devPageFor } from './dev-pages';
import { isHeardButton } from './sound/button-sounds';
import { Sounds } from './sound/sounds';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ArtworkScreen,
    BriefingScreen,
    HubScreen,
    MissionGoal,
    MissionScreen,
    NgComponentOutlet,
    SettingsDialog,
    StartScreen,
  ],
  styleUrl: './app.css',
  templateUrl: './app.html',
  host: {
    '(click)': 'soundButton($event)',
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
  protected readonly testMode = inject(TEST_MODE);
  protected readonly updates = inject(Updates);
  protected readonly install = inject(Install);
  private readonly reload = inject(RELOAD);
  private readonly injector = inject(Injector);
  private readonly sounds = inject(Sounds);
  /** Whether the settings are over the screen that they were opened from (AC-SET-001.1). */
  protected readonly settingsOpen = signal(false);
  private settingsOpener: Element | null = null;
  protected readonly savedNext = computed(() => {
    const missions = this.campaign
      .savedMissions()
      .flatMap(({ mission }) => withDialogue(mission) ?? []);
    return {
      name: missions[0] && this.texts.text(`${missions[0]}.name`),
      choice: missions.length > 1,
    };
  });
  /** What the hub offers to go on with: one mission, or a choice of them (REQ-HUB-009). */
  protected readonly nextMissions = computed(() =>
    nextMissionsOf(
      this.campaign.missions(),
      this.campaign.missionNumber(),
      this.campaign.briefingsSeen(),
      (offered) => this.campaign.forcesIn(offered),
    ),
  );
  /** The mission of the briefing before the hub is open, which is mission 1. */
  protected readonly next = computed(() => withDialogue(this.campaign.next()));
  /** What the city shows of the buildings that the player chose. */
  protected readonly buildings = computed(() =>
    buildingStatesOf(this.campaign.buildings(), this.campaign.visit().building, {
      upgrades: this.campaign.upgrades(),
      upgrade: this.campaign.visit().upgrade,
      damaged: this.campaign.damaged(),
      rebuild: this.campaign.visit().rebuild,
    }),
  );
  protected readonly lastWon = computed(() => withDialogue(this.campaign.lastWon()));
  protected readonly briefingSeen = computed(() => {
    const next = this.next();
    return next !== undefined && this.campaign.briefingsSeen().includes(next);
  });

  private readonly refused = toObservable(this.store.refused);
  /**
   * Uses the attempt at a mini game. If the browser refused to save it, the game waits until the
   * player has read that, because the message covers it.
   */
  protected readonly startGame = async (game: MiniGame): Promise<boolean> => {
    const started = await this.campaign.startMiniGame(game);
    if (this.store.refused()) {
      const told = this.refused.pipe(
        skipWhile((refused) => !refused),
        filter((refused) => !refused),
      );
      await firstValueFrom(told);
    }
    return started;
  };

  /**
   * Starts the new version, which needs the page to load again. Not if the player has gone on to the
   * hub or a mission in the meantime (AC-OFF-002.2). The button is still there when they come back.
   */
  protected async update(): Promise<void> {
    await this.updates.takeOver();
    if (this.campaign.place().at === 'start') this.reload();
  }

  /**
   * Every button is heard here, so that none is forgotten (AC-SND-001.4). After the button has
   * acted, so that "Mute all" is heard when it is turned off, and not when it is turned on.
   */
  protected soundButton({ target, defaultPrevented }: Event): void {
    // A button prevents a press that it ignores, such as the second one of a double press.
    if (!defaultPrevented && isHeardButton(target)) this.sounds.play('button');
  }

  protected openSettings(): void {
    this.settingsOpener = document.activeElement;
    this.settingsOpen.set(true);
  }

  protected closeSettings(): void {
    this.settingsOpen.set(false);
    this.returnFocus();
  }

  /** The player has read that the browser refused to save. */
  protected closeRefused(): void {
    this.store.told();
    this.returnFocus();
  }

  /**
   * Gives the focus back to what opened the settings, once nothing covers it. The dialog can't do it
   * if it had to be loaded first, because the button had lost the focus by then, or if the message
   * about a save comes after it.
   */
  private returnFocus(): void {
    const opener = this.settingsOpener;
    if (!(opener instanceof HTMLElement) || this.store.refused()) return;
    this.settingsOpener = null;
    afterNextRender(() => opener.focus({ preventScroll: true }), { injector: this.injector });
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
