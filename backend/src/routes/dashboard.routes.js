import { Router } from 'express';
import { authenticateFirebase, requireAppUser } from '../middleware/auth.js';
import { readDashboard } from '../services/dashboard.service.js';

export function createDashboardRoutes(verifyIdToken) {
  const routes = Router();
  routes.get('/dashboard', authenticateFirebase(verifyIdToken), requireAppUser, async (req, res) => {
    res.json(await readDashboard(req.app.locals.pool, req.appUser.id));
  });
  return routes;
}
