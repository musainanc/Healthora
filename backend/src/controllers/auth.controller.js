import { bootstrapAppUser } from '../repositories/app-users.repository.js';

export async function bootstrap(req, res) {
  const { firebaseUid, displayName } = req.auth;
  const user = await bootstrapAppUser(req.app.locals.pool, firebaseUid, displayName);
  res.json({ userId: user.id });
}

export function me(req, res) {
  res.json({ user: req.appUser });
}
