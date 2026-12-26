import { onTestFinished, vi } from 'vitest';

/** What browsers call themselves, as they did on 2026-12-26. */
export const BROWSERS = {
  safariOnIPhone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  chromeOnIPhone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1',
  edgeOnIPhone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/143.0.0.0 Mobile/15E148 Safari/604.1',
  /** An iPad says that it is a Mac, too. */
  safariOnMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
  oldSafariOnMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15',
  chromeOnMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0',
} as const;

/** Makes the browser another one. Before `Install` is created, which looks only once. */
export function fakeBrowser(
  browser: keyof typeof BROWSERS,
  { touchPoints = 0, installed = false } = {},
): void {
  const define = (target: object, name: string, value: unknown) => {
    const before = Object.getOwnPropertyDescriptor(target, name);
    Object.defineProperty(target, name, { configurable: true, value });
    onTestFinished(() => {
      if (before) Object.defineProperty(target, name, before);
      else Reflect.deleteProperty(target, name);
    });
  };
  define(navigator, 'userAgent', BROWSERS[browser]);
  define(navigator, 'maxTouchPoints', touchPoints);
  define(window, 'matchMedia', (query: string) => ({
    matches: installed && query === '(display-mode: standalone)',
  }));
}

/** The browser offers to install the game. The player answers when the test says so. */
export function offerInstall() {
  let answer: (outcome: 'accepted' | 'dismissed') => void = () => undefined;
  const userChoice = new Promise<{ outcome: string }>((resolve) => {
    answer = (outcome) => resolve({ outcome });
  });
  const prompt = vi.fn(() => Promise.resolve());
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt,
    userChoice,
  });
  window.dispatchEvent(event);
  return { event, prompt, answer };
}
