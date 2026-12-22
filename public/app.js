import { SAVED } from './saved.js';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const link = (url, label) => /^https?:\/\//i.test(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label ?? url)}</a>` : '';

// Shared links carry the whole guide, so no database is needed.
async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
async function pack(g) {
  const b = await pipe(new TextEncoder().encode(JSON.stringify(g)), new CompressionStream('gzip'));
  return btoa(Array.from(b, c => String.fromCharCode(c)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
async function unpack(s) {
  const b = Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await pipe(b, new DecompressionStream('gzip'))));
}

// Google permission names are web addresses; show the short form.
const short = s => String(s ?? '').replaceAll('https://www.googleapis.com/auth/', '');

function claim(c, shared) {
  // A shared link can be edited by anyone, so it may never claim "Tested".
  let s = ['Tested','Documented','Unverified'].includes(c?.status) ? c.status : 'Unverified';
  if (shared && s === 'Tested') s = 'Unverified';
  return `<span class="tag ${s}">${s}</span>${esc(short(c?.text))} ${c?.source ? link(c.source, 'source') : ''}`
    + (c?.quote ? `<details class="mut"><summary>show quote</summary>“${esc(c.quote)}”</details>` : '');
}

function render(g, shared) {
  if (g.problem) { $('out').innerHTML = `<div class="card">${esc(g.problem)}</div>`; return; }
  const c = x => claim(x, shared);
  const sec = (title, items, tag = 'ul') => items?.length ? `<div class="card"><h3>${title}</h3><${tag}>${items.map(i => `<li>${i}</li>`).join('')}</${tag}></div>` : '';
  const who = g.audiences?.length ? `<div class="card"><h3>Who can you ship it to?</h3>${g.audiences.map(a =>
    `<div class="row"><strong>${esc(a.who)}</strong><span class="tag">${esc(a.answer)}</span><div>${c(a.claim)}</div></div>`).join('')}</div>` : '';
  const h = g.hardest;
  const hard = h ? `<div class="card"><h3>What makes this hard: ${esc(short(h.scope))}</h3><div>${c(h.why)}</div>${h.lighter
    ? `<h4>Can you avoid it? Try ${esc(short(h.lighter.scope))}</h4><div>${c(h.lighter.claim)}</div>${h.lighter.tradeoff ? `<p><em>What you give up:</em> ${esc(h.lighter.tradeoff)}</p>` : ''}`
    : '<p class="mut">No lighter permission found in the pages read.</p>'}</div>` : '';
  $('out').innerHTML = `
  <div class="card"><h2>${esc(g.app)}</h2><span class="tag">${esc(g.difficulty)}</span>
    <p><strong>${esc(g.verdict)}</strong></p>
    <p><strong>Your effort (estimate):</strong> ${esc(g.effort)}</p><p><strong>Their wait:</strong> ${c(g.wait)}</p>
    <p class="mut">Checked ${esc(g.date)} (UTC)${shared ? '. Shared copy: this site cannot confirm it was not edited.' : ''}</p>
    ${g.checkNote ? `<p class="mut">${esc(g.checkNote)}</p>` : ''}
    <button id="copy">Copy link</button></div>
  ${who}
  ${hard}
  ${sec('Permissions', g.scopes?.map(c))}
  ${sec('Requirements', g.requirements?.map(c))}
  ${sec('Steps', g.steps?.map(s => `<strong>${esc(s.who)}:</strong> ${c(s.claim)}`), 'ol')}
  ${sec('Blockers', g.blockers?.map(b => `${c(b.claim)}<div><em>What to do:</em> ${esc(b.whatToDo)}</div>`))}
  ${g.emailDraft ? `<div class="card"><h3>Draft email to the provider</h3><pre>${esc(g.emailDraft)}</pre></div>` : ''}
  ${g.notTested ? `<div class="card"><h3>Not tested</h3>${esc(g.notTested)}</div>` : ''}
  ${g.sources?.length ? `<details class="card"><summary>Pages the agent read (${g.sources.length})</summary><ul>${g.sources.map(s =>
    `<li>${link(s.url, s.title)}${s.official === undefined ? '' : s.official ? ' (official)' : ' (third party)'}</li>`).join('')}</ul></details>` : ''}
  <p class="mut">Using Composio? Check whether ${link('https://docs.composio.dev/toolkits/managed-auth', 'managed auth')} covers this app. You may not need your own OAuth app yet.</p>`;
  $('copy').onclick = async e => {
    try { await navigator.clipboard.writeText(location.href); e.target.textContent = 'Copied'; }
    catch { e.target.textContent = 'Copy the address bar'; }
  };
}

async function route() {
  const h = location.hash.slice(1);
  $('status').textContent = '';
  if (Object.hasOwn(SAVED, h)) return render(SAVED[h], false);
  if (h.startsWith('g=')) {
    try { return render(await unpack(h.slice(2)), true); }
    catch { $('out').textContent = 'This link is incomplete or damaged.'; return; }
  }
  $('out').innerHTML = '<h3>Hand-checked guides</h3>' + Object.entries(SAVED)
    .map(([k, g]) => `<div class="card"><a href="#${k}">${esc(g.app)}</a> <span class="tag">${g.difficulty}</span></div>`).join('');
}

$('form').onsubmit = async e => {
  e.preventDefault();
  const button = e.target.querySelector('button');
  button.disabled = true; $('out').innerHTML = '';
  if (location.hash) history.pushState(null, '', location.pathname); // drop the previous guide's link $('status').textContent = 'Starting…';
  try {
    const res = await fetch('/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ app: $('app').value, useCase: $('use').value }) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Request failed (${res.status})`);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '', done = false, guide;
    while (!done) {
      const r = await reader.read(); done = r.done; buf += r.value ?? '';
      const lines = buf.split('\n'); buf = lines.pop();
      for (const line of lines.filter(Boolean)) {
        const m = JSON.parse(line);
        if (m.error) throw new Error(m.error);
        if (m.progress) $('status').textContent = m.progress;
        if (m.guide) guide = m.guide;
      }
    }
    if (!guide) throw new Error('The request timed out. Try again.');
    if (!guide.problem) history.pushState(null, '', '#g=' + await pack(guide));
    $('status').textContent = '';
    render(guide, false);
  } catch (err) { $('status').textContent = err.message; }
  finally { button.disabled = false; }
};
addEventListener('hashchange', route);
addEventListener('popstate', route);
route();
