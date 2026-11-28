import { Router, json } from 'express';
import { createAiRateLimit, enforceAiRateLimit } from '../middleware/ai-rate-limit.js';
import { authenticateFirebase, requireAppUser } from '../middleware/auth.js';
import { ApiError, notFound } from '../middleware/errors.js';
import { requireJson } from '../middleware/require-json.js';
import {
  activatePlan, deletePlan, findOwnedPlan, listOwnedPlans, renamePlan, savePlan,
} from '../repositories/plans.repository.js';
import { findProfile } from '../repositories/profile-weights.repository.js';
import { proposePlan } from '../services/plan-proposal.service.js';
import { readPlanId, readPlanRename, readPlanSave, readProposalRequest } from '../validation/plans.js';

// Allow full meal descriptions and UTF-8 text while bounding the save request.
const parsePlanJson = json({ limit: 2 * 1024 * 1024, strict: false });
const parseProposalJson = json({ limit: 2 * 1024 * 1024 + 32 * 1024, strict: false });
const parseRenameJson = json({ limit: 4 * 1024, strict: false });

export function createPlanRoutes(verifyIdToken, planProposals) {
  const routes = Router();
  const limit = createAiRateLimit();
  const owned = [authenticateFirebase(verifyIdToken), requireAppUser];

  routes.post('/ai/plan-proposals', owned, requireJson, parseProposalJson, async (req, res, next) => {
    const { planId, ...input } = readProposalRequest(req.body);
    if (!planProposals) throw new ApiError(503, 'AI_UNAVAILABLE', 'Plan generation is unavailable.');
    const { pool } = req.app.locals;
    if (planId) {
      const startingPlan = await findOwnedPlan(pool, req.appUser.id, planId);
      if (!startingPlan) return notFound(req, res, next);
      const { title, days } = startingPlan;
      input.currentPlan = { title, days };
    }
    enforceAiRateLimit(limit, 'plan', req.appUser.id, res);
    const profile = await findProfile(pool, req.appUser.id);
    res.json(await proposePlan(planProposals, input, profile));
  });

  routes.get('/plans', owned, async (req, res) => {
    const { beforeId } = req.query;
    if (beforeId !== undefined && typeof beforeId !== 'string') {
      throw new ApiError(422, 'VALIDATION_FAILED', 'The request contains an invalid value.', { field: 'beforeId' });
    }
    const cursor = beforeId === undefined ? null : readPlanId(beforeId);
    res.json(await listOwnedPlans(req.app.locals.pool, req.appUser.id, cursor));
  });

  routes.get('/plans/:id', owned, async (req, res, next) => {
    const plan = await findOwnedPlan(req.app.locals.pool, req.appUser.id, readPlanId(req.params.id));
    if (!plan) return notFound(req, res, next);
    res.json({ plan });
  });

  routes.post('/plans', owned, requireJson, parsePlanJson, async (req, res, next) => {
    const result = await savePlan(req.app.locals.pool, req.appUser.id, readPlanSave(req.body));
    if (!result) return notFound(req, res, next);
    res.status(result.created ? 201 : 200).json({ plan: result.plan });
  });

  routes.patch('/plans/:id', owned, requireJson, parseRenameJson, async (req, res, next) => {
    const id = readPlanId(req.params.id);
    const plan = await renamePlan(req.app.locals.pool, req.appUser.id, id, readPlanRename(req.body));
    if (!plan) return notFound(req, res, next);
    res.json({ plan });
  });

  routes.delete('/plans/:id', owned, async (req, res, next) => {
    const deleted = await deletePlan(req.app.locals.pool, req.appUser.id, readPlanId(req.params.id));
    if (!deleted) return notFound(req, res, next);
    res.json(deleted);
  });

  routes.post('/plans/:id/activate', owned, async (req, res, next) => {
    const plan = await activatePlan(req.app.locals.pool, req.appUser.id, readPlanId(req.params.id));
    if (!plan) return notFound(req, res, next);
    res.json({ plan });
  });

  return routes;
}
