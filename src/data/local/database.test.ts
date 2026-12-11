import {
  CURRENT_DB_VERSION,
  ensureColumn,
  ensureFeatureSchema,
  runDatabaseMigrations,
} from './database';

interface FakeMigrationDatabase {
  version: number;
  columns: Record<string, Set<string>>;
  indexes: Record<string, { table: string; unique: boolean }>;
  seededSpeciesCodes: Set<string>;
  hasDuplicateBreeds: boolean;
  alterStatements: string[];
  transactions: number;
  execAsync(sql: string): Promise<void>;
  getAllAsync<T>(sql: string): Promise<T[]>;
  getFirstAsync<T>(sql: string): Promise<T | null>;
  withTransactionAsync<T>(action: () => Promise<T>): Promise<T>;
}

function extractColumnsFromCreateTable(body: string): string[] {
  const columns: string[] = [];
  for (const rawLine of body.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('--')) continue;
    const upper = line.toUpperCase();
    if (
      upper.startsWith('UNIQUE')
      || upper.startsWith('PRIMARY KEY')
      || upper.startsWith('FOREIGN KEY')
      || upper.startsWith('CHECK')
      || upper.startsWith('CONSTRAINT')
    ) {
      continue;
    }
    const match = line.match(/^([a-z_][a-z0-9_]*)\s+/i);
    if (match) {
      columns.push(match[1]);
    }
  }
  return columns;
}

