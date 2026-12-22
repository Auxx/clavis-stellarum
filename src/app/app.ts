import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { MissionScreen } from './screens/mission-screen';
import { StartScreen } from './screens/start-screen';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StartScreen, MissionScreen],
  styleUrl: './app.css',
  templateUrl: './app.html',
  host: {
    '(wheel)': 'preventPinch($event)',
    '(gesturestart)': '$event.preventDefault()',
    '(gesturechange)': '$event.preventDefault()',
  },
})
export class App {
  protected readonly screen = signal<'start' | 'mission'>('start');

  /**
   * Stops a touchpad pinch from zooming the page (AC-APP-003.5). Browsers report
   * it as Ctrl + wheel, except Safari, which has its own gesture events. CSS
   * `touch-action` only covers touchscreens.
   */
  protected preventPinch(event: WheelEvent): void {
    if (event.ctrlKey) event.preventDefault();
  }
}
