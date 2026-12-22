import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkClaim, checkGuide, write } from '../lib/agent.js';
import handler from '../api/generate.js';

const pages = [{ url: 'https://docs.example.com/oauth', title: 'Docs', text: 'Apps must be reviewed by our team before public launch.' }];
const good = { text: 'Review needed', status: 'Documented', source: pages[0].url, quote: 'must be reviewed by our team before public launch' };

test('keeps a claim whose quote is on the page', () => assert.equal(checkClaim(good, pages).status, 'Documented'));
test('downgrades an invented quote', () => assert.equal(checkClaim({ ...good, quote: 'review takes exactly two business days' }, pages).status, 'Unverified'));
test('drops an invented URL', () => assert.equal(checkClaim({ ...good, source: 'https://fake.example' }, pages).source, ''));
test('never accepts Tested from the model', () => assert.equal(checkClaim({ ...good, status: 'Tested' }, pages).status, 'Unverified'));
test('survives a half-empty answer', () => assert.equal(checkGuide({}, pages).difficulty, 'Unclear'));

test('full request, with stand-in search and writer', async () => {
  process.env.GEMINI_API_KEY = process.env.TAVILY_API_KEY = 'fake';
  globalThis.fetch = async url => new Response(JSON.stringify(String(url).includes('tavily')
    ? { results: [{ url: pages[0].url, title: 'Docs', content: pages[0].text }] }
    : { candidates: [{ content: { parts: [{ text: JSON.stringify({ app: 'Example', difficulty: 'Review needed', wait: good }) }] } }] }));
  let out = '';
  const res = { setHeader() {}, write: s => { out += s; }, end() {}, status() { return this; }, json() {} };
  await handler({ method: 'POST', body: { app: 'Example' }, headers: {} }, res);
  const last = JSON.parse(out.trim().split('\n').pop());
  assert.equal(last.guide.wait.status, 'Documented');
});

test('falls back to the lighter model when busy', async () => {
  const used = [];
  globalThis.fetch = async url => {
    used.push(String(url));
    return used.length < 3 ? new Response('', { status: 503 })
      : new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"app":"ok"}' }] } }] }));
  };
  assert.equal((await write('x', '', pages, 'k', 'main-model', 0)).app, 'ok');
  assert.match(used[2], /flash-lite/);
});

test('goes straight to the lighter model after a timeout', async () => {
  const used = [];
  globalThis.fetch = async url => {
    used.push(String(url));
    if (used.length === 1) throw Object.assign(new Error('slow'), { name: 'TimeoutError' });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"app":"ok"}' }] } }] }));
  };
  assert.equal((await write('x', '', pages, 'k', 'main-model', 0)).app, 'ok');
  assert.equal(used.length, 2);
  assert.match(used[1], /flash-lite/);
});
