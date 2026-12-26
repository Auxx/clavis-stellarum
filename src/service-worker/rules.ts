/**
 * What the service worker does (D-51.7), apart from listening to the browser, so that it can be
 * tested without one.
 */

/** What `tools/build/service-worker.mjs` writes into the worker about the build it belongs to. */
export interface Build {
  readonly version: string;
  /** Every file, by its path from the root of the site. */
  readonly files: readonly string[];
  /** Those that the page itself asks for. */
  readonly page: readonly string[];
}

export interface Tools {
  readonly caches: CacheStorage;
  readonly fetch: typeof fetch;
  /** The address that the game is at. */
  readonly scope: string;
  readonly build: Build;
}

export type Way = 'page' | 'file' | 'network';

const PAGE = 'index.html';
const WORKER = 'service-worker.js';
/** Files whose names change with their content, as in `netlify.toml`. */
const NAMED_BY_CONTENT = /\.(js|css)$|^media\//;
const STORES = 'game-';

export const storeOf = (version: string) => STORES + version;

/** Where the answer to a request comes from. */
export function wayOf(
  { url, method, mode }: { url: string; method: string; mode: string },
  scope: string,
): Way {
  if (method !== 'GET' || !url.startsWith(scope)) return 'network';
  const path = url.slice(scope.length).replace(/[?#].*$/, '');
  // Never its own file, or a broken worker could not be replaced.
  if (path === WORKER) return 'network';
  if (mode === 'navigate') return path === '' || path === PAGE ? 'page' : 'network';
  return 'file';
}

/** Stores all files of the version. It fails if one can't be had, and then the version isn't used. */
export async function install({ caches, fetch, scope, build }: Tools): Promise<void> {
  const name = storeOf(build.version);
  // The same version can be there already, and in use, after a newer one was taken back.
  const known = await caches.has(name);
  const store = await caches.open(name);
  const get = async (file: string) => {
    const response = await fetch(new URL(file === PAGE ? '' : file, scope).href, {
      cache: NAMED_BY_CONTENT.test(file) ? 'default' : 'reload',
      priority: 'low',
    });
    if (!response.ok) throw new Error(`${file} could not be fetched: ${response.status}`);
    if (file === PAGE) await checkPage(response.clone(), build);
    await store.put(new URL(file, scope).href, response);
  };
  // All of them come to an end first, so that none is stored after the store is deleted.
  const results = await Promise.allSettled(build.files.map(get));
  const failed = results.find((result) => result.status === 'rejected');
  if (!failed) return;
  if (!known) await caches.delete(name);
  throw failed.reason;
}

/** The site can change between fetching the worker and fetching the page (AC-OFF-002.3). */
async function checkPage(response: Response, build: Build): Promise<void> {
  const text = await response.text();
  if (!build.page.every((file) => text.includes(file))) {
    throw new Error('The page is that of another version');
  }
}

export async function answer(
  way: Exclude<Way, 'network'>,
  request: Request,
  { caches, fetch, scope, build }: Tools,
): Promise<Response> {
  const own = { cacheName: storeOf(build.version), ignoreVary: true };
  try {
    const stored =
      way === 'page'
        ? await caches.match(new URL(PAGE, scope).href, own)
        : ((await caches.match(request.url, own)) ??
          // Another tab can still run the version before this one.
          (await caches.match(request.url, { ignoreVary: true })));
    if (stored) return stored;
  } catch {
    // The browser can't read its stores, but the game works with a connection (AC-OFF-001.4).
  }
  return fetch(request);
}

/**
 * Deletes the files of the versions before, once a page of this one has started. Not while another
 * page is open, which may use them, or a newer version is there, whose store looks no different.
 */
export async function clean(
  { caches, build }: Pick<Tools, 'caches' | 'build'>,
  pages: number,
  hasNewer: () => boolean,
): Promise<void> {
  if (pages > 1) return;
  const old = (await caches.keys()).filter(
    (name) => name.startsWith(STORES) && name !== storeOf(build.version),
  );
  // Only now, because a newer version may have made its store while they were listed.
  if (hasNewer()) return;
  await Promise.all(old.map((name) => caches.delete(name)));
}
