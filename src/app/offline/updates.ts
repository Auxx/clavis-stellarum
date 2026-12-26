import {
  APP_BOOTSTRAP_LISTENER,
  type EnvironmentProviders,
  inject,
  Injectable,
  InjectionToken,
  isDevMode,
  makeEnvironmentProviders,
  signal,
} from '@angular/core';
import { STARTED, TAKE_OVER } from '../../service-worker/messages';

/** Whether the game is kept for playing offline. Not while developing, where files change all the time. */
export const KEEPS_FILES = new InjectionToken<boolean>('KEEPS_FILES', {
  providedIn: 'root',
  factory: () => !isDevMode(),
});

/** Loads the page again. */
export const RELOAD = new InjectionToken<() => void>('RELOAD', {
  providedIn: 'root',
  factory: () => () => window.location.reload(),
});

/**
 * Has the service worker keep the game for playing offline (REQ-OFF-001), and knows whether a new
 * version is ready (REQ-OFF-002). The browser itself looks for one at every page load.
 */
@Injectable({ providedIn: 'root' })
export class Updates {
  private readonly keepsFiles = inject(KEEPS_FILES);
  private readonly newer = signal(false);
  /** Whether loading the page again would start another version, once it has taken over. */
  readonly ready = this.newer.asReadonly();
  private registration: ServiceWorkerRegistration | undefined;

  /** A browser that has no service workers, or refuses, plays on without (AC-OFF-001.4). */
  async start(): Promise<void> {
    if (!this.keepsFiles || !('serviceWorker' in navigator)) return;
    try {
      const workers = navigator.serviceWorker;
      // Another tab has started the new version, and this one still runs the old. That can happen
      // while this one is still registering.
      workers.addEventListener('controllerchange', () => this.newer.set(true));
      const registration = await workers.register('service-worker.js');
      this.registration = registration;
      registration.addEventListener('updatefound', () => this.follow(registration));
      this.follow(registration);
      if (registration.waiting) this.newer.set(true);
      workers.controller?.postMessage(STARTED);
    } catch {
      // Such as in a private window. There is nothing to tell the player.
    }
  }

  /** Has the version that waits take over, and waits until it has. The page still runs the old one. */
  takeOver(): Promise<void> {
    const waiting = this.registration?.waiting;
    if (!waiting) return Promise.resolve();
    return new Promise((resolve) => {
      waiting.addEventListener('statechange', () => {
        // Redundant if an even newer one has come in between.
        if (waiting.state === 'activated' || waiting.state === 'redundant') resolve();
      });
      waiting.postMessage(TAKE_OVER);
    });
  }

  private follow(registration: ServiceWorkerRegistration): void {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      // Without one before it, it is the version that is running.
      if (worker.state === 'installed' && registration.active) this.newer.set(true);
    });
  }
}

/** Keeps the game for playing offline once the first screen shows (AC-OFF-001.2). */
export function provideUpdates(): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: APP_BOOTSTRAP_LISTENER,
      multi: true,
      useFactory: () => {
        const updates = inject(Updates);
        return () => void updates.start();
      },
    },
  ]);
}
