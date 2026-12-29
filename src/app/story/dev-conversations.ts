import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { earliestNumberOf } from '../../game/campaign/missions';
import { briefingOf, DIALOGUE, type Line, type StoryMission } from '../../game/story/dialogue';
import type { PersonId } from '../../game/story/people';
import { personName } from '../hud/names';
import { Texts } from '../i18n/texts';
import { Conversation } from './conversation';
import { storyMissionNamed } from './radio';

/** The mission that the address asks for with `?conversation=name`. */
export function conversationsOf(search: string): StoryMission | undefined {
  return storyMissionNamed(new URLSearchParams(search).get('conversation') ?? undefined);
}

/** A briefing as it is when the mission is the earliest that it can be. */
const earliestBriefing = (mission: StoryMission, harder: boolean) =>
  briefingOf(mission, harder, earliestNumberOf(mission, harder));

interface Talk {
  id: string;
  title: string;
  lines: readonly Line[];
  action: string;
}

/**
 * A page for checking the conversations while building them, with a button for each one of a
 * mission. Like the development scenarios, it is in the development build and in previews of
 * pull requests (D-10.5), and not in the production build.
 */
@Component({
  selector: 'app-dev-conversations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Conversation],
  template: `
    <main>
      <h1>Conversations: {{ name && texts.text(name) }}</h1>
      @for (talk of talks; track talk.id) {
        <button
          type="button"
          class="button"
          [attr.data-testid]="'open-' + talk.id"
          (click)="start(talk)"
        >
          {{ talk.title }}
        </button>
      }
      <!-- How the last one was closed. -->
      <p data-testid="outcome">{{ outcome() }}</p>
    </main>
    @if (open(); as talk) {
      <app-conversation
        [lines]="talk.lines"
        [action]="talk.action"
        (finished)="close('finished')"
        (left)="close('left')"
      />
    }
  `,
  styles: `
    main {
      display: flex;
      flex-wrap: wrap;
      align-content: start;
      gap: 0.5rem;
      padding: var(--safe-top) var(--safe-right) 0 var(--safe-left);
    }

    h1,
    p {
      width: 100%;
      margin: 0;
      font-size: 1rem;
    }
  `,
})
export class DevConversations {
  protected readonly texts = inject(Texts);
  protected readonly mission = conversationsOf(window.location.search);
  protected readonly name = this.mission && DIALOGUE[this.mission].name;
  protected readonly talks: readonly Talk[] = this.mission
    ? [
        {
          id: 'briefing',
          title: 'Briefing',
          lines: earliestBriefing(this.mission, false),
          action: 'Start mission',
        },
        ...(DIALOGUE[this.mission].harderBriefing
          ? [
              {
                id: 'harder-briefing',
                title: 'Briefing when it comes back',
                lines: earliestBriefing(this.mission, true),
                action: 'Start mission',
              },
            ]
          : []),
        ...Object.entries(DIALOGUE[this.mission].hub).map(([who, lines]) => ({
          id: who,
          title: personName(who as PersonId, this.texts),
          lines,
          action: 'Done',
        })),
      ]
    : [];
  protected readonly open = signal<Talk | undefined>(undefined);
  protected readonly outcome = signal<'finished' | 'left' | ''>('');

  protected start(talk: Talk): void {
    this.outcome.set('');
    this.open.set(talk);
  }

  protected close(outcome: 'finished' | 'left'): void {
    this.open.set(undefined);
    this.outcome.set(outcome);
  }
}
