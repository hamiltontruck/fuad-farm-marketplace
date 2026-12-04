import assert from 'node:assert/strict';
import test from 'node:test';
import { getSession } from '../lib/supabase-browser.ts';

const key = 'fuad-supabase-session-v1';
const expired = { access_token: 'expired-access', refresh_token: 'test-refresh', expires_at: 1, user: { id: 'test-user' } };
const refreshed = { ...expired, access_token: 'new-access', refresh_token: 'new-refresh', expires_at: 4102444800 };
function setup(t, fetchMock) {
  const values = new Map([[key, JSON.stringify(expired)]]);
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.match(String(url), /\/auth\/v1\/token\?grant_type=refresh_token$/);
    assert.equal(init.method, 'POST');
    return fetchMock();
  });
  const previous = globalThis.window;
  globalThis.window = { localStorage: { getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,v), removeItem: k => values.delete(k) } };
  t.after(() => { if (previous === undefined) delete globalThis.window; else globalThis.window = previous; });
  return values;
}
const response = (status, body) => new Response(JSON.stringify(body), { status });

test('network interruption preserves session and retry can refresh', async t => {
  let calls = 0;
  const values = setup(t, () => { if (++calls === 1) throw new TypeError('Failed to fetch'); return response(200, refreshed); });
  await assert.rejects(getSession(), /Failed to fetch/);
  assert.deepEqual(JSON.parse(values.get(key)), expired);
  assert.deepEqual(await getSession(), refreshed);
  assert.deepEqual(JSON.parse(values.get(key)), refreshed);
});
test('503 preserves stored session instead of signing out', async t => {
  const values = setup(t, () => response(503, {message:'Unavailable'}));
  await assert.rejects(getSession(), /Unavailable/);
  assert.deepEqual(JSON.parse(values.get(key)), expired);
});
test('explicit invalid refresh token signs out', async t => {
  const values = setup(t, () => response(400, {error_code:'refresh_token_not_found',msg:'Invalid Refresh Token'}));
  assert.equal(await getSession(), null);
  assert.equal(values.has(key), false);
});
test('rate limit preserves stored session', async t => {
  const values = setup(t, () => response(429, {message:'Too many requests'}));
  await assert.rejects(getSession(), /Too many requests/);
  assert.deepEqual(JSON.parse(values.get(key)), expired);
});
