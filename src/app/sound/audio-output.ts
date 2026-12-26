import { InjectionToken } from '@angular/core';
import { SOUND_GROUPS, type SoundGroup } from './sound-list';

/** What the browser has for sound. Creating either throws in a browser without it. */
export interface AudioPlatform {
  /** Decodes files. Unlike a context that plays, it needs no press of the player first. */
  createDecoder(): BaseAudioContext;
  createContext(): AudioContext;
}

export const AUDIO_PLATFORM = new InjectionToken<AudioPlatform>('AudioPlatform', {
  providedIn: 'root',
  factory: () => ({
    // One sample long, because it only decodes. The rate is that of the files.
    createDecoder: () => new OfflineAudioContext(1, 1, 44_100),
    createContext: () => new AudioContext(),
  }),
});

export interface Playback {
  /** From -1, only on the left, to 1, only on the right. */
  readonly pan: number;
  readonly volume: number;
  /** 1 is the pitch of the file. */
  readonly rate: number;
}

/**
 * The way of every sound to the speakers: the volume of its group, then "Mute all", then a limiter
 * that keeps loud moments from distorting (AC-SND-004.4).
 */
export class AudioOutput {
  private readonly groups: Record<SoundGroup, GainNode>;
  private readonly all: GainNode;

  constructor(private readonly context: AudioContext) {
    // The values of the page on which the sounds were chosen.
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.15;
    limiter.connect(context.destination);
    this.all = context.createGain();
    this.all.connect(limiter);
    const group = () => {
      const gain = context.createGain();
      gain.connect(this.all);
      return gain;
    };
    this.groups = { game: group(), interface: group(), notifications: group() };
  }

  get running(): boolean {
    return this.context.state === 'running';
  }

  /** The browser may refuse until the player presses something. */
  resume(): void {
    this.context.resume().catch(() => undefined);
  }

  suspend(): void {
    this.context.suspend().catch(() => undefined);
  }

  setGains(gains: Readonly<Record<SoundGroup, number>>, muted: boolean): void {
    for (const group of SOUND_GROUPS) this.groups[group].gain.value = gains[group];
    this.all.gain.value = muted ? 0 : 1;
  }

  play(
    buffer: AudioBuffer,
    group: SoundGroup,
    { pan, volume, rate }: Playback,
  ): AudioBufferSourceNode {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = this.context.createGain();
    gain.gain.value = volume;
    // Also for a sound from the middle, because a panner makes that a little quieter, and the
    // sounds were balanced with it.
    const panner = this.context.createStereoPanner();
    panner.pan.value = pan;
    source.connect(gain).connect(panner).connect(this.groups[group]);
    source.start();
    return source;
  }
}
