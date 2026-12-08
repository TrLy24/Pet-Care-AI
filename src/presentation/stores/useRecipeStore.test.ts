/**
 * PawCare AI — useRecipeStore Unit Tests
 */
import type { Recipe } from '@/domain/entities/Recipe';
import { recipeRepository } from '@/di/container';
import { useRecipeStore } from './useRecipeStore';

jest.mock('@/di/container', () => ({
  recipeRepository: {
    getPublishedRecipes: jest.fn(),
    getRecipeById: jest.fn(),
    getAllRecipesAdmin: jest.fn(),
    createRecipe: jest.fn(),
    updateRecipe: jest.fn(),
    deleteRecipe: jest.fn(),
    toggleRecipeStatus: jest.fn(),
  },
}));

const MOCK_RECIPE: Recipe = {
  id: 'e1111111-1111-1111-1111-111111111111',
  title: 'Pate Ức Gà Bí Đỏ',
  slug: 'pate-uc-ga-bi-do',
  description: 'Mềm mịn dễ tiêu',
  species: 'dog',
  lifeStage: 'adult',
  prepTimeMinutes: 20,
  servingsBaseWeightKg: 5,
  caloriesPerServing: 200,
  ingredients: [{ name: 'Ức gà', amount: 120, unit: 'g' }],
  steps: [{ order: 1, instruction: 'Hấp chín' }],
  nutritionNotes: null,
  toxicWarnings: null,
  coverImageUrl: null,
  status: 'published',
  createdBy: null,
  createdAt: '2026-11-16T00:00:00.000Z',
  updatedAt: '2026-11-16T00:00:00.000Z',
};

describe('useRecipeStore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useRecipeStore.setState({
      recipes: [],
      selectedSpecies: 'all',
      selectedLifeStage: 'all',
      searchQuery: '',
      currentRecipe: null,
      isLoading: false,
      error: null,
      adminRecipes: [],
      adminStatusFilter: 'all',
      adminSearch: '',
      isAdminLoading: false,
    });
  });

  it('fetchPublishedRecipes tải danh sách công thức với bộ lọc hiện tại', async () => {
    (recipeRepository.getPublishedRecipes as jest.Mock).mockResolvedValue([MOCK_RECIPE]);
    useRecipeStore.setState({ selectedSpecies: 'dog', selectedLifeStage: 'adult', searchQuery: 'Gà' });

    await useRecipeStore.getState().fetchPublishedRecipes();

    expect(recipeRepository.getPublishedRecipes).toHaveBeenCalledWith({
      species: 'dog',
      lifeStage: 'adult',
      query: 'Gà',
    });
    expect(useRecipeStore.getState().recipes).toEqual([MOCK_RECIPE]);
    expect(useRecipeStore.getState().isLoading).toBe(false);
  });

  it('selectRecipeById cập nhật currentRecipe', async () => {
    (recipeRepository.getRecipeById as jest.Mock).mockResolvedValue(MOCK_RECIPE);

    const result = await useRecipeStore.getState().selectRecipeById(MOCK_RECIPE.id);

    expect(result).toEqual(MOCK_RECIPE);
    expect(useRecipeStore.getState().currentRecipe).toEqual(MOCK_RECIPE);
  });

  it('createRecipe, toggleRecipeStatus và deleteRecipe cập nhật adminRecipes', async () => {
    (recipeRepository.createRecipe as jest.Mock).mockResolvedValue(MOCK_RECIPE);
    (recipeRepository.toggleRecipeStatus as jest.Mock).mockResolvedValue(true);
    (recipeRepository.deleteRecipe as jest.Mock).mockResolvedValue(true);
    (recipeRepository.getPublishedRecipes as jest.Mock).mockResolvedValue([]);

    await useRecipeStore.getState().createRecipe({
      title: MOCK_RECIPE.title,
      species: 'dog',
      lifeStage: 'adult',
      caloriesPerServing: 200,
      ingredients: MOCK_RECIPE.ingredients,
      steps: MOCK_RECIPE.steps,
      status: 'published',
    });
    expect(useRecipeStore.getState().adminRecipes).toHaveLength(1);

    await useRecipeStore.getState().toggleRecipeStatus(MOCK_RECIPE.id, 'hidden');
    expect(useRecipeStore.getState().adminRecipes[0].status).toBe('hidden');

    const deleted = await useRecipeStore.getState().deleteRecipe(MOCK_RECIPE.id);
    expect(deleted).toBe(true);
    expect(useRecipeStore.getState().adminRecipes).toHaveLength(0);
  });
});
