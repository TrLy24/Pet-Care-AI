/**
 * PawCare AI — Recipe DAO (Local SQLite Access)
 *
 * Provides offline-first storage and synchronization outbox queuing
 * for Pet Cooking Recipes (pet_recipes).
 */
import type { SQLiteDatabase } from 'expo-sqlite';
import { OutboxDao } from './OutboxDao';
import { generateUUID } from './uuid';
import type {
  CreateRecipeInput,
  Recipe,
  RecipeIngredient,
  RecipeLifeStage,
  RecipeSpecies,
  RecipeStatus,
  RecipeStep,
  UpdateRecipeInput,
} from '@/domain/entities/Recipe';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function safeParseJsonArray<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) {
    return raw as T[];
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapLocalRowToRecipe(row: any): Recipe {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    description: row.description ?? null,
    species: (row.species as RecipeSpecies) || 'all',
    lifeStage: (row.life_stage as RecipeLifeStage) || 'all',
    prepTimeMinutes: Number(row.prep_time_minutes) || 15,
    servingsBaseWeightKg: Number(row.servings_base_weight_kg) || 5.0,
    caloriesPerServing: Number(row.calories_per_serving) || 200,
    ingredients: safeParseJsonArray<RecipeIngredient>(row.ingredients),
    steps: safeParseJsonArray<RecipeStep>(row.steps),
    nutritionNotes: row.nutrition_notes ?? null,
    toxicWarnings: row.toxic_warnings ?? null,
    coverImageUrl: row.cover_image_url ?? null,
    status: (row.status as RecipeStatus) || 'draft',
    createdBy: row.created_by ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at ?? null,
  };
}

export class RecipeDao {
  private readonly outboxDao: OutboxDao;

  constructor(private readonly db: SQLiteDatabase) {
    this.outboxDao = new OutboxDao(db);
  }

