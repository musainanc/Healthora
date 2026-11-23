import { ApiError } from '../middleware/errors.js';
import { normalizeNutritionText } from './nutrition-retrieval.service.js';

// Constrained proposals use exact meal titles with a server-owned ingredient list.
const ingredients = {
  apple: ['apple', 'elma'],
  banana: ['banana', 'muz'],
  rice: ['rice', 'pirinç'],
  lentils: ['lentils', 'mercimek'],
  broccoli: ['broccoli', 'brokoli'],
  carrots: ['carrot', 'carrots', 'havuç'],
  chickpeas: ['chickpeas', 'nohut'],
  potatoes: ['potato', 'potatoes', 'patates'],
  chicken: ['chicken', 'tavuk'],
};
const meals = [
  ['Apple', 'Elma', ['apple']],
  ['Banana', 'Muz', ['banana']],
  ['Rice and lentils', 'Pirinç ve mercimek', ['rice', 'lentils']],
  ['Lentils and carrots', 'Mercimek ve havuç', ['lentils', 'carrots']],
  ['Chickpeas and carrots', 'Nohut ve havuç', ['chickpeas', 'carrots']],
  ['Potatoes and broccoli', 'Patates ve brokoli', ['potatoes', 'broccoli']],
  ['Chicken and rice', 'Tavuk ve pirinç', ['chicken', 'rice']],
];
const diets = ['vegetarian', 'vegan', 'vejetaryen'];

function unverified() {
  throw new ApiError(422, 'PLAN_DIET_UNVERIFIED', 'The plan could not be verified against your dietary preferences.');
}

function terms(values) {
  if (!Array.isArray(values) || values.some((value) => typeof value !== 'string')) unverified();
  return values.map((value) => normalizeNutritionText(value.trim()));
}

export function allowedPlanMeals(preferences, extraDiet) {
  const diet = Array.isArray(preferences) ? { exclusions: preferences } : preferences ?? {};
  if (typeof diet !== 'object' ||
      Object.keys(diet).some((key) => !['preferences', 'restrictions', 'allergies', 'exclusions', 'excludedFoods'].includes(key))) unverified();
  const restrictions = [...terms(diet.preferences ?? []), ...terms(diet.restrictions ?? [])];
  if (extraDiet) restrictions.push(extraDiet);
  if (restrictions.some((term) => !diets.includes(term))) unverified();

  // Ingredient lists cannot establish cross-contact safety for food allergies.
  if (terms(diet.allergies ?? []).length) unverified();
  const exclusions = [...terms(diet.exclusions ?? []), ...terms(diet.excludedFoods ?? [])];
  const excluded = exclusions.map((term) => Object.keys(ingredients).find(
    (ingredient) => ingredients[ingredient].some((alias) => normalizeNutritionText(alias) === term),
  ));
  if (excluded.includes(undefined)) unverified();
  if (!restrictions.length && !excluded.length) return null;
  const allowed = meals.filter(([, , items]) => !(restrictions.length && items.includes('chicken')) &&
    items.every((item) => !excluded.includes(item))).flatMap(([english, turkish]) => [english, turkish]);
  if (!allowed.length) unverified();
  return allowed;
}

export function verifyPlanDiet(plan, allowedMeals) {
  if (allowedMeals && plan.days.some(({ meals: entries }) => entries.some(
    ({ title, description, portionDescription }) => !allowedMeals.includes(title) || description || portionDescription,
  ))) unverified();
}
