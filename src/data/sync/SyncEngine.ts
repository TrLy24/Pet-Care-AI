/**
 * PawCare AI — Offline-First Sync Engine
 *
 * Implements two-way synchronization:
 * - Push: Reads FIFO outbox, sends changes to Supabase, updates local sync_status.
 * - Pull: Fetches rows updated since last_pulled_at (including soft-deleted), updates SQLite.
 * - Conflict Resolution: Last-write-wins based on updated_at timestamp.
 * - Realtime Listener: Subscribes to Supabase postgres_changes to keep device in sync.
 */
import type { SQLiteDatabase } from 'expo-sqlite';
import { OutboxDao } from '../local/OutboxDao';
import { PetDao } from '../local/PetDao';
import { WeightLogDao } from '../local/WeightLogDao';
import { VaccinationDao } from '../local/VaccinationDao';
import { CareReminderDao } from '../local/CareReminderDao';
import { ArticleDao } from '../local/ArticleDao';
import { AffiliateProductDao } from '../local/AffiliateProductDao';
import { RecipeDao } from '../local/RecipeDao';
import {
  MemoryGalleryDao,
  type MemoryAlbumPageRow,
  type MemoryAlbumRow,
  type MemoryPhotoRow,
} from '../local/MemoryGalleryDao';
import {
  PetEncyclopediaDao,
  type LocalBreedRow,
  type LocalSectionRow,
} from '../local/PetEncyclopediaDao';
import { removeStoredImages, uploadImage } from '../services/ImageUploadService';
import { supabase } from '../remote/supabaseClient';

