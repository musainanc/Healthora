import { Router, json } from 'express';
import { authenticateFirebase, requireAppUser } from '../middleware/auth.js';
import { ApiError, notFound } from '../middleware/errors.js';
import { activatePlan, savePlan } from '../repositories/plans.repository.js';
import { readPlanId, readPlanSave } from '../validation/plans.js';

// Allow full meal descriptions and UTF-8 text while bounding the save request.
const parsePlanJson = json({ limit: 2 * 1024 * 1024, strict: false });

export function createPlanRoutes(verifyIdToken) {
  const routes = Router();
  const owned = [authenticateFirebase(verifyIdToken), requireAppUser];

  routes.post('/plans', owned, (req, _res, next) => {
    if (req.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json.');
    }
    next();
  }, parsePlanJson, async (req, res, next) => {
    const result = await savePlan(req.app.locals.pool, req.appUser.id, readPlanSave(req.body));
    if (!result) return notFound(req, res, next);
    res.status(result.created ? 201 : 200).json({ plan: result.plan });
  });

  routes.post('/plans/:id/activate', owned, async (req, res, next) => {
    const plan = await activatePlan(req.app.locals.pool, req.appUser.id, readPlanId(req.params.id));
    if (!plan) return notFound(req, res, next);
    res.json({ plan });
  });

  return routes;
}
