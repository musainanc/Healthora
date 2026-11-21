import { Router } from 'express';
import { authenticateFirebase, requireAppUser } from '../middleware/auth.js';
import { ApiError, notFound } from '../middleware/errors.js';
import {
  addWeight, editWeight, findProfile, listWeights, removeWeight, saveProfile,
} from '../repositories/profile-weights.repository.js';
import { readProfile, readWeight, readWeightId } from '../validation/profile-weights.js';

function handleWeightWriteError(error, _req, _res, next) {
  if (error.code === '23514' && error.constraint === 'weight_measurements_measured_at_check') {
    return next(new ApiError(422, 'VALIDATION_FAILED', 'The request contains an invalid value.', { field: 'measuredAt' }));
  }
  next(error);
}

export function createProfileWeightRoutes(verifyIdToken, parseJson) {
  const routes = Router();
  const authenticate = authenticateFirebase(verifyIdToken);
  const owned = [authenticate, requireAppUser];

  routes.get('/profile', owned, async (req, res) => {
    res.json(await findProfile(req.app.locals.pool, req.appUser.id));
  });
  routes.put('/profile', owned, parseJson, async (req, res) => {
    res.json(await saveProfile(req.app.locals.pool, req.appUser.id, readProfile(req.body)));
  });

  routes.get('/weights', owned, async (req, res) => {
    res.json(await listWeights(req.app.locals.pool, req.appUser.id));
  });
  routes.post('/weights', owned, parseJson, async (req, res) => {
    const weight = await addWeight(req.app.locals.pool, req.appUser.id, readWeight(req.body, { partial: false }));
    res.status(201).json({ weight });
  }, handleWeightWriteError);
  routes.patch('/weights/:id', owned, parseJson, async (req, res, next) => {
    const id = readWeightId(req.params.id);
    const weight = await editWeight(req.app.locals.pool, req.appUser.id, id, readWeight(req.body, { partial: true }));
    if (!weight) return notFound(req, res, next);
    res.json({ weight });
  }, handleWeightWriteError);
  routes.delete('/weights/:id', owned, async (req, res, next) => {
    const result = await removeWeight(req.app.locals.pool, req.appUser.id, readWeightId(req.params.id));
    if (!result) return notFound(req, res, next);
    res.json(result);
  });

  return routes;
}
