import { STARTED, TAKE_OVER } from './messages';
import { answer, type Build, clean, install, type Tools, wayOf } from './rules';

/**
 * Keeps the game's files for playing offline (REQ-OFF-001). A new version waits until no page of
 * the one before is open, or the player asks for it (REQ-OFF-002).
 */
declare const self: ServiceWorkerGlobalScope;
/** Written in front of this script by `tools/build/service-worker.mjs`. */
declare const BUILD: Build;

const tools = (): Tools => ({
  caches: self.caches,
  fetch: (input, init) => self.fetch(input, init),
  scope: self.registration.scope,
  build: BUILD,
});

self.addEventListener('install', (event) => event.waitUntil(install(tools())));

self.addEventListener('fetch', (event) => {
  const way = wayOf(event.request, self.registration.scope);
  if (way !== 'network') event.respondWith(answer(way, event.request, tools()));
});

self.addEventListener('message', (event) => {
  if (event.data === TAKE_OVER) event.waitUntil(self.skipWaiting());
  if (event.data === STARTED) event.waitUntil(cleanUp());
});

async function cleanUp(): Promise<void> {
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const { registration } = self;
  await clean(tools(), pages.length, () =>
    Boolean(registration.installing ?? registration.waiting),
  );
}
