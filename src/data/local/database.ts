/**
 * PawCare AI — Local SQLite Database Initialization & Migrations
 *
 * Implements PRAGMA user_version schema versioning.
 * Creates local mirror tables with sync_status tracking and sync_outbox.
 */
import * as SQLite from 'expo-sqlite';

export const DB_NAME = 'pawcare.db';
export const CURRENT_DB_VERSION = 7;

export type MigrationDatabase = Pick<
  SQLite.SQLiteDatabase,
  'execAsync' | 'getAllAsync' | 'getFirstAsync' | 'withTransactionAsync'
>;

const MIGRATION_SQL: Record<number, string> = {
  1: `
    -- 1. Sync State (tracking last pulled timestamps per table)
    CREATE TABLE IF NOT EXISTS sync_state (
      entity_table TEXT PRIMARY KEY,
      last_pulled_at TEXT
    );

    -- 2. Sync Outbox (FIFO queue for local offline changes)
    CREATE TABLE IF NOT EXISTS sync_outbox (
      id TEXT PRIMARY KEY,
      entity_table TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      operation TEXT NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
      payload TEXT NOT NULL,
      attempt_count INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_outbox_created_at ON sync_outbox(created_at);

    -- 3. Cached Breeds (Reference)
    CREATE TABLE IF NOT EXISTS breeds (
      id TEXT PRIMARY KEY,
      species TEXT NOT NULL,
      name_en TEXT NOT NULL,
      name_vi TEXT NOT NULL,
      size_category TEXT,
      typical_weight_min_kg REAL,
      typical_weight_max_kg REAL,
      description TEXT,
      common_health_issues TEXT,
      image_url TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    -- 4. Pets (Mirror)
    CREATE TABLE IF NOT EXISTS pets (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      species TEXT NOT NULL,
      breed_id TEXT,
      breed_name_custom TEXT,
      sex TEXT,
      is_neutered INTEGER NOT NULL DEFAULT 0,
      birth_date TEXT,
      current_weight_kg REAL,
      activity_level TEXT NOT NULL DEFAULT 'moderate',
      photo_url TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'synced' CHECK (sync_status IN ('synced', 'pending_create', 'pending_update', 'pending_delete', 'conflict')),
      last_synced_at TEXT,
      local_updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_local_pets_owner ON pets(owner_id);
    CREATE INDEX IF NOT EXISTS idx_local_pets_sync ON pets(sync_status);

    -- 5. Weight Logs (Mirror)
    CREATE TABLE IF NOT EXISTS weight_logs (
      id TEXT PRIMARY KEY,
      pet_id TEXT NOT NULL,
      weight_kg REAL NOT NULL,
      measured_at TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'synced' CHECK (sync_status IN ('synced', 'pending_create', 'pending_update', 'pending_delete', 'conflict')),
      last_synced_at TEXT,
      local_updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_local_weight_pet ON weight_logs(pet_id);

    -- 6. Vaccinations (Mirror)
    CREATE TABLE IF NOT EXISTS vaccinations (
      id TEXT PRIMARY KEY,
      pet_id TEXT NOT NULL,
      type TEXT NOT NULL,
      name TEXT NOT NULL,
      administered_at TEXT NOT NULL,
      next_due_at TEXT,
      vet_clinic TEXT,
      note TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'synced',
      last_synced_at TEXT,
      local_updated_at TEXT NOT NULL
    );

    -- 8. Reminders (Mirror)
    CREATE TABLE IF NOT EXISTS reminders (
      id TEXT PRIMARY KEY,
      pet_id TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      remind_at TEXT NOT NULL,
      repeat_rule TEXT NOT NULL DEFAULT 'none',
      is_done INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'synced',
      last_synced_at TEXT,
      local_updated_at TEXT NOT NULL
    );

    -- 8. Blog Categories (Local Cache)
    CREATE TABLE IF NOT EXISTS blog_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      icon TEXT,
      description TEXT,
      sort_order INTEGER DEFAULT 0
    );

    -- 12. Articles (Local Cache)
    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      author_id TEXT,
      category_id TEXT,
      category_name TEXT,
      title TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      cover_image_url TEXT,
      excerpt TEXT NOT NULL,
      content TEXT NOT NULL,
      target_species TEXT NOT NULL DEFAULT 'all',
      source_url TEXT,
      source_name TEXT,
      status TEXT NOT NULL DEFAULT 'published',
      views_count INTEGER NOT NULL DEFAULT 0,
      published_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'synced',
      last_synced_at TEXT,
      local_updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_local_articles_species ON articles(target_species);
    CREATE INDEX IF NOT EXISTS idx_local_articles_cat ON articles(category_id);
  `,
  2: `
    CREATE TABLE IF NOT EXISTS breed_encyclopedia_sections (
      id TEXT PRIMARY KEY,
      breed_id TEXT NOT NULL,
      section_key TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      image_path TEXT,
      sort_order INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'synced',
      last_synced_at TEXT,
      local_updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (breed_id, section_key)
    );

    CREATE INDEX IF NOT EXISTS idx_local_encyclopedia_breed
      ON breed_encyclopedia_sections(breed_id, sort_order);

    CREATE TABLE IF NOT EXISTS memory_albums (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'synced',
      last_synced_at TEXT,
      local_updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS memory_album_pages (
      id TEXT PRIMARY KEY,
      album_id TEXT NOT NULL,
      page_number INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'synced',
      last_synced_at TEXT,
      local_updated_at TEXT NOT NULL,
      UNIQUE (album_id, page_number)
    );

    CREATE TABLE IF NOT EXISTS memory_photos (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      album_id TEXT NOT NULL,
      page_id TEXT NOT NULL,
      image_path TEXT NOT NULL,
      image_local_uri TEXT,
      title TEXT,
      note TEXT,
      saved_at TEXT NOT NULL,
      position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 3),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'synced',
      last_synced_at TEXT,
      local_updated_at TEXT NOT NULL,
      UNIQUE (page_id, position)
    );

    CREATE INDEX IF NOT EXISTS idx_local_memory_albums_owner
      ON memory_albums(owner_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_local_memory_pages_album
      ON memory_album_pages(album_id, page_number);
    CREATE INDEX IF NOT EXISTS idx_local_memory_photos_page
      ON memory_photos(page_id, position);
  `,
  3: `
  `,
  4: `
  `,
  5: `
    CREATE TABLE IF NOT EXISTS encyclopedia_species (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      label_vi TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    INSERT OR IGNORE INTO encyclopedia_species
      (id, code, label_vi, sort_order, created_at, updated_at)
    VALUES
      ('species-dog', 'dog', 'Chó', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
      ('species-cat', 'cat', 'Mèo', 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
      ('species-bird', 'bird', 'Chim', 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
      ('species-other', 'other', 'Khác', 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

    CREATE INDEX IF NOT EXISTS idx_local_breeds_species_name_vi
      ON breeds(species, lower(trim(name_vi)));
  `,
  6: `
    CREATE TABLE IF NOT EXISTS encyclopedia_species (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      label_vi TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_local_breeds_species_name_vi
      ON breeds(species, lower(trim(name_vi)));
  `,
  7: `
  `,
};

