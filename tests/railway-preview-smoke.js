import assert from 'node:assert/strict';
import { test } from 'node:test';

const [previewUrl] = process.argv.slice(2);
if (!previewUrl) throw new Error('Pass the Railway staging backend HTTPS URL.');

const origin = new URL(previewUrl);
if (origin.protocol !== 'https:' || !origin.hostname.endsWith('.up.railway.app') ||
    origin.href !== `${origin.origin}/`) {
  throw new Error('Pass only the Railway staging backend HTTPS origin.');
}

for (const [endpoint, expectedStatus] of [['health', 'ok'], ['ready', 'ready']]) {
  test(`Railway staging /api/v1/${endpoint}`, async () => {
    const response = await fetch(new URL(`/api/v1/${endpoint}`, origin), {
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });

    assert.equal(response.status, 200, `Expected HTTP 200, received ${response.status}`);
    assert.match(response.headers.get('content-type') ?? '', /^application\/json\b/i);
    assert.deepEqual(await response.json(), { status: expectedStatus });
  });
}
