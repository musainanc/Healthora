function differenceInHundredths(leftKg, rightKg) {
  return Math.round(leftKg * 100) - Math.round(rightKg * 100);
}

export function calculateWeightProgress({ currentWeightKg, goalType, targetWeightKg, goalStartWeightKg }) {
  const weightChangeKg = currentWeightKg === null || goalStartWeightKg === null
    ? null
    : differenceInHundredths(currentWeightKg, goalStartWeightKg) / 100;
  let remaining = null;
  if (currentWeightKg !== null && targetWeightKg !== null) {
    const difference = differenceInHundredths(currentWeightKg, targetWeightKg);
    switch (goalType) {
      case 'weight_loss':
        remaining = Math.max(0, difference);
        break;
      case 'weight_gain':
        remaining = Math.max(0, -difference);
        break;
      case 'maintenance':
        remaining = Math.abs(difference);
        break;
    }
  }
  return {
    weightChangeKg,
    remainingWeightKg: remaining === null ? null : remaining / 100,
    goalReached: remaining === null ? null : remaining === 0,
  };
}
