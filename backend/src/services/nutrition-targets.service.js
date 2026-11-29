// Daily energy and macronutrient targets for meal plans and chat, derived from the user's weight,
// height, goal, activity and the H4 energy target. Educational product defaults that follow common
// guidance:
// - Protein is set per kilogram of body weight, never as a share of energy, so a high energy target
//   does not inflate it. The RDA is 0.8 g/kg. Adults in an energy deficit keep lean mass better
//   with about 1.2 to 1.6 g/kg, and the benefit for muscle gain levels off near 1.6 g/kg (Morton et
//   al., 2018; ISSN position stand, 2017). Very active users get 0.2 g/kg more when losing or gaining.
// - Above a BMI of 25, protein uses the weight at BMI 25, a common adjustment that keeps targets for
//   people with obesity realistic.
// - Fat is 25 to 35 percent of energy, within the IOM acceptable range of 20 to 35 percent.
// - Carbohydrates supply the remaining energy, at least 130 g/day (the RDA) and at most 65 percent.
// - Protein stays at or below 35 percent of energy, the upper acceptable range.

const proteinBands = {
  weight_loss: { min: 1.2, target: 1.4, max: 1.6 },
  maintenance: { min: 1.0, target: 1.2, max: 1.4 },
  weight_gain: { min: 1.4, target: 1.6, max: 1.8 },
};
const activeMaintenance = { min: 1.2, target: 1.4, max: 1.6 };
const moderatelyOrMoreActive = new Set(['moderately_active', 'very_active', 'extremely_active']);
const veryActive = new Set(['very_active', 'extremely_active']);
const veryActiveBonus = 0.2;
const referenceBmi = 25;
const fatShare = { min: 0.25, target: 0.3, max: 0.35 };
const maxProteinShare = 0.35;
const maxCarbShare = 0.65;
const minCarbsG = 130;
const energyBand = 0.05;

const round = (value) => Math.round(value);
const roundTenth = (value) => Math.round(value * 10) / 10;
const positive = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;

function proteinBand(goalType, activityLevel) {
  if (goalType === 'weight_loss' || goalType === 'weight_gain') {
    const band = proteinBands[goalType];
    const bonus = veryActive.has(activityLevel) ? veryActiveBonus : 0;
    return { min: roundTenth(band.min + bonus), target: roundTenth(band.target + bonus), max: roundTenth(band.max + bonus) };
  }
  return moderatelyOrMoreActive.has(activityLevel) ? activeMaintenance : proteinBands.maintenance;
}

function referenceWeight(weightKg, heightCm) {
  if (!positive(heightCm)) return weightKg;
  const atReferenceBmi = referenceBmi * (heightCm / 100) ** 2;
  return weightKg > atReferenceBmi ? Math.round(atReferenceBmi * 100) / 100 : weightKg;
}

const range = (min, target, max) => ({ min: round(min), target: round(target), max: round(max) });

export function calculateNutritionTargets(profile, weightKg, targetKcalPerDay) {
  if (!positive(weightKg)) return null;
  const { goalType, activityLevel, heightCm } = profile ?? {};
  const perKg = proteinBand(goalType, activityLevel);
  const referenceWeightKg = referenceWeight(weightKg, heightCm);
  let protein = { min: perKg.min * referenceWeightKg, target: perKg.target * referenceWeightKg, max: perKg.max * referenceWeightKg };
  const base = { goalType: proteinBands[goalType] ? goalType : 'maintenance', referenceWeightKg, proteinGPerKg: perKg };
  if (!positive(targetKcalPerDay)) {
    return { ...base, energyKcal: null, proteinG: range(protein.min, protein.target, protein.max), fatG: null, carbsG: null };
  }

  const kcal = targetKcalPerDay;
  const proteinCap = kcal * maxProteinShare / 4;
  protein = { min: Math.min(protein.min, proteinCap), target: Math.min(protein.target, proteinCap), max: Math.min(protein.max, proteinCap) };
  const fat = { min: kcal * fatShare.min / 9, target: kcal * fatShare.target / 9, max: kcal * fatShare.max / 9 };
  // Carbohydrates take the rest. Below the 130 g floor, fat moves toward its minimum first, then
  // protein toward its minimum.
  const carbsFor = () => (kcal - 4 * protein.target - 9 * fat.target) / 4;
  if (carbsFor() < minCarbsG) fat.target = Math.max(fat.min, (kcal - 4 * protein.target - 4 * minCarbsG) / 9);
  if (carbsFor() < minCarbsG) protein.target = Math.max(protein.min, (kcal - 9 * fat.target - 4 * minCarbsG) / 4);
  const carbsTarget = Math.max(0, carbsFor());
  const carbs = {
    min: Math.min(carbsTarget, Math.max(minCarbsG, (kcal - 4 * protein.max - 9 * fat.max) / 4)),
    target: carbsTarget,
    max: Math.max(carbsTarget, Math.min(kcal * maxCarbShare / 4, (kcal - 4 * protein.min - 9 * fat.min) / 4)),
  };
  return {
    ...base,
    energyKcal: range(kcal * (1 - energyBand), kcal, kcal * (1 + energyBand)),
    proteinG: range(protein.min, protein.target, protein.max),
    fatG: range(fat.min, fat.target, fat.max),
    carbsG: range(carbs.min, carbs.target, carbs.max),
  };
}

// Generated days are checked against the targets with some tolerance, because estimates per meal
// vary. Protein uses its gram range. Fat is checked as a share of the day's own energy, so a
// request for a lighter or heavier day still passes when its balance is sound.
const proteinTolerance = { below: 0.85, above: 1.15 };
const fatShareBand = [0.2, 0.4];

export function plausibleDayMacros(meals, targets) {
  if (!targets?.proteinG) return true;
  if (meals.some(({ proteinG, carbsG, fatG }) => [proteinG, carbsG, fatG].some((value) => value === null))) return true;
  const sum = (field) => meals.reduce((total, meal) => total + meal[field], 0);
  const protein = sum('proteinG');
  if (protein < targets.proteinG.min * proteinTolerance.below || protein > targets.proteinG.max * proteinTolerance.above) return false;
  const energy = 4 * protein + 4 * sum('carbsG') + 9 * sum('fatG');
  if (!targets.fatG || energy <= 0) return true;
  const share = 9 * sum('fatG') / energy;
  return share >= fatShareBand[0] && share <= fatShareBand[1];
}
