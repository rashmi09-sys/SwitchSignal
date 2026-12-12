import type { RecipeId, RecipeRow } from '../../types/index.ts'
import { jobsRecipe } from './jobs.ts'
import { knowledgeRecipe } from './knowledge.ts'
import { pricingRecipe } from './pricing.ts'
import type { Recipe } from './types.ts'

export const RECIPES: Record<RecipeId, Recipe<RecipeRow>> = {
  knowledge: knowledgeRecipe as unknown as Recipe<RecipeRow>,
  jobs: jobsRecipe as unknown as Recipe<RecipeRow>,
  pricing: pricingRecipe as unknown as Recipe<RecipeRow>,
}

export const RECIPE_IDS = Object.keys(RECIPES) as RecipeId[]
