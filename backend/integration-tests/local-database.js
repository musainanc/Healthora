import assert from 'node:assert/strict';

export function localTestConnectionString(connectionString) {
  assert.ok(connectionString, 'Set TEST_DATABASE_URL to a disposable PostgreSQL database with the Healthora migrations.');
  assert.ok(URL.canParse(connectionString), 'TEST_DATABASE_URL must be a valid PostgreSQL URL.');
  const database = new URL(connectionString);
  assert.ok(['postgres:', 'postgresql:'].includes(database.protocol) &&
    ['localhost', '127.0.0.1', '[::1]'].includes(database.hostname), 'Use a local PostgreSQL test database.');
  assert.ok(!database.search, 'TEST_DATABASE_URL must not contain query parameters.');
  assert.ok(database.username && database.pathname.length > 1, 'Set an explicit test database name and user in TEST_DATABASE_URL.');
  if (database.hostname === 'localhost') database.hostname = '127.0.0.1';
  return database.href;
}
