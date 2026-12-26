import { describe, expect, it, vi } from 'vitest';
import { answer, type Build, clean, install, storeOf, type Tools, wayOf } from './rules';

const SCOPE = 'https://game.example/';
const url = (path: string) => new URL(path, SCOPE).href;

const BUILD: Build = {
  version: 'two',
  files: ['favicon.ico', 'index.html', 'main-BBBBBBBB.js', 'media/hit-BBBBBBBB.mp3'],
  page: ['main-BBBBBBBB.js'],
};
const PAGE = '<script src="main-BBBBBBBB.js"></script>';

/** The browser's stores and a network, each with text by address. */
function setUp(stored: Record<string, Record<string, string>> = {}) {
  const stores = new Map(
    Object.entries(stored).map(([name, files]) => [
      name,
      new Map(Object.entries(files).map(([path, text]) => [url(path), text])),
    ]),
  );
  const online = new Map(
    [...BUILD.files.filter((file) => file !== 'index.html'), ''].map((path) => [
      url(path),
      path === '' ? PAGE : `new ${path}`,
    ]),
  );
  const caches = {
    has: (name: string) => Promise.resolve(stores.has(name)),
    keys: () => Promise.resolve([...stores.keys()]),
    delete: (name: string) => Promise.resolve(stores.delete(name)),
    match: (address: string, options?: { cacheName?: string }) => {
      const names = options?.cacheName === undefined ? [...stores.keys()] : [options.cacheName];
      const text = names.map((name) => stores.get(name)?.get(address)).find((one) => one);
      return Promise.resolve(text === undefined ? undefined : new Response(text));
    },
    open: (name: string) => {
      const store = stores.get(name) ?? new Map<string, string>();
      stores.set(name, store);
      return Promise.resolve({
        put: async (address: string, response: Response) => {
          store.set(address, await response.text());
        },
      });
    },
  };
  const fetch = vi.fn((input: string | Request, init?: RequestInit) => {
    void init;
    const text = online.get(typeof input === 'string' ? input : input.url);
    return Promise.resolve(
      text === undefined ? new Response('', { status: 404 }) : new Response(text),
    );
  });
  const tools = { caches, fetch, scope: SCOPE, build: BUILD } as unknown as Tools;
  return { tools, stores, online, fetch, caches };
}

describe('the way of a request', () => {
  const way = (path: string, mode = 'cors', method = 'GET') =>
    wayOf({ url: url(path), method, mode }, SCOPE);

  it('gives a page load the page, whatever is after the "?" (AC-OFF-001.1)', () => {
    for (const path of ['', '?test', '?test&debug', 'index.html', '#x']) {
      expect(way(path, 'navigate'), path).toBe('page');
    }
  });

  it('looks for other files in the stores', () => {
    expect(way('main-BBBBBBBB.js')).toBe('file');
    expect(way('media/hit-BBBBBBBB.mp3')).toBe('file');
  });

  it('leaves everything else to the network, and always the worker itself', () => {
    expect(way('service-worker.js')).toBe('network');
    expect(way('service-worker.js', 'navigate')).toBe('network');
    expect(way('nowhere', 'navigate')).toBe('network');
    expect(way('main-BBBBBBBB.js', 'cors', 'POST')).toBe('network');
    expect(way('https://other.example/main-BBBBBBBB.js')).toBe('network');
  });
});

