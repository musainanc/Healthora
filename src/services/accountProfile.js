export function checkProfileResponse(response, userId) {
  if (!response || typeof response.onboardingComplete !== "boolean" || (
    response.onboardingComplete ? response.profile?.userId !== userId : response.profile !== null
  )) {
    throw new Error("Unexpected profile response");
  }
}

export function profileUpdate(profile, { exclusions, ...fields }) {
  const { birthDate, heightCm, activityLevel, sexForCalculation, goalType, targetWeightKg } = profile;
  let { dietaryPreferences } = profile;
  if (exclusions !== undefined) {
    const legacyList = Array.isArray(dietaryPreferences);
    const previous = legacyList ? dietaryPreferences : dietaryPreferences?.exclusions;
    const otherEntries = Array.isArray(previous) ? previous.filter((item) => typeof item !== "string") : [];
    const updated = [...otherEntries, ...exclusions];
    if (legacyList) {
      dietaryPreferences = updated;
    } else {
      const preferences = { ...dietaryPreferences };
      if (updated.length) preferences.exclusions = updated;
      else delete preferences.exclusions;
      dietaryPreferences = preferences;
    }
  }
  return { birthDate, heightCm, activityLevel, sexForCalculation, goalType, targetWeightKg, dietaryPreferences, ...fields };
}
