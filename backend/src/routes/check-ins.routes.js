import { Router } from 'express';
import { authenticateFirebase, requireAppUser } from '../middleware/auth.js';
import { ApiError, notFound } from '../middleware/errors.js';
import { readCheckInHistory, saveTodayCheckIn } from '../repositories/check-ins.repository.js';
import { readCalendarRange } from '../validation/date-range.js';
import { isCalendarDate } from '../calendar-date.js';
import { readPlanId } from '../validation/plans.js';

function requireJson(req, _res, next) {
  if (req.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json.');
  }
  next();
}

function readAnswer(body, query) {
  if (Object.keys(query).length || typeof body?.followedPlan !== 'boolean' ||
      Object.keys(body).some((key) => key !== 'followedPlan' && key !== 'expected')) {
    throw new ApiError(422, 'VALIDATION_FAILED', 'Provide a boolean followedPlan and optional expected context.',
      { field: 'followedPlan' });
  }
  const { followedPlan, expected } = body;
  if (expected === undefined) return { followedPlan };
  if (!isCalendarDate(expected?.checkDate) || typeof expected.planId !== 'string' ||
      Object.keys(expected).length !== 2) {
    throw new ApiError(422, 'VALIDATION_FAILED', 'Provide expected.checkDate and expected.planId together.',
      { field: 'expected' });
  }
  return { followedPlan, expected: { checkDate: expected.checkDate, planId: readPlanId(expected.planId) } };
}

export function createCheckInRoutes(verifyIdToken, parseJson) {
  const routes = Router();
  const owned = [authenticateFirebase(verifyIdToken), requireAppUser];

  routes.put('/check-ins/today', owned, requireJson, parseJson, async (req, res, next) => {
    const answer = readAnswer(req.body, req.query);
    const checkIn = await saveTodayCheckIn(req.app.locals.pool, req.appUser.id, answer);
    if (!checkIn) return notFound(req, res, next);
    res.json({ checkIn });
  });

  routes.get('/check-ins', owned, async (req, res) => {
    const range = readCalendarRange(req.query);
    const checkIns = await readCheckInHistory(req.app.locals.pool, req.appUser.id, range);
    res.json({ checkIns });
  });
  return routes;
}