let dbInstance: SQLite.SQLiteDatabase | null = null;
let dbInitializationPromise: Promise<SQLite.SQLiteDatabase> | null = null;

const SAFE_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

export async function ensureColumn(
  db: MigrationDatabase,
  tableName: string,
  columnName: string,
  columnDefinition: string,
): Promise<void> {
  if (!SAFE_IDENTIFIER.test(tableName) || !SAFE_IDENTIFIER.test(columnName)) {
    throw new Error(`Invalid identifier: ${tableName}.${columnName}`);
  }

  const columns = await db.getAllAsync<{ name: string }>(
    `PRAGMA table_info(${tableName});`,
  );
  if (columns.length === 0) {
    // Table does not exist yet; nothing to alter.
    return;
  }
  if (columns.some((column) => column.name === columnName)) {
    return;
  }

  // SQLite does not allow ALTER TABLE ... ADD COLUMN with a non-constant default
  // such as CURRENT_TIMESTAMP, so add the column with an empty-string default and
  // backfill existing rows afterwards.
  const usesTimestampDefault = /DEFAULT\s+CURRENT_TIMESTAMP/i.test(columnDefinition);
  const safeDefinition = usesTimestampDefault
    ? columnDefinition.replace(/DEFAULT\s+CURRENT_TIMESTAMP/i, "DEFAULT ''")
    : columnDefinition;

  await db.execAsync(
    `ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${safeDefinition};`,
  );

  if (usesTimestampDefault) {
    await db.execAsync(
      `UPDATE ${tableName} SET ${columnName} = CURRENT_TIMESTAMP WHERE ${columnName} = '';`,
    );
  }
}

