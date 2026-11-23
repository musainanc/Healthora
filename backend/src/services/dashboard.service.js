import { readCalendar } from '../repositories/calendar.repository.js';
import { findActivePlan } from '../repositories/plans.repository.js';
import { findLatestWeight, findProfile } from '../repositories/profile-weights.repository.js';
import { readProgress } from '../repositories/progress.repository.js';
import { calculateHealthMetricsOnDate } from './health-metrics.service.js';
import { calculateWeightProgress } from './weight-progress.service.js';

export async function readDashboard(pool, userId) {
  const client = await pool.connect();
  let discardClient = false;
  try {
    // Keep plan activation and other concurrent writes from splitting the dashboard across snapshots.
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const progress = await readProgress(client, userId);
    const { checkDate, todayStatus, streakCount, goalType, targetWeightKg, goalStartWeightKg } = progress;
    const { profile, onboardingComplete, currentWeightKg } = await findProfile(client, userId);
    const latestWeight = await findLatestWeight(client, userId);
    const activePlan = await findActivePlan(client, userId);
    const { days: [today] } = await readCalendar(client, userId, { from: checkDate, to: checkDate });

    const dashboard = {
      profile,
      onboardingComplete,
      latestWeight,
      metrics: { currentWeightKg, ...calculateHealthMetricsOnDate(profile, currentWeightKg, checkDate) },
      goal: goalType === null && targetWeightKg === null ? null : {
        goalType,
        targetWeightKg,
        goalStartedAt: profile.goalStartedAt,
        goalStartWeightKg,
        ...calculateWeightProgress(progress),
      },
      activePlan,
      today,
      adherence: { checkDate, todayStatus, streakCount },
    };
    await client.query('COMMIT');
    return dashboard;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      discardClient = true;
    }
    throw error;
  } finally {
    client.release(discardClient);
  }
}
