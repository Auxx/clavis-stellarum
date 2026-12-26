import { TestBed } from '@angular/core/testing';
import { type CampaignSave, NEW_SAVE, writeSave } from './save';
import { SAVE_STORAGE, type SaveStorage, SaveStore } from './save-store';

/** The browser's storage, shared by all tabs. It copies what it is given, as IndexedDB does. */
class FakeStorage implements SaveStorage {
  data: unknown = undefined;
  refusesToRead = false;
  refusesToWrite = false;
  writes = 0;

  async read(): Promise<unknown> {
    await Promise.resolve();
    if (this.refusesToRead) throw new DOMException('No reading', 'InvalidStateError');
    return structuredClone(this.data);
  }

  async write(data: unknown): Promise<void> {
    const copy: unknown = structuredClone(data);
    await Promise.resolve();
    if (this.refusesToWrite) throw new DOMException('No writing', 'QuotaExceededError');
    this.writes++;
    this.data = copy;
  }
}

const save = (seconds: number): CampaignSave => ({
  ...NEW_SAVE,
  statements: [
    {
      mission: 'arrivalFee',
      oldBalance: 96_400,
      lines: [{ text: 'Arrival fee', amount: 950 }],
      newBalance: 97_350,
      seconds,
      unitsLost: 0,
      enemiesDestroyed: 0,
    },
  ],
});
const FIRST = save(60);
const SECOND = save(90);