async function safeStep(label: string, step: () => Promise<void>): Promise<void> {
  try {
    await step();
  } catch (error) {
    console.warn(`[Database] ${label} failed:`, error);
  }
}

const FEATURE_TABLES_SQL: { name: string; sql: string }[] = [
  {
    name: 'breeds',
    sql: `CREATE TABLE IF NOT EXISTS breeds (
      id TEXT PRIMARY KEY,
      species TEXT NOT NULL,
      name_en TEXT NOT NULL,
      name_vi TEXT NOT NULL,
      scientific_name TEXT,
      size_category TEXT,
      typical_weight_min_kg REAL,
      typical_weight_max_kg REAL,
      description TEXT,
      common_health_issues TEXT,
      image_url TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'synced',
      last_synced_at TEXT,
      local_updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );`,
  },
  {
    name: 'breed_encyclopedia_sections',
    sql: `CREATE TABLE IF NOT EXISTS breed_encyclopedia_sections (
      id TEXT PRIMARY KEY,
      breed_id TEXT NOT NULL,
      section_key TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      image_path TEXT,
      sort_order INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'synced',
      last_synced_at TEXT,
      local_updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (breed_id, section_key)
    );`,
  },
  {
    name: 'encyclopedia_species',
    sql: `CREATE TABLE IF NOT EXISTS encyclopedia_species (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      label_vi TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );`,
  },
  {
    name: 'memory_albums',
    sql: `CREATE TABLE IF NOT EXISTS memory_albums (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      title TEXT NOT NULL,
      cover_image_path TEXT,
      cover_image_local_uri TEXT,
      page_count INTEGER NOT NULL DEFAULT 1 CHECK (page_count BETWEEN 1 AND 50),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'synced',
      last_synced_at TEXT,
      local_updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );`,
  },
  {
    name: 'memory_album_pages',
    sql: `CREATE TABLE IF NOT EXISTS memory_album_pages (
      id TEXT PRIMARY KEY,
      album_id TEXT NOT NULL,
      page_number INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'synced',
      last_synced_at TEXT,
      local_updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (album_id, page_number)
    );`,
  },
  {
    name: 'memory_photos',
    sql: `CREATE TABLE IF NOT EXISTS memory_photos (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      album_id TEXT NOT NULL,
      page_id TEXT NOT NULL,
      image_path TEXT NOT NULL,
      image_local_uri TEXT,
      title TEXT,
      note TEXT,
      saved_at TEXT NOT NULL,
      position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 3),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      sync_status TEXT NOT NULL DEFAULT 'synced',
      last_synced_at TEXT,
      local_updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (page_id, position)
    );`,
  },
];

const SYNC_COLUMNS: [string, string][] = [
  ['deleted_at', 'TEXT'],
  ['sync_status', "TEXT NOT NULL DEFAULT 'synced'"],
  ['last_synced_at', 'TEXT'],
  ['local_updated_at', 'TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP'],
];

function syncColumnsFor(table: string): [string, string, string][] {
  return SYNC_COLUMNS.map(([column, definition]) => [table, column, definition]);
}

