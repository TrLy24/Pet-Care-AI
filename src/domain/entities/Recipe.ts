/**
 * PawCare AI — Domain Entity: Recipe (Pet Cooking Recipes)
 */

export type RecipeSpecies = 'all' | 'dog' | 'cat';

export type RecipeLifeStage = 'all' | 'puppy_kitten' | 'adult' | 'senior';

export type RecipeStatus = 'draft' | 'published' | 'hidden';

export interface RecipeIngredient {
  name: string;
  amount: number;
  unit: string;
  isOptional?: boolean;
}

export interface RecipeStep {
  order: number;
  instruction: string;
}

export interface Recipe {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  species: RecipeSpecies;
  lifeStage: RecipeLifeStage;
  prepTimeMinutes: number;
  servingsBaseWeightKg: number;
  caloriesPerServing: number;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  nutritionNotes: string | null;
  toxicWarnings: string | null;
  coverImageUrl: string | null;
  status: RecipeStatus;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface CreateRecipeInput {
  title: string;
  slug?: string;
  description?: string | null;
  species: RecipeSpecies;
  lifeStage: RecipeLifeStage;
  prepTimeMinutes?: number;
  servingsBaseWeightKg?: number;
  caloriesPerServing: number;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  nutritionNotes?: string | null;
  toxicWarnings?: string | null;
  coverImageUrl?: string | null;
  status?: RecipeStatus;
}

export interface UpdateRecipeInput {
  title?: string;
  slug?: string;
  description?: string | null;
  species?: RecipeSpecies;
  lifeStage?: RecipeLifeStage;
  prepTimeMinutes?: number;
  servingsBaseWeightKg?: number;
  caloriesPerServing?: number;
  ingredients?: RecipeIngredient[];
  steps?: RecipeStep[];
  nutritionNotes?: string | null;
  toxicWarnings?: string | null;
  coverImageUrl?: string | null;
  status?: RecipeStatus;
}
