import { computed, Injectable, signal } from '@angular/core';
import { SOUND_GROUPS, type SoundGroup } from './sound-list';

const KEY = 'clavis-stellarum.sound';

interface SoundSettings {
  /** From 0 to 100, as on the sliders. */
  readonly volumes: Readonly<Record<SoundGroup, number>>;
  readonly muted: boolean;
}

/** As on the page on which the sounds were chosen (AC-SND-004.4). */
const START: SoundSettings = {
  volumes: { game: 80, interface: 70, notifications: 80 },
  muted: false,
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const isVolume = (value: unknown): value is number =>
  typeof value === 'number' && value >= 0 && value <= 100;

/** What was stored, with the starting value for everything that makes no sense. */
function stored(): SoundSettings {
  let data: unknown;
  try {
    data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    // The browser refuses storage, or something else wrote there.
  }
  if (!isRecord(data)) return START;
  const kept = isRecord(data['volumes']) ? data['volumes'] : {};
  const volumes = { ...START.volumes };
  for (const group of SOUND_GROUPS) {
    const volume = kept[group];
    if (isVolume(volume)) volumes[group] = volume;
  }
  return { volumes, muted: data['muted'] === true };
}

/** How loud each group of sounds is. The browser keeps it, apart from the campaign (D-49.4). */
@Injectable({ providedIn: 'root' })
export class Volumes {
  private readonly settings = signal(stored());

  readonly muted = computed(() => this.settings().muted);

  /** From 0 to 100. Muting doesn't change it (AC-SET-002.3). */
  volume(group: SoundGroup): number {
    return this.settings().volumes[group];
  }

  /** What the sounds of the group are multiplied by, leaving muting aside (AC-SND-004.4). */
  gain(group: SoundGroup): number {
    return 1.6 * (this.volume(group) / 100) ** 2;
  }

  setVolume(group: SoundGroup, volume: number): void {
    const { volumes, muted } = this.settings();
    this.change({ volumes: { ...volumes, [group]: volume }, muted });
  }

  setMuted(muted: boolean): void {
    this.change({ ...this.settings(), muted });
  }

  private change(settings: SoundSettings): void {
    this.settings.set(settings);
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      // They count until the page is closed.
    }
  }
}
