import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkClaim, checkGuide, isOfficial, readJson, verify, write } from '../lib/agent.js';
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

const answer = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"app":"ok"}' }] } }] }));

test('tries the lighter model when the first is busy or slow', async () => {
  const used = [];
  globalThis.fetch = async url => {
    used.push(String(url));
    if (used.length === 1) throw Object.assign(new Error('slow'), { name: 'TimeoutError' });
    return answer();
  };
  assert.equal((await write('x', '', pages, 'k', 'main-model', 0)).app, 'ok');
  assert.match(used[1], /flash-lite/);
});

test('asks for other models when both are busy', async () => {
  const used = [];
  globalThis.fetch = async url => {
    const u = String(url); used.push(u);
    if (u.includes('pageSize')) return new Response(JSON.stringify({ models: [
      { name: 'models/gemini-9.9-flash', supportedGenerationMethods: ['generateContent'] },
      { name: 'models/gemini-9.9-flash-image', supportedGenerationMethods: ['generateContent'] }] }));
    return u.includes('gemini-9.9-flash:') ? answer() : new Response('', { status: 503 });
  };
  assert.equal((await write('x', '', pages, 'k', 'main-model', 0)).app, 'ok');
  assert.equal(used.length, 4);
});

test('stops at once on a bad key', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('', { status: 403 }); };
  await assert.rejects(write('x', '', pages, 'k', 'main-model', 0), /403/);
  assert.equal(calls, 1);
});

test("counts the provider's own site, even if the model named another domain", () => {
  const own = [{ url: 'https://docs.slack.dev/a', title: 'x', text: 'You need [`channels:history`](https://docs.slack.dev/b) to read public messages.' }];
  const claim = { text: 't', status: 'Documented', source: own[0].url, quote: 'You need channels:history to read public messages.' };
  assert.equal(checkGuide({ wait: claim }, own, 'slack').wait.status, 'Documented');
});

test('shows quotes without markdown symbols', () => {
  const md = [{ url: 'https://docs.example.com/m', title: 'x', text: 'Add the [`chat:write`](https://x.example) scope to your app first.' }];
  const claim = { text: 't', status: 'Documented', source: md[0].url, quote: 'Add the [`chat:write`](https://x.example) scope to your app first.' };
  assert.equal(checkClaim(claim, md).quote, 'Add the chat:write scope to your app first.');
});

test('a third-party page is never Documented, whatever the model says', () => {
  const blog = [{ url: 'https://contentin.io/blog', title: 'x', text: pages[0].text }];
  const guide = checkGuide({ officialDomains: ['contentin.io'], wait: { ...good, source: blog[0].url } }, blog, 'LinkedIn');
  assert.equal(guide.wait.status, 'Unverified');
  assert.equal(guide.sources[0].official, false);
});

test('knows where LinkedIn publishes its docs', () => {
  assert.ok(isOfficial('https://learn.microsoft.com/en-us/linkedin/consumer', 'LinkedIn'));
  assert.ok(!isOfficial('https://learn.microsoft.com/en-us/connectors/other', 'LinkedIn'));
});

test("member posts on the provider's own site are not official", () => {
  assert.ok(!isOfficial('https://www.linkedin.com/pulse/before-you-connect', 'LinkedIn'));
  assert.ok(!isOfficial('https://community.slack.com/x', 'Slack'));
});

test('always answers for all three audiences', () => {
  const g = checkGuide({ audiences: [{ who: 'The public', answer: 'Sure!' }] }, pages);
  assert.deepEqual(g.audiences.map(a => a.who), ['Just me', 'My team', 'The public']);
  assert.equal(g.audiences[2].answer, 'Unclear');
  assert.equal(g.hardest, null);
});

test('checks the lighter permission claim like any other', () => {
  const g = checkGuide({ hardest: { scope: 'read', why: good, lighter: { scope: 'send', claim: { ...good, quote: 'this sentence was made up by the model' } } } }, pages);
  assert.equal(g.hardest.why.status, 'Documented');
  assert.equal(g.hardest.lighter.claim.status, 'Unverified');
});

test('reads JSON wrapped in fences or extra words', () => {
  const reply = text => ({ candidates: [{ content: { parts: [{ text }] } }] });
  assert.equal(readJson(reply('Here it is:\n```json\n{"app":"x"}\n```')).app, 'x');
  assert.equal(readJson(reply('{"app":"cut off')), null);
});

test('asks another model when the answer is unreadable', async () => {
  let calls = 0;
  globalThis.fetch = async () => ++calls === 1
    ? new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"app":' }] } }] })) : answer();
  assert.equal((await write('x', '', pages, 'k', 'main-model', 0)).app, 'ok');
  assert.equal(calls, 2);
});

test('an unconfirmed yes is not shown as yes, and self-serve has no hard permission', () => {
  const g = checkGuide({ difficulty: 'Self-serve', hardest: { scope: 'x' }, audiences: [{ who: 'Just me', answer: 'Yes' }] }, pages);
  assert.equal(g.audiences[0].answer, 'Likely, not confirmed');
  assert.equal(g.hardest, null);
});

test('never shows an object where text belongs', () => {
  const g = checkGuide({ hardest: { scope: 'a', why: good, lighter: { scope: 'b', tradeoff: { text: 'No history.' } } } }, pages);
  assert.equal(g.hardest.lighter.tradeoff, 'No history.');
});

test('a permission is not called hard without a quote about review or limits', () => {
  const plain = [{ url: 'https://docs.example.com/s', title: 'x', text: 'Publish brand templates associated with the brand of this user.' }];
  const why = { text: 't', status: 'Documented', source: plain[0].url, quote: 'Publish brand templates associated with the brand' };
  assert.equal(checkGuide({ difficulty: 'Review needed', hardest: { scope: 'a', why } }, plain).hardest, null);
});

test('the public is not a plain yes when review is needed', () =>
  assert.equal(checkGuide({ difficulty: 'Review needed', audiences: [{ who: 'The public', answer: 'Yes', claim: good }] }, pages).audiences[2].answer, 'Yes, with limits'));

const reply = obj => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] }));
const quoted = () => checkGuide({ difficulty: 'Review needed', audiences: [{ who: 'Just me', answer: 'Yes', claim: good }] }, pages);

test('the second check removes a quote that does not support its claim', async () => {
  globalThis.fetch = async () => reply({ unsupported: [0] });
  const g = await verify(quoted(), 'k', 'm', 45000, 0);
  assert.equal(g.audiences[0].claim.status, 'Unverified');
  assert.equal(g.audiences[0].answer, 'Likely, not confirmed');
  assert.match(g.checkNote, /from 1/);
});

test('says so when the second check cannot run', async () => {
  globalThis.fetch = async () => new Response('', { status: 403 });
  const g = await verify(quoted(), 'k', 'm', 45000, 0);
  assert.equal(g.audiences[0].claim.status, 'Documented');
  assert.match(g.checkNote, /could not run/);
});
