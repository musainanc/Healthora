import { checkDatabaseConnection } from '../repositories/readiness.repository.js';

export async function isDatabaseReady(pool) {
  try {
    await checkDatabaseConnection(pool);
    return true;
  } catch {
    return false;
  }
}
