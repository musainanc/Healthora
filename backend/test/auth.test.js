import assert from 'node:assert/strict';
import { once } from 'node:events';
import https from 'node:https';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import apiContract from '../../tests/fixtures/api-contract.json' with { type: 'json' };
import { createApp } from '../src/app.js';
import { createFirebaseIdTokenVerifier } from '../src/config/firebase.js';

const { authAccount, basePath, responses } = apiContract;

async function startAuthApp(t, { verifyIdToken, query }) {
  const app = createApp({ allowedOrigins: [], pool: { query }, verifyIdToken });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  return `http://127.0.0.1:${server.address().port}${basePath}`;
}

async function assertUnauthorized(response) {
  assert.equal(response.status, responses.unauthorized.status);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('www-authenticate'), 'Bearer');
  assert.deepEqual(await response.json(), responses.unauthorized.body);
}

test('both account endpoints reject missing or malformed Bearer headers before calling Firebase or SQL', async (t) => {
  const verifyIdToken = t.mock.fn();
  const query = t.mock.fn();
  const base = await startAuthApp(t, { verifyIdToken, query });

  for (const [path, method] of [['/auth/bootstrap', 'POST'], ['/users/me', 'GET']]) {
    for (const headers of [{}, { Authorization: 'Basic dummy' }, { Authorization: 'Bearer' }, {
      Authorization: 'Bearer first, Bearer second',
    }]) {
      await assertUnauthorized(await fetch(base + path, { method, headers }));
    }
  }

  assert.equal(verifyIdToken.mock.callCount(), 0);
  assert.equal(query.mock.callCount(), 0);
});

test('invalid and expired Firebase tokens receive the same safe 401 response and bypass SQL', async (t) => {
  const verifyIdToken = t.mock.fn(async (token) => {
    throw Object.assign(new Error('private verifier details'), { code: token });
  });
  const query = t.mock.fn();
  const base = await startAuthApp(t, { verifyIdToken, query });

  for (const code of ['auth/argument-error', 'auth/invalid-id-token', 'auth/id-token-expired']) {
    await assertUnauthorized(await fetch(`${base}/users/me`, { headers: { Authorization: `Bearer ${code}` } }));
  }
  assert.equal(verifyIdToken.mock.callCount(), 3);
  assert.equal(query.mock.callCount(), 0);
});

test('Firebase certificate HTTP and network failures use the safe server error envelope', async (t) => {
  const projectId = 'healthora-auth-test';
  const header = { alg: 'RS256', kid: 'synthetic-key-id' };
  const payload = { aud: projectId, iss: `https://securetoken.google.com/${projectId}`, sub: authAccount.firebaseUid };
  const token = [header, payload].map((part) => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.') + '.dGVzdA';
  let networkFailure = false;
  const requestCertificate = t.mock.method(https, 'request', (_options, onResponse) => {
    const request = new PassThrough();
    request.setTimeout = () => request;
    request.on('finish', () => {
      if (networkFailure) {
        request.emit('error', Object.assign(new Error('private network failure'), { code: 'ENOTFOUND' }));
        return;
      }
      const response = new PassThrough();
      response.statusCode = 403;
      response.headers = { 'content-type': 'application/json' };
      onResponse(response);
      response.end(JSON.stringify({ error: 'private certificate fetch failure' }));
    });
    return request;
  });
  const query = t.mock.fn();
  const base = await startAuthApp(t, { query, verifyIdToken: createFirebaseIdTokenVerifier(projectId) });

  for (const isNetworkFailure of [false, true]) {
    networkFailure = isNetworkFailure;
    const response = await fetch(`${base}/users/me`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), {
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.', details: null },
    });
  }
  assert.equal(requestCertificate.mock.callCount(), 2);
  assert.equal(query.mock.callCount(), 0);
});

test('bootstrap authenticates before parsing JSON and retains the JSON body limit', async (t) => {
  const verifyIdToken = t.mock.fn(async () => ({ uid: authAccount.firebaseUid }));
  const query = t.mock.fn();
  const base = await startAuthApp(t, { verifyIdToken, query });

  const malformed = '{';
  const oversized = JSON.stringify({ padding: 'x'.repeat(101 * 1024) });
  for (const [body, expectedStatus] of [[malformed, 400], [oversized, 413]]) {
    const headers = { 'Content-Type': 'application/json' };
    await assertUnauthorized(await fetch(`${base}/auth/bootstrap`, { method: 'POST', headers, body }));
    const response = await fetch(`${base}/auth/bootstrap`, {
      method: 'POST',
      headers: { ...headers, Authorization: 'Bearer synthetic-token' },
      body,
    });
    assert.equal(response.status, expectedStatus);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    await response.json();
  }
  assert.equal(verifyIdToken.mock.callCount(), 2);
  assert.equal(query.mock.callCount(), 0);
});

test('both account endpoints use the verified UID and ignore caller-supplied identities', async (t) => {
  const verifyIdToken = t.mock.fn(async () => ({ uid: authAccount.firebaseUid, name: ` ${authAccount.displayName} ` }));
  const query = t.mock.fn(async () => ({ rows: [authAccount] }));
  const base = await startAuthApp(t, { verifyIdToken, query });
  const bootstrap = await fetch(`${base}/auth/bootstrap?userId=7&firebaseUid=other-uid`, {
    method: 'POST',
    headers: { Authorization: 'bearer   synthetic-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: '7', firebaseUid: 'other-uid', displayName: 'Injected name' }),
  });
  assert.equal(bootstrap.status, 200);
  assert.equal(bootstrap.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await bootstrap.json(), { userId: authAccount.id });
  assert.deepEqual(query.mock.calls[0].arguments[0].values, [authAccount.firebaseUid, authAccount.displayName]);

  const me = await fetch(`${base}/users/me?userId=7&firebaseUid=other-uid`, {
    headers: { Authorization: 'Bearer synthetic-token' },
  });
  assert.equal(me.status, 200);
  assert.deepEqual(await me.json(), { user: authAccount });
  assert.deepEqual(query.mock.calls[1].arguments[0].values, [authAccount.firebaseUid]);
  assert.deepEqual(verifyIdToken.mock.calls.map(({ arguments: args }) => args), [['synthetic-token'], ['synthetic-token']]);
});

test('GET /users/me returns the common 404 for a verified user who has not bootstrapped', async (t) => {
  const query = t.mock.fn(async () => ({ rows: [] }));
  const base = await startAuthApp(t, {
    query,
    async verifyIdToken() { return { uid: authAccount.firebaseUid }; },
  });

  const me = await fetch(`${base}/users/me`, { headers: { Authorization: 'Bearer synthetic-token' } });
  assert.equal(me.status, responses.notFound.status);
  assert.deepEqual(await me.json(), responses.notFound.body);
  assert.equal(query.mock.callCount(), 1);
});
