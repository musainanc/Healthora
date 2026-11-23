import { ApiError } from './errors.js';

export const aiRequestLimits = Object.freeze({ chat: 20, plan: 10, pdf: 6 });
const windowMs = 60_000;

export function createAiRateLimit({
  limits = aiRequestLimits, maxAccounts = 10_000, now = () => performance.now(),
} = {}) {
  const windows = new Map(Object.keys(limits).map((operation) => [operation, new Map()]));
  return (operation, userId) => {
    const accounts = windows.get(operation);
    const instant = now();
    // Fixed-length windows created against a monotonic clock expire in insertion order.
    for (const [id, account] of accounts) {
      if (account.expiresAt > instant) break;
      accounts.delete(id);
    }

    const account = accounts.get(userId);
    if (account) {
      if (account.attempts >= limits[operation]) return Math.ceil((account.expiresAt - instant) / 1000);
      account.attempts += 1;
      return 0;
    }
    if (accounts.size >= maxAccounts) {
      const oldest = accounts.values().next().value;
      return Math.ceil((oldest.expiresAt - instant) / 1000);
    }
    accounts.set(userId, { attempts: 1, expiresAt: instant + windowMs });
    return 0;
  };
}

export function enforceAiRateLimit(req, res, operation) {
  const retryAfter = req.app.locals.aiRateLimit(operation, req.appUser.id);
  if (retryAfter === 0) return;
  res.set('Retry-After', String(retryAfter));
  throw new ApiError(429, 'AI_RATE_LIMITED', 'Too many assistant requests. Try again later.');
}
