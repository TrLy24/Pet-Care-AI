/**
 * PawCare AI — Domain Repository Interface: RecipeRepository
 */
import type {
  CreateRecipeInput,
  Recipe,
  RecipeLifeStage,
  RecipeSpecies,
  RecipeStatus,
  UpdateRecipeInput,
} from '../entities/Recipe';

export interface RecipeRepository {
  /** User facing: Get published, non-deleted recipes with optional filters */
  getPublishedRecipes(params?: {
    species?: RecipeSpecies;
    lifeStage?: RecipeLifeStage;
    query?: string;
  }): Promise<Recipe[]>;

  /** User/Admin facing: Get recipe detail by ID */
  getRecipeById(id: string): Promise<Recipe | null>;

  /** Admin facing: Get all recipes regardless of status */
  getAllRecipesAdmin(params?: {
    status?: RecipeStatus;
    query?: string;
  }): Promise<Recipe[]>;

  /** Admin facing: Create a new recipe */
  createRecipe(input: CreateRecipeInput): Promise<Recipe>;

  /** Admin facing: Update an existing recipe */
  updateRecipe(id: string, input: UpdateRecipeInput): Promise<Recipe>;

  /** Admin facing: Soft-delete a recipe */
  deleteRecipe(id: string): Promise<boolean>;

  /** Admin facing: Quick toggle recipe status */
  toggleRecipeStatus(id: string, status: RecipeStatus): Promise<boolean>;
}
