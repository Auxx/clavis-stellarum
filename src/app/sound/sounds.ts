import {
  APP_BOOTSTRAP_LISTENER,
  DestroyRef,
  DOCUMENT,
  effect,
  type EnvironmentProviders,
  inject,
  Injectable,
  makeEnvironmentProviders,
  provideEnvironmentInitializer,
  untracked,
} from '@angular/core';
import { AUDIO_PLATFORM, AudioOutput } from './audio-output';
import { SOUND_NAMES, type SoundEntry, type SoundName, SOUNDS } from './sound-list';
import { Volumes } from './volumes';

/** The same sound doesn't start again sooner (AC-SND-003.4). */
const SAME_SOUND_MS = 60;
/** How many sounds of the game group play at once (AC-SND-003.4). */
const MOST_GAME_SOUNDS = 24;
/** How far pitch and volume vary to either side (AC-SND-003.3). */
const PITCH_VARIES = 0.05;
const VOLUME_VARIES = 0.15;

/**
 * The presses that let a browser play sound. Which ones count differs: a finger only counts when it
 * is lifted, a mouse already when it goes down, and a screen reader may only click.
 */
const PRESSES = ['mousedown', 'pointerup', 'touchend', 'keydown', 'click'];

/** Safari's way to say what sound a page makes. Other browsers don't have it. */
interface WithAudioSession {
  readonly audioSession?: { type: string };
}

export interface PlayOptions {
  /** From -1, only on the left, to 1, only on the right. */
  readonly pan?: number;
  /** What the sound is multiplied by, besides the volume of its group. */
  readonly volume?: number;
}

interface Voice {
  readonly entry: SoundEntry;
  readonly source: AudioBufferSourceNode;
}

/**
 * Plays the sounds by name (REQ-SND-004). A sound that can't be heard now is left out, never played
 * later. Nothing here changes the mission (AC-SND-003.6).
 */
@Injectable({ providedIn: 'root' })
export class Sounds {
  private readonly document = inject(DOCUMENT);
  private readonly platform = inject(AUDIO_PLATFORM);
  private readonly volumes = inject(Volumes);
  private readonly buffers = new Map<SoundName, AudioBuffer>();
  /** When each sound last started. */
  private readonly startedAt = new Map<SoundName, number>();
  /** What plays now, the oldest first. */
  private readonly voices = new Set<Voice>();
  /** There is none before the first press. */
  private output: AudioOutput | undefined;

  constructor() {
    const listeners = new AbortController();
    const { signal } = listeners;
    inject(DestroyRef).onDestroy(() => listeners.abort());
    // While capturing, because the map and dialogs keep some presses to themselves.
    for (const press of PRESSES) {
      this.document.addEventListener(press, () => this.wake(), { capture: true, signal });
    }
    this.document.addEventListener('visibilitychange', () => this.followPage(), { signal });
    effect(() => this.applyVolumes());
  }

  /** Fetches and decodes every file. One that fails stays silent (AC-SND-004.2). */
  async load(): Promise<void> {
    let decoder: BaseAudioContext;
    try {
      decoder = this.platform.createDecoder();
    } catch {
      return;
    }
    await Promise.allSettled(
      SOUND_NAMES.map(async (name) => {
        const response = await fetch(SOUNDS[name].file, { priority: 'low' });
        if (!response.ok) return;
        this.buffers.set(name, await decoder.decodeAudioData(await response.arrayBuffer()));
      }),
    );
  }

  play(name: SoundName, { pan = 0, volume = 1 }: PlayOptions = {}): void {
    const buffer = this.buffers.get(name);
    const output = this.output;
    if (!buffer || !output?.running || this.document.hidden) return;
    const now = performance.now();
    if (now - (this.startedAt.get(name) ?? -Infinity) < SAME_SOUND_MS) return;
    const entry: SoundEntry = SOUNDS[name];
    if (!this.hasRoomFor(entry)) return;
    this.startedAt.set(name, now);
    // The effect may not have run yet, if a volume has just changed.
    untracked(() => this.applyVolumes());
    const vary = (by: number) => (entry.varies ? 1 + (Math.random() * 2 - 1) * by : 1);
    const source = output.play(buffer, entry.group, {
      pan,
      volume: volume * vary(VOLUME_VARIES),
      rate: vary(PITCH_VARIES),
    });
    const voice: Voice = { entry, source };
    this.voices.add(voice);
    source.addEventListener('ended', () => this.voices.delete(voice));
  }

  /** Whether the limit lets it play. An explosion makes room by stopping the oldest shot. */
  private hasRoomFor({ group, kind }: SoundEntry): boolean {
    if (group !== 'game') return true;
    const playing = [...this.voices].filter(({ entry }) => entry.group === 'game');
    if (playing.length < MOST_GAME_SOUNDS) return true;
    const shot = kind === 'explosion' && playing.find(({ entry }) => entry.kind === 'shot');
    if (!shot) return false;
    this.stop(shot);
    return true;
  }

  private stop(voice: Voice): void {
    voice.source.stop();
    this.voices.delete(voice);
  }

  /** Starts sound, or starts it again after the browser stopped it, as an iPhone does for a call. */
  private wake(): void {
    if (this.document.hidden) return;
    if (!this.output) {
      // An iPhone that is set to silent then stays silent (AC-SND-004.3).
      const { audioSession } = navigator as WithAudioSession;
      if (audioSession) audioSession.type = 'ambient';
      try {
        this.output = new AudioOutput(this.platform.createContext());
      } catch {
        return; // A browser without audio.
      }
      this.applyVolumes();
    }
    if (!this.output.running) this.output.resume();
  }

  /** Nothing plays while the page is hidden, and nothing goes on from before (AC-SND-004.3). */
  private followPage(): void {
    if (!this.document.hidden) {
      this.output?.resume();
      return;
    }
    for (const voice of this.voices) this.stop(voice);
    this.output?.suspend();
  }

  private applyVolumes(): void {
    // Read before anything else, so that the effect follows them from the start.
    const gains = {
      game: this.volumes.gain('game'),
      interface: this.volumes.gain('interface'),
      notifications: this.volumes.gain('notifications'),
    };
    const muted = this.volumes.muted();
    this.output?.setGains(gains, muted);
  }
}

/** Has the sounds wait for the first press, and load once the first screen shows. */
export function provideSounds(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideEnvironmentInitializer(() => void inject(Sounds)),
    {
      // Not at the first render, which can come while the text of the first screen still loads.
      provide: APP_BOOTSTRAP_LISTENER,
      multi: true,
      useFactory: () => {
        const sounds = inject(Sounds);
        return () => void sounds.load();
      },
    },
  ]);
}