describe('installing', () => {
  it('stores every file under the version', async () => {
    const { tools, stores } = setUp();
    await install(tools);
    const store = stores.get(storeOf('two'));
    expect([...(store?.keys() ?? [])].sort()).toEqual(BUILD.files.map(url).sort());
    expect(store?.get(url('index.html'))).toBe(PAGE);
  });

  it("fetches what keeps its name past the browser's own cache", async () => {
    const { tools, fetch } = setUp();
    await install(tools);
    const cacheOf = (path: string) =>
      fetch.mock.calls.find(([address]) => address === url(path))?.[1]?.cache;
    expect(cacheOf('')).toBe('reload');
    expect(cacheOf('favicon.ico')).toBe('reload');
    expect(cacheOf('main-BBBBBBBB.js')).toBe('default');
    expect(cacheOf('media/hit-BBBBBBBB.mp3')).toBe('default');
  });

  it('fails and leaves nothing when a file is missing', async () => {
    const { tools, stores, online } = setUp({ [storeOf('one')]: { 'index.html': 'old' } });
    online.delete(url('media/hit-BBBBBBBB.mp3'));
    await expect(install(tools)).rejects.toThrow('media/hit-BBBBBBBB.mp3');
    expect([...stores.keys()]).toEqual([storeOf('one')]);
  });

  it('fails when the page is already that of another version (AC-OFF-002.3)', async () => {
    const { tools, stores, online } = setUp();
    online.set(url(''), '<script src="main-CCCCCCCC.js"></script>');
    await expect(install(tools)).rejects.toThrow('another version');
    expect(stores.size).toBe(0);
  });

  it('keeps a store that was there before, because a tab may use it', async () => {
    const { tools, stores, online } = setUp({ [storeOf('two')]: { 'index.html': PAGE } });
    online.delete(url('favicon.ico'));
    await expect(install(tools)).rejects.toThrow();
    expect(stores.get(storeOf('two'))?.get(url('index.html'))).toBe(PAGE);
  });
});

describe('answering', () => {
  const request = (path: string) => new Request(url(path));
  const stored = {
    [storeOf('one')]: { 'index.html': 'old page', 'a.js': 'old a', 'favicon.ico': 'old icon' },
    [storeOf('two')]: { 'index.html': 'new page', 'favicon.ico': 'new icon' },
  };

  it('uses the page and the files of its own version, without the network', async () => {
    const { tools, fetch } = setUp(stored);
    expect(await (await answer('page', request('?test'), tools)).text()).toBe('new page');
    expect(await (await answer('file', request('favicon.ico'), tools)).text()).toBe('new icon');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('gives a tab that still runs the version before its files', async () => {
    const { tools } = setUp(stored);
    expect(await (await answer('file', request('a.js'), tools)).text()).toBe('old a');
  });

  it('never gives the page of another version', async () => {
    const { tools } = setUp({ [storeOf('one')]: { 'index.html': 'old page' } });
    expect(await (await answer('page', request(''), tools)).text()).toBe(PAGE);
  });

  it('asks the network for what is not stored, and when the stores fail', async () => {
    const { tools, caches } = setUp(stored);
    const icon = async () => (await answer('file', request('favicon.ico'), tools)).text();
    expect(await (await answer('file', request('main-BBBBBBBB.js'), tools)).text()).toBe(
      'new main-BBBBBBBB.js',
    );
    caches.match = () => Promise.reject(new Error('broken'));
    expect(await icon()).toBe('new favicon.ico');
  });
});

describe('deleting the versions before', () => {
  const names = [storeOf('one'), storeOf('two'), 'of something else'];
  const left = async (state: { pages: number; newer: boolean }) => {
    const { tools, stores } = setUp(Object.fromEntries(names.map((name) => [name, {}])));
    await clean(tools, state.pages, () => state.newer);
    return [...stores.keys()];
  };

  it('happens when the page that has started is the only one', async () => {
    expect(await left({ pages: 1, newer: false })).toEqual(names.slice(1));
  });

  it('leaves the store of a version that begins to install at that moment', async () => {
    const { tools, stores, caches } = setUp({ [storeOf('one')]: {}, [storeOf('two')]: {} });
    let newer = false;
    caches.keys = () => {
      newer = true;
      stores.set(storeOf('three'), new Map());
      return Promise.resolve([...stores.keys()]);
    };
    await clean(tools, 1, () => newer);
    expect(stores.has(storeOf('three'))).toBe(true);
  });

  it('waits while another tab may use them, or a newer version is there', async () => {
    expect(await left({ pages: 2, newer: false })).toEqual(names);
    expect(await left({ pages: 1, newer: true })).toEqual(names);
  });
});
