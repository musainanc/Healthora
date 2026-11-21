import { Router } from 'express';
import { bootstrap, me } from '../controllers/auth.controller.js';
import { authenticateFirebase, requireAppUser } from '../middleware/auth.js';

export function createAuthRoutes(verifyIdToken, parseJson) {
  const routes = Router();
  const authenticate = authenticateFirebase(verifyIdToken);
  routes.post('/auth/bootstrap', authenticate, parseJson, bootstrap);
  routes.get('/users/me', authenticate, parseJson, requireAppUser, me);
  return routes;
}
