import { Router } from 'express';
import { authenticateFirebase, requireAppUser } from '../middleware/auth.js';
import { readCalendar } from '../repositories/calendar.repository.js';
import { readCalendarRange } from '../validation/date-range.js';

export function createCalendarRoutes(verifyIdToken) {
  const routes = Router();
  routes.get('/calendar', authenticateFirebase(verifyIdToken), requireAppUser, async (req, res) => {
    const range = readCalendarRange(req.query);
    res.json(await readCalendar(req.app.locals.pool, req.appUser.id, range));
  });
  return routes;
}
