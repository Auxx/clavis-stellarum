import { inject, Injectable, InjectionToken, signal } from '@angular/core';
import { openDB } from 'idb';
import { type CampaignSave, type LoadedSave, readSave, writeSave } from './save';

/** Where the one save is kept. Both methods reject if the browser refuses. */
export interface SaveStorage {
  /** What was last written, or `undefined` if nothing was. */
  read(): Promise<unknown>;
  write(data: unknown): Promise<void>;
}

const DATABASE = 'clavis-stellarum';
/** Stays 1, because the save has a version of its own. */
const DATABASE_VERSION = 1;
const STORE = 'save';
const KEY = 'campaign';

/** Opens the database for one operation only, so that no tab holds up another. */
async function withDatabase<T>(
  use: (database: Awaited<ReturnType<typeof openDB>>) => Promise<T>,
): Promise<T> {
  const database = await openDB(DATABASE, DATABASE_VERSION, {
    upgrade: (created) => void created.createObjectStore(STORE),
  });
  try {
    return await use(database);
  } finally {
    database.close();
  }
}

/** The browser's IndexedDB (A-1.7). */
const indexedDbStorage: SaveStorage = {
  read: () => withDatabase((database) => database.get(STORE, KEY)),
  write: (data) =>
    withDatabase(async (database) => {
      await database.put(STORE, data, KEY);
    }),
};

export const SAVE_STORAGE = new InjectionToken<SaveStorage>('SaveStorage', {
  providedIn: 'root',
  factory: () => indexedDbStorage,
});

/**
 * The one save of the campaign (AC-SAV-001.3). If two tabs save, the last one wins. If the
 * browser refuses, the game goes on with the save in memory (AC-SAV-001.5).
 */
@Injectable({ providedIn: 'root' })
export class SaveStore {
  private readonly storage = inject(SAVE_STORAGE);
  /** Ends when the last operation asked for has ended. */
  private queue: Promise<unknown> = Promise.resolve();
  /** The save as it would be stored, while the browser hasn't taken it. */
  private memory: { data: unknown } | undefined;
  /** The last load was refused, so there may be a save that nobody knows of. */
  private unseen = false;
  private wasTold = false;
  private readonly saveRefused = signal(false);

  /** Whether the player still has to be told that the browser refused to save. */
  readonly refused = this.saveRefused.asReadonly();

  load(): Promise<LoadedSave> {
    return this.inTurn(async () => {
      if (this.memory) return readSave(this.memory.data);
      try {
        const loaded = readSave(await this.storage.read());
        this.unseen = false;
        return loaded;
      } catch {
        this.unseen = true;
        return { status: 'none' };
      }
    });
  }

  /** Takes the place of the save there was. Never rejects. */
  save(save: CampaignSave): Promise<void> {
    return this.inTurn(async () => {
      const data = writeSave(save);
      try {
        await this.checkUnseen();
        await this.storage.write(data);
        this.memory = undefined;
        this.saveRefused.set(false);
      } catch {
        this.memory = { data: structuredClone(data) };
        if (!this.wasTold) this.saveRefused.set(true);
      }
    });
  }

  /** The player has been told, and isn't told again. */
  told(): void {
    this.wasTold = true;
    this.saveRefused.set(false);
  }

  /** Rejects rather than let a save be replaced that the player was never told about. */
  private async checkUnseen(): Promise<void> {
    if (!this.unseen) return;
    if ((await this.storage.read()) !== undefined) throw new Error('There is a save already');
    this.unseen = false;
  }

  /** Runs operations one after another, in the order in which they were asked for. */
  private inTurn<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation);
    this.queue = result.catch(() => undefined);
    return result;
  }
}