function createFakeDatabase(
  initialVersion: number,
  initialColumns: Record<string, string[]>,
  options?: { hasDuplicateBreeds?: boolean },
): FakeMigrationDatabase {
  const database: FakeMigrationDatabase = {
    version: initialVersion,
    columns: Object.fromEntries(
      Object.entries(initialColumns).map(([table, columns]) => [table, new Set(columns)]),
    ),
    indexes: {},
    seededSpeciesCodes: new Set<string>(),
    hasDuplicateBreeds: options?.hasDuplicateBreeds ?? false,
    alterStatements: [],
    transactions: 0,
    async execAsync(sql: string): Promise<void> {
      const versionMatch = sql.match(/PRAGMA user_version = (\d+)/);
      if (versionMatch) {
        database.version = Number(versionMatch[1]);
      }

      const createTableRegex = /CREATE TABLE IF NOT EXISTS\s+(\w+)\s*\(([\s\S]*?)\n\s*\);/g;
      for (const match of sql.matchAll(createTableRegex)) {
        const [, table, body] = match;
        if (!database.columns[table]) {
          database.columns[table] = new Set(extractColumnsFromCreateTable(body));
        }
      }

      const alterMatch = sql.match(/ALTER TABLE\s+(\w+)\s+ADD COLUMN\s+(\w+)/);
      if (alterMatch) {
        const [, table, column] = alterMatch;
        if (!database.columns[table]) {
          throw new Error(`Error code 1: no such table: ${table}`);
        }
        database.alterStatements.push(sql);
        database.columns[table].add(column);
      }

      const indexRegex = /CREATE\s+(UNIQUE\s+)?INDEX IF NOT EXISTS\s+(\w+)\s+ON\s+(\w+)\s*\(/g;
      for (const match of sql.matchAll(indexRegex)) {
        const [, uniqueKeyword, indexName, table] = match;
        if (!database.columns[table]) {
          throw new Error(`Error code 1: no such table: ${table}`);
        }
        const isUnique = Boolean(uniqueKeyword);
        if (isUnique && table === 'breeds' && database.hasDuplicateBreeds) {
          throw new Error('UNIQUE constraint failed: breeds.species, lower(trim(name_vi))');
        }
        if (!database.indexes[indexName]) {
          database.indexes[indexName] = { table, unique: isUnique };
        }
      }

      if (sql.includes('INSERT OR IGNORE INTO encyclopedia_species')) {
        if (!database.columns.encyclopedia_species) {
          throw new Error('Error code 1: no such table: encyclopedia_species');
        }
        for (const code of ['dog', 'cat', 'bird', 'other']) {
          if (sql.includes(`'${code}'`)) {
            database.seededSpeciesCodes.add(code);
          }
        }
      }
    },
    async getAllAsync<T>(sql: string): Promise<T[]> {
      const tableMatch = sql.match(/PRAGMA table_info\((\w+)\)/);
      if (!tableMatch) return [];
      return [...(database.columns[tableMatch[1]] ?? [])].map((name) => ({ name })) as T[];
    },
    async getFirstAsync<T>(): Promise<T | null> {
      return null;
    },
    async withTransactionAsync<T>(action: () => Promise<T>): Promise<T> {
      database.transactions += 1;
      return action();
    },
  };
  return database;
}

/**
 * Mirrors what getDatabase() does at app start: run versioned migrations first,
 * then run the idempotent feature-schema repair as a separate step.
 */
async function initializeDatabase(
  db: FakeMigrationDatabase,
  startingVersion: number,
): Promise<number> {
  const version = await runDatabaseMigrations(db, startingVersion);
  await ensureFeatureSchema(db);
  return version;
}

describe('SQLite database migrations', () => {
  it('initializes a brand-new database (version 0) with all Encyclopedia and Memory Gallery tables', async () => {
    const db = createFakeDatabase(0, {});

    await expect(initializeDatabase(db, 0)).resolves.toBe(CURRENT_DB_VERSION);
    expect(db.version).toBe(CURRENT_DB_VERSION);

    expect(db.columns.breeds).toBeDefined();
    expect(db.columns.breeds.has('scientific_name')).toBe(true);
    expect(db.columns.breeds.has('sync_status')).toBe(true);
    expect(db.columns.breeds.has('last_synced_at')).toBe(true);
    expect(db.columns.breeds.has('local_updated_at')).toBe(true);

    expect(db.columns.encyclopedia_species).toBeDefined();
    expect(db.columns.breed_encyclopedia_sections).toBeDefined();
    expect(db.columns.memory_albums).toBeDefined();
    expect(db.columns.memory_albums.has('cover_image_path')).toBe(true);
    expect(db.columns.memory_albums.has('cover_image_local_uri')).toBe(true);
    expect(db.columns.memory_albums.has('page_count')).toBe(true);
    expect(db.columns.memory_album_pages).toBeDefined();
    expect(db.columns.memory_photos).toBeDefined();
    expect([...db.seededSpeciesCodes]).toEqual(['dog', 'cat', 'bird', 'other']);
  });

  it('upgrades an old v1 database missing all Encyclopedia and Memory Gallery tables and new columns', async () => {
    const db = createFakeDatabase(
      1,
      {
        sync_state: ['entity_table', 'last_pulled_at'],
        sync_outbox: ['id', 'entity_table', 'entity_id', 'operation', 'payload', 'attempt_count', 'last_error', 'created_at'],
        breeds: [
          'id', 'species', 'name_en', 'name_vi', 'size_category',
          'typical_weight_min_kg', 'typical_weight_max_kg', 'description',
          'common_health_issues', 'image_url', 'created_at', 'updated_at', 'deleted_at',
        ],
        pets: ['id', 'owner_id', 'name', 'species'],
      },
      { hasDuplicateBreeds: true },
    );

    await expect(initializeDatabase(db, 1)).resolves.toBe(CURRENT_DB_VERSION);

    expect(db.columns.encyclopedia_species).toBeDefined();
    expect(db.columns.breed_encyclopedia_sections).toBeDefined();
    expect(db.columns.memory_albums).toBeDefined();
    expect(db.columns.memory_album_pages).toBeDefined();
    expect(db.columns.memory_photos).toBeDefined();
    expect(db.columns.breeds.has('scientific_name')).toBe(true);
    expect(db.columns.breeds.has('sync_status')).toBe(true);
    expect(db.columns.breeds.has('last_synced_at')).toBe(true);
    expect(db.columns.breeds.has('local_updated_at')).toBe(true);
    expect([...db.seededSpeciesCodes]).toEqual(['dog', 'cat', 'bird', 'other']);
  });

  it.each([2, 3, 4, 5, 6])(
    'upgrades an old v%i database missing encyclopedia_species and memory tables without failing',
    async (oldVersion) => {
      const db = createFakeDatabase(oldVersion, {
        breeds: ['id', 'species', 'name_en', 'name_vi', 'created_at', 'updated_at'],
      });

      await expect(initializeDatabase(db, oldVersion)).resolves.toBe(CURRENT_DB_VERSION);

      expect(db.columns.encyclopedia_species).toBeDefined();
      expect(db.columns.breed_encyclopedia_sections).toBeDefined();
      expect(db.columns.memory_albums).toBeDefined();
      expect(db.columns.memory_albums.has('cover_image_path')).toBe(true);
      expect(db.columns.memory_albums.has('cover_image_local_uri')).toBe(true);
      expect(db.columns.memory_albums.has('page_count')).toBe(true);
      expect(db.columns.memory_album_pages).toBeDefined();
      expect(db.columns.memory_photos).toBeDefined();
      expect([...db.seededSpeciesCodes]).toEqual(['dog', 'cat', 'bird', 'other']);
    },
  );

  it('self-heals missing tables even when user_version is already at CURRENT_DB_VERSION', async () => {
    const db = createFakeDatabase(CURRENT_DB_VERSION, {
      breeds: ['id', 'species', 'name_en', 'name_vi'],
    });

    await ensureFeatureSchema(db);

    expect(db.columns.encyclopedia_species).toBeDefined();
    expect(db.columns.breed_encyclopedia_sections).toBeDefined();
    expect(db.columns.memory_albums).toBeDefined();
    expect(db.columns.memory_album_pages).toBeDefined();
    expect(db.columns.memory_photos).toBeDefined();
    expect(db.columns.breeds.has('scientific_name')).toBe(true);
    expect(db.columns.breeds.has('sync_status')).toBe(true);
  });

  it('runs migrations twice without re-adding existing columns', async () => {
    const db = createFakeDatabase(0, {
      breeds: ['id'],
      memory_albums: ['id'],
    });

    await expect(initializeDatabase(db, 0)).resolves.toBe(CURRENT_DB_VERSION);
    const alterCountAfterFirstRun = db.alterStatements.length;

    await expect(initializeDatabase(db, db.version)).resolves.toBe(CURRENT_DB_VERSION);

    expect(alterCountAfterFirstRun).toBeGreaterThan(0);
    expect(db.alterStatements).toHaveLength(alterCountAfterFirstRun);
    expect(db.transactions).toBe(CURRENT_DB_VERSION);
  });

  it('does not add a column that already exists', async () => {
    const db = createFakeDatabase(1, {
      breeds: ['id', 'scientific_name'],
    });

    await ensureColumn(db, 'breeds', 'scientific_name', 'TEXT');
    expect(db.alterStatements).toHaveLength(0);
  });
});