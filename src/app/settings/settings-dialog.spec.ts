import { TestBed } from '@angular/core/testing';
import { version } from '../../../package.json';
import { SAVE_STORAGE } from '../campaign/save-store';
import afterMission2 from '../campaign/testing/save-0.3.0-after-mission-2.json';
import { SettingsDialog } from './settings-dialog';
import { fakeFullScreen } from './testing/fake-full-screen';
import { BUILT_FROM } from './version';

describe('SettingsDialog', () => {
  beforeEach(() => {
    const storage = { read: () => Promise.resolve(afterMission2), write: () => Promise.resolve() };
    TestBed.configureTestingModule({ providers: [{ provide: SAVE_STORAGE, useValue: storage }] });
  });

  function open() {
    const fixture = TestBed.createComponent(SettingsDialog);
    const root = fixture.nativeElement as HTMLElement;
    // In the document, so that focus works.
    document.body.append(root);
    let left = 0;
    fixture.componentInstance.left.subscribe(() => left++);
    fixture.detectChanges();
    const find = <T extends HTMLElement>(testId: string) =>
      root.querySelector<T>(`[data-testid="${testId}"]`);
    const box = () => find<HTMLInputElement>('full-screen');
    const press = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      (document.activeElement ?? document.body).dispatchEvent(event);
    };
    return { fixture, root, find, box, press, left: () => left };
  }

  afterEach(() => {
    document.body.replaceChildren();
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('is a dialog with a name, left with its button or with Escape (AC-SET-001.1)', () => {
    const { root, find, press, left } = open();
    const dialog = root.querySelector('[role="dialog"]');
    const title = dialog?.getAttribute('aria-labelledby') ?? '';
    expect(document.getElementById(title)?.textContent).toBe('Settings');
    find('choice-confirm')?.click();
    expect(left()).toBe(1);
    press('Escape');
    expect(left()).toBe(2);
  });

  it('leads with Tab to every control and round again (AC-SET-001.4)', async () => {
    fakeFullScreen();
    const { find, box, press } = open();
    await vi.waitFor(() => expect(find('save-export')).not.toBeNull());
    const controls = [
      find('volume-game'),
      find('volume-interface'),
      find('volume-notifications'),
      find('mute-all'),
      box(),
      find('save-export'),
      find('save-import'),
      find('choice-confirm'),
    ];
    for (const control of [...controls, controls[0]]) {
      press('Tab');
      expect(document.activeElement).toBe(control);
    }
  });

  it('has the section "Sound" first (REQ-SET-002)', async () => {
    fakeFullScreen();
    const { root, find } = open();
    await vi.waitFor(() => expect(find('save-import')).not.toBeNull());
    const titles = [...root.querySelectorAll('section h3')].map((h) => h.textContent.trim());
    expect(titles).toEqual(['Sound', 'Screen', 'Campaign', 'Game']);
    expect(root.querySelector('section app-sound-settings')).not.toBeNull();
  });

  describe('full screen (REQ-SET-003)', () => {
    it('is switched on and off by a checkbox with a name', () => {
      const { isFull } = fakeFullScreen();
      const { fixture, box } = open();
      expect(box()?.labels?.[0]?.textContent.trim()).toBe('Full screen');
      expect(box()?.checked).toBe(false);
      for (const full of [true, false, true]) {
        box()?.click();
        fixture.detectChanges();
        expect(isFull()).toBe(full);
        expect(box()?.checked).toBe(full);
      }
    });

    it('is shown as it is when the dialog opens, and when it ends in another way (AC-SET-003.2)', () => {
      const { change } = fakeFullScreen();
      change(document.documentElement);
      const { fixture, box } = open();
      expect(box()?.checked).toBe(true);
      change(null);
      fixture.detectChanges();
      expect(box()?.checked).toBe(false);
    });

    it('stays off when the browser refuses (AC-SET-003.2)', async () => {
      fakeFullScreen({ refuses: true });
      const { fixture, box } = open();
      box()?.click();
      await fixture.whenStable();
      expect(box()?.checked).toBe(false);
    });

    it('is not there in a browser without it (AC-SET-003.3)', () => {
      fakeFullScreen({ enabled: false });
      const { root, box } = open();
      expect(box()).toBeNull();
      expect(root.textContent).not.toContain('Screen');
    });
  });

  describe('lower resolution (REQ-SET-005)', () => {
    it('is a checkbox that is off at first, says what it is for, and is remembered', () => {
      vi.stubGlobal('devicePixelRatio', 3);
      fakeFullScreen({ enabled: false });
      const first = open();
      const box = first.find<HTMLInputElement>('low-resolution');
      expect(box?.labels?.[0]?.textContent.trim()).toBe('Lower resolution');
      const why = document.getElementById(box?.getAttribute('aria-describedby') ?? '');
      expect(why?.textContent).toContain('less sharp');
      expect(box?.checked).toBe(false);
      box?.click();
      first.fixture.destroy();
      expect(open().find<HTMLInputElement>('low-resolution')?.checked).toBe(true);
    });

    it('is not there on a screen where it changes nothing (AC-SET-005.4)', () => {
      vi.stubGlobal('devicePixelRatio', 2);
      fakeFullScreen();
      const { find, box } = open();
      expect(box()).not.toBeNull();
      expect(find('low-resolution')).toBeNull();
    });
  });

  describe('the version (REQ-SET-004)', () => {
    const text = (commit?: string) => {
      if (commit !== undefined) {
        TestBed.configureTestingModule({ providers: [{ provide: BUILT_FROM, useValue: commit }] });
      }
      return open().find('version')?.textContent.trim();
    };

    it('has the first seven characters of the commit (AC-SET-004.1)', () => {
      expect(text('40ca679d1f0c5a3b8e6d7c9a0b1e2f3a4d5c6b7a')).toBe(`Version ${version} (40ca679)`);
    });

    it('says "development" for a build on a computer, which tests are too (AC-SET-004.2)', () => {
      expect(text()).toBe(`Version ${version} (development)`);
    });

    it('says the same when the commit is empty', () => {
      expect(text('')).toBe(`Version ${version} (development)`);
    });

    it('leaves a long press or a right click on it to the browser, to copy it (AC-SET-004.4)', () => {
      const { find } = open();
      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      find('version')?.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    });
  });
});
