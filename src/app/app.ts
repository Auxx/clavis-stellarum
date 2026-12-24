import { NgComponentOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { devSavePageFor } from './campaign/dev-save';
import { devCityFor } from './hub/dev-city';
import { MissionScreen } from './screens/mission-screen';
import { StartScreen } from './screens/start-screen';
import { devPageFor } from './story/dev-conversations';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgComponentOutlet, StartScreen, MissionScreen],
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
  protected readonly devPage =
    devPageFor(window.location.search) ??
    devSavePageFor(window.location.search) ??
    devCityFor(window.location.search);
  protected readonly screen = signal<'start' | 'mission'>('start');
  /** Counts the missions, so that restarting makes a new screen (AC-MIS-004.4). */
  protected readonly mission = signal({ number: 1 });

  protected restart(): void {
    this.mission.update(({ number }) => ({ number: number + 1 }));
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
