import { computed, signal } from '@angular/core';
import type { PersonId } from '../../game/story/people';
import type { Texts } from '../i18n/texts';
import type { Point } from '../render/camera';

/** How urgent a notification is, the most urgent first. It sets the order and the colour. */
export const URGENCIES = ['alert', 'warning', 'info'] as const;
export type Urgency = (typeof URGENCIES)[number];

/** What to tell the player. Everything but the urgency and the text is optional. */
export interface Notice {
  urgency: Urgency;
  /** Who or what it is about, such as a building or the one who speaks. */
  title?: string;
  text: string;
  /** The person who speaks, whose portrait is shown. */
  who?: PersonId;
  /** What a screen reader says instead, for a text that changes all the time, such as a countdown. */
  spoken?: string;
  /** How far something has come, in percent. */
  progress?: number;
  /** Where it happens, in tiles. Pressing the notification moves the camera there. */
  place?: Point;
  /** More than fits in the list. Pressing the notification opens it in a dialog instead. */
  more?: { title: string; text: string };
  /** How long it stays. Without one, it stays until it is withdrawn or has been read. */
  lifetimeMs?: number;
  /** Told once when it is gone, for whatever reason, such as to send the next message. */
  ended?: () => void;
  /** Plays no sound, as another one has told of it already, such as that of a refused order. */
  silent?: true;
}

/** A notification in the list. */
export interface Notification extends Notice {
  /** Tells notifications apart. A newer one has a higher id. */
  id: number;
}

/** The most kept at once. The list scrolls, but nobody reads this many. */
const MOST = 30;

/**
 * Everything the player is told during a mission: alerts, warnings, hints and messages of the
 * story (D-35.8). Anything can post here, and the notification area shows it. It belongs to the
 * interface and not to the mission, so it runs on real time. The signal changes only when the
 * list does, not every frame (A-1.11). The mission screen provides it.
 */
export class Notifications {
  private readonly shown = signal<readonly Notification[]>([]);
  /** The most urgent first, and of those the newest first. */
  readonly current = computed(() =>
    [...this.shown()].sort(
      (a, b) => URGENCIES.indexOf(a.urgency) - URGENCIES.indexOf(b.urgency) || b.id - a.id,
    ),
  );
  /** How long each has been shown. One added since the last frame has no time yet. */
  private readonly ages = new Map<number, number | undefined>();
  /** The ids of those that are kept up to date under a name. */
  private readonly named = new Map<string, number>();
  private lastId = 0;

  constructor(
    /** Called with each notice that is new, such as to play its sound. */
    private readonly onNew?: (notice: Notice) => void,
  ) {}

  /** Adds a notification, and returns the id to withdraw it with. */
  post(notice: Notice): number {
    const id = this.add(notice);
    this.onNew?.(notice);
    return id;
  }

  private add(notice: Notice): number {
    const id = ++this.lastId;
    this.ages.set(id, undefined);
    this.shown.update((list) => [...list, { ...notice, id }]);
    if (this.shown().length > MOST) {
      // The least urgent, and of those the oldest.
      const last = this.current().at(-1);
      if (last) this.withdraw(last.id);
    }
    return id;
  }

  /**
   * Keeps one notification under a name up to date, such as a countdown, or withdraws it if there
   * is nothing to tell. It counts as a new one when it says something else, and not when only a
   * number in it changes. `onNew` hears of it only when nothing was shown under the name, or when
   * it has become more or less urgent (AC-SND-002.3).
   */
  keep(name: string, notice: Notice | undefined): void {
    const id = this.named.get(name);
    const old = this.shown().find((candidate) => candidate.id === id);
    if (notice && old && old.urgency === notice.urgency && heard(old) === heard(notice)) {
      if (old.text === notice.text && old.progress === notice.progress) return;
      this.shown.update((list) => list.map((n) => (n === old ? { ...notice, id: old.id } : n)));
      return;
    }
    if (old) this.withdraw(old.id);
    if (notice) {
      this.named.set(name, this.add(notice));
      if (old?.urgency !== notice.urgency) this.onNew?.(notice);
    } else this.named.delete(name);
  }

  /** Whether the one kept under a name is still there. */
  has(name: string): boolean {
    const id = this.named.get(name);
    return this.shown().some((notification) => notification.id === id);
  }

  /** Takes it away, if it is still there. */
  withdraw(id: number): void {
    const gone = this.shown().find((notification) => notification.id === id);
    if (!gone) return;
    this.ages.delete(id);
    this.shown.update((list) => list.filter((notification) => notification !== gone));
    gone.ended?.();
  }

  /**
   * Call once per frame, with the time since the frame before. While the player can't read the
   * list, only alerts grow older: the attack may be over by the time they look.
   */
  update(elapsedMs: number, readable = true): void {
    for (const { id, urgency, lifetimeMs } of this.shown()) {
      if (lifetimeMs === undefined || (!readable && urgency !== 'alert')) continue;
      const age = this.ages.get(id);
      const next = age === undefined ? 0 : age + elapsedMs;
      if (next < lifetimeMs) this.ages.set(id, next);
      else this.withdraw(id);
    }
  }
}

/** What a screen reader says of it. */
export function spokenOf({ title, text, spoken }: Notice, texts: Texts): string {
  return spoken ?? (title ? texts.text('hud.notifications.titled', { title, text }) : text);
}

/** Whether two sound the same, which needs no words between the title and the text. */
function heard({ title, text, spoken }: Notice): string {
  return spoken ?? JSON.stringify([title, text]);
}
