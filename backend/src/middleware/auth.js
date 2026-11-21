import { findAppUserByFirebaseUid } from '../repositories/app-users.repository.js';
import { ApiError, notFound } from './errors.js';

const tokenErrorCodes = new Set(['auth/argument-error', 'auth/invalid-id-token', 'auth/id-token-expired']);

function rejectToken(res) {
  res.set('WWW-Authenticate', 'Bearer');
  throw new ApiError(401, 'UNAUTHORIZED', 'A valid Firebase ID token is required.');
}

export function authenticateFirebase(verifyIdToken) {
  return async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const bearer = /^Bearer +([^\s,]+)$/i.exec(req.get('Authorization') ?? '');
    if (!bearer) rejectToken(res);

    let token;
    try {
      token = await verifyIdToken(bearer[1]);
    } catch (error) {
      if (tokenErrorCodes.has(error?.code)) rejectToken(res);
      throw error;
    }
    if (typeof token?.uid !== 'string' || !token.uid) rejectToken(res);

    req.auth = {
      firebaseUid: token.uid,
      displayName: typeof token.name === 'string' ? token.name.trim() || null : null,
    };
    next();
  };
}

export async function requireAppUser(req, res, next) {
  const user = await findAppUserByFirebaseUid(req.app.locals.pool, req.auth.firebaseUid);
  if (!user) return notFound(req, res, next);
  req.appUser = user;
  next();
}
