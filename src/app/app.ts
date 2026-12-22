import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { MissionScreen } from './screens/mission-screen';
import { StartScreen } from './screens/start-screen';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StartScreen, MissionScreen],
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly screen = signal<'start' | 'mission'>('start');
}
