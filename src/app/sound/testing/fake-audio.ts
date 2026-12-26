import type { AudioPlatform } from '../audio-output';

/** A node that has one output, as all those of the game do. */
class FakeNode {
  output: FakeNode | undefined;

  connect(output: FakeNode): FakeNode {
    this.output = output;
    return output;
  }
}

class FakeGain extends FakeNode {
  readonly gain = { value: 1 };
}

class FakePanner extends FakeNode {
  readonly pan = { value: 0 };
}

class FakeLimiter extends FakeNode {
  readonly threshold = { value: -24 };
  readonly ratio = { value: 12 };
  readonly attack = { value: 0.003 };
  readonly release = { value: 0.25 };
}

/** A sound that was started, and what the player hears of it. */
export class FakeSource extends FakeNode {
  buffer: { file: string } | null = null;
  readonly playbackRate = { value: 1 };
  started = false;
  stopped = false;
  private readonly whenEnded: (() => void)[] = [];

  addEventListener(_type: 'ended', listener: () => void): void {
    this.whenEnded.push(listener);
  }

  start(): void {
    this.started = true;
  }

  stop(): void {
    this.stopped = true;
  }

  /** The sound is over. */
  end(): void {
    for (const listener of this.whenEnded) listener();
  }

  /** The name of its file, such as `hit`. */
  get name(): string {
    return /(\w+)(-\w+)?\.mp3/.exec(this.buffer?.file ?? '')?.[1] ?? '';
  }

  /** What it is multiplied by on its way to the speakers, before the limiter. */
  get loudness(): number {
    return this.path
      .filter((node) => node instanceof FakeGain)
      .reduce((product, node) => product * node.gain.value, 1);
  }

  get pan(): number {
    return this.path.find((node) => node instanceof FakePanner)?.pan.value ?? 0;
  }

  /** Whether the limiter is the last thing before the speakers. */
  get limited(): boolean {
    return this.path.at(-2) instanceof FakeLimiter;
  }

  private get path(): FakeNode[] {
    const path: FakeNode[] = [];
    for (let node = this.output; node; node = node.output) path.push(node);
    return path;
  }
}

/** Stands in for the browser's audio, and shows what was played. */
export class FakeAudio implements AudioPlatform {
  /** Everything that was started, in order. */
  readonly played: FakeSource[] = [];
  contexts = 0;
  resumes = 0;
  state: 'suspended' | 'running' | 'interrupted' = 'suspended';
  /** Whether the browser lets sound begin. */
  allowed = true;
  /** Names of files that can't be decoded. */
  readonly broken = new Set<string>();

  get names(): string[] {
    return this.played.map(({ name }) => name);
  }

  /** What was started and is neither over nor stopped is up to the test to end. */
  get last(): FakeSource {
    const last = this.played.at(-1);
    if (!last) throw new Error('Nothing was played');
    return last;
  }

  createDecoder(): BaseAudioContext {
    return {
      decodeAudioData: async (data: ArrayBuffer) => {
        await Promise.resolve();
        const file = new TextDecoder().decode(data);
        if ([...this.broken].some((name) => file.includes(name))) throw new Error('Not a sound');
        return { file };
      },
    } as unknown as BaseAudioContext;
  }

  createContext(): AudioContext {
    this.contexts++;
    const context = {
      destination: new FakeNode(),
      createGain: () => new FakeGain(),
      createStereoPanner: () => new FakePanner(),
      createDynamicsCompressor: () => new FakeLimiter(),
      createBufferSource: () => {
        const source = new FakeSource();
        const start = source.start.bind(source);
        source.start = () => {
          start();
          this.played.push(source);
        };
        return source;
      },
      resume: () => {
        this.resumes++;
        if (this.allowed) this.state = 'running';
        return Promise.resolve();
      },
      suspend: () => {
        this.state = 'suspended';
        return Promise.resolve();
      },
    };
    Object.defineProperty(context, 'state', { get: () => this.state });
    return context as unknown as AudioContext;
  }
}