  async ensureTables(): Promise<void> {
    await this.db.execAsync(`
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
  }

  async saveRecipes(recipes: Recipe[]): Promise<void> {
    await this.ensureTables();
    const now = new Date().toISOString();
    for (const r of recipes) {
      await this.db.runAsync(
        `INSERT INTO pet_recipes (
          id, title, slug, description, species, life_stage,
          prep_time_minutes, servings_base_weight_kg, calories_per_serving,
          ingredients, steps, nutrition_notes, toxic_warnings,
          cover_image_url, status, created_by, created_at, updated_at,
          deleted_at, sync_status, last_synced_at, local_updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          slug = excluded.slug,
          description = excluded.description,
          species = excluded.species,
          life_stage = excluded.life_stage,
          prep_time_minutes = excluded.prep_time_minutes,
          servings_base_weight_kg = excluded.servings_base_weight_kg,
          calories_per_serving = excluded.calories_per_serving,
          ingredients = excluded.ingredients,
          steps = excluded.steps,
          nutrition_notes = excluded.nutrition_notes,
          toxic_warnings = excluded.toxic_warnings,
          cover_image_url = excluded.cover_image_url,
          status = excluded.status,
          created_by = excluded.created_by,
          updated_at = excluded.updated_at,
          deleted_at = excluded.deleted_at,
          sync_status = 'synced',
          last_synced_at = excluded.last_synced_at;`,
        r.id,
        r.title,
        r.slug,
        r.description ?? null,
        r.species,
        r.lifeStage,
        r.prepTimeMinutes,
        r.servingsBaseWeightKg,
        r.caloriesPerServing,
        JSON.stringify(r.ingredients ?? []),
        JSON.stringify(r.steps ?? []),
        r.nutritionNotes ?? null,
        r.toxicWarnings ?? null,
        r.coverImageUrl ?? null,
        r.status,
        r.createdBy ?? null,
        r.createdAt,
        r.updatedAt,
        r.deletedAt ?? null,
        now,
        now,
      );
    }
  }

  async getPublishedRecipes(params?: {
    species?: RecipeSpecies;
    lifeStage?: RecipeLifeStage;
    query?: string;
  }): Promise<Recipe[]> {
    await this.ensureTables();
    let sql = `SELECT * FROM pet_recipes WHERE status = 'published' AND deleted_at IS NULL`;
    const sqlParams: any[] = [];

    if (params?.species && params.species !== 'all') {
      sql += ` AND (species = ? OR species = 'all')`;
      sqlParams.push(params.species);
    }

    if (params?.lifeStage && params.lifeStage !== 'all') {
      sql += ` AND (life_stage = ? OR life_stage = 'all')`;
      sqlParams.push(params.lifeStage);
    }

    if (params?.query && params.query.trim()) {
      const term = `%${params.query.trim().toLowerCase()}%`;
      sql += ` AND (LOWER(title) LIKE ? OR LOWER(COALESCE(description, '')) LIKE ?)`;
      sqlParams.push(term, term);
    }

    sql += ` ORDER BY updated_at DESC;`;
    const rows = await this.db.getAllAsync<any>(sql, ...sqlParams);
    return rows.map(mapLocalRowToRecipe);
  }

  async getRecipeById(id: string): Promise<Recipe | null> {
    await this.ensureTables();
    const row = await this.db.getFirstAsync<any>(
      `SELECT * FROM pet_recipes WHERE id = ? AND deleted_at IS NULL;`,
      id,
    );
    return row ? mapLocalRowToRecipe(row) : null;
  }

  async getAllRecipesAdmin(params?: {
    status?: RecipeStatus;
    query?: string;
  }): Promise<Recipe[]> {
    await this.ensureTables();
    let sql = `SELECT * FROM pet_recipes WHERE deleted_at IS NULL`;
    const sqlParams: any[] = [];

    if (params?.status) {
      sql += ` AND status = ?`;
      sqlParams.push(params.status);
    }

    if (params?.query && params.query.trim()) {
      const term = `%${params.query.trim().toLowerCase()}%`;
      sql += ` AND (LOWER(title) LIKE ? OR LOWER(COALESCE(description, '')) LIKE ?)`;
      sqlParams.push(term, term);
    }

    sql += ` ORDER BY created_at DESC;`;
    const rows = await this.db.getAllAsync<any>(sql, ...sqlParams);
    return rows.map(mapLocalRowToRecipe);
  }

  /**
   * Offline-first create recipe by Admin (queues INSERT in sync_outbox)
   */
  async createRecipe(
    input: CreateRecipeInput,
    createdBy: string | null = null,
  ): Promise<Recipe> {
    await this.ensureTables();
    const now = new Date().toISOString();
    const id = generateUUID();
    const baseSlug = input.slug?.trim() || slugify(input.title);
    const slug = `${baseSlug}-${id.slice(0, 4)}`;

    const recipe: Recipe = {
      id,
      title: input.title.trim(),
      slug,
      description: input.description?.trim() || null,
      species: input.species || 'all',
      lifeStage: input.lifeStage || 'all',
      prepTimeMinutes: Number(input.prepTimeMinutes) || 15,
      servingsBaseWeightKg: Number(input.servingsBaseWeightKg) || 5.0,
      caloriesPerServing: Number(input.caloriesPerServing) || 200,
      ingredients: input.ingredients ?? [],
      steps: input.steps ?? [],
      nutritionNotes: input.nutritionNotes?.trim() || null,
      toxicWarnings: input.toxicWarnings?.trim() || null,
      coverImageUrl: input.coverImageUrl?.trim() || null,
      status: input.status || 'draft',
      createdBy,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    const ingredientsJson = JSON.stringify(recipe.ingredients);
    const stepsJson = JSON.stringify(recipe.steps);

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `INSERT INTO pet_recipes (
          id, title, slug, description, species, life_stage,
          prep_time_minutes, servings_base_weight_kg, calories_per_serving,
          ingredients, steps, nutrition_notes, toxic_warnings,
          cover_image_url, status, created_by, created_at, updated_at,
          deleted_at, sync_status, last_synced_at, local_updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'pending_create', NULL, ?);`,
        recipe.id,
        recipe.title,
        recipe.slug,
        recipe.description,
        recipe.species,
        recipe.lifeStage,
        recipe.prepTimeMinutes,
        recipe.servingsBaseWeightKg,
        recipe.caloriesPerServing,
        ingredientsJson,
        stepsJson,
        recipe.nutritionNotes,
        recipe.toxicWarnings,
        recipe.coverImageUrl,
        recipe.status,
        recipe.createdBy,
        recipe.createdAt,
        recipe.updatedAt,
        now,
      );

      await this.outboxDao.add('pet_recipes', recipe.id, 'INSERT', {
        id: recipe.id,
        title: recipe.title,
        slug: recipe.slug,
        description: recipe.description,
        species: recipe.species,
        life_stage: recipe.lifeStage,
        prep_time_minutes: recipe.prepTimeMinutes,
        servings_base_weight_kg: recipe.servingsBaseWeightKg,
        calories_per_serving: recipe.caloriesPerServing,
        ingredients: ingredientsJson,
        steps: stepsJson,
        nutrition_notes: recipe.nutritionNotes,
        toxic_warnings: recipe.toxicWarnings,
        cover_image_url: recipe.coverImageUrl,
        status: recipe.status,
        created_by: recipe.createdBy,
        created_at: recipe.createdAt,
        updated_at: recipe.updatedAt,
      });
    });

    return recipe;
  }

  /**
   * Offline-first update recipe by Admin (queues UPDATE in sync_outbox)
   */
  async updateRecipe(id: string, input: UpdateRecipeInput): Promise<Recipe> {
    await this.ensureTables();
    const existing = await this.getRecipeById(id);
    if (!existing) {
      throw new Error('Không tìm thấy công thức để cập nhật');
    }

    const now = new Date().toISOString();
    const updated: Recipe = {
      ...existing,
      title: input.title !== undefined ? input.title.trim() : existing.title,
      slug: input.slug !== undefined ? input.slug.trim() : existing.slug,
      description:
        input.description !== undefined
          ? input.description?.trim() || null
          : existing.description,
      species: input.species !== undefined ? input.species : existing.species,
      lifeStage:
        input.lifeStage !== undefined ? input.lifeStage : existing.lifeStage,
      prepTimeMinutes:
        input.prepTimeMinutes !== undefined
          ? Number(input.prepTimeMinutes) || 15
          : existing.prepTimeMinutes,
      servingsBaseWeightKg:
        input.servingsBaseWeightKg !== undefined
          ? Number(input.servingsBaseWeightKg) || 5.0
          : existing.servingsBaseWeightKg,
      caloriesPerServing:
        input.caloriesPerServing !== undefined
          ? Number(input.caloriesPerServing) || 200
          : existing.caloriesPerServing,
      ingredients:
        input.ingredients !== undefined ? input.ingredients : existing.ingredients,
      steps: input.steps !== undefined ? input.steps : existing.steps,
      nutritionNotes:
        input.nutritionNotes !== undefined
          ? input.nutritionNotes?.trim() || null
          : existing.nutritionNotes,
      toxicWarnings:
        input.toxicWarnings !== undefined
          ? input.toxicWarnings?.trim() || null
          : existing.toxicWarnings,
      coverImageUrl:
        input.coverImageUrl !== undefined
          ? input.coverImageUrl?.trim() || null
          : existing.coverImageUrl,
      status: input.status !== undefined ? input.status : existing.status,
      updatedAt: now,
    };

    const ingredientsJson = JSON.stringify(updated.ingredients);
    const stepsJson = JSON.stringify(updated.steps);

    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE pet_recipes SET
          title = ?, slug = ?, description = ?, species = ?, life_stage = ?,
          prep_time_minutes = ?, servings_base_weight_kg = ?, calories_per_serving = ?,
          ingredients = ?, steps = ?, nutrition_notes = ?, toxic_warnings = ?,
          cover_image_url = ?, status = ?, updated_at = ?,
          local_updated_at = ?, sync_status = 'pending_update'
        WHERE id = ?;`,
        updated.title,
        updated.slug,
        updated.description,
        updated.species,
        updated.lifeStage,
        updated.prepTimeMinutes,
        updated.servingsBaseWeightKg,
        updated.caloriesPerServing,
        ingredientsJson,
        stepsJson,
        updated.nutritionNotes,
        updated.toxicWarnings,
        updated.coverImageUrl,
        updated.status,
        now,
        now,
        id,
      );

      await this.outboxDao.add('pet_recipes', id, 'UPDATE', {
        title: updated.title,
        slug: updated.slug,
        description: updated.description,
        species: updated.species,
        life_stage: updated.lifeStage,
        prep_time_minutes: updated.prepTimeMinutes,
        servings_base_weight_kg: updated.servingsBaseWeightKg,
        calories_per_serving: updated.caloriesPerServing,
        ingredients: ingredientsJson,
        steps: stepsJson,
        nutrition_notes: updated.nutritionNotes,
        toxic_warnings: updated.toxicWarnings,
        cover_image_url: updated.coverImageUrl,
        status: updated.status,
        updated_at: now,
      });
    });

