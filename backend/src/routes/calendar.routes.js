import { Router } from 'express';
import { isCalendarDate } from '../calendar-date.js';
import { authenticateFirebase, requireAppUser } from '../middleware/auth.js';
import { ApiError } from '../middleware/errors.js';
import { readCalendar } from '../repositories/calendar.repository.js';

const maxCalendarDays = 62;
const millisecondsPerDay = 86_400_000;

function invalid(field) {
  throw new ApiError(422, 'VALIDATION_FAILED', 'The request contains an invalid value.', { field });
}

function readRange(query) {
  for (const field of Object.keys(query)) {
    if (field !== 'from' && field !== 'to') invalid(field);
  }
  const { from, to } = query;
  if (!isCalendarDate(from)) invalid('from');
  if (!isCalendarDate(to)) invalid('to');
  // ISO date-only strings parse at UTC midnight, so this measures calendar days.
  const days = (Date.parse(to) - Date.parse(from)) / millisecondsPerDay + 1;
  if (days < 1 || days > maxCalendarDays) invalid('to');
  return { from, to };
}

export function createCalendarRoutes(verifyIdToken) {
  const routes = Router();
  routes.get('/calendar', authenticateFirebase(verifyIdToken), requireAppUser, async (req, res) => {
    const range = readRange(req.query);
    res.json(await readCalendar(req.app.locals.pool, req.appUser.id, range));
  });
  return routes;
}
