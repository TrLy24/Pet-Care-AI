/**
 * PawCare AI — Recipe Store (Zustand)
 *
 * Manages Pet Cooking Recipes for both Client users and Admin Portal.
 */
import { create } from 'zustand';
import type {
  CreateRecipeInput,
  Recipe,
  RecipeLifeStage,
  RecipeSpecies,
  RecipeStatus,
  UpdateRecipeInput,
} from '@/domain/entities/Recipe';
import { recipeRepository } from '@/di/container';

interface RecipeState {
  // Client states
  recipes: Recipe[];
  selectedSpecies: RecipeSpecies;
  selectedLifeStage: RecipeLifeStage;
  searchQuery: string;
  currentRecipe: Recipe | null;
  isLoading: boolean;
  error: string | null;

  // Admin states
  adminRecipes: Recipe[];
  adminStatusFilter: RecipeStatus | 'all';
  adminSearch: string;
  isAdminLoading: boolean;

  // Client actions
  fetchPublishedRecipes: () => Promise<void>;
  selectRecipeById: (id: string) => Promise<Recipe | null>;
  setSelectedSpecies: (species: RecipeSpecies) => void;
  setSelectedLifeStage: (lifeStage: RecipeLifeStage) => void;
  setSearchQuery: (query: string) => void;

  // Admin actions
  fetchAdminRecipes: () => Promise<void>;
  setAdminStatusFilter: (status: RecipeStatus | 'all') => void;
  setAdminSearch: (query: string) => void;
  createRecipe: (input: CreateRecipeInput) => Promise<Recipe>;
  updateRecipe: (id: string, input: UpdateRecipeInput) => Promise<Recipe>;
  deleteRecipe: (id: string) => Promise<boolean>;
  toggleRecipeStatus: (id: string, status: RecipeStatus) => Promise<boolean>;
}

export const useRecipeStore = create<RecipeState>((set, get) => ({
  // Client initial states
  recipes: [],
  selectedSpecies: 'all',
  selectedLifeStage: 'all',
  searchQuery: '',
  currentRecipe: null,
  isLoading: false,
  error: null,

  // Admin initial states
  adminRecipes: [],
  adminStatusFilter: 'all',
  adminSearch: '',
  isAdminLoading: false,

  // Client actions
  fetchPublishedRecipes: async () => {
    try {
      set({ isLoading: true, error: null });
      const { selectedSpecies, selectedLifeStage, searchQuery } = get();
      const fetched = await recipeRepository.getPublishedRecipes({
        species: selectedSpecies,
        lifeStage: selectedLifeStage,
        query: searchQuery,
      });
      set({ recipes: fetched, isLoading: false });
    } catch (e: any) {
      set({
        isLoading: false,
        error: e?.message || 'Không thể tải danh sách công thức nấu ăn',
      });
    }
  },

  selectRecipeById: async (id: string) => {
    try {
      set({ isLoading: true, error: null });
      const recipe = await recipeRepository.getRecipeById(id);
      set({ currentRecipe: recipe, isLoading: false });
      return recipe;
    } catch (e: any) {
      set({
        isLoading: false,
        error: e?.message || 'Không thể tải chi tiết công thức',
      });
      return null;
    }
  },

  setSelectedSpecies: (species) => {
    set({ selectedSpecies: species });
    void get().fetchPublishedRecipes();
  },

  setSelectedLifeStage: (lifeStage) => {
    set({ selectedLifeStage: lifeStage });
    void get().fetchPublishedRecipes();
  },

  setSearchQuery: (query) => {
    set({ searchQuery: query });
    void get().fetchPublishedRecipes();
  },

  // Admin actions
  fetchAdminRecipes: async () => {
    try {
      set({ isAdminLoading: true });
      const { adminStatusFilter, adminSearch } = get();
      const items = await recipeRepository.getAllRecipesAdmin({
        status: adminStatusFilter === 'all' ? undefined : adminStatusFilter,
        query: adminSearch,
      });
      set({ adminRecipes: items, isAdminLoading: false });
    } catch {
      set({ isAdminLoading: false });
    }
  },

  setAdminStatusFilter: (status) => {
    set({ adminStatusFilter: status });
    void get().fetchAdminRecipes();
  },

  setAdminSearch: (query) => {
    set({ adminSearch: query });
    void get().fetchAdminRecipes();
  },

  createRecipe: async (input) => {
    const created = await recipeRepository.createRecipe(input);
    set({ adminRecipes: [created, ...get().adminRecipes] });
    if (created.status === 'published') {
      void get().fetchPublishedRecipes();
    }
    return created;
  },

  updateRecipe: async (id, input) => {
    const updated = await recipeRepository.updateRecipe(id, input);
    set({
      adminRecipes: get().adminRecipes.map((r) => (r.id === id ? updated : r)),
      currentRecipe: get().currentRecipe?.id === id ? updated : get().currentRecipe,
    });
    void get().fetchPublishedRecipes();
    return updated;
  },

  deleteRecipe: async (id) => {
    const ok = await recipeRepository.deleteRecipe(id);
    if (ok) {
      set({
        adminRecipes: get().adminRecipes.filter((r) => r.id !== id),
        recipes: get().recipes.filter((r) => r.id !== id),
        currentRecipe: get().currentRecipe?.id === id ? null : get().currentRecipe,
      });
    }
    return ok;
  },

  toggleRecipeStatus: async (id, status) => {
    const ok = await recipeRepository.toggleRecipeStatus(id, status);
    if (ok) {
      set({
        adminRecipes: get().adminRecipes.map((r) =>
          r.id === id ? { ...r, status } : r,
        ),
      });
      void get().fetchPublishedRecipes();
    }
    return ok;
  },
}));
