import { AppDatabase } from '../domain/types';
import { createSeedDatabase, SCHEMA_VERSION } from './seed';

/**
 * Storage Repository Contract.
 *
 * Future backend integration note:
 * To connect a real authenticated API server later, implement this interface
 * with an HTTP/REST/GraphQL adapter and inject it into the store initialization.
 * No UI pages need to change.
 */
export interface IDataRepository {
  load(): AppDatabase;
  save(db: AppDatabase): void;
  reset(): AppDatabase;
  exportJson(db: AppDatabase): string;
}

const STORAGE_KEY = 'leo_jaggeryworks_db_v1';

export class LocalStorageRepository implements IDataRepository {
  load(): AppDatabase {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = createSeedDatabase();
        this.save(seeded);
        return seeded;
      }
      const parsed = JSON.parse(raw) as Partial<AppDatabase>;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        parsed.schemaVersion !== SCHEMA_VERSION ||
        !Array.isArray(parsed.branches) ||
        !Array.isArray(parsed.procurements) ||
        !Array.isArray(parsed.batches)
      ) {
        // Keep a backup of unrecognized payload before re-seeding
        localStorage.setItem(`${STORAGE_KEY}_corrupt_backup`, raw);
        const seeded = createSeedDatabase();
        this.save(seeded);
        return seeded;
      }
      return parsed as AppDatabase;
    } catch {
      const seeded = createSeedDatabase();
      try {
        this.save(seeded);
      } catch {
        // ignore quota error
      }
      return seeded;
    }
  }

  save(db: AppDatabase): void {
    const payload: AppDatabase = {
      ...db,
      lastUpdatedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }

  reset(): AppDatabase {
    const seeded = createSeedDatabase();
    this.save(seeded);
    return seeded;
  }

  exportJson(db: AppDatabase): string {
    return JSON.stringify(db, null, 2);
  }
}

export const repository: IDataRepository = new LocalStorageRepository();
