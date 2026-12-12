/**
 * PawCare AI — Supabase Recipe Repository Implementation
 *
 * Implements RecipeRepository with Supabase queries, RLS policies,
 * local SQLite caching via RecipeDao, and offline-first outbox fallback.
 */
import { supabase } from '../remote/supabaseClient';
import { mapSupabaseError } from '../remote/supabaseErrors';
import { getDatabase } from '../local/database';
import { RecipeDao } from '../local/RecipeDao';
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
import type { RecipeRepository } from '@/domain/repositories/RecipeRepository';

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

function parseArray<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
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

function mapRowToRecipe(row: any): Recipe {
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
    ingredients: parseArray<RecipeIngredient>(row.ingredients),
    steps: parseArray<RecipeStep>(row.steps),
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

export class RecipeRepositorySupabase implements RecipeRepository {
  async getPublishedRecipes(params?: {
    species?: RecipeSpecies;
    lifeStage?: RecipeLifeStage;
    query?: string;
  }): Promise<Recipe[]> {
    try {
      let query = supabase
        .from('pet_recipes')
        .select('*')
        .eq('status', 'published')
        .is('deleted_at', null)
        .order('updated_at', { ascending: false });

      if (params?.species && params.species !== 'all') {
        query = query.or(`species.eq.${params.species},species.eq.all`);
      }

      if (params?.lifeStage && params.lifeStage !== 'all') {
        query = query.or(`life_stage.eq.${params.lifeStage},life_stage.eq.all`);
      }

      if (params?.query && params.query.trim()) {
        const term = `%${params.query.trim()}%`;
        query = query.or(`title.ilike.${term},description.ilike.${term}`);
      }

      const { data, error } = await query;
      if (error) throw new Error(mapSupabaseError(error));

      const recipes = (data || []).map(mapRowToRecipe);

      try {
        const db = await getDatabase();
        const dao = new RecipeDao(db);
        await dao.saveRecipes(recipes);
      } catch {}

      return recipes;
    } catch {
      try {
        const db = await getDatabase();
        const dao = new RecipeDao(db);
        return dao.getPublishedRecipes(params);
      } catch {
        return [];
      }
    }
  }

  async getRecipeById(id: string): Promise<Recipe | null> {
    try {
      const { data, error } = await supabase
        .from('pet_recipes')
        .select('*')
        .eq('id', id)
        .is('deleted_at', null)
        .single();

      if (error || !data) {
        throw new Error(error ? mapSupabaseError(error) : 'Not found');
      }

      const recipe = mapRowToRecipe(data);
      try {
        const db = await getDatabase();
        const dao = new RecipeDao(db);
        await dao.saveRecipes([recipe]);
      } catch {}

      return recipe;
    } catch {
      try {
        const db = await getDatabase();
        const dao = new RecipeDao(db);
        return dao.getRecipeById(id);
      } catch {
        return null;
      }
    }
  }

  async getAllRecipesAdmin(params?: {
    status?: RecipeStatus;
    query?: string;
  }): Promise<Recipe[]> {
    try {
      let query = supabase
        .from('pet_recipes')
        .select('*')
        .is('deleted_at', null)
        .order('created_at', { ascending: false });

      if (params?.status) {
        query = query.eq('status', params.status);
      }

      if (params?.query && params.query.trim()) {
        const term = `%${params.query.trim()}%`;
        query = query.or(`title.ilike.${term},description.ilike.${term}`);
      }

      const { data, error } = await query;
      if (error) throw new Error(mapSupabaseError(error));

      const recipes = (data || []).map(mapRowToRecipe);
      try {
        const db = await getDatabase();
        const dao = new RecipeDao(db);
        await dao.saveRecipes(recipes);
      } catch {}

      return recipes;
    } catch {
      try {
        const db = await getDatabase();
        const dao = new RecipeDao(db);
        return dao.getAllRecipesAdmin(params);
      } catch {
        return [];
      }
    }
  }

  async createRecipe(input: CreateRecipeInput): Promise<Recipe> {
    let createdBy: string | null = null;
    try {
      const { data } = await supabase.auth.getSession();
      createdBy = data?.session?.user?.id || null;
    } catch {}

    try {
      const baseSlug = input.slug?.trim() || slugify(input.title);
      const uniqueSlug = `${baseSlug}-${Date.now().toString().slice(-4)}`;

      const rowToInsert = {
        title: input.title.trim(),
        slug: uniqueSlug,
        description: input.description?.trim() || null,
        species: input.species || 'all',
        life_stage: input.lifeStage || 'all',
        prep_time_minutes: Number(input.prepTimeMinutes) || 15,
        servings_base_weight_kg: Number(input.servingsBaseWeightKg) || 5.0,
        calories_per_serving: Number(input.caloriesPerServing) || 200,
        ingredients: input.ingredients ?? [],
        steps: input.steps ?? [],
        nutrition_notes: input.nutritionNotes?.trim() || null,
        toxic_warnings: input.toxicWarnings?.trim() || null,
        cover_image_url: input.coverImageUrl?.trim() || null,
        status: input.status || 'draft',
        created_by: createdBy,
      };

      const { data, error } = await supabase
        .from('pet_recipes')
        .insert(rowToInsert)
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(mapSupabaseError(error));
      }

      const created = mapRowToRecipe(data);
      try {
        const db = await getDatabase();
        const dao = new RecipeDao(db);
        await dao.saveRecipes([created]);
      } catch {}

      return created;
    } catch {
      const db = await getDatabase();
      const dao = new RecipeDao(db);
      return dao.createRecipe(input, createdBy);
    }
  }

  async updateRecipe(id: string, input: UpdateRecipeInput): Promise<Recipe> {
    try {
      const updates: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };

      if (input.title !== undefined) updates.title = input.title.trim();
      if (input.slug !== undefined) updates.slug = input.slug.trim();
      if (input.description !== undefined) {
        updates.description = input.description?.trim() || null;
      }
      if (input.species !== undefined) updates.species = input.species;
      if (input.lifeStage !== undefined) updates.life_stage = input.lifeStage;
      if (input.prepTimeMinutes !== undefined) {
        updates.prep_time_minutes = Number(input.prepTimeMinutes) || 15;
      }
      if (input.servingsBaseWeightKg !== undefined) {
        updates.servings_base_weight_kg = Number(input.servingsBaseWeightKg) || 5.0;
      }
      if (input.caloriesPerServing !== undefined) {
        updates.calories_per_serving = Number(input.caloriesPerServing) || 200;
      }
      if (input.ingredients !== undefined) updates.ingredients = input.ingredients;
      if (input.steps !== undefined) updates.steps = input.steps;
      if (input.nutritionNotes !== undefined) {
        updates.nutrition_notes = input.nutritionNotes?.trim() || null;
      }
      if (input.toxicWarnings !== undefined) {
        updates.toxic_warnings = input.toxicWarnings?.trim() || null;
      }
      if (input.coverImageUrl !== undefined) {
        updates.cover_image_url = input.coverImageUrl?.trim() || null;
      }
      if (input.status !== undefined) updates.status = input.status;

      const { data, error } = await supabase
        .from('pet_recipes')
        .update(updates)
        .eq('id', id)
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(mapSupabaseError(error));
      }

      const updated = mapRowToRecipe(data);
      try {
        const db = await getDatabase();
        const dao = new RecipeDao(db);
        await dao.saveRecipes([updated]);
      } catch {}

      return updated;
    } catch {
      const db = await getDatabase();
      const dao = new RecipeDao(db);
      return dao.updateRecipe(id, input);
    }
  }

  async deleteRecipe(id: string): Promise<boolean> {
    try {
      const now = new Date().toISOString();
      const { error } = await supabase
        .from('pet_recipes')
        .update({ deleted_at: now, updated_at: now })
        .eq('id', id);

      if (error) throw new Error(mapSupabaseError(error));

      try {
        const db = await getDatabase();
        const dao = new RecipeDao(db);
        await dao.deleteRecipe(id, false);
      } catch {}

      return true;
    } catch {
      const db = await getDatabase();
      const dao = new RecipeDao(db);
      return dao.deleteRecipe(id, true);
    }
  }

  async toggleRecipeStatus(id: string, status: RecipeStatus): Promise<boolean> {
    await this.updateRecipe(id, { status });
    return true;
  }
}

export const recipeRepository = new RecipeRepositorySupabase();
