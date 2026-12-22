import { search, write, checkGuide, verify } from '../lib/agent.js';

const hits = new Map(); // simple per-instance limit to protect the free quota

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const app = String(req.body?.app ?? '').trim().slice(0, 100);
  const useCase = String(req.body?.useCase ?? '').trim().slice(0, 200);
  if (app.length < 2) return res.status(400).json({ error: 'Enter an app name or website.' });
  const { GEMINI_API_KEY, TAVILY_API_KEY, GEMINI_MODEL = 'gemini-flash-latest' } = process.env;
  if (!GEMINI_API_KEY || !TAVILY_API_KEY) return res.status(500).json({ error: 'The server is missing its API keys.' });

  const ip = String(req.headers['x-forwarded-for'] ?? 'local').split(',')[0];
  const recent = (hits.get(ip) ?? []).filter(t => Date.now() - t < 600000);
  if (recent.length >= 8) return res.status(429).json({ error: 'Too many requests. Try again in a few minutes.' });
  hits.set(ip, [...recent, Date.now()]);

  res.setHeader('content-type', 'application/x-ndjson');
  const send = o => res.write(JSON.stringify(o) + '\n');
  const started = Date.now();
  try {
    send({ progress: 'Searching for official docs…' });
    const pages = await search(app, useCase, TAVILY_API_KEY);
    if (!pages.length) throw new Error('No documentation found. Try the app’s website address.');
    send({ progress: `Reading ${pages.length} pages and writing the guide…` });
    const raw = await write(app, useCase, pages, GEMINI_API_KEY, GEMINI_MODEL);
    send({ progress: 'Checking claims against sources…' });
    const guide = checkGuide(raw, pages, app);
    send({ progress: 'Double-checking that each quote supports its claim…' });
    const left = Math.min(45000, 285000 - (Date.now() - started));
    send({ guide: await verify(guide, GEMINI_API_KEY, GEMINI_MODEL, left) });
  } catch (e) {
    console.error(e);
    send({ error: e.message || 'Something went wrong.' });
  }
  res.end();
}
