import { TestBed } from '@angular/core/testing';
import { STARTED, TAKE_OVER } from '../../service-worker/messages';
import { fakeServiceWorkers } from './testing/fake-service-worker';
import { KEEPS_FILES, Updates } from './updates';

describe('Updates', () => {
  async function start(keeps = true) {
    TestBed.configureTestingModule({ providers: [{ provide: KEEPS_FILES, useValue: keeps }] });
    const updates = TestBed.inject(Updates);
    await updates.start();
    return updates;
  }

  it('registers the service worker, and tells the running one that the game has started', async () => {
    const { registered, first } = fakeServiceWorkers();
    const updates = await start();
    expect(registered).toEqual(['service-worker.js']);
    expect(first.told).toEqual([STARTED]);
    expect(updates.ready()).toBe(false);
  });

  it('does nothing on the development server, where files change all the time', async () => {
    const { registered, first } = fakeServiceWorkers();
    await start(false);
    expect(registered).toEqual([]);
    expect(first.told).toEqual([]);
  });

  it('does without in a browser that has none, or refuses (AC-OFF-001.4)', async () => {
    expect((await start()).ready()).toBe(false);
    TestBed.resetTestingModule();
    fakeServiceWorkers({ refuses: true });
    expect((await start()).ready()).toBe(false);
  });

  it('offers no update when the first version is stored', async () => {
    const { registration } = fakeServiceWorkers({ controlled: false });
    const updates = await start();
    registration.find();
    registration.finish();
    registration.takeOver();
    expect(updates.ready()).toBe(false);
  });

  it('offers a new version once all of it is there (AC-OFF-002.2)', async () => {
    const { registration } = fakeServiceWorkers();
    const updates = await start();
    registration.find();
    expect(updates.ready()).toBe(false);
    registration.finish();
    expect(updates.ready()).toBe(true);
  });

  it('offers none that could not be stored', async () => {
    const { registration } = fakeServiceWorkers();
    const updates = await start();
    registration.find().become('redundant');
    expect(updates.ready()).toBe(false);
  });

  it('offers one that waited already, or was on its way, when the game started', async () => {
    const { registration } = fakeServiceWorkers();
    registration.find();
    const updates = await start();
    registration.finish();
    expect(updates.ready()).toBe(true);
    TestBed.resetTestingModule();
    expect((await start()).ready()).toBe(true);
  });

  it('has the new version take over only when asked, and says when it has', async () => {
    const { registration } = fakeServiceWorkers();
    const updates = await start();
    const worker = registration.find();
    registration.finish();
    expect(worker.told).toEqual([]);
    let done = false;
    const taken = updates.takeOver().then(() => (done = true));
    await Promise.resolve();
    expect(worker.told).toEqual([TAKE_OVER]);
    expect(done).toBe(false);
    registration.takeOver();
    await taken;
    expect(done).toBe(true);
  });

  it('offers it in this tab when another one has started it, with nothing left to wait for', async () => {
    const { registration, container } = fakeServiceWorkers();
    const updates = await start();
    registration.find();
    registration.finish();
    registration.takeOver();
    container.dispatchEvent(new Event('controllerchange'));
    expect(updates.ready()).toBe(true);
    await updates.takeOver();
  });

  it('notices that another tab has started it while this one registers', async () => {
    const { container } = fakeServiceWorkers();
    const starting = start();
    container.dispatchEvent(new Event('controllerchange'));
    expect((await starting).ready()).toBe(true);
  });
});
