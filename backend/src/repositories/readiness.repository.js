export function checkDatabaseConnection(pool) {
  return pool.query({ text: 'SELECT 1', query_timeout: 3000 });
}
