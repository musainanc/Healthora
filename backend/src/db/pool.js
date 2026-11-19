import pg from 'pg';

export function createPool(database) {
  const pool = new pg.Pool({
    ...database,
    max: 10,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 30000,
  });
  pool.on('error', () => {
    console.error(JSON.stringify({ event: 'idle_database_connection_error' }));
  });
  return pool;
}