const FEATURE_COLUMNS: [string, string, string][] = [
  ['breeds', 'scientific_name', 'TEXT'],
  ['breeds', 'sync_status', "TEXT NOT NULL DEFAULT 'synced'"],
  ['breeds', 'last_synced_at', 'TEXT'],
  ['breeds', 'local_updated_at', 'TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP'],

  ['breed_encyclopedia_sections', 'image_path', 'TEXT'],
  ...syncColumnsFor('breed_encyclopedia_sections'),

  ['encyclopedia_species', 'sort_order', 'INTEGER NOT NULL DEFAULT 0'],
  ['encyclopedia_species', 'deleted_at', 'TEXT'],

  ['memory_albums', 'cover_image_path', 'TEXT'],
  ['memory_albums', 'cover_image_local_uri', 'TEXT'],
  [
    'memory_albums',
    'page_count',
    'INTEGER NOT NULL DEFAULT 1 CHECK (page_count BETWEEN 1 AND 50)',
  ],
  ...syncColumnsFor('memory_albums'),

  ...syncColumnsFor('memory_album_pages'),

  ['memory_photos', 'image_local_uri', 'TEXT'],
  ['memory_photos', 'title', 'TEXT'],
  ['memory_photos', 'note', 'TEXT'],
  ...syncColumnsFor('memory_photos'),
];

const FEATURE_INDEXES_SQL: string[] = [
  `CREATE INDEX IF NOT EXISTS idx_local_encyclopedia_breed
     ON breed_encyclopedia_sections(breed_id, sort_order);`,
  `CREATE INDEX IF NOT EXISTS idx_local_memory_albums_owner
     ON memory_albums(owner_id, updated_at DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_local_memory_pages_album
     ON memory_album_pages(album_id, page_number);`,
  `CREATE INDEX IF NOT EXISTS idx_local_memory_photos_page
     ON memory_photos(page_id, position);`,
  `CREATE INDEX IF NOT EXISTS idx_local_breeds_species_name_vi
     ON breeds(species, lower(trim(name_vi)));`,
];

/**
 * Idempotent schema for Memory Gallery & Pet Encyclopedia.
 * Every step is isolated so a single failure never prevents other tables/columns
 * from being created, and it never throws.
 */
export async function ensureFeatureSchema(db: MigrationDatabase): Promise<void> {
  for (const table of FEATURE_TABLES_SQL) {
    await safeStep(`create table ${table.name}`, () => db.execAsync(table.sql));
  }

  for (const [table, column, definition] of FEATURE_COLUMNS) {
    await safeStep(`ensure column ${table}.${column}`, () =>
      ensureColumn(db, table, column, definition),
    );
  }

  for (const sql of FEATURE_INDEXES_SQL) {
    await safeStep('create index', () => db.execAsync(sql));
  }

  await safeStep('seed encyclopedia_species', () =>
    db.execAsync(`
      INSERT OR IGNORE INTO encyclopedia_species
        (id, code, label_vi, sort_order, created_at, updated_at)
      VALUES
        ('species-dog', 'dog', 'Chó', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
        ('species-cat', 'cat', 'Mèo', 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
        ('species-bird', 'bird', 'Chim', 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
        ('species-other', 'other', 'Khác', 4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    `),
  );
}

async function runMigration(
  db: MigrationDatabase,
  version: number,
): Promise<void> {
  // Only the versioned SQL lives inside the transaction. Feature schema repair is
  // idempotent and runs separately (see getDatabase) so a failure there can never
  // roll back the tables created by the migration itself.
  await db.withTransactionAsync(async () => {
    const sql = MIGRATION_SQL[version];
    if (sql && sql.trim()) {
      await db.execAsync(sql);
    }

    await db.execAsync(`PRAGMA user_version = ${version};`);
  });
}

export async function runDatabaseMigrations(
  db: MigrationDatabase,
  startingVersion = 0,
): Promise<number> {
  let currentVersion = startingVersion;

  for (let version = currentVersion + 1; version <= CURRENT_DB_VERSION; version++) {
    try {
      await runMigration(db, version);
      currentVersion = version;
    } catch (error) {
      console.warn(`[Database] Migration ${version} failed; existing tables remain usable.`, error);
      break;
    }
  }

  return currentVersion;
}

