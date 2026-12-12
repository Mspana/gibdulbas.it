// Top-10 leaderboard for gibdulbas.it/yc. The browser sends the five picks, never a score:
// the worth is added up here from values.json, so a made-up number can't be submitted.
import VALUES from './values.json';

const ORIGINS = ['https://gibdulbas.it', 'https://www.gibdulbas.it'];
const TOP = 10;

const top = async (db, cohort) =>
  (await db.prepare('SELECT id, name, worth FROM scores WHERE cohort = ? ORDER BY worth DESC, id LIMIT ?')
    .bind(cohort, TOP).all()).results;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') || '';
    const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) && env.ALLOW_LOCAL === '1';
    const headers = { 'Vary': 'Origin', 'Cache-Control': 'no-store' };
    if (ORIGINS.includes(origin) || local) headers['Access-Control-Allow-Origin'] = origin;
    const json = (body, status = 200) => Response.json(body, { status, headers });

    if (req.method === 'OPTIONS') {
      headers['Access-Control-Allow-Methods'] = 'GET, POST';
      headers['Access-Control-Allow-Headers'] = 'Content-Type';
      headers['Access-Control-Max-Age'] = '86400';
      return new Response(null, { status: 204, headers });
    }
    if (url.pathname !== '/scores') return json({ error: 'not found' }, 404);

    if (req.method === 'GET') {
      const cohort = url.searchParams.get('cohort') || '';
      if (!Object.hasOwn(VALUES, cohort)) return json({ error: 'unknown cohort' }, 400);
      return json({ top: await top(env.DB, cohort) });
    }
    if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
    if (!headers['Access-Control-Allow-Origin']) return json({ error: 'forbidden' }, 403);

    const ip = req.headers.get('CF-Connecting-IP') || 'local';
    if (!(await env.POSTS.limit({ key: ip })).success) return json({ error: 'slow down' }, 429);

    let b;
    try { const s = await req.text(); if (s.length > 2000) throw 0; b = JSON.parse(s); }
    catch { return json({ error: 'bad request' }, 400); }
    const cohort = String(b?.cohort ?? '');
    if (!Object.hasOwn(VALUES, cohort)) return json({ error: 'unknown cohort' }, 400);
    const values = VALUES[cohort];
    const picks = Array.isArray(b.picks) ? b.picks.map(String) : [];
    if (picks.length !== 5 || new Set(picks).size !== 5 || !picks.every(p => Object.hasOwn(values, p)))
      return json({ error: 'bad picks' }, 400);
    const name = [...String(b.name ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()]
      .slice(0, 16).join('').trim();
    if (!name) return json({ error: 'name needed' }, 400);

    const worth = picks.reduce((s, p) => s + values[p], 0);
    const key = [...picks].sort().join(',');
    // Only portfolios that make the top 10 are stored.
    const before = await top(env.DB, cohort);
    if (before.length >= TOP && worth <= before[TOP - 1].worth) return json({ id: null, top: before });
    await env.DB.prepare('INSERT OR IGNORE INTO scores (cohort, name, worth, picks) VALUES (?, ?, ?, ?)')
      .bind(cohort, name, worth, key).run();
    const row = await env.DB.prepare('SELECT id FROM scores WHERE cohort = ? AND name = ? AND picks = ?')
      .bind(cohort, name, key).first();
    return json({ id: row?.id ?? null, top: await top(env.DB, cohort) });
  },
};
