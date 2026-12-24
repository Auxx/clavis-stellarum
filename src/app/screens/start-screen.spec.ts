import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StartScreen } from './start-screen';

/** jsdom has no full screen, so this adds one to the document. */
function open(fullscreenEnabled: boolean) {
  const document = TestBed.inject(DOCUMENT);
  let element: Element | null = null;
  const change = (to: Element | null) => {
    element = to;
    document.dispatchEvent(new Event('fullscreenchange'));
    return Promise.resolve();
  };
  const define = (target: object, name: string, value: PropertyDescriptor) => {
    Object.defineProperty(target, name, { configurable: true, ...value });
    onTestFinished(() => void Reflect.deleteProperty(target, name));
  };
  define(document, 'fullscreenEnabled', { value: fullscreenEnabled });
  define(document, 'fullscreenElement', { get: () => element });
  define(document, 'exitFullscreen', { value: () => change(null) });
  define(document.documentElement, 'requestFullscreen', {
    value: () => change(document.documentElement),
  });
  const fixture = TestBed.createComponent(StartScreen);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const full = () => root.querySelector<HTMLButtonElement>('[data-testid="full-screen"]');
  return { fixture, root, full, change };
}

describe('StartScreen', () => {
  it('shows the game name and a start button, and pressing it emits an event (AC-APP-002.1)', () => {
    const { fixture, root } = open(false);
    let started = 0;
    fixture.componentInstance.started.subscribe(() => started++);
    expect(root.querySelector('h1')?.textContent).toContain('Clavis Stellarum');
    root.querySelector('button')?.click();
    expect(started).toBe(1);
  });

  it('switches to full screen and back, and follows other ways out (AC-APP-002.3)', () => {
    const { fixture, full, change } = open(true);
    const text = () => {
      fixture.detectChanges();
      return full()?.textContent.trim();
    };
    expect(text()).toBe('Full screen');
    full()?.click();
    expect(text()).toBe('Exit full screen');
    full()?.click();
    expect(text()).toBe('Full screen');
    full()?.click();
    void change(null);
    expect(text()).toBe('Full screen');
  });

  it('has no full screen button where the browser has no full screen (AC-APP-002.3)', () => {
    expect(open(false).full()).toBeNull();
  });
});