    return updated;
  }

  /**
   * Offline-first soft delete recipe by Admin (queues DELETE in sync_outbox)
   */
  async deleteRecipe(id: string, queueOutbox = true): Promise<boolean> {
    await this.ensureTables();
    const now = new Date().toISOString();
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        `UPDATE pet_recipes
         SET deleted_at = ?, updated_at = ?, local_updated_at = ?, sync_status = ?
         WHERE id = ?;`,
        now,
        now,
        now,
        queueOutbox ? 'pending_delete' : 'synced',
        id,
      );

      if (queueOutbox) {
        await this.outboxDao.add('pet_recipes', id, 'DELETE', {
          id,
          deleted_at: now,
        });
      }
    });

    return true;
  }

  async markSynced(id: string): Promise<void> {
    const now = new Date().toISOString();
    await this.db.runAsync(
      `UPDATE pet_recipes SET sync_status = 'synced', last_synced_at = ? WHERE id = ?;`,
      now,
      id,
    );
  }

  /**
   * Upsert from Remote Pull (Sync Engine)
   */
  async upsertFromRemote(
    remoteRecipe: Record<string, any>,
  ): Promise<'updated' | 'inserted' | 'conflict'> {
    await this.ensureTables();
    const existing = await this.db.getFirstAsync<{
      id: string;
      sync_status: string;
      local_updated_at: string;
    }>(
      'SELECT id, sync_status, local_updated_at FROM pet_recipes WHERE id = ?;',
      remoteRecipe.id,
    );

    const now = new Date().toISOString();
    const ingredientsJson = JSON.stringify(
      safeParseJsonArray<RecipeIngredient>(remoteRecipe.ingredients),
    );
    const stepsJson = JSON.stringify(
      safeParseJsonArray<RecipeStep>(remoteRecipe.steps),
    );

    if (!existing) {
      await this.db.runAsync(
        `INSERT INTO pet_recipes (
          id, title, slug, description, species, life_stage,
          prep_time_minutes, servings_base_weight_kg, calories_per_serving,
          ingredients, steps, nutrition_notes, toxic_warnings,
          cover_image_url, status, created_by, created_at, updated_at,
          deleted_at, sync_status, last_synced_at, local_updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?, ?);`,
        remoteRecipe.id,
        remoteRecipe.title,
        remoteRecipe.slug,
        remoteRecipe.description ?? null,
        remoteRecipe.species || 'all',
        remoteRecipe.life_stage || 'all',
        Number(remoteRecipe.prep_time_minutes) || 15,
        Number(remoteRecipe.servings_base_weight_kg) || 5.0,
        Number(remoteRecipe.calories_per_serving) || 200,
        ingredientsJson,
        stepsJson,
        remoteRecipe.nutrition_notes ?? null,
        remoteRecipe.toxic_warnings ?? null,
        remoteRecipe.cover_image_url ?? null,
        remoteRecipe.status || 'draft',
        remoteRecipe.created_by ?? null,
        remoteRecipe.created_at || now,
        remoteRecipe.updated_at || now,
        remoteRecipe.deleted_at ?? null,
        now,
        now,
      );
      return 'inserted';
    }

    if (existing.sync_status !== 'synced') {
      const localTime = new Date(existing.local_updated_at).getTime();
      const remoteTime = new Date(remoteRecipe.updated_at).getTime();
      if (localTime > remoteTime) {
        return 'conflict';
      }
    }

    await this.db.runAsync(
      `UPDATE pet_recipes SET
        title = ?, slug = ?, description = ?, species = ?, life_stage = ?,
        prep_time_minutes = ?, servings_base_weight_kg = ?, calories_per_serving = ?,
        ingredients = ?, steps = ?, nutrition_notes = ?, toxic_warnings = ?,
        cover_image_url = ?, status = ?, created_by = ?, updated_at = ?, deleted_at = ?,
        sync_status = 'synced', last_synced_at = ?, local_updated_at = ?
      WHERE id = ?;`,
      remoteRecipe.title,
      remoteRecipe.slug,
      remoteRecipe.description ?? null,
      remoteRecipe.species || 'all',
      remoteRecipe.life_stage || 'all',
      Number(remoteRecipe.prep_time_minutes) || 15,
      Number(remoteRecipe.servings_base_weight_kg) || 5.0,
      Number(remoteRecipe.calories_per_serving) || 200,
      ingredientsJson,
      stepsJson,
      remoteRecipe.nutrition_notes ?? null,
      remoteRecipe.toxic_warnings ?? null,
      remoteRecipe.cover_image_url ?? null,
      remoteRecipe.status || 'draft',
      remoteRecipe.created_by ?? null,
      remoteRecipe.updated_at || now,
      remoteRecipe.deleted_at ?? null,
      now,
      now,
      remoteRecipe.id,
    );
    return 'updated';
  }
}
