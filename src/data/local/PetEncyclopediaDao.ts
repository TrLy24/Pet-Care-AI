import type { SQLiteDatabase } from 'expo-sqlite';
import type {
  CreatePetEncyclopediaEntryInput,
  EncyclopediaSpecies,
  EncyclopediaSection,
  EncyclopediaSectionKey,
  EncyclopediaSpeciesOption,
  PetEncyclopediaEntry,
  UpdatePetEncyclopediaEntryInput,
} from '@/domain/entities/PetEncyclopedia';
import { OutboxDao } from './OutboxDao';
import { generateUUID } from './uuid';

const DEFAULT_SPECIES: EncyclopediaSpeciesOption[] = [
  { id: 'species-dog', code: 'dog', labelVi: 'Chó', sortOrder: 1 },
  { id: 'species-cat', code: 'cat', labelVi: 'Mèo', sortOrder: 2 },
  { id: 'species-bird', code: 'bird', labelVi: 'Chim', sortOrder: 3 },
  { id: 'species-other', code: 'other', labelVi: 'Khác', sortOrder: 4 },
];

interface LocalSpeciesRow {
  id: string;
  code: string;
  label_vi: string;
  sort_order: number;
}

const ENSURE_SPECIES_TABLE_SQL = `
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
`;

export interface LocalBreedRow {
  id: string;
  species: EncyclopediaSpecies;
  name_en: string;
  name_vi: string;
  scientific_name: string | null;
  size_category: 'toy' | 'small' | 'medium' | 'large' | 'giant' | null;
  typical_weight_min_kg: number | null;
  typical_weight_max_kg: number | null;
  description: string | null;
  common_health_issues: unknown;
  image_url: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface LocalSectionRow {
  id: string;
  breed_id: string;
  section_key: EncyclopediaSectionKey;
  title: string;
  content: string;
  image_path: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

const SECTION_ORDER: Record<EncyclopediaSectionKey, number> = {
  basic_info: 1,
  appearance: 2,
  temperament: 3,
  nutrition: 4,
  care: 5,
  health: 6,
  habitat: 7,
};

function parseHealthIssues(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.filter((item): item is string => typeof item === 'string');
  }
  if (typeof raw !== 'string') return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function mapSection(row: LocalSectionRow): EncyclopediaSection {
  const isLocalUri = /^file:|^content:|^data:/i.test(row.image_path ?? '');
  return {
    id: row.id,
    breedId: row.breed_id,
    key: row.section_key,
    title: row.title,
    content: row.content,
    imagePath: row.image_path,
    imageUrl: isLocalUri ? row.image_path : null,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapEntry(row: LocalBreedRow, sections: LocalSectionRow[]): PetEncyclopediaEntry {
  const isLocalUri = /^file:|^content:|^data:/i.test(row.image_url ?? '');
  return {
    id: row.id,
    species: row.species,
    nameEn: row.name_en,
    nameVi: row.name_vi,
    scientificName: row.scientific_name,
    description: row.description,
    imagePath: row.image_url,
    imageUrl: isLocalUri ? row.image_url : null,
    sizeCategory: row.size_category,
    typicalWeightMinKg: row.typical_weight_min_kg,
    typicalWeightMaxKg: row.typical_weight_max_kg,
    commonHealthIssues: parseHealthIssues(row.common_health_issues),
    sections: sections.map(mapSection).sort((a, b) => a.sortOrder - b.sortOrder),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PetEncyclopediaDao {
  private readonly outboxDao: OutboxDao;

  constructor(private readonly db: SQLiteDatabase) {
    this.outboxDao = new OutboxDao(db);
  }

  async getEntries(): Promise<PetEncyclopediaEntry[]> {
    const breeds = await this.db.getAllAsync<LocalBreedRow>(
      `SELECT * FROM breeds WHERE deleted_at IS NULL ORDER BY updated_at DESC;`,
    );
    const entries: PetEncyclopediaEntry[] = [];
    for (const breed of breeds) {
      const sections = await this.db.getAllAsync<LocalSectionRow>(
        `SELECT * FROM breed_encyclopedia_sections
         WHERE breed_id = ? AND deleted_at IS NULL
         ORDER BY sort_order ASC;`,
        breed.id,
      );
      entries.push(mapEntry(breed, sections));
    }
    return entries;
  }

  async getSpecies(): Promise<EncyclopediaSpeciesOption[]> {
    const query = () =>
      this.db.getAllAsync<LocalSpeciesRow>(
        `SELECT id, code, label_vi, sort_order FROM encyclopedia_species
         WHERE deleted_at IS NULL ORDER BY sort_order ASC, label_vi ASC;`,
      );

    let rows: LocalSpeciesRow[];
    try {
      rows = await query();
    } catch (error) {
      // Local cache table may be missing on a database created by an older build.
      console.warn('[PetEncyclopediaDao] getSpecies failed, repairing table:', error);
      try {
        await this.db.execAsync(ENSURE_SPECIES_TABLE_SQL);
        rows = await query();
      } catch (retryError) {
        console.warn('[PetEncyclopediaDao] getSpecies falling back to defaults:', retryError);
        return DEFAULT_SPECIES;
      }
    }

    if (rows.length === 0) return DEFAULT_SPECIES;
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      labelVi: row.label_vi,
      sortOrder: row.sort_order,
    }));
  }

  async saveSpecies(species: EncyclopediaSpeciesOption[]): Promise<void> {
    const now = new Date().toISOString();
    for (const item of species) {
      await this.db.runAsync(
        `DELETE FROM encyclopedia_species WHERE code = ? AND id <> ?;`,
        item.code,
        item.id,
      );
      await this.db.runAsync(
        `INSERT INTO encyclopedia_species
          (id, code, label_vi, sort_order, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL)
         ON CONFLICT(id) DO UPDATE SET
           code = excluded.code,
           label_vi = excluded.label_vi,
           sort_order = excluded.sort_order,
           updated_at = excluded.updated_at,
           deleted_at = NULL;`,
        item.id,
        item.code,
        item.labelVi,
        item.sortOrder,
        now,
        now,
      );
    }
  }

  async getById(id: string): Promise<PetEncyclopediaEntry | null> {
    const breed = await this.db.getFirstAsync<LocalBreedRow>(
      `SELECT * FROM breeds WHERE id = ? AND deleted_at IS NULL;`,
      id,
    );
    if (!breed) return null;
    const sections = await this.db.getAllAsync<LocalSectionRow>(
      `SELECT * FROM breed_encyclopedia_sections
       WHERE breed_id = ? AND deleted_at IS NULL
       ORDER BY sort_order ASC;`,
      id,
    );
    return mapEntry(breed, sections);
  }

  async saveEntries(entries: PetEncyclopediaEntry[]): Promise<void> {
    const now = new Date().toISOString();
    for (const entry of entries) {
      await this.upsertBreed(entry, now);
      for (const section of entry.sections) {
        await this.upsertSection(section, now);
      }
    }
  }

  async createEntry(input: CreatePetEncyclopediaEntryInput): Promise<PetEncyclopediaEntry> {
    const now = new Date().toISOString();
    const id = generateUUID();
    const entry: PetEncyclopediaEntry = {
      id,
      species: input.species,
      nameEn: input.nameEn.trim(),
      nameVi: input.nameVi.trim(),
      scientificName: input.scientificName?.trim() || null,
      description: input.description?.trim() || null,
      imagePath: input.imageUri || input.imagePath || null,
      imageUrl: input.imageUri && /^file:|^content:|^data:/i.test(input.imageUri)
        ? input.imageUri
        : null,
      sizeCategory: input.sizeCategory ?? null,
      typicalWeightMinKg: input.typicalWeightMinKg ?? null,
      typicalWeightMaxKg: input.typicalWeightMaxKg ?? null,
      commonHealthIssues: input.commonHealthIssues ?? [],
      sections: input.sections.map((section) => ({
        id: generateUUID(),
        breedId: id,
        key: section.key,
        title: section.title.trim(),
        content: section.content.trim(),
        imagePath: section.imagePath ?? null,
        imageUrl: section.imagePath && /^file:|^content:|^data:/i.test(section.imagePath)
          ? section.imagePath
          : null,
        sortOrder: SECTION_ORDER[section.key],
        createdAt: now,
        updatedAt: now,
      })),
      createdAt: now,
      updatedAt: now,
    };

    await this.db.withTransactionAsync(async () => {
      await this.upsertBreed(entry, now, 'pending_create');
      for (const section of entry.sections) {
        await this.upsertSection(section, now, 'pending_create');
      }
      await this.outboxDao.add('breeds', entry.id, 'INSERT', {
        id: entry.id,
        species: entry.species,
        name_en: entry.nameEn,
        name_vi: entry.nameVi,
        scientific_name: entry.scientificName,
        size_category: entry.sizeCategory,
        typical_weight_min_kg: entry.typicalWeightMinKg,
        typical_weight_max_kg: entry.typicalWeightMaxKg,
        description: entry.description,
        common_health_issues: entry.commonHealthIssues,
        image_url: entry.imagePath,
        created_at: entry.createdAt,
        updated_at: entry.updatedAt,
      });
      for (const section of entry.sections) {
        await this.outboxDao.add('breed_encyclopedia_sections', section.id, 'INSERT', {
          id: section.id,
          breed_id: section.breedId,
          section_key: section.key,
          title: section.title,
          content: section.content,
          image_path: section.imagePath,
          sort_order: section.sortOrder,
          created_at: section.createdAt,
          updated_at: section.updatedAt,
        });
      }
    });
    return entry;
  }

  async updateEntry(
    id: string,
    input: UpdatePetEncyclopediaEntryInput,
  ): Promise<PetEncyclopediaEntry> {
    const existing = await this.getById(id);
    if (!existing) throw new Error('Không tìm thấy nội dung sổ nghiên cứu.');

    const now = new Date().toISOString();
    const updated: PetEncyclopediaEntry = {
      ...existing,
      species: input.species ?? existing.species,
      nameEn: input.nameEn?.trim() ?? existing.nameEn,
      nameVi: input.nameVi?.trim() ?? existing.nameVi,
      scientificName: input.scientificName !== undefined
        ? input.scientificName?.trim() || null
        : existing.scientificName,
      description: input.description !== undefined
        ? input.description?.trim() || null
        : existing.description,
      imagePath: input.removeImage
        ? null
        : input.imageUri ?? (input.imagePath !== undefined ? input.imagePath : existing.imagePath),
      imageUrl: input.removeImage
        ? null
        : input.imageUri
          ? (/^file:|^content:|^data:/i.test(input.imageUri) ? input.imageUri : null)
          : input.imagePath !== undefined
            ? (/^file:|^content:|^data:/i.test(input.imagePath ?? '') ? input.imagePath : null)
            : existing.imageUrl,
      sizeCategory: input.sizeCategory !== undefined ? input.sizeCategory : existing.sizeCategory,
      typicalWeightMinKg: input.typicalWeightMinKg !== undefined
        ? input.typicalWeightMinKg
        : existing.typicalWeightMinKg,
      typicalWeightMaxKg: input.typicalWeightMaxKg !== undefined
        ? input.typicalWeightMaxKg
        : existing.typicalWeightMaxKg,
      commonHealthIssues: input.commonHealthIssues ?? existing.commonHealthIssues,
      updatedAt: now,
    };

    if (input.sections) {
      updated.sections = input.sections.map((section) => {
        const prior = existing.sections.find((item) => item.key === section.key);
        return {
          id: prior?.id ?? generateUUID(),
          breedId: id,
          key: section.key,
          title: section.title.trim(),
          content: section.content.trim(),
          imagePath: section.imagePath ?? prior?.imagePath ?? null,
          imageUrl: section.imagePath && /^file:|^content:|^data:/i.test(section.imagePath)
            ? section.imagePath
            : prior?.imageUrl ?? null,
          sortOrder: SECTION_ORDER[section.key],
          createdAt: prior?.createdAt ?? now,
          updatedAt: now,
        };
      });
    }

    await this.db.withTransactionAsync(async () => {
      await this.upsertBreed(updated, now, 'pending_update');
      await this.outboxDao.add('breeds', id, 'UPDATE', {
        id,
        species: updated.species,
        name_en: updated.nameEn,
        name_vi: updated.nameVi,
        scientific_name: updated.scientificName,
        size_category: updated.sizeCategory,
        typical_weight_min_kg: updated.typicalWeightMinKg,
        typical_weight_max_kg: updated.typicalWeightMaxKg,
        description: updated.description,
        common_health_issues: updated.commonHealthIssues,
        image_url: updated.imagePath,
        updated_at: updated.updatedAt,
      });

      if (input.sections) {
        for (const section of updated.sections) {
          const prior = existing.sections.find((item) => item.key === section.key);
          await this.upsertSection(section, now, prior ? 'pending_update' : 'pending_create');
          await this.outboxDao.add(
            'breed_encyclopedia_sections',
            section.id,
            prior ? 'UPDATE' : 'INSERT',
            {
              id: section.id,
              breed_id: id,
              section_key: section.key,
              title: section.title,
              content: section.content,
              image_path: section.imagePath,
              sort_order: section.sortOrder,
              created_at: section.createdAt,
              updated_at: section.updatedAt,
            },
          );
        }
      }
    });
    return updated;
  }

  async deleteEntry(id: string): Promise<void> {
    const now = new Date().toISOString();
    const sections = await this.db.getAllAsync<{ id: string }>(
      `SELECT id FROM breed_encyclopedia_sections
       WHERE breed_id = ? AND deleted_at IS NULL;`,
      id,
    );

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE breeds SET deleted_at = ?, updated_at = ?, sync_status = 'pending_delete',
          local_updated_at = ? WHERE id = ?;`,
        now,
        now,
        now,
        id,
      );
      await this.db.runAsync(
        `UPDATE breed_encyclopedia_sections SET deleted_at = ?, updated_at = ?
         WHERE breed_id = ?;`,
        now,
        now,
        id,
      );
      await this.outboxDao.add('breeds', id, 'DELETE', {
        id,
        deleted_at: now,
        updated_at: now,
      });
      for (const section of sections) {
        await this.outboxDao.add('breed_encyclopedia_sections', section.id, 'DELETE', {
          id: section.id,
          deleted_at: now,
          updated_at: now,
        });
      }
    });
  }

  async upsertBreedFromRemote(row: LocalBreedRow): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      `INSERT INTO breeds (
        id, species, name_en, name_vi, scientific_name, size_category,
        typical_weight_min_kg, typical_weight_max_kg, description,
        common_health_issues, image_url, created_at, updated_at, deleted_at,
        sync_status, last_synced_at, local_updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        species = excluded.species,
        name_en = excluded.name_en,
        name_vi = excluded.name_vi,
        scientific_name = excluded.scientific_name,
        size_category = excluded.size_category,
        typical_weight_min_kg = excluded.typical_weight_min_kg,
        typical_weight_max_kg = excluded.typical_weight_max_kg,
        description = excluded.description,
        common_health_issues = excluded.common_health_issues,
        image_url = excluded.image_url,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at,
        sync_status = 'synced',
        last_synced_at = excluded.last_synced_at,
        local_updated_at = excluded.local_updated_at;`,
      row.id,
      row.species,
      row.name_en,
      row.name_vi,
      row.scientific_name,
      row.size_category,
      row.typical_weight_min_kg,
      row.typical_weight_max_kg,
      row.description,
      JSON.stringify(row.common_health_issues ?? []),
      row.image_url,
      row.created_at,
      row.updated_at,
      row.deleted_at,
      now,
      now,
    );
  }

  async upsertSectionFromRemote(row: LocalSectionRow): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO breed_encyclopedia_sections (
        id, breed_id, section_key, title, content, image_path, sort_order,
        created_at, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        breed_id = excluded.breed_id,
        section_key = excluded.section_key,
        title = excluded.title,
        content = excluded.content,
        image_path = excluded.image_path,
        sort_order = excluded.sort_order,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at;`,
      row.id,
      row.breed_id,
      row.section_key,
      row.title,
      row.content,
      row.image_path,
      row.sort_order,
      row.created_at,
      row.updated_at,
      row.deleted_at,
    );
  }

  async markSynced(table: 'breeds' | 'breed_encyclopedia_sections', id: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      `UPDATE ${table} SET sync_status = 'synced', last_synced_at = ? WHERE id = ?;`,
      now,
      id,
    );
  }

  private async upsertBreed(
    entry: PetEncyclopediaEntry,
    now: string,
    syncStatus: 'synced' | 'pending_create' | 'pending_update' = 'synced',
  ): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO breeds (
        id, species, name_en, name_vi, scientific_name, size_category,
        typical_weight_min_kg, typical_weight_max_kg, description,
        common_health_issues, image_url, created_at, updated_at, deleted_at,
        sync_status, last_synced_at, local_updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?)
      ON CONFLICT(id) DO UPDATE SET
        species = excluded.species,
        name_en = excluded.name_en,
        name_vi = excluded.name_vi,
        scientific_name = excluded.scientific_name,
        size_category = excluded.size_category,
        typical_weight_min_kg = excluded.typical_weight_min_kg,
        typical_weight_max_kg = excluded.typical_weight_max_kg,
        description = excluded.description,
        common_health_issues = excluded.common_health_issues,
        image_url = excluded.image_url,
        updated_at = excluded.updated_at,
        deleted_at = NULL,
        sync_status = excluded.sync_status,
        local_updated_at = excluded.local_updated_at;`,
      entry.id,
      entry.species,
      entry.nameEn,
      entry.nameVi,
      entry.scientificName,
      entry.sizeCategory,
      entry.typicalWeightMinKg,
      entry.typicalWeightMaxKg,
      entry.description,
      JSON.stringify(entry.commonHealthIssues),
      entry.imagePath,
      entry.createdAt,
      entry.updatedAt,
      syncStatus,
      now,
    );
  }

  private async upsertSection(
    section: EncyclopediaSection,
    now: string,
    syncStatus: 'synced' | 'pending_create' | 'pending_update' = 'synced',
  ): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO breed_encyclopedia_sections (
        id, breed_id, section_key, title, content, image_path, sort_order,
        created_at, updated_at, deleted_at, sync_status, last_synced_at, local_updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?)
      ON CONFLICT(id) DO UPDATE SET
        breed_id = excluded.breed_id,
        section_key = excluded.section_key,
        title = excluded.title,
        content = excluded.content,
        image_path = excluded.image_path,
        sort_order = excluded.sort_order,
        updated_at = excluded.updated_at,
        deleted_at = NULL,
        sync_status = excluded.sync_status,
        local_updated_at = excluded.local_updated_at;`,
      section.id,
      section.breedId,
      section.key,
      section.title,
      section.content,
      section.imagePath,
      section.sortOrder,
      section.createdAt,
      section.updatedAt,
      syncStatus,
      now,
    );
  }
}