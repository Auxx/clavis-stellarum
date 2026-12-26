import type { Notice } from '../hud/notifications';
import type { SoundName } from './sound-list';

/** Alerts that come together play one sound, and so do warnings (AC-SND-002.2). */
const TOGETHER_MS = 2000;

/** Plays the sound of a new notification (REQ-SND-002). */
export class NotificationSounds {
  /** When each urgency was last heard. */
  private readonly playedAt = new Map<SoundName, number>();

  constructor(private readonly sounds: { play(name: SoundName): void }) {}

  hear({ urgency, who, silent }: Notice): void {
    if (silent) return;
    if (urgency === 'info') {
      // Only a person who speaks is heard, each time they start (AC-SND-002.1).
      if (who) this.sounds.play('radio');
      return;
    }
    const now = performance.now();
    if (now - (this.playedAt.get(urgency) ?? -Infinity) < TOGETHER_MS) return;
    this.playedAt.set(urgency, now);
    this.sounds.play(urgency);
  }
}
