import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  inject,
} from '@angular/core';
import { DIALOGUE, type TutorialMission } from '../../game/story/dialogue';
import { Conversation } from '../story/conversation';
import { Texts } from '../i18n/texts';

/**
 * The briefing of a mission while the hub isn't open yet, which is only mission 1
 * (AC-STO-001.1). It begins at once for a player who hasn't seen it. Behind it is a plain page, to
 * hear it again, or to start without it after it was seen to the end once (AC-HUB-003.2). It only
 * shows what it is given and says what was pressed.
 */
@Component({
  selector: 'app-briefing-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Conversation],
  template: `
    <main class="page" [attr.inert]="talking() ? '' : null">
      <h1>{{ texts.text(dialogue().name) }}</h1>
      @if (seen()) {
        <button
          type="button"
          class="button primary"
          data-testid="briefing-start"
          (click)="started.emit()"
        >
          {{ texts.text('briefing.startMission') }}
        </button>
      }
      <button
        type="button"
        class="button"
        [class.primary]="!seen()"
        data-testid="briefing-open"
        (click)="talking.set(true)"
      >
        {{ texts.text('briefing.briefing') }}
      </button>
      <button type="button" class="button" data-testid="briefing-leave" (click)="left.emit()">
        {{ texts.text('briefing.startScreen') }}
      </button>
    </main>
    @if (talking()) {
      <app-conversation
        [lines]="dialogue().briefing"
        [action]="texts.text('briefing.startMission')"
        (finished)="started.emit()"
        (left)="talking.set(false)"
      />
    }
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }
  `,
})
export class BriefingScreen {
  protected readonly texts = inject(Texts);
  readonly mission = input.required<TutorialMission>();
  /** Whether the player has seen the briefing to the end before. */
  readonly seen = input.required<boolean>();
  /** The player starts the mission, after the briefing or without it. */
  readonly started = output();
  /** The player goes back to the start screen. */
  readonly left = output();

  protected readonly dialogue = computed(() => DIALOGUE[this.mission()]);
  /** Whether the briefing is open. */
  protected readonly talking = linkedSignal(() => !this.seen());
}
