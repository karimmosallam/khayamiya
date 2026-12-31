// The habit app's reminder server (Cloudflare Workers, free plan). One person, one store.
// It knows: where to send the push, the reminder time, the time zone, and which coming days need no reminder.
// It never gets habit names, marks, notes or money.
import { makeVapid, sendPush, b64u } from './webpush.js';

const STALE = 30 * 864e5, TIME = /^([01]\d|2[0-3]):[0-5]\d$/, DATE = /^\d{4}-\d{2}-\d{2}$/;
const okZone = z => { try { return typeof z === 'string' && z.length < 60 && !!new Intl.DateTimeFormat('en', { timeZone: z }); } catch (e) { return false; } };
export function zoneNow(ms, timeZone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, mins: +p.hour * 60 + +p.minute };
}
export const clean = b => ({ on: b.on === true, time: TIME.test(b.time) ? b.time : '21:00', tz: okZone(b.tz) ? b.tz : 'Africa/Cairo', skip: (Array.isArray(b.skip) ? b.skip : []).filter(d => typeof d === 'string' && DATE.test(d)).slice(0, 31) });
// The app's day ends at 3 AM, so everything here counts minutes from 3 AM and names the day the app would name.
// Due from the chosen minute (rounded down to the 5-minute run) until two hours later or the end of that day, once a day.
const DAY_ENDS = 180, late = m => (m - DAY_ENDS + 1440) % 1440;
export const appDay = now => now.mins < DAY_ENDS ? new Date(Date.parse(now.date + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10) : now.date;
export function due(st, now, sent) { const m = +st.time.slice(0, 2) * 60 + +st.time.slice(3), t = late(m - m % 5), n = late(now.mins), d = appDay(now); return st.on && n >= t && n < t + 120 && sent !== d && !st.skip.includes(d); }

const sha = async s => b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
export class Store {
  constructor(state, env) { this.state = state; this.db = state.storage; this.env = env; this.fetchFn = (...a) => fetch(...a); if (state.blockConcurrencyWhile) state.blockConcurrencyWhile(() => this.vapid()); }
  async vapid() { let v = await this.db.get('vapid'); if (!v) { v = await makeVapid(); await this.db.put('vapid', v); } return v; }
  async mine(token) { const o = await this.db.get('owner'); return !!o && typeof token === 'string' && token.length > 19 && o.hash === await sha(token); }
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === '/cron') return json({ sent: await this.cron(Date.now()) });
    if (req.method === 'GET' && path === '/vapid') return json({ publicKey: (await this.vapid()).publicKey });
    if (req.method !== 'POST') return json({ error: 'not found' }, 404);
    const raw = await req.text(); if (raw.length > 6000) return json({ error: 'too big' }, 413);
    let b; try { b = JSON.parse(raw); } catch (e) { b = null; } if (!b || typeof b !== 'object') return json({ error: 'bad json' }, 400);
    const known = await this.mine(b.token), owner = await this.db.get('owner');
    if (path === '/register') {
      const s = b.subscription;
      if (!s || typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || s.endpoint.length > 1000 || !s.keys || typeof s.keys.p256dh !== 'string' || typeof s.keys.auth !== 'string') return json({ error: 'bad subscription' }, 400);
      if (!known && owner && await this.db.get('sub') && Date.now() - owner.seen < STALE) return json({ error: 'this server already belongs to another phone' }, 403);
      const token = known ? b.token : b64u(crypto.getRandomValues(new Uint8Array(32)));
      await this.db.put('owner', { hash: await sha(token), seen: Date.now() });
      await this.db.put('sub', { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } });
      if (!known) await this.db.delete('state');
      return json({ token });
    }
    if (!known) return json({ error: 'not allowed' }, 401);
    owner.seen = Date.now(); await this.db.put('owner', owner);
    if (path === '/sync') { await this.db.put('state', clean(b)); return json({ ok: true }); }
    return json({ error: 'not found' }, 404);
  }
  async cron(ms) {
    const st = await this.db.get('state'), sub = await this.db.get('sub'); if (!st || !sub) return 0;
    const now = zoneNow(ms, st.tz); if (!due(st, now, await this.db.get('sent'))) return 0;
    let code = 0; try { code = await sendPush(sub, { t: 'daily' }, await this.vapid(), this.env.APP_ORIGIN, this.fetchFn); } catch (e) { code = 0; }
    if (code === 404 || code === 410) { const cur = await this.db.get('sub'); if (cur && cur.endpoint === sub.endpoint) await this.db.delete('sub'); return 0; }
    if (code < 200 || code > 299) return 0; // tried again on the next run
    await this.db.put('sent', appDay(now)); return 1;
  }
}
const stub = env => env.STORE.get(env.STORE.idFromName('main'));
export default {
  async fetch(req, env) {
    const h = { 'Access-Control-Allow-Origin': env.APP_ORIGIN, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const p = new URL(req.url).pathname;
    const r = p === '/' ? new Response('The reminder server is running') : p === '/cron' ? json({ error: 'not found' }, 404) : await stub(env).fetch(req);
    const out = new Response(r.body, r); for (const k in h) out.headers.set(k, h[k]); return out;
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(stub(env).fetch('https://store/cron')); }
};
