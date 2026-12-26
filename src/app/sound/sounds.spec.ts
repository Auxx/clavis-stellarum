import { TestBed } from '@angular/core/testing';
import { AUDIO_PLATFORM } from './audio-output';
import { SOUND_NAMES, SOUNDS, type SoundName } from './sound-list';
import { Sounds } from './sounds';
import { FakeAudio } from './testing/fake-audio';
import { Volumes } from './volumes';

const EXPLOSION = 'unitLost';

describe('Sounds', () => {
  let audio: FakeAudio;
  let fetched: string[];
  /** What the network answers for these files instead of giving them. */
  let missing: Partial<Record<SoundName, 'no answer' | 'error 404'>>;

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['performance'] });
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    audio = new FakeAudio();
    fetched = [];
    missing = {};
    vi.stubGlobal('fetch', async (file: string) => {
      fetched.push(file);
      await Promise.resolve();
      const answer = missing[SOUND_NAMES.find((name) => SOUNDS[name].file === file) ?? 'hit'];
      if (answer === 'no answer') throw new TypeError('Failed to fetch');
      if (answer === 'error 404') return new Response('Not found', { status: 404 });
      return new Response(file);
    });
    TestBed.configureTestingModule({
      providers: [{ provide: AUDIO_PLATFORM, useValue: audio }],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const press = () => document.dispatchEvent(new MouseEvent('mousedown'));
  const wait = (ms: number) => vi.advanceTimersByTime(ms);

  function hide(hidden: boolean) {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden);
    document.dispatchEvent(new Event('visibilitychange'));
  }

  /** The game with its sounds loaded, after the first press. */
  async function ready(): Promise<Sounds> {
    const sounds = TestBed.inject(Sounds);
    await sounds.load();
    press();
    return sounds;
  }

  /** Starts so many shots, far enough apart that none is left out for being too soon. */
  function shoot(sounds: Sounds, count: number) {
    for (let shot = 0; shot < count; shot++) {
      sounds.play('mainTank');
      wait(60);
    }
  }

  describe('loading and starting', () => {
    it('loads each file once, and nothing when playing (AC-SND-004.2)', async () => {
      const sounds = await ready();
      const files = SOUND_NAMES.map((name) => SOUNDS[name].file);
      expect([...fetched].sort()).toEqual([...files].sort());
      sounds.play('button');
      expect(audio.names).toEqual(['button']);
      expect(fetched).toHaveLength(files.length);
    });

    it('is silent before the first press, and plays nothing late (AC-SND-004.1)', async () => {
      const sounds = TestBed.inject(Sounds);
      await sounds.load();
      sounds.play('button');
      expect(audio.contexts).toBe(0);
      press();
      expect(audio.names).toEqual([]);
      sounds.play('button');
      expect(audio.names).toEqual(['button']);
    });

    it.each(['pointerup', 'touchend', 'keydown', 'click'])('begins with a %s too', async (type) => {
      const sounds = TestBed.inject(Sounds);
      await sounds.load();
      const button = document.body.appendChild(document.createElement('button'));
      // The game stops some presses from going farther.
      button.addEventListener(type, (event) => event.stopPropagation());
      button.dispatchEvent(new Event(type, { bubbles: true }));
      button.remove();
      sounds.play('button');
      expect(audio.names).toEqual(['button']);
    });

    it('is silent until the files are there, and plays nothing late (AC-SND-004.2)', async () => {
      const sounds = TestBed.inject(Sounds);
      press();
      const loading = sounds.load();
      sounds.play('button');
      await loading;
      expect(audio.names).toEqual([]);
      sounds.play('button');
      expect(audio.names).toEqual(['button']);
    });

    it('plays the rest when some files are not there or broken (AC-SND-004.2)', async () => {
      missing = { hit: 'no answer', alert: 'error 404' };
      audio.broken.add('radio');
      const sounds = await ready();
      for (const name of ['hit', 'alert', 'radio', 'button', 'flare'] as const) sounds.play(name);
      expect(audio.names).toEqual(['button', 'flare']);
    });

    it('is silent in a browser without audio (AC-SND-004.2)', async () => {
      vi.spyOn(audio, 'createDecoder').mockImplementation(() => {
        throw new ReferenceError('OfflineAudioContext is not defined');
      });
      vi.spyOn(audio, 'createContext').mockImplementation(() => {
        throw new ReferenceError('AudioContext is not defined');
      });
      const sounds = await ready();
      expect(() => sounds.play('button')).not.toThrow();
    });

    it('goes on with the next press when the browser stopped it, such as for a call', async () => {
      const sounds = await ready();
      audio.state = 'interrupted';
      sounds.play('button');
      expect(audio.names).toEqual([]);
      press();
      sounds.play('button');
      expect(audio.names).toEqual(['button']);
      expect(audio.contexts).toBe(1);
      const { resumes } = audio;
      press();
      expect(audio.resumes).toBe(resumes);
    });
  });

  describe('volumes', () => {
    it('go by the group of a sound, before a limiter (AC-SND-004.4)', async () => {
      const sounds = await ready();
      for (const name of ['flare', 'button', 'alert'] as const) sounds.play(name);
      const [flare, button, alert] = audio.played;
      expect(flare?.loudness).toBeCloseTo(1.024);
      expect(button?.loudness).toBeCloseTo(0.784);
      expect(alert?.loudness).toBeCloseTo(1.024);
      expect(audio.played.every(({ limited }) => limited)).toBe(true);
    });

    it('change what already plays, and "Mute all" silences it (AC-SET-002.3)', async () => {
      const sounds = await ready();
      const volumes = TestBed.inject(Volumes);
      sounds.play('flare');
      volumes.setVolume('game', 50);
      TestBed.tick();
      expect(audio.last.loudness).toBeCloseTo(0.4);
      volumes.setMuted(true);
      TestBed.tick();
      expect(audio.last.loudness).toBe(0);
      volumes.setMuted(false);
      TestBed.tick();
      expect(audio.last.loudness).toBeCloseTo(0.4);
    });

    it('count at once for a sound that is played right after a change (AC-SET-002.2)', async () => {
      const sounds = await ready();
      TestBed.inject(Volumes).setVolume('interface', 100);
      sounds.play('button');
      expect(audio.last.loudness).toBeCloseTo(1.6);
    });

    it('can be made lower for one sound, which can come from a side (AC-SND-003.2)', async () => {
      const sounds = await ready();
      sounds.play('flare', { volume: 0.5, pan: -0.6 });
      expect(audio.last.loudness).toBeCloseTo(0.512);
      expect(audio.last.pan).toBe(-0.6);
      sounds.play('button');
      expect(audio.last.pan).toBe(0);
    });
  });

  describe('limits (AC-SND-003.4)', () => {
    it("doesn't start the same sound twice within 60 ms", async () => {
      const sounds = await ready();
      sounds.play('hit');
      wait(59);
      sounds.play('hit');
      sounds.play('nipper');
      expect(audio.names).toEqual(['hit', 'nipper']);
      wait(1);
      sounds.play('hit');
      expect(audio.names).toEqual(['hit', 'nipper', 'hit']);
    });

    it('plays at most 24 sounds of the game at once, and others beside them', async () => {
      const sounds = await ready();
      shoot(sounds, 25);
      sounds.play('flare');
      expect(audio.played).toHaveLength(24);
      for (const name of ['button', 'alert'] as const) sounds.play(name);
      expect(audio.names.slice(24)).toEqual(['button', 'alert']);
      audio.played[3]?.end();
      sounds.play('flare');
      sounds.play('hit');
      expect(audio.names.slice(24)).toEqual(['button', 'alert', 'flare']);
    });

    it('stops the oldest shot for an explosion, also twice', async () => {
      const sounds = await ready();
      sounds.play('flare');
      shoot(sounds, 23);
      sounds.play(EXPLOSION);
      sounds.play('buildingLost');
      expect(audio.names.slice(24)).toEqual([EXPLOSION, 'buildingLost']);
      const stopped = audio.played.flatMap((source, at) => (source.stopped ? [at] : []));
      expect(stopped).toEqual([1, 2]);
      // The browser says that a stopped sound is over. It must not make room a second time.
      audio.played[1]?.end();
      sounds.play('hit');
      expect(audio.played).toHaveLength(26);
    });

    it('leaves out an explosion when there is no shot to stop', async () => {
      const sounds = await ready();
      for (let blast = 0; blast < 24; blast++) {
        sounds.play(EXPLOSION);
        wait(60);
      }
      sounds.play(EXPLOSION);
      expect(audio.played).toHaveLength(24);
      expect(audio.played.some(({ stopped }) => stopped)).toBe(false);
    });
  });

  describe('variation (AC-SND-003.3)', () => {
    it('changes pitch by up to 5% and volume by up to 15%', async () => {
      const sounds = await ready();
      const heard = (random: number) => {
        wait(60);
        vi.mocked(Math.random).mockReturnValue(random);
        sounds.play('hit', { volume: 0.5 });
        return [audio.last.playbackRate.value, audio.last.loudness / 0.512];
      };
      const [lowest, highest] = [heard(0), heard(1)];
      expect(lowest[0]).toBeCloseTo(0.95);
      expect(lowest[1]).toBeCloseTo(0.85);
      expect(highest[0]).toBeCloseTo(1.05);
      expect(highest[1]).toBeCloseTo(1.15);
    });

    it('leaves other sounds as they are', async () => {
      const sounds = await ready();
      vi.mocked(Math.random).mockReturnValue(0);
      sounds.play('button');
      expect(audio.last.playbackRate.value).toBe(1);
      expect(audio.last.loudness).toBeCloseTo(0.784);
    });
  });

  describe('silence (AC-SND-004.3)', () => {
    it('stops everything when the page is hidden, and goes on when it is back', async () => {
      const sounds = await ready();
      sounds.play('flare');
      sounds.play('alert');
      hide(true);
      expect(audio.played.map(({ stopped }) => stopped)).toEqual([true, true]);
      expect(audio.state).toBe('suspended');
      sounds.play('button');
      hide(false);
      expect(audio.names).toEqual(['flare', 'alert']);
      sounds.play('button');
      expect(audio.names).toEqual(['flare', 'alert', 'button']);
    });

    it('plays nothing while hidden, even if the browser is slow to stop', async () => {
      const sounds = await ready();
      hide(true);
      audio.state = 'running';
      sounds.play('button');
      expect(audio.names).toEqual([]);
    });

    it("doesn't begin when the page comes back before the first press", () => {
      TestBed.inject(Sounds);
      hide(true);
      hide(false);
      expect(audio.contexts).toBe(0);
    });

    it('has room for 24 sounds again after the page was hidden', async () => {
      const sounds = await ready();
      shoot(sounds, 24);
      hide(true);
      hide(false);
      shoot(sounds, 24);
      expect(audio.played).toHaveLength(48);
    });

    it('stays silent on an iPhone that is set to silent', async () => {
      const audioSession = { type: 'auto' };
      vi.stubGlobal('navigator', { audioSession });
      const create = audio.createContext.bind(audio);
      const types: string[] = [];
      vi.spyOn(audio, 'createContext').mockImplementation(() => {
        types.push(audioSession.type);
        return create();
      });
      await ready();
      // Set before there is anything that could make a sound.
      expect(types).toEqual(['ambient']);
    });
  });
});
