import { onTestFinished } from 'vitest';

/**
 * Gives the document a full screen, which jsdom has none of. It says whether the page is full
 * screen, and changes it as Escape does. One that refuses leaves everything as it is.
 */
export function fakeFullScreen({ enabled = true, refuses = false } = {}) {
  let element: Element | null = null;
  const change = (to: Element | null) => {
    element = to;
    document.dispatchEvent(new Event('fullscreenchange'));
  };
  const ask = (to: Element | null) => {
    if (refuses) return Promise.reject(new TypeError('refused'));
    change(to);
    return Promise.resolve();
  };
  const define = (target: object, name: string, value: PropertyDescriptor) => {
    Object.defineProperty(target, name, { configurable: true, ...value });
    onTestFinished(() => void Reflect.deleteProperty(target, name));
  };
  define(document, 'fullscreenEnabled', { value: enabled });
  define(document, 'fullscreenElement', { get: () => element });
  define(document, 'exitFullscreen', { value: () => ask(null) });
  define(document.documentElement, 'requestFullscreen', {
    value: () => ask(document.documentElement),
  });
  return { isFull: () => element !== null, change };
}
