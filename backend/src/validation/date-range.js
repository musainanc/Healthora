import { isCalendarDate } from '../calendar-date.js';
import { ApiError } from '../middleware/errors.js';

const maxDays = 62;
const millisecondsPerDay = 86_400_000;

function invalid(field) {
  throw new ApiError(422, 'VALIDATION_FAILED', 'The request contains an invalid value.', { field });
}

export function readCalendarRange(query) {
  for (const field of Object.keys(query)) {
    if (field !== 'from' && field !== 'to') invalid(field);
  }
  const { from, to } = query;
  if (!isCalendarDate(from)) invalid('from');
  if (!isCalendarDate(to)) invalid('to');
  // ISO date-only strings parse at UTC midnight, so this measures calendar days.
  const days = (Date.parse(to) - Date.parse(from)) / millisecondsPerDay + 1;
  if (days < 1 || days > maxDays) invalid('to');
  return { from, to };
}
