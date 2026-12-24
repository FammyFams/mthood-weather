import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { FetchError, fetchJson, fetchText, USER_AGENT } from './http.ts';

const real = globalThis.fetch;
afterEach(() => { globalThis.fetch = real; });
type Init = RequestInit & { headers: Record<string, string> };
const stub = (fn: (url: string, init: Init) => Promise<Response>) => {
  const calls: Init[] = [];
  globalThis.fetch = ((url: string, init: Init) => { calls.push(init); return fn(url, init); }) as unknown as typeof fetch;
  return calls;
};
const URL_ = 'https://example.org/report';

test('returns the body and never uses a cached copy or cookies', async () => {
  const calls = stub(async () => new Response('hello'));
  assert.equal(await fetchText(URL_, { accept: 'text/html' }), 'hello');
  assert.equal(calls[0]!.cache, 'no-store');
  assert.equal(calls[0]!.credentials, 'omit');
  assert.equal(calls[0]!.headers['Accept'], 'text/html');
  assert.equal(calls[0]!.headers['User-Agent'], USER_AGENT);
  assert.ok(calls[0]!.signal instanceof AbortSignal);
});
test('the user agent links to the repo and holds no email', () => {
  assert.match(USER_AGENT, /github\.com\/FammyFams\/mthood-weather/);
  assert.doesNotMatch(USER_AGENT, /@/);
});
test('a 404 fails at once and says which site', async () => {
  const calls = stub(async () => new Response('', { status: 404 }));
  await assert.rejects(fetchText(URL_, { retries: 3 }), (e: unknown) => e instanceof FetchError && e.status === 404 && e.message === 'HTTP 404 from example.org');
  assert.equal(calls.length, 1);
});
test('a 503 is tried again, and the second answer is used', async () => {
  let n = 0;
  stub(async () => (n++ === 0 ? new Response('', { status: 503 }) : new Response('ok')));
  assert.equal(await fetchText(URL_, { retries: 1, retryDelayMs: 1 }), 'ok');
});
test('there is no retry unless asked for', async () => {
  const calls = stub(async () => new Response('', { status: 503 }));
  await assert.rejects(fetchText(URL_), /HTTP 503 from example\.org/);
  assert.equal(calls.length, 1);
});
test('a site that never answers times out, even if it ignores the abort signal', async () => {
  stub(() => new Promise(() => {}));
  await assert.rejects(fetchText(URL_, { timeoutMs: 20 }), (e: unknown) => e instanceof FetchError && e.message === 'Timed out reaching example.org');
});
test('a body that never finishes also times out', async () => {
  stub(async () => ({ ok: true, status: 200, text: () => new Promise(() => {}) }) as unknown as Response);
  await assert.rejects(fetchText(URL_, { timeoutMs: 20 }), /Timed out reaching example\.org/);
});
test('no connection is a FetchError with status null', async () => {
  stub(async () => { throw new TypeError('Network request failed'); });
  await assert.rejects(fetchText(URL_), (e: unknown) => e instanceof FetchError && e.status === null && e.message === 'Network request failed');
});
test('an oversized reply is refused', async () => {
  stub(async () => new Response('x'.repeat(5_000_001)));
  await assert.rejects(fetchText(URL_), /Response too large from example\.org/);
});
test('fetchJson parses, asks for JSON, and names the site when it is not JSON', async () => {
  const calls = stub(async () => new Response('{"a":1}'));
  assert.deepEqual(await fetchJson(URL_), { a: 1 });
  assert.equal(calls[0]!.headers['Accept'], 'application/json');
  stub(async () => new Response('<html>'));
  await assert.rejects(fetchJson(URL_), /Invalid JSON from example\.org/);
});
test('works without AbortSignal.timeout, which phones may lack', async () => {
  const had = AbortSignal.timeout;
  (AbortSignal as { timeout?: unknown }).timeout = undefined;
  try {
    stub(async () => new Response('fine'));
    assert.equal(await fetchText(URL_), 'fine');
  } finally { AbortSignal.timeout = had; }
});