export interface RemoteSyncClient {
  upsert(table: string, payload: Record<string, any>): Promise<void>;
  update(table: string, id: string, payload: Record<string, any>): Promise<void>;
  softDelete(table: string, id: string, deletedAt: string, payload?: Record<string, any>): Promise<void>;
  pullChanges(table: string, since: string | null): Promise<Record<string, any>[]>;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALID_REMINDER_KINDS = ['vaccination', 'deworming', 'recheck', 'custom'];
const VALID_REPEAT_RULES = ['none', 'monthly', 'quarterly', 'yearly'];
const VALID_RECIPE_SPECIES = ['all', 'dog', 'cat'];
const VALID_RECIPE_LIFE_STAGES = ['all', 'puppy_kitten', 'adult', 'senior'];
const VALID_RECIPE_STATUSES = ['draft', 'published', 'hidden'];

function parseJsonArraySafe(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export async function sanitizeServerPayload(
  table: string,
  payload: Record<string, any>,
): Promise<Record<string, any>> {
  // Strip local-only sync columns before pushing to Supabase
  const { sync_status, last_synced_at, local_updated_at, ...rawServerPayload } = payload;
  void sync_status;
  void last_synced_at;
  void local_updated_at;

  const serverPayload: Record<string, any> = { ...rawServerPayload };

  // Resolve current active Supabase authenticated user id
  let authUserId: string | null = null;
  try {
    const { data } = await supabase.auth.getSession();
    authUserId = data.session?.user?.id || null;
  } catch {}

  // If user is logged in, guarantee that owner_id matches auth.uid() to satisfy RLS policies
  if (authUserId && UUID_REGEX.test(authUserId)) {
    if (
      table === 'pets'
      || table === 'reminders'
      || table === 'memory_albums'
      || table === 'memory_photos'
    ) {
      if (!serverPayload.owner_id || !UUID_REGEX.test(serverPayload.owner_id) || serverPayload.owner_id !== authUserId) {
        serverPayload.owner_id = authUserId;
      }
    }
  }

  if (table === 'pets') {
    if (serverPayload.is_neutered !== undefined) {
      serverPayload.is_neutered = Boolean(serverPayload.is_neutered);
    }
    if (serverPayload.breed_id && !UUID_REGEX.test(serverPayload.breed_id)) {
      serverPayload.breed_id = null;
    }
    if (serverPayload.current_weight_kg !== undefined && serverPayload.current_weight_kg !== null) {
      serverPayload.current_weight_kg = Number(serverPayload.current_weight_kg);
    }
    if (serverPayload.sex && !['male', 'female', 'unknown'].includes(serverPayload.sex)) {
      serverPayload.sex = 'unknown';
    }
    if (serverPayload.activity_level && !['low', 'moderate', 'high'].includes(serverPayload.activity_level)) {
      serverPayload.activity_level = 'moderate';
    }
    if (serverPayload.species && !['dog', 'cat', 'other'].includes(serverPayload.species)) {
      serverPayload.species = 'dog';
    }
  } else if (table === 'reminders') {
    if (serverPayload.is_done !== undefined) {
      serverPayload.is_done = Boolean(serverPayload.is_done);
    }
    // Postgres CHECK: kind IN ('vaccination', 'deworming', 'recheck', 'custom')
    if (serverPayload.kind && !VALID_REMINDER_KINDS.includes(serverPayload.kind)) {
      serverPayload.kind = 'custom';
    }
    // Postgres CHECK: repeat_rule IN ('none', 'monthly', 'quarterly', 'yearly')
    if (serverPayload.repeat_rule && !VALID_REPEAT_RULES.includes(serverPayload.repeat_rule)) {
      serverPayload.repeat_rule = 'none';
    }
  } else if (table === 'weight_logs') {
    if (serverPayload.weight_kg !== undefined) {
      serverPayload.weight_kg = Number(serverPayload.weight_kg);
    }
  } else if (table === 'vaccinations') {
    if (serverPayload.administered_at) {
      serverPayload.administered_at = new Date(serverPayload.administered_at).toISOString();
    }
    if (serverPayload.next_due_at) {
      serverPayload.next_due_at = new Date(serverPayload.next_due_at).toISOString();
    }
    if (serverPayload.type && !['vaccine', 'deworming', 'flea_tick'].includes(serverPayload.type)) {
      serverPayload.type = 'vaccine';
    }
  } else if (table === 'articles') {
    if (serverPayload.target_species && !['all', 'dog', 'cat'].includes(serverPayload.target_species)) {
      serverPayload.target_species = 'all';
    }
    if (serverPayload.status && !['published', 'draft', 'hidden'].includes(serverPayload.status)) {
      serverPayload.status = 'published';
    }
    if (serverPayload.views_count !== undefined) {
      serverPayload.views_count = Number(serverPayload.views_count) || 0;
    }
  } else if (table === 'affiliate_products') {
    if (serverPayload.pet_type && !['all', 'dog', 'cat'].includes(serverPayload.pet_type)) {
      serverPayload.pet_type = 'all';
    }
    if (serverPayload.status && !['active', 'draft', 'hidden'].includes(serverPayload.status)) {
      serverPayload.status = 'active';
    }
    if (serverPayload.price !== undefined) {
      serverPayload.price = Number(serverPayload.price) || 0;
    }
    delete serverPayload.category_name;
    delete serverPayload.article_ids;
  } else if (table === 'pet_recipes') {
    if (serverPayload.species && !VALID_RECIPE_SPECIES.includes(serverPayload.species)) {
      serverPayload.species = 'all';
    }
    if (serverPayload.life_stage && !VALID_RECIPE_LIFE_STAGES.includes(serverPayload.life_stage)) {
      serverPayload.life_stage = 'all';
    }
    if (serverPayload.status && !VALID_RECIPE_STATUSES.includes(serverPayload.status)) {
      serverPayload.status = 'draft';
    }
    if (serverPayload.prep_time_minutes !== undefined) {
      serverPayload.prep_time_minutes = Math.max(1, Math.round(Number(serverPayload.prep_time_minutes) || 15));
    }
    if (serverPayload.servings_base_weight_kg !== undefined) {
      serverPayload.servings_base_weight_kg = Number(serverPayload.servings_base_weight_kg) || 5.0;
    }
    if (serverPayload.calories_per_serving !== undefined) {
      serverPayload.calories_per_serving = Number(serverPayload.calories_per_serving) || 200;
    }
    if (serverPayload.ingredients !== undefined) {
      serverPayload.ingredients = parseJsonArraySafe(serverPayload.ingredients).map((item: any) => ({
        name: String(item?.name ?? ''),
        amount: Number(item?.amount) || 0,
        unit: String(item?.unit ?? 'g'),
        isOptional: Boolean(item?.isOptional),
      }));
    }
    if (serverPayload.steps !== undefined) {
      serverPayload.steps = parseJsonArraySafe(serverPayload.steps).map((step: any, index: number) => ({
        order: Number(step?.order) || index + 1,
        instruction: String(step?.instruction ?? ''),
      }));
    }
  } else if (table === 'memory_albums') {
    const localUri = serverPayload.cover_image_local_uri;
    if (typeof localUri === 'string' && localUri.length > 0) {
      const fileName = typeof serverPayload.cover_image_path === 'string'
        ? serverPayload.cover_image_path.split('/').pop() || `cover-${Date.now()}.jpg`
        : `cover-${Date.now()}.jpg`;
      const mimeType = fileName.toLowerCase().endsWith('.png')
        ? 'image/png'
        : fileName.toLowerCase().endsWith('.webp')
          ? 'image/webp'
          : 'image/jpeg';
      serverPayload.cover_image_path = await uploadImage('memory-gallery', serverPayload.cover_image_path as string, {
        uri: localUri,
        name: fileName,
        mimeType,
      });
    }
    delete serverPayload.cover_image_local_uri;
    delete serverPayload.remove_cover_image;
  } else if (table === 'memory_photos') {
    const localUri = serverPayload.image_local_uri;
    if (typeof localUri === 'string' && localUri.length > 0) {
      const fileName = typeof serverPayload.image_path === 'string'
        ? serverPayload.image_path.split('/').pop() || `photo-${Date.now()}.jpg`
        : `photo-${Date.now()}.jpg`;
      const mimeType = fileName.toLowerCase().endsWith('.png')
        ? 'image/png'
        : fileName.toLowerCase().endsWith('.webp')
          ? 'image/webp'
          : 'image/jpeg';
      serverPayload.image_path = await uploadImage('memory-gallery', serverPayload.image_path as string, {
        uri: localUri,
        name: fileName,
        mimeType,
      });
    }
    delete serverPayload.image_local_uri;
  }

  return serverPayload;
}

/** Default Remote Client using real Supabase */
export const defaultSupabaseRemoteClient: RemoteSyncClient = {
  async upsert(table: string, payload: Record<string, any>): Promise<void> {
    const serverPayload = await sanitizeServerPayload(table, payload);

    const { error } = await supabase.from(table).upsert(serverPayload);
    if (error) {
      console.warn(`[SyncEngine] Upsert failed for table '${table}':`, error.message, serverPayload);
      throw new Error(error.message);
    }
  },

  async update(table: string, id: string, payload: Record<string, any>): Promise<void> {
    const serverPayload = await sanitizeServerPayload(table, payload);
    delete serverPayload.id; // Do not update primary key column

    const { data, error } = await supabase
      .from(table)
      .update(serverPayload)
      .eq('id', id)
      .select('id');

    if (error) {
      console.warn(`[SyncEngine] Update failed for table '${table}':`, error.message, serverPayload);
      throw new Error(error.message);
    }

    // If update touched 0 rows, row may not exist remotely yet; attempt fallback upsert with full payload
    if (!data || data.length === 0) {
      const fullPayload = await sanitizeServerPayload(table, { id, ...payload });
      const { error: upsertErr } = await supabase.from(table).upsert(fullPayload);
      if (upsertErr) {
        console.warn(`[SyncEngine] Fallback upsert after update on '${table}' failed:`, upsertErr.message);
      }
    }
  },

  async softDelete(
    table: string,
    id: string,
    deletedAt: string,
    payload?: Record<string, any>,
  ): Promise<void> {
    if (table === 'memory_albums') {
      const { error } = await supabase.rpc('delete_memory_album', { album_uuid: id });
      if (error) throw new Error(error.message);
      if (typeof payload?.cover_image_path === 'string') {
        await removeStoredImages('memory-gallery', [payload.cover_image_path]);
      }
      return;
    }

    if (table === 'pets') {
      try {
        const { error: rpcError } = await supabase.rpc('delete_pet', { pet_uuid: id });
        if (!rpcError) return;
      } catch {}
    }

    const { error } = await supabase
      .from(table)
      .update({ deleted_at: deletedAt, updated_at: deletedAt })
      .eq('id', id);
    if (error) {
      console.warn(`[SyncEngine] SoftDelete warning for table '${table}':`, error.message);
      throw new Error(error.message);
    }
  },

  async pullChanges(table: string, since: string | null): Promise<Record<string, any>[]> {
    let query = supabase.from(table).select('*');
    if (since) {
      query = query.gt('updated_at', since);
    }
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return data || [];
  },
};

export class SyncEngine {
  private readonly outboxDao: OutboxDao;
  private readonly petDao: PetDao;
  private readonly weightLogDao: WeightLogDao;
  private readonly vaccinationDao: VaccinationDao;
  private readonly careReminderDao: CareReminderDao;
  private readonly articleDao: ArticleDao;
  private readonly affiliateProductDao: AffiliateProductDao;
  private readonly recipeDao: RecipeDao;
  private readonly memoryGalleryDao: MemoryGalleryDao;
  private readonly petEncyclopediaDao: PetEncyclopediaDao;
  private isSyncing = false;

  constructor(
    private readonly db: SQLiteDatabase,
    private readonly remoteClient: RemoteSyncClient = defaultSupabaseRemoteClient,
    recipeDao?: RecipeDao,
  ) {
    this.outboxDao = new OutboxDao(db);
    this.petDao = new PetDao(db);
    this.weightLogDao = new WeightLogDao(db);
    this.vaccinationDao = new VaccinationDao(db);
    this.careReminderDao = new CareReminderDao(db);
    this.articleDao = new ArticleDao(db);
    this.affiliateProductDao = new AffiliateProductDao(db);
    this.recipeDao = recipeDao ?? new RecipeDao(db);
    this.memoryGalleryDao = new MemoryGalleryDao(db);
    this.petEncyclopediaDao = new PetEncyclopediaDao(db);
  }

  /**
   * Process all pending entries in the outbox (FIFO)
   */
  async pushOutbox(): Promise<{ pushedCount: number; errors: string[] }> {
    const entries = await this.outboxDao.getPending();
    let pushedCount = 0;
    const errors: string[] = [];

    for (const entry of entries) {
      // Discard poison pills that failed 10+ times to avoid clogging outbox forever
      if (entry.attempt_count >= 10) {
        console.warn(`[SyncEngine] Dropping poison pill entry ${entry.entity_table}:${entry.entity_id} after ${entry.attempt_count} failures.`);
        await this.outboxDao.remove(entry.id);
        continue;
      }

      try {
        const payload = JSON.parse(entry.payload);

        if (entry.entity_table === 'profiles') {
          const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
          const targetId = UUID_REGEX.test(entry.entity_id) ? entry.entity_id : sessionData.session?.user?.id;
          if (targetId) {
            const { error: profError } = await supabase.from('profiles').update(payload).eq('id', targetId);
            if (profError) throw new Error(profError.message);
          }
        } else if (entry.operation === 'UPDATE') {
          await this.remoteClient.update(entry.entity_table, entry.entity_id, payload);
        } else if (entry.operation === 'INSERT') {
          await this.remoteClient.upsert(entry.entity_table, payload);
        } else if (entry.operation === 'DELETE') {
          if (entry.entity_table === 'memory_albums') {
            await this.remoteClient.softDelete(
              entry.entity_table,
              entry.entity_id,
              payload.deleted_at || new Date().toISOString(),
              payload,
            );
          } else {
            await this.remoteClient.softDelete(
              entry.entity_table,
              entry.entity_id,
              payload.deleted_at || new Date().toISOString(),
            );
          }
        }

        // Successfully pushed: remove from outbox and mark row as synced
        await this.outboxDao.remove(entry.id);
        if (entry.entity_table === 'pets') {
          await this.petDao.markSynced(entry.entity_id);
        } else if (entry.entity_table === 'weight_logs') {
          await this.weightLogDao.markSynced(entry.entity_id);
        } else if (entry.entity_table === 'vaccinations') {
          await this.vaccinationDao.markSynced(entry.entity_id);
        } else if (entry.entity_table === 'reminders') {
          await this.careReminderDao.markSynced(entry.entity_id);
        } else if (entry.entity_table === 'articles') {
          await this.articleDao.markSynced(entry.entity_id);
        } else if (entry.entity_table === 'affiliate_products') {
          await this.affiliateProductDao.markSynced(entry.entity_id);
        } else if (entry.entity_table === 'pet_recipes') {
          await this.recipeDao.markSynced(entry.entity_id);
        } else if (entry.entity_table === 'memory_albums') {
          await this.memoryGalleryDao.markSynced('memory_albums', entry.entity_id);
        } else if (entry.entity_table === 'memory_album_pages') {
          await this.memoryGalleryDao.markSynced('memory_album_pages', entry.entity_id);
        } else if (entry.entity_table === 'memory_photos') {
          await this.memoryGalleryDao.markSynced('memory_photos', entry.entity_id);
        } else if (entry.entity_table === 'breeds') {
          await this.petEncyclopediaDao.markSynced('breeds', entry.entity_id);
        } else if (entry.entity_table === 'breed_encyclopedia_sections') {
          await this.petEncyclopediaDao.markSynced('breed_encyclopedia_sections', entry.entity_id);
        }
        pushedCount++;
      } catch (err: any) {
        const msg = err?.message || 'Sync failed';
        console.warn(`[SyncEngine] pushOutbox error on ${entry.entity_table}:${entry.entity_id}:`, msg);
        errors.push(`${entry.entity_table}:${entry.entity_id} - ${msg}`);
        await this.outboxDao.markFailed(entry.id, msg);
      }
    }

    return { pushedCount, errors };
  }

  /**
   * Pull changes from remote tables since last_pulled_at
   */
  async pullTable(tableName: string): Promise<{ updatedCount: number }> {
    // Read last pulled timestamp
    const state = await this.db.getFirstAsync<{ last_pulled_at: string | null }>(
      'SELECT last_pulled_at FROM sync_state WHERE entity_table = ?;',
      tableName,
    );

    const since = state?.last_pulled_at ?? null;
    const remoteRows = await this.remoteClient.pullChanges(tableName, since);

    let updatedCount = 0;
    const now = new Date().toISOString();

    for (const row of remoteRows) {
      if (tableName === 'pets') {
        await this.petDao.upsertFromRemote(row);
        updatedCount++;
      } else if (tableName === 'weight_logs') {
        await this.weightLogDao.upsertFromRemote(row);
        updatedCount++;
      } else if (tableName === 'vaccinations') {
        await this.vaccinationDao.upsertFromRemote(row);
        updatedCount++;
      } else if (tableName === 'reminders') {
        await this.careReminderDao.upsertFromRemote(row);
        updatedCount++;
      } else if (tableName === 'articles') {
        await this.articleDao.upsertFromRemote(row);
        updatedCount++;
      } else if (tableName === 'affiliate_products') {
        await this.affiliateProductDao.upsertFromRemote(row);
        updatedCount++;
      } else if (tableName === 'pet_recipes') {
        await this.recipeDao.upsertFromRemote(row);
        updatedCount++;
      } else if (tableName === 'memory_albums') {
        await this.memoryGalleryDao.upsertAlbumFromRemote(row as MemoryAlbumRow);
        updatedCount++;
      } else if (tableName === 'memory_album_pages') {
        await this.memoryGalleryDao.upsertPageFromRemote(row as MemoryAlbumPageRow);
        updatedCount++;
      } else if (tableName === 'memory_photos') {
        await this.memoryGalleryDao.upsertPhotoFromRemote(row as MemoryPhotoRow);
        updatedCount++;
      } else if (tableName === 'breeds') {
        await this.petEncyclopediaDao.upsertBreedFromRemote(row as LocalBreedRow);
        updatedCount++;
      } else if (tableName === 'breed_encyclopedia_sections') {
        await this.petEncyclopediaDao.upsertSectionFromRemote(row as LocalSectionRow);
        updatedCount++;
      } else if (tableName === 'encyclopedia_species') {
        await this.petEncyclopediaDao.saveSpecies([{
          id: row.id,
          code: row.code,
          labelVi: row.label_vi,
          sortOrder: row.sort_order,
        }]);
        updatedCount++;
      }
    }

    // Advance cursor in sync_state
    await this.db.runAsync(
      `INSERT INTO sync_state (entity_table, last_pulled_at) VALUES (?, ?)
       ON CONFLICT(entity_table) DO UPDATE SET last_pulled_at = excluded.last_pulled_at;`,
      tableName,
      now,
    );

    return { updatedCount };
  }

  /**
   * Run full sync cycle: Push outbox -> Pull tables
   */
  async syncAll(): Promise<{ pushedCount: number; pulledCount: number; errors: string[] }> {
    if (this.isSyncing) {
      return { pushedCount: 0, pulledCount: 0, errors: [] };
    }

    this.isSyncing = true;
    try {
      // 1. Push local changes
      const { pushedCount, errors } = await this.pushOutbox();

      // 2. Pull remote updates for core tables
      const petsPull = await this.pullTable('pets');
      const weightsPull = await this.pullTable('weight_logs');
      const vaccsPull = await this.pullTable('vaccinations');
      const remindersPull = await this.pullTable('reminders');
      const articlesPull = await this.pullTable('articles').catch(() => ({ updatedCount: 0 }));
      const productsPull = await this.pullTable('affiliate_products').catch(() => ({ updatedCount: 0 }));
      const recipesPull = await this.pullTable('pet_recipes').catch(() => ({ updatedCount: 0 }));
      const albumsPull = await this.pullTable('memory_albums').catch(() => ({ updatedCount: 0 }));
      const pagesPull = await this.pullTable('memory_album_pages').catch(() => ({ updatedCount: 0 }));
      const photosPull = await this.pullTable('memory_photos').catch(() => ({ updatedCount: 0 }));
      const breedsPull = await this.pullTable('breeds').catch(() => ({ updatedCount: 0 }));
      const sectionsPull = await this.pullTable('breed_encyclopedia_sections').catch(() => ({ updatedCount: 0 }));
      const speciesPull = await this.pullTable('encyclopedia_species').catch(() => ({ updatedCount: 0 }));

      const pulledCount =
        petsPull.updatedCount +
        weightsPull.updatedCount +
        vaccsPull.updatedCount +
        remindersPull.updatedCount +
        articlesPull.updatedCount +
        productsPull.updatedCount +
        recipesPull.updatedCount +
        albumsPull.updatedCount +
        pagesPull.updatedCount +
        photosPull.updatedCount +
        breedsPull.updatedCount +
        sectionsPull.updatedCount +
        speciesPull.updatedCount;

      return { pushedCount, pulledCount, errors };
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Get count of pending changes awaiting push
   */
  async getPendingCount(): Promise<number> {
    return this.outboxDao.getPendingCount();
  }
}