/**
 * Get or initialize the SQLite database connection.
 */
export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }

  if (!dbInitializationPromise) {
    dbInitializationPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);

      try {
        const versionResult = await db.getFirstAsync<{ user_version: number }>(
          'PRAGMA user_version;',
        );
        await runDatabaseMigrations(db, versionResult?.user_version ?? 0);
      } catch (error) {
        console.warn('[Database] Initialization failed; core tables remain available.', error);
      }

      // Safety net: ensure Memory Gallery & Encyclopedia tables/columns exist even if
      // PRAGMA user_version was already advanced in an earlier build.
      try {
        await ensureFeatureSchema(db);
      } catch (error) {
        console.warn('[Database] Feature schema ensure warning:', error);
      }

      // Ensure missing columns in existing local SQLite tables
      try {
        const requiredCols: { name: string; type: string }[] = [
          { name: 'deleted_at', type: 'TEXT' },
          { name: 'sync_status', type: "TEXT NOT NULL DEFAULT 'synced'" },
          { name: 'last_synced_at', type: 'TEXT' },
          { name: 'local_updated_at', type: 'TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP' },
          { name: 'category_name', type: 'TEXT' },
        ];

        for (const col of requiredCols) {
          await ensureColumn(db, 'articles', col.name, col.type);
        }
      } catch (e) {
        console.warn('[Database] articles column migration warning:', e);
      }

      // Ensure affiliate tables exist
      try {
        await db.execAsync(`
      CREATE TABLE IF NOT EXISTS product_categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        slug TEXT UNIQUE NOT NULL,
        icon TEXT,
        description TEXT,
        sort_order INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS affiliate_products (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        slug TEXT UNIQUE NOT NULL,
        description TEXT NOT NULL,
        image_url TEXT,
        price REAL NOT NULL DEFAULT 0,
        category_id TEXT,
        category_name TEXT,
        pet_type TEXT NOT NULL DEFAULT 'all',
        merchant_name TEXT NOT NULL DEFAULT 'Shopee',
        affiliate_url TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        created_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT,
        sync_status TEXT NOT NULL DEFAULT 'synced',
        last_synced_at TEXT,
        local_updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS article_products (
        article_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (article_id, product_id)
      );
        `);
      } catch (e) {
        console.warn('[Database] affiliate tables migration warning:', e);
      }

      // Ensure pet_recipes table exists
      try {
        await db.execAsync(`
          CREATE TABLE IF NOT EXISTS pet_recipes (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            slug TEXT NOT NULL,
            description TEXT,
            species TEXT NOT NULL DEFAULT 'all',
            life_stage TEXT NOT NULL DEFAULT 'all',
            prep_time_minutes INTEGER NOT NULL DEFAULT 15,
            servings_base_weight_kg REAL NOT NULL DEFAULT 5.0,
            calories_per_serving REAL NOT NULL DEFAULT 200,
            ingredients TEXT NOT NULL DEFAULT '[]',
            steps TEXT NOT NULL DEFAULT '[]',
            nutrition_notes TEXT,
            toxic_warnings TEXT,
            cover_image_url TEXT,
            status TEXT NOT NULL DEFAULT 'draft',
            created_by TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            deleted_at TEXT,
            sync_status TEXT NOT NULL DEFAULT 'synced',
            last_synced_at TEXT,
            local_updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          );

          CREATE INDEX IF NOT EXISTS idx_local_pet_recipes_species ON pet_recipes(species);
          CREATE INDEX IF NOT EXISTS idx_local_pet_recipes_life_stage ON pet_recipes(life_stage);
          CREATE INDEX IF NOT EXISTS idx_local_pet_recipes_status ON pet_recipes(status);
        `);
      } catch (e) {
        console.warn('[Database] pet_recipes table migration warning:', e);
      }

      dbInstance = db;
      return db;
    })();
  }

  return dbInitializationPromise.catch((error) => {
    dbInitializationPromise = null;
    throw error;
  });
}
