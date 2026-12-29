import { signal } from '@angular/core';
import type { Command } from '../../game/commands';
import type { MissionState } from '../../game/mission';
import {
  DIALOGUE,
  type Line,
  type RadioEntry,
  radioIn,
  type StoryMission,
} from '../../game/story/dialogue';
import type { Condition } from '../../game/story/triggers';
import { VALUES } from '../../game/values';
import { personName } from '../hud/names';
import type { Notifications } from '../hud/notifications';
import type { Texts } from '../i18n/texts';

/** A message the player was sent, for the list of past messages. */
export interface SentMessage extends Line {
  /** The tick of the mission in which it was sent. */
  tick: number;
}

/** The story mission that is played, which is one with dialogue. */
export function storyMissionOf({ story }: MissionState): StoryMission | undefined {
  return storyMissionNamed(story?.script);
}

/** The story mission of a script or of a scenario's story, if it is one with dialogue. */
export function storyMissionNamed(name: string | undefined): StoryMission | undefined {
  return name !== undefined && Object.hasOwn(DIALOGUE, name) ? (name as StoryMission) : undefined;
}

/** What people say on the radio in this mission. Nothing in one without dialogue. */
export function radioOf(state: MissionState): readonly RadioEntry[] {
  const mission = storyMissionOf(state);
  return mission ? radioIn(mission, state.harder) : [];
}

/** How long it takes to read this text of a message, in real time (AC-STO-002.4). */
export function readingMs(text: string): number {
  const { base, perCharacter } = VALUES.story.readingTime;
  return (base + perCharacter * text.length) * 1000;
}

/**
 * Sends what people say during a mission as notifications, one after another (REQ-STO-002). It
 * follows what happens in the mission and changes nothing in it, except that it says when the
 * last words were heard. Reading runs on real time, which `Notifications` keeps: the next
 * message is sent when the one before is gone.
 */
export class Radio {
  /** Those that wait for their turn, the first to be sent first. */
  private readonly waiting: { line: Line; tooLate: Condition | undefined }[] = [];
  /** The names of what was already spoken about, because each is only once (AC-STO-002.5). */
  private readonly spoken = new Set<string>();
  /** Whether a message is shown. */
  private speaking = false;
  private toldHeard = false;

  constructor(
    private readonly state: MissionState,
    private readonly entries: readonly RadioEntry[],
    private readonly notifications: Pick<Notifications, 'post'>,
    private readonly texts: Pick<Texts, 'text'>,
    private readonly send: (command: Command) => void,
    /** Every message sent so far, the oldest first. The next can be sent between two ticks. */
    readonly sent = signal<readonly SentMessage[]>([]),
  ) {}

  /** Call it after every tick, because the mission only holds the events of the last one. */
  afterTick(): void {
    for (const event of this.state.events) {
      if (event.type !== 'happened' || this.spoken.has(event.name)) continue;
      const entry = this.entries.find(({ when }) => when === event.name);
      if (!entry || entry.onLoss) continue;
      this.spoken.add(event.name);
      for (const line of entry.lines) this.waiting.push({ line, tooLate: entry.tooLate });
    }
    this.next();
  }

  /**
   * What is said about losing the mission, for the result, which shows it at once. Undefined
   * while the mission isn't lost. If several apply, it is the one that happened last.
   */
  lossMessage(): Line | undefined {
    const { result, story } = this.state;
    if (result?.outcome !== 'lost' || !story) return undefined;
    let last: { at: number; line: Line | undefined } | undefined;
    for (const { when, lines, onLoss } of this.entries) {
      const at = story.happened[when];
      if (!onLoss || at === null || at === undefined || (last && last.at >= at)) continue;
      last = { at, line: lines.at(-1) };
    }
    return last?.line;
  }

  /** Sends the next message, unless one is still being read or the mission is over. */
  private next(): void {
    const { state } = this;
    if (this.speaking || state.result) return;
    for (let first = this.waiting.shift(); first; first = this.waiting.shift()) {
      if (first.tooLate?.(state)) continue;
      const { line } = first;
      const text = this.texts.text(line.key);
      this.sent.update((sent) => [...sent, { ...line, tick: state.tick }]);
      this.speaking = true;
      this.notifications.post({
        urgency: 'info',
        who: line.who,
        title: personName(line.who, this.texts),
        text,
        lifetimeMs: readingMs(text),
        ended: () => {
          this.speaking = false;
          this.next();
        },
      });
      return;
    }
    if (state.story && state.story.endsAt !== null && !this.toldHeard) {
      this.toldHeard = true;
      this.send({ type: 'storyHeard' });
    }
  }
}
