import { Router, json } from 'express';
import { authenticateFirebase, requireAppUser } from '../middleware/auth.js';
import { ApiError, notFound } from '../middleware/errors.js';
import { activatePlan, findOwnedPlanForProposal, savePlan } from '../repositories/plans.repository.js';
import { findProfile } from '../repositories/profile-weights.repository.js';
import { proposePlan } from '../services/plan-proposal.service.js';
import { readPlanId, readPlanSave, readProposalRequest } from '../validation/plans.js';

// Allow full meal descriptions and UTF-8 text while bounding the save request.
const parsePlanJson = json({ limit: 2 * 1024 * 1024, strict: false });
const parseProposalJson = json({ limit: 2 * 1024 * 1024 + 32 * 1024, strict: false });

function requireJson(req, _res, next) {
  if (req.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json.');
  }
  next();
}

export function createPlanRoutes(verifyIdToken, planProposals) {
  const routes = Router();
  const owned = [authenticateFirebase(verifyIdToken), requireAppUser];

  routes.post('/ai/plan-proposals', owned, requireJson, parseProposalJson, async (req, res, next) => {
    const { planId, ...input } = readProposalRequest(req.body);
    if (!planProposals) throw new ApiError(503, 'AI_UNAVAILABLE', 'Plan generation is unavailable.');
    const { pool } = req.app.locals;
    if (planId) {
      input.currentPlan = await findOwnedPlanForProposal(pool, req.appUser.id, planId);
      if (!input.currentPlan) return notFound(req, res, next);
    }
    const profile = await findProfile(pool, req.appUser.id);
    res.json(await proposePlan(planProposals, input, profile));
  });

  routes.post('/plans', owned, requireJson, parsePlanJson, async (req, res, next) => {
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
