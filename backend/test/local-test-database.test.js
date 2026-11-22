import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localTestConnectionString } from './helpers/test-database.js';

test('integration database connections use explicit loopback addresses', () => {
  const database = 'postgresql://auth_test:test-only@localhost:5432/healthora_auth_test';
  assert.equal(new URL(localTestConnectionString(database)).hostname, '127.0.0.1');
  assert.equal(new URL(localTestConnectionString(database.replace('localhost', '[::1]'))).hostname, '[::1]');
  assert.throws(() => localTestConnectionString(database.replace('localhost', 'db.example.invalid')), /local PostgreSQL/);
});

test('integration database URLs reject connection options before being passed to pg', () => {
  const database = 'postgresql://auth_test:test-only@127.0.0.1:5432/healthora_auth_test';
  assert.throws(() => localTestConnectionString(`${database}?application_name=healthora-test`), /query parameters/);
});

test('integration database URLs specify port 5432 when omitted and preserve an explicit port', () => {
  const database = 'postgresql://auth_test:test-only@localhost/healthora_auth_test';
  assert.equal(new URL(localTestConnectionString(database)).port, '5432');
  assert.equal(new URL(localTestConnectionString(database.replace('localhost', 'localhost:55432'))).port, '55432');
});
