import { TestBed } from '@angular/core/testing';
import { AUDIO_PLATFORM } from '../sound/audio-output';
import { Sounds } from '../sound/sounds';
import { FakeAudio } from '../sound/testing/fake-audio';
import { Volumes } from '../sound/volumes';
import { SoundSettings } from './sound-settings';

describe('SoundSettings (REQ-SET-002)', () => {
  let audio: FakeAudio;

  beforeEach(() => {
    localStorage.clear();
    audio = new FakeAudio();
    vi.stubGlobal('fetch', (file: string) => Promise.resolve(new Response(file)));
    TestBed.configureTestingModule({
      providers: [{ provide: AUDIO_PLATFORM, useValue: audio }],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  /** The game with its sounds loaded, after the first press. */
  async function openWithSound() {
    await TestBed.inject(Sounds).load();
    document.dispatchEvent(new MouseEvent('mousedown'));
    return open();
  }

  function open() {
    const fixture = TestBed.createComponent(SoundSettings);
    const root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    const volumes = TestBed.inject(Volumes);
    const slider = (group: string) => {
      const found = root.querySelector<HTMLInputElement>(`[data-testid="volume-${group}"]`);
      if (!found) throw new Error(`no slider for ${group}`);
      return found;
    };
    /** As while the slider is dragged, or a key moves it. */
    const move = (group: string, to: number) => {
      slider(group).value = String(to);
      slider(group).dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
    };
    /** As when the slider is let go. */
    const letGo = (group: string) => {
      slider(group).dispatchEvent(new Event('change', { bubbles: true }));
      fixture.detectChanges();
    };
    return { fixture, root, volumes, slider, move, letGo };
  }

  const GROUPS = [
    ['game', 'Game sounds', 80],
    ['interface', 'Interface sounds', 70],
    ['notifications', 'Notifications', 80],
  ] as const;

  describe('the sliders (AC-SET-002.1)', () => {
    it.each(GROUPS)('has one for %s, with a name and its value', (group, name, start) => {
      const { slider } = open();
      const found = slider(group);
      expect(found.type).toBe('range');
      expect([found.min, found.max, found.step]).toEqual(['0', '100', '5']);
      expect(found.labels?.[0]?.textContent.trim()).toBe(name);
      expect(found.value).toBe(String(start));
      expect(found.getAttribute('aria-valuetext')).toBe(`${start}%`);
      expect(found.parentElement?.textContent).toContain(`${start}%`);
    });

    it.each(GROUPS)('changes the volume of %s at once, while it is moved', (group) => {
      const { volumes, slider, move } = open();
      move(group, 35);
      expect(volumes.volume(group)).toBe(35);
      expect(slider(group).getAttribute('aria-valuetext')).toBe('35%');
      expect(slider(group).parentElement?.textContent).toContain('35%');
    });

    it('shows the volumes that were kept', () => {
      TestBed.inject(Volumes).setVolume('interface', 15);
      expect(open().slider('interface').value).toBe('15');
    });
  });

  describe('the sample (AC-SET-002.2)', () => {
    it.each([
      ['game', 'rifleInfantry'],
      ['interface', 'button'],
      ['notifications', 'alert'],
    ])('of %s is %s, when the slider is let go', async (group, sample) => {
      const { move, letGo } = await openWithSound();
      move(group, 40);
      letGo(group);
      expect(audio.names).toEqual([sample]);
    });

    it('is not played while the slider is dragged', async () => {
      const { move, letGo } = await openWithSound();
      for (const volume of [75, 60, 45]) move('game', volume);
      expect(audio.names).toEqual([]);
      letGo('game');
      expect(audio.names).toEqual(['rifleInfantry']);
    });

    it('is heard at the new volume', async () => {
      const { move, letGo } = await openWithSound();
      move('interface', 50);
      letGo('interface');
      expect(audio.last.loudness).toBeCloseTo(1.6 * 0.5 ** 2);
    });
  });

  describe('"Mute all" (AC-SET-002.3)', () => {
    const mute = (root: HTMLElement) => {
      const found = root.querySelector<HTMLButtonElement>('[data-testid="mute-all"]');
      if (!found) throw new Error('no button to mute');
      return found;
    };

    it('is a button that says whether it is pressed, and not by colour alone', () => {
      const { fixture, root, volumes } = open();
      const button = mute(root);
      expect(button.type).toBe('button');
      for (const muted of [false, true, false]) {
        expect(volumes.muted()).toBe(muted);
        expect(button.getAttribute('aria-pressed')).toBe(String(muted));
        expect(button.textContent.trim()).toBe('Mute all');
        expect(button.querySelector('.tick') !== null).toBe(muted);
        button.click();
        fixture.detectChanges();
      }
    });

    it('leaves the sliders with their values, and usable', () => {
      const { fixture, root, volumes, slider, move } = open();
      mute(root).click();
      fixture.detectChanges();
      for (const [group, , start] of GROUPS) {
        expect(slider(group).disabled).toBe(false);
        expect(slider(group).value).toBe(String(start));
        expect(volumes.volume(group)).toBe(start);
      }
      move('game', 30);
      expect(volumes.volume('game')).toBe(30);
      expect(volumes.muted()).toBe(true);
    });

    it('lets no sample play while it is on', async () => {
      const { fixture, root, letGo } = await openWithSound();
      mute(root).click();
      fixture.detectChanges();
      for (const [group] of GROUPS) letGo(group);
      expect(audio.names).toEqual([]);
      mute(root).click();
      fixture.detectChanges();
      letGo('game');
      expect(audio.names).toEqual(['rifleInfantry']);
    });
  });
});
