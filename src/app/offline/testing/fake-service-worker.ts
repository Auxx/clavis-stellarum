import { onTestFinished } from 'vitest';

/** A worker whose state the test changes. It writes down what it is told. */
export class FakeWorker extends EventTarget {
  readonly told: unknown[] = [];
  state: ServiceWorkerState = 'installing';

  postMessage(message: unknown): void {
    this.told.push(message);
  }

  become(state: ServiceWorkerState): void {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}

class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  active: FakeWorker | null = null;

  /** The browser has found another version and gets its files. */
  find(): FakeWorker {
    const worker = new FakeWorker();
    this.installing = worker;
    this.dispatchEvent(new Event('updatefound'));
    return worker;
  }

  /** All files of the version that was found are there. */
  finish(): void {
    const worker = this.installing;
    this.installing = null;
    this.waiting = worker;
    worker?.become('installed');
  }

  /** The version that waits becomes the one that is used. */
  takeOver(): void {
    const worker = this.waiting;
    this.active?.become('redundant');
    this.waiting = null;
    this.active = worker;
    worker?.become('activated');
  }
}

/** Gives the browser service workers, which jsdom has none of. */
export function fakeServiceWorkers({ refuses = false, controlled = true } = {}) {
  const registration = new FakeRegistration();
  const registered: string[] = [];
  const first = new FakeWorker();
  if (controlled) registration.active = first;
  const container = Object.assign(new EventTarget(), {
    controller: controlled ? first : null,
    register: (script: string) => {
      registered.push(script);
      return refuses
        ? Promise.reject(new DOMException('refused', 'SecurityError'))
        : Promise.resolve(registration);
    },
  });
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: container });
  onTestFinished(() => void Reflect.deleteProperty(navigator, 'serviceWorker'));
  return { registration, registered, container, first };
}
