/**
 * PawCare AI — Pure Recipe Portion Scaler Service
 *
 * Clean Architecture: Domain Layer (Pure TypeScript, Zero Framework Dependencies).
 * Scales recipe ingredient amounts proportionally based on the pet's target MER
 * (Maintenance Energy Requirement) compared to the recipe's caloriesPerServing.
 */
import type { Recipe, RecipeIngredient } from '../entities/Recipe';

/**
 * Round a scaled ingredient amount to at most 2 decimal places
 * so small quantities (e.g. 0.25 ml, 1.5 g) remain accurate without float noise.
 */
function roundAmount(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Calculate the scaling multiplier for a recipe given a pet's target MER (kcal).
 * Returns 1 when caloriesPerServing is invalid (<= 0), and 0 when targetMerKcal <= 0.
 */
export function calculatePortionMultiplier(
  caloriesPerServing: number,
  targetMerKcal: number,
): number {
  if (!Number.isFinite(caloriesPerServing) || caloriesPerServing <= 0) {
    return 1;
  }
  if (!Number.isFinite(targetMerKcal) || targetMerKcal <= 0) {
    return 0;
  }
  return targetMerKcal / caloriesPerServing;
}

/**
 * Scale every ingredient in a recipe proportionally to match `targetMerKcal`.
 * Pure function: never mutates the input `recipe` or its `ingredients` array.
 */
export function scaleRecipeIngredients(
  recipe: Recipe,
  targetMerKcal: number,
): RecipeIngredient[] {
  if (!recipe || !Array.isArray(recipe.ingredients)) {
    return [];
  }

  const multiplier = calculatePortionMultiplier(
    recipe.caloriesPerServing,
    targetMerKcal,
  );

  return recipe.ingredients.map((ingredient) => {
    const safeAmount =
      Number.isFinite(ingredient.amount) && ingredient.amount > 0
        ? ingredient.amount
        : 0;

    return {
      ...ingredient,
      amount: roundAmount(safeAmount * multiplier),
    };
  });
}