describe('SaveStore', () => {
  let storage: FakeStorage;

  /** The game in a new tab, or after a reload. */
  function openTab(): SaveStore {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: SAVE_STORAGE, useValue: storage }],
    });
    return TestBed.inject(SaveStore);
  }

  beforeEach(() => (storage = new FakeStorage()));

  it('has nothing before the first save', async () => {
    expect(await openTab().load()).toEqual({ status: 'none' });
  });

  it('keeps the save for the next visit', async () => {
    await openTab().save(FIRST);
    expect(await openTab().load()).toEqual({ status: 'found', save: FIRST });
  });

  it('has one save, and a new one takes the place of the old (AC-SAV-001.3)', async () => {
    const store = openTab();
    await store.save(FIRST);
    await store.save(SECOND);
    expect(await store.load()).toEqual({ status: 'found', save: SECOND });
    expect(storage.data).toEqual(writeSave(SECOND));
  });

  it('saves in the order it was asked to, without waiting in between', async () => {
    const store = openTab();
    // The first one takes longer to store.
    const write = storage.write.bind(storage);
    vi.spyOn(storage, 'write').mockImplementationOnce(async (data) => {
      for (let turn = 0; turn < 20; turn++) await Promise.resolve();
      await write(data);
    });
    void store.save(FIRST);
    void store.save(SECOND);
    expect(await store.load()).toEqual({ status: 'found', save: SECOND });
    expect(storage.data).toEqual(writeSave(SECOND));
  });

  it("leaves a save that can't be read where it is (AC-SAV-001.6)", async () => {
    const newer = { ...(writeSave(FIRST) as object), version: 99 };
    storage.data = newer;
    const store = openTab();
    expect(await store.load()).toEqual({ status: 'unreadable' });
    expect(storage.data).toEqual(newer);
    expect(storage.writes).toBe(0);
    // A new campaign replaces it, once it has something to save.
    await store.save(FIRST);
    expect(await store.load()).toEqual({ status: 'found', save: FIRST });
  });

  describe('when the browser refuses to save (AC-SAV-001.5)', () => {
    it('goes on with the save in memory', async () => {
      storage.refusesToWrite = true;
      const store = openTab();
      await store.save(FIRST);
      expect(await store.load()).toEqual({ status: 'found', save: FIRST });
      await store.save(SECOND);
      expect(await store.load()).toEqual({ status: 'found', save: SECOND });
    });

    it('says so once', async () => {
      storage.refusesToWrite = true;
      const store = openTab();
      await store.load();
      expect(store.refused()).toBe(false);
      await store.save(FIRST);
      expect(store.refused()).toBe(true);
      store.told();
      expect(store.refused()).toBe(false);
      await store.save(SECOND);
      expect(store.refused()).toBe(false);
    });

    it('keeps saying so until the player was told', async () => {
      storage.refusesToWrite = true;
      const store = openTab();
      await store.save(FIRST);
      await store.save(SECOND);
      expect(store.refused()).toBe(true);
    });

    it('tries again with the next save, and has nothing to say if that works', async () => {
      storage.refusesToWrite = true;
      const store = openTab();
      await store.save(FIRST);
      storage.refusesToWrite = false;
      await store.save(SECOND);
      expect(store.refused()).toBe(false);
      expect(await openTab().load()).toEqual({ status: 'found', save: SECOND });
    });
  });

  describe('when the browser refuses to read', () => {
    it('starts without a save, and says nothing until there is something to save', async () => {
      storage.refusesToRead = true;
      const store = openTab();
      expect(await store.load()).toEqual({ status: 'none' });
      expect(store.refused()).toBe(false);
    });

    it('never writes over a save it could not see', async () => {
      storage.data = writeSave(SECOND);
      storage.refusesToRead = true;
      const store = openTab();
      await store.load();
      await store.save(FIRST);
      expect(storage.data).toEqual(writeSave(SECOND));
      expect(store.refused()).toBe(true);
      expect(await store.load()).toEqual({ status: 'found', save: FIRST });
      // Nor once it can be read again, because the player was told that there is none.
      storage.refusesToRead = false;
      await store.save(FIRST);
      await store.save(FIRST);
      expect(storage.data).toEqual(writeSave(SECOND));
    });

    it.each(['saved', 'loaded'])('still knows the save it %s before, and goes on', async (how) => {
      if (how === 'loaded') storage.data = writeSave(FIRST);
      const store = openTab();
      if (how === 'loaded') await store.load();
      else await store.save(FIRST);
      storage.refusesToRead = true;
      expect(await store.load()).toEqual({ status: 'found', save: FIRST });
      storage.refusesToRead = false;
      await store.save(SECOND);
      expect(store.refused()).toBe(false);
      expect(storage.data).toEqual(writeSave(SECOND));
    });

    it('saves as usual once it turns out that there is no save', async () => {
      storage.refusesToRead = true;
      const store = openTab();
      await store.load();
      storage.refusesToRead = false;
      await store.save(FIRST);
      expect(store.refused()).toBe(false);
      expect(await openTab().load()).toEqual({ status: 'found', save: FIRST });
    });
  });

  it('saves the same whether the browser keeps the data for good or not (AC-OFF-003.4)', async () => {
    const answers = [
      { persist: () => Promise.resolve(true) },
      { persist: () => Promise.resolve(false) },
      { persist: () => Promise.reject(new TypeError('no')) },
      // Not a secure page, or an old browser.
      undefined,
    ];
    onTestFinished(() => void Reflect.deleteProperty(navigator, 'storage'));
    for (const value of answers) {
      Object.defineProperty(navigator, 'storage', { configurable: true, value });
      storage.data = undefined;
      const store = openTab();
      await store.keepForGood();
      await store.save(FIRST);
      expect(storage.data).toEqual(writeSave(FIRST));
      expect(store.refused()).toBe(false);
    }
  });

  it('lets the tab that saves last win, and neither breaks', async () => {
    const one = openTab();
    await one.load();
    const two = openTab();
    await two.load();
    await one.save(FIRST);
    await two.save(SECOND);
    expect(await one.load()).toEqual({ status: 'found', save: SECOND });
    await one.save(FIRST);
    expect(await two.load()).toEqual({ status: 'found', save: FIRST });
    expect([one.refused(), two.refused()]).toEqual([false, false]);
  });
});
