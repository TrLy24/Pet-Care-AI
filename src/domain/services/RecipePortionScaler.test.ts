/**
 * PawCare AI — Recipe Portion Scaler Unit Tests
 */
import type { Recipe } from '../entities/Recipe';
import { calculateNutrition } from './NutritionCalculator';
import {
  calculatePortionMultiplier,
  scaleRecipeIngredients,
} from './RecipePortionScaler';

const BASE_RECIPE: Recipe = {
  id: 'e1111111-1111-1111-1111-111111111111',
  title: 'Pate Ức Gà Bí Đỏ Mềm Mịn',
  slug: 'pate-uc-ga-bi-do-mem-min',
  description: 'Món pate giàu đạm dễ tiêu hóa',
  species: 'all',
  lifeStage: 'adult',
  prepTimeMinutes: 25,
  servingsBaseWeightKg: 5.0,
  caloriesPerServing: 200,
  ingredients: [
    { name: 'Ức gà phi lê', amount: 120, unit: 'g', isOptional: false },
    { name: 'Bí đỏ', amount: 50, unit: 'g', isOptional: false },
    { name: 'Dầu cá hồi', amount: 2, unit: 'ml', isOptional: true },
  ],
  steps: [{ order: 1, instruction: 'Hấp chín và xay nhuyễn' }],
  nutritionNotes: 'Giàu protein',
  toxicWarnings: 'Không nêm muối',
  coverImageUrl: null,
  status: 'published',
  createdBy: null,
  createdAt: '2026-11-16T00:00:00.000Z',
  updatedAt: '2026-11-16T00:00:00.000Z',
};

describe('RecipePortionScaler Service', () => {
  describe('calculatePortionMultiplier', () => {
    it('tính đúng hệ số tỷ lệ khi MER lớn hơn hoặc nhỏ hơn caloriesPerServing', () => {
      expect(calculatePortionMultiplier(200, 300)).toBe(1.5);
      expect(calculatePortionMultiplier(200, 100)).toBe(0.5);
      expect(calculatePortionMultiplier(200, 200)).toBe(1);
    });

    it('trả về 0 khi targetMerKcal <= 0 hoặc không hợp lệ', () => {
      expect(calculatePortionMultiplier(200, 0)).toBe(0);
      expect(calculatePortionMultiplier(200, -150)).toBe(0);
      expect(calculatePortionMultiplier(200, Number.NaN)).toBe(0);
    });

    it('trả về 1 khi caloriesPerServing <= 0 để tránh chia cho 0', () => {
      expect(calculatePortionMultiplier(0, 300)).toBe(1);
      expect(calculatePortionMultiplier(-100, 300)).toBe(1);
    });
  });

  describe('scaleRecipeIngredients', () => {
    it('quy đổi chính xác định lượng khi MER bằng 1.5x caloriesPerServing (300 vs 200 kcal)', () => {
      const scaled = scaleRecipeIngredients(BASE_RECIPE, 300);

      expect(scaled).toEqual([
        { name: 'Ức gà phi lê', amount: 180, unit: 'g', isOptional: false },
        { name: 'Bí đỏ', amount: 75, unit: 'g', isOptional: false },
        { name: 'Dầu cá hồi', amount: 3, unit: 'ml', isOptional: true },
      ]);
    });

    it('quy đổi chính xác định lượng khi MER nhỏ hơn khẩu phần chuẩn (150 vs 200 kcal -> 0.75x)', () => {
      const scaled = scaleRecipeIngredients(BASE_RECIPE, 150);

      expect(scaled).toEqual([
        { name: 'Ức gà phi lê', amount: 90, unit: 'g', isOptional: false },
        { name: 'Bí đỏ', amount: 37.5, unit: 'g', isOptional: false },
        { name: 'Dầu cá hồi', amount: 1.5, unit: 'ml', isOptional: true },
      ]);
    });

    it('làm tròn tối đa 2 chữ số thập phân với tỷ lệ lẻ (vd: 333 kcal / 200 kcal)', () => {
      const scaled = scaleRecipeIngredients(BASE_RECIPE, 333);
      // multiplier = 1.665
      // 120 * 1.665 = 199.8
      // 50 * 1.665 = 83.25
      // 2 * 1.665 = 3.33
      expect(scaled[0].amount).toBe(199.8);
      expect(scaled[1].amount).toBe(83.25);
      expect(scaled[2].amount).toBe(3.33);
    });

    it('không làm biến đổi (mutate) object recipe gốc', () => {
      const originalSnapshot = JSON.parse(JSON.stringify(BASE_RECIPE));
      const scaled = scaleRecipeIngredients(BASE_RECIPE, 400);

      expect(scaled[0].amount).toBe(240);
      expect(BASE_RECIPE).toEqual(originalSnapshot);
    });

    it('trả về định lượng 0 khi targetMerKcal <= 0', () => {
      const scaled = scaleRecipeIngredients(BASE_RECIPE, 0);
      expect(scaled.every((item) => item.amount === 0)).toBe(true);
    });

    it('giữ nguyên định lượng gốc nếu caloriesPerServing <= 0', () => {
      const invalidCaloriesRecipe: Recipe = {
        ...BASE_RECIPE,
        caloriesPerServing: 0,
      };
      const scaled = scaleRecipeIngredients(invalidCaloriesRecipe, 300);

      expect(scaled).toEqual(BASE_RECIPE.ingredients);
      expect(scaled).not.toBe(invalidCaloriesRecipe.ingredients);
    });

    it('kết hợp chính xác với kết quả MER từ NutritionCalculator cho chó 10kg trưởng thành', () => {
      const nutrition = calculateNutrition({
        species: 'dog',
        weightKg: 10,
        lifeStage: 'adult',
        isNeutered: true,
        activityLevel: 'moderate',
      });
      const scaled = scaleRecipeIngredients(BASE_RECIPE, nutrition.merKcal);
      const expectedMultiplier = nutrition.merKcal / BASE_RECIPE.caloriesPerServing;

      expect(nutrition.merKcal).toBeGreaterThan(500);
      expect(scaled[0].amount).toBe(Math.round(120 * expectedMultiplier * 100) / 100);
      expect(scaled[1].amount).toBe(Math.round(50 * expectedMultiplier * 100) / 100);
    });
  });
});
