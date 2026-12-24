import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { DIALOGUE, type Line, type TutorialMission } from '../../game/story/dialogue';
import { PEOPLE, type PersonId } from '../../game/story/people';
import { Conversation } from '../story/conversation';

/** Who can be talked to, in the order of AC-HUB-002.4. */
const PEOPLE_IN_HUB: readonly PersonId[] = ['dietz', 'penrose', 'roux', 'brandt'];

/** What is said, and by whom. The briefing if it isn't a conversation with somebody. */
interface Talk {
  person: PersonId | undefined;
  lines: readonly Line[];
}

/**
 * The hub between two missions: people to talk to, and the next mission (REQ-HUB-003). A plain
 * page, until plan 0.3.0-21 shows the city. It only shows what it is given and says what the
 * player did.
 */
@Component({
  selector: 'app-hub-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Conversation],
  template: `
    <main class="page" [attr.inert]="talk() ? '' : null">
      <h1>Central city</h1>
      @for (place of places(); track place.person) {
        <button
          type="button"
          class="button"
          [attr.data-testid]="'hub-' + place.person"
          (click)="talk.set(place.talk)"
        >
          {{ place.name }}, {{ place.where }}
        </button>
      }
      @if (briefing(); as next) {
        <button
          type="button"
          class="button"
          [class.primary]="!briefingSeen()"
          data-testid="hub-next"
          (click)="talk.set(next.talk)"
        >
          Next mission: {{ next.name }}
        </button>
        @if (briefingSeen()) {
          <button
            type="button"
            class="button primary"
            data-testid="hub-start"
            (click)="started.emit()"
          >
            Start mission
          </button>
        }
      } @else {
        <p data-testid="hub-end">The story goes on in a later version.</p>
      }
      <button type="button" class="button" data-testid="hub-leave" (click)="left.emit()">
        Start screen
      </button>
    </main>
    @if (talk(); as open) {
      <app-conversation
        [lines]="open.lines"
        [action]="open.person ? 'Done' : 'Start mission'"
        (finished)="finish(open)"
        (left)="talk.set(undefined)"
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
export class HubScreen {
  /** The mission that was won last, which people talk about. */
  readonly last = input.required<TutorialMission>();
  /** The next mission, or nothing after the last one there is (AC-STO-001.5). */
  readonly next = input.required<TutorialMission | undefined>();
  /** Whether the player has seen the next mission's briefing to the end before. */
  readonly briefingSeen = input.required<boolean>();
  /** A conversation with somebody was read to the end. */
  readonly talked = output<PersonId>();
  /** The player starts the next mission, after the briefing or without it. */
  readonly started = output();
  /** The player goes back to the start screen. */
  readonly left = output();

  protected readonly talk = signal<Talk | undefined>(undefined);
  protected readonly briefing = computed(() => {
    const next = this.next();
    if (!next) return undefined;
    const { name, briefing } = DIALOGUE[next];
    return { name, talk: { person: undefined, lines: briefing } satisfies Talk };
  });
  /** The places with somebody who has something to say. At Dispatch that is the briefing first. */
  protected readonly places = computed(() =>
    PEOPLE_IN_HUB.flatMap((person) => {
      const lines = DIALOGUE[this.last()].hub[person];
      const briefing = person === 'brandt' ? this.briefing()?.talk : undefined;
      const talk: Talk | undefined = briefing ?? (lines && { person, lines });
      return talk ? [{ person, name: PEOPLE[person].name, where: PEOPLE[person].place, talk }] : [];
    }),
  );

  protected finish({ person }: Talk): void {
    this.talk.set(undefined);
    if (person) this.talked.emit(person);
    else this.started.emit();
  }
}
