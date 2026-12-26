import { TestBed } from '@angular/core/testing';
import { fakeBrowser, offerInstall } from '../offline/testing/fake-install';
import { GameSettings } from './game-settings';

describe('GameSettings, installing (AC-OFF-003.2)', () => {
  function open() {
    const fixture = TestBed.createComponent(GameSettings);
    const root = fixture.nativeElement as HTMLElement;
    document.body.append(root);
    fixture.detectChanges();
    const button = () => root.querySelector<HTMLElement>('[data-testid="install"]');
    const how = () => root.querySelector('[data-testid="install-how"]')?.textContent.trim();
    return { fixture, root, button, how };
  }

  afterEach(() => document.body.replaceChildren());

  it('has a button where the browser lets the page ask, until the game is installed', async () => {
    fakeBrowser('chromeOnMac');
    const { fixture, root, button, how } = open();
    expect(button()).toBeNull();
    const { prompt, answer } = offerInstall();
    fixture.detectChanges();
    expect(button()?.textContent.trim()).toBe('Install');
    expect(how()).toBeUndefined();
    button()?.focus();
    button()?.click();
    expect(prompt).toHaveBeenCalledTimes(1);
    answer('accepted');
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(button()).toBeNull();
    });
    // The keyboard goes on from where the button was.
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(root.querySelector('[data-testid="version"]')),
    );
  });

  it('leaves the focus alone if the player went on, or closed the settings, before the answer', async () => {
    fakeBrowser('chromeOnMac');
    const other = document.createElement('button');
    for (const closes of [false, true]) {
      const { fixture, button } = open();
      document.body.append(other);
      const { answer } = offerInstall();
      fixture.detectChanges();
      const component = fixture.componentInstance as unknown as Record<
        'ask',
        (button: HTMLElement) => Promise<void>
      >;
      const ask = vi.spyOn(component, 'ask');
      button()?.click();
      other.focus();
      if (closes) {
        fixture.destroy();
        other.blur();
      }
      answer('accepted');
      await expect(ask.mock.results[0]?.value).resolves.toBeUndefined();
      if (!closes) await fixture.whenStable();
      expect(document.activeElement).toBe(closes ? document.body : other);
    }
  });

  it('says in Safari how it is done, and that the campaign has to be brought along', () => {
    fakeBrowser('safariOnIPhone', { touchPoints: 5 });
    const phone = open();
    expect(phone.button()).toBeNull();
    expect(phone.how()).toContain('Add to Home Screen');
    expect(phone.how()).not.toContain('Dock');
    expect(phone.root.textContent).toContain('export it here and import it there');

    TestBed.resetTestingModule();
    fakeBrowser('safariOnMac');
    const mac = open();
    expect(mac.how()).toContain('Add to Dock');
    expect(mac.how()).not.toContain('Home Screen');
  });

  it('has neither elsewhere, nor in the installed game', () => {
    for (const [browser, installed] of [
      ['firefox', false],
      ['safariOnIPhone', true],
    ] as const) {
      TestBed.resetTestingModule();
      fakeBrowser(browser, { installed });
      const { button, how, root } = open();
      expect(button()).toBeNull();
      expect(how()).toBeUndefined();
      expect(root.querySelector('[data-testid="version"]')).not.toBeNull();
    }
  });
});
