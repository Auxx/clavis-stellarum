import { TestBed } from '@angular/core/testing';
import { Install } from './install';
import { fakeBrowser, offerInstall } from './testing/fake-install';

describe('Install', () => {
  beforeEach(() => localStorage.clear());

  const open = () => {
    TestBed.resetTestingModule();
    return TestBed.inject(Install);
  };

  describe('the way to install (AC-OFF-003.2)', () => {
    it('is a button where the browser offers it, which it may do at any time', () => {
      fakeBrowser('chromeOnMac');
      const install = open();
      expect(install.way()).toBeUndefined();
      const { event } = offerInstall();
      expect(install.way()).toBe('button');
      // Or Chrome on Android would show a banner of its own over the game.
      expect(event.defaultPrevented).toBe(true);
    });

    it('is the Home Screen in Safari on an iPhone, and on an iPad, which says it is a Mac', () => {
      fakeBrowser('safariOnIPhone', { touchPoints: 5 });
      expect(open().way()).toBe('homeScreen');
      fakeBrowser('safariOnMac', { touchPoints: 5 });
      expect(open().way()).toBe('homeScreen');
    });

    it('is the Dock in Safari on a Mac, since the version that has it', () => {
      fakeBrowser('safariOnMac');
      expect(open().way()).toBe('dock');
      fakeBrowser('oldSafariOnMac');
      expect(open().way()).toBeUndefined();
    });

    it.each(['firefox', 'chromeOnIPhone', 'edgeOnIPhone'] as const)('is none in %s', (browser) => {
      fakeBrowser(browser, { touchPoints: 5 });
      expect(open().way()).toBeUndefined();
    });

    it.each(['chromeOnMac', 'safariOnIPhone', 'safariOnMac'] as const)(
      'is none in the installed game of %s',
      (browser) => {
        fakeBrowser(browser, { installed: true });
        expect(open().way()).toBeUndefined();
      },
    );

    it('is none once the game was installed, also from the menu of the browser', () => {
      fakeBrowser('chromeOnMac');
      const install = open();
      offerInstall();
      window.dispatchEvent(new Event('appinstalled'));
      expect(install.way()).toBeUndefined();
    });
  });

  describe('asking the browser', () => {
    beforeEach(() => fakeBrowser('chromeOnMac'));

    it('uses each offer once, and has none left after the answer', async () => {
      const install = open();
      const { prompt, answer } = offerInstall();
      const asked = install.ask();
      void install.ask();
      expect(prompt).toHaveBeenCalledTimes(1);
      expect(install.way()).toBe('button');
      answer('accepted');
      await asked;
      expect(install.way()).toBeUndefined();
    });

    it('keeps the button for a new offer that came before the answer', async () => {
      const install = open();
      const { answer } = offerInstall();
      const asked = install.ask();
      const next = offerInstall();
      answer('dismissed');
      await asked;
      expect(install.way()).toBe('button');
      void install.ask();
      expect(next.prompt).toHaveBeenCalledTimes(1);
    });

    it('goes on when the browser refuses', async () => {
      const install = open();
      offerInstall().prompt.mockRejectedValue(new DOMException('no', 'NotAllowedError'));
      await install.ask();
      expect(install.way()).toBeUndefined();
    });

    it('does nothing without an offer', async () => {
      await open().ask();
    });
  });

  describe('the hint (AC-OFF-003.3)', () => {
    it('is there only where there is a way to install', () => {
      fakeBrowser('chromeOnMac');
      const install = open();
      expect(install.hint()).toBe(false);
      offerInstall();
      expect(install.hint()).toBe(true);
    });

    it("doesn't come back once it was closed, also the next time the game opens", () => {
      fakeBrowser('safariOnMac');
      const install = open();
      expect(install.hint()).toBe(true);
      install.closeHint();
      expect(install.hint()).toBe(false);
      expect(install.way()).toBe('dock');
      expect(open().hint()).toBe(false);
    });

    it('stays closed until the page is, in a browser that refuses storage', () => {
      fakeBrowser('safariOnMac');
      vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
        throw new DOMException('no', 'SecurityError');
      });
      const install = open();
      expect(install.hint()).toBe(true);
      install.closeHint();
      expect(install.hint()).toBe(false);
      vi.restoreAllMocks();
    });
  });
});
