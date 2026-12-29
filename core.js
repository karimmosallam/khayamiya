/* The core: the rules of the app, with no screen code. Runs in the page, in the service worker and in the tests.
   A day is always a plain 'YYYY-MM-DD' string. It ends at 3 AM on the phone's own clock, so a mark at 1 AM still counts for the evening before.
   Day arithmetic is done at noon UTC, so clock changes (Cairo moves its clock at midnight) can never skip or repeat a day. */
(function (root) {
  'use strict';
  const NAME = 'Khayamiya'; // the name people see. Change it with: node tools/rename.mjs "New name"
  const SAFE = 2, REFILL = 7, PANEL = 30, FIX = 7, DAY_ENDS = 3, MAX_BUILD = 6, MAX_QUIT = 4;
  const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
  const p2 = n => String(n).padStart(2, '0');
  const localDate = t => { const d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  // the one answer to "what day is it", for the screens, the icon number, the service worker and the reminder
  const dayOf = t => { const d = localDate(t); return new Date(t).getHours() < DAY_ENDS ? addDays(d, -1) : d; };
  const utc = d => Date.parse(d + 'T12:00:00Z');
  const addDays = (d, n) => new Date(utc(d) + n * 864e5).toISOString().slice(0, 10);
  const diff = (a, b) => Math.round((utc(b) - utc(a)) / 864e5); // days from a to b
  const weekday = d => new Date(utc(d)).getUTCDay(); // 0 = Sunday
  const isDate = d => typeof d === 'string' && DATE.test(d) && new Date(utc(d)).toISOString().slice(0, 10) === d;

  const fresh = () => ({ v: 1, start: null, seq: 0, habits: [], log: {}, opened: null, seen: null, urges: [], skip: [], hung: 0, set: { remind: false, time: '21:00', sound: true }, backup: null });

  // ---------- habits ----------
  // sched and rate keep their history as [{from, ...}], so a change today never rewrites the days before it
  const at = (list, d) => { let r = list[0]; for (const x of list) if (x.from <= d) r = x; return r; };
  const active = (h, d) => d >= h.start && !h.off.some(o => d >= o.from && (!o.to || d < o.to));
  const live = (s, d) => s.habits.filter(h => active(h, d));
  const resting = h => h.off.some(o => !o.to);
  const room = (s, type, d) => live(s, d).filter(h => h.type === type && !resting(h)).length;
  const bySeq = (a, b) => a.n - b.n;
  // days away, with no answer yet: quit habits are not judged on them, so nothing is counted that nobody knows
  const unknown = (s, d) => s.skip.some(g => d >= g.from && d <= g.to);
  const due = (s, h, d) => active(h, d) && (h.type === 'quit' ? !unknown(s, d) : at(h.sched, d).days.includes(weekday(d)));
  const mark = (s, d, id) => (s.log[d] && s.log[d][id]) || 0; // build: 1 full, 2 small. quit: 1 slipped

  function setHist(list, today, val) {
    const last = list[list.length - 1];
    const same = Object.keys(val).every(k => JSON.stringify(val[k]) === JSON.stringify(last[k]));
    if (same) return list;
    const out = list.filter(x => x.from < today);
    out.push(Object.assign({ from: out.length ? today : list[0].from }, val));
    return out;
  }
  function addHabit(s, o, today) {
    const n = room(s, o.type, today);
    if (n >= (o.type === 'quit' ? MAX_QUIT : MAX_BUILD)) return null;
    const h = { id: o.id || Math.random().toString(36).slice(2, 9), n: ++s.seq, type: o.type === 'quit' ? 'quit' : 'build', name: clip(o.name, 40), color: o.color | 0, start: today, off: [],
      small: clip(o.small, 40), sched: [{ from: today, days: cleanDays(o.days) }], rate: [{ from: today, money: num(o.money), mins: num(o.mins) }], goal: clip(o.goal, 40), price: num(o.price), plan: clip(o.plan, 200) };
    s.habits.push(h);
    if (!s.start || today < s.start) s.start = today;
    return h;
  }
  function editHabit(s, id, o, today) {
    const h = s.habits.find(x => x.id === id); if (!h) return null;
    if (o.name !== undefined && clip(o.name, 40)) h.name = clip(o.name, 40);
    for (const k of ['small', 'goal']) if (o[k] !== undefined) h[k] = clip(o[k], 40);
    if (o.plan !== undefined) h.plan = clip(o.plan, 200);
    if (o.price !== undefined) h.price = num(o.price);
    if (o.color !== undefined) h.color = o.color | 0;
    if (o.days) h.sched = setHist(h.sched, mark(s, today, id) ? addDays(today, 1) : today, { days: cleanDays(o.days) });
    if (o.money !== undefined) h.rate = setHist(h.rate, today, { money: num(o.money), mins: num(o.mins) });
    return h;
  }
  // pausing a habit keeps every day it has. If today is already marked, or clean for a quit habit, it rests from tomorrow
  function archive(s, id, today) {
    const h = s.habits.find(x => x.id === id); if (!h || h.off.some(o => !o.to)) return;
    h.off.push({ from: mark(s, today, id) || h.type === 'quit' ? addDays(today, 1) : today, to: null });
  }
  function restore(s, id, today) {
    const h = s.habits.find(x => x.id === id); if (!h) return false;
    const o = h.off.find(x => !x.to); if (!o) return false;
    if (room(s, h.type, today) >= (h.type === 'quit' ? MAX_QUIT : MAX_BUILD)) return false;
    if (o.from >= today) h.off = h.off.filter(x => x !== o); else o.to = today;
    return true;
  }
  function remove(s, id) {
    s.habits = s.habits.filter(h => h.id !== id);
    for (const d of Object.keys(s.log)) { delete s.log[d][id]; if (!Object.keys(s.log[d]).length) delete s.log[d]; }
    s.urges = s.urges.filter(u => u.id !== id);
    if (!s.habits.length) { s.start = null; s.log = {}; s.seen = null; s.skip = []; s.hung = 0; }
  }
  function move(s, id, by) { // among its own kind, because the two kinds are shown apart
    const me = s.habits.find(h => h.id === id), vis = s.habits.filter(h => me && h.type === me.type && !resting(h)), i = vis.findIndex(h => h.id === id), j = i + by;
    if (i < 0 || j < 0 || j >= vis.length) return;
    const a = s.habits.indexOf(vis[i]), b = s.habits.indexOf(vis[j]);
    [s.habits[a], s.habits[b]] = [s.habits[b], s.habits[a]];
  }

  // ---------- marking ----------
  // today and the 7 days before it can be marked or corrected; streaks and free misses are always worked out again from the marks
  const canEdit = (d, today) => d <= today && diff(d, today) <= FIX;
  function setMark(s, d, id, v, today) {
    const h = s.habits.find(x => x.id === id);
    if (!h || !due(s, h, d) || !canEdit(d, today)) return false;
    v = h.type === 'quit' ? (v ? 1 : 0) : (v === 2 ? 2 : v ? 1 : 0);
    if (v) (s.log[d] = s.log[d] || {})[id] = v;
    else if (s.log[d]) { delete s.log[d][id]; if (!Object.keys(s.log[d]).length) delete s.log[d]; }
    return true;
  }

  // ---------- days ----------
  // hit: true (counts), false (nothing done), null (a rest day, or no habits yet: it neither helps nor hurts)
  function day(s, d) {
    const on = live(s, d).slice().sort(bySeq);
    const allBuilds = on.filter(h => h.type === 'build');
    const builds = allBuilds.filter(h => due(s, h, d)).map(h => ({ h, v: mark(s, d, h.id) }));
    const quits = on.filter(h => h.type === 'quit' && due(s, h, d)).map(h => ({ h, slip: !!mark(s, d, h.id) }));
    let hit = null;
    if (allBuilds.length) hit = builds.length ? builds.some(b => b.v > 0) : null;
    else if (quits.length) hit = quits.every(q => !q.slip);
    return { d, builds, quits, hit, quitOnly: !allBuilds.length, full: builds.length > 0 && builds.every(b => b.v > 0), left: builds.filter(b => !b.v).length };
  }
  // walks a list of {d, r}, the last one being today. r is true, false, null (rest), or 'slip', which no free miss covers
  function walk(list, today, safeDays) {
    let streak = 0, best = 0, total = 0, safe = safeDays, since = 0; const covered = [];
    for (const { d, r } of list) {
      if (r === null) continue;
      if (r === 'slip') { streak = 0; safe = safeDays; since = 0; continue; }
      if (r) {
        streak++; total++; if (streak > best) best = streak;
        if (safe < safeDays && ++since >= REFILL) { safe++; since = 0; }
      } else {
        if (d === today) continue; // today is still open
        if (!streak) continue;
        if (safe > 0) { if (safe === safeDays) since = 0; safe--; covered.push(d); } else { streak = 0; safe = safeDays; since = 0; }
      }
    }
    return { streak, best, total, safe, covered };
  }
  function range(from, to) { const out = []; for (let d = from; d && d <= to; d = addDays(d, 1)) out.push(d); return out; }
  function overall(s, today) {
    const days = range(s.start, today).map(d => { const x = day(s, d); return { d, r: x.quitOnly && x.hit !== null ? (x.hit ? (d === today ? null : true) : 'slip') : x.hit }; });
    return walk(days, today, SAFE);
  }
  // each habit has its own streak. Build habits have their own two free misses.
  // a slip in a quit habit is never covered: the count starts again, the total and the best stay. Only finished days count, so a slip today takes nothing back
  function habit(s, h, today) {
    const days = range(h.start, today).filter(d => due(s, h, d));
    if (h.type !== 'quit') return walk(days.map(d => ({ d, r: mark(s, d, h.id) > 0 })), today, SAFE);
    let streak = 0, best = 0, total = 0;
    for (const d of days) if (mark(s, d, h.id)) streak = 0; else if (d < today) { streak++; total++; best = Math.max(best, streak); }
    return { streak, best, total, safe: 0, covered: [] };
  }
  // gold means one thing: everything done, and no slip, as far as is known
  const isGold = (s, d) => { const x = day(s, d); return x.full && !x.quits.some(q => q.slip) && !(unknown(s, d) && live(s, d).some(h => h.type === 'quit')); };

  // ---------- savings: every finished clean day adds what the habit used to take ----------
  function saved(s, h, today) {
    let money = 0, mins = 0;
    for (const d of range(h.start, addDays(today, -1))) if (due(s, h, d) && !mark(s, d, h.id)) { const r = at(h.rate, d); money += r.money; mins += r.mins; }
    return { money: Math.round(money * 100) / 100, mins: Math.round(mins) };
  }

  // ---------- panels of 30 days ----------
  const panelOf = (s, d) => Math.max(0, Math.floor(diff(s.start, d) / PANEL));
  const panelDays = (s, i) => Array.from({ length: PANEL }, (_, k) => addDays(s.start, i * PANEL + k));

  // ---------- the hardest weekday, over the last 8 weeks. null until two weeks are known, -1 when none stands out ----------
  function hardDay(s, today) {
    let from = addDays(today, -56); if (from < s.start) from = s.start;
    const wk = Array.from({ length: 7 }, (_, i) => ({ i, got: 0, of: 0, n: 0 })); let n = 0;
    for (const d of range(from, addDays(today, -1))) {
      const x = day(s, d), all = x.builds.length + x.quits.length; if (!all) continue;
      const w = wk[weekday(d)]; w.of += all; w.n++; n++; w.got += x.builds.filter(b => b.v).length + x.quits.filter(q => !q.slip).length;
    }
    if (n < 14) return null;
    const l = wk.filter(w => w.n >= 2).map(w => ({ i: w.i, r: w.got / w.of })).sort((a, b) => a.r - b.r);
    return l.length > 1 && l[1].r - l[0].r > .04 && l[0].r < .85 ? l[0].i : -1;
  }

  // ---------- the calendar: one month, for everything or for one habit ----------
  // what one day was: full, part, small, safe (missed but covered), miss, slip, rest, open (today, not done yet) or none
  const monthOf = d => d.slice(0, 7), nextMonth = (m, by) => { const n = +m.slice(0, 4) * 12 + +m.slice(5) - 1 + by; return Math.floor(n / 12) + '-' + p2(n % 12 + 1); };
  // the screen shows three colours. Rest days, today while open, and days before the start have none
  // clean = there are quit habits that day, with no slip in all of them, which is worth something even when nothing else was done
  const tone = (k, slip, clean) => k === 'full' || k === 'small' ? (slip ? 'yellow' : 'green') : k === 'part' ? 'yellow' : k === 'miss' || k === 'safe' ? (clean ? 'yellow' : 'red') : k === 'slip' || (k === 'rest' && slip) ? 'red' : '';
  function month(s, m, today, id) {
    const h = id ? s.habits.find(x => x.id === id) : null, covered = new Set((h ? habit(s, h, today) : overall(s, today)).covered), first = m + '-01', days = [];
    const kind = d => {
      if (d > today || !s.start || d < s.start) return ['none'];
      if (h) {
        if (!active(h, d)) return ['none']; if (!due(s, h, d)) return ['rest'];
        const v = mark(s, d, h.id); if (h.type === 'quit') return [v ? 'slip' : d === today ? 'open' : 'full'];
        return [v === 1 ? 'full' : v === 2 ? 'small' : d === today ? 'open' : covered.has(d) ? 'safe' : 'miss'];
      }
      const x = day(s, d), slip = x.quits.some(q => q.slip);
      if (x.hit === null) return [live(s, d).length ? 'rest' : 'none', slip];
      if (x.quitOnly) return [!x.hit ? 'slip' : d === today ? 'open' : 'full'];
      return [x.hit ? (x.full ? 'full' : 'part') : d === today ? 'open' : covered.has(d) ? 'safe' : 'miss', slip, x.quits.length > 0 && !slip];
    };
    for (let d = first; monthOf(d) === m; d = addDays(d, 1)) { const [k, slip, clean] = kind(d); days.push({ d, k, c: tone(k, slip, clean) }); }
    const n = c => days.filter(x => x.c === c).length;
    return { days, green: n('green'), yellow: n('yellow'), red: n('red') };
  }

  // ---------- days when the app was not opened ----------
  // they are put aside as unknown at once. The app asks about the last 7; what is never answered stays out of every count
  // the clock was ahead and is right again when today falls inside the newest gap: what was noted for days that have not come is taken back.
  // a clock that is behind for a while falls in no such gap, so nothing changes and the days already known stay known
  function clockBack(s, today) {
    const g = s.skip[s.skip.length - 1], wrong = g && today >= addDays(g.from, -1) && today <= g.to && diff(g.to, s.seen) <= 2 * FIX;
    if (!wrong && s.habits.some(h => h.type === 'quit')) return;
    if (wrong) { s.skip.pop(); if (g.from < today) s.skip.push({ from: g.from, to: addDays(today, -1) }); }
    s.seen = today; if (s.start && s.hung !== null) s.hung = Math.min(s.hung, panelOf(s, today));
    if (s.backup > today) s.backup = today; if (s.set.later > today) s.set.later = today;
  }
  function noteGap(s, today) {
    if (s.seen > today) return clockBack(s, today);
    if (s.seen && diff(s.seen, today) >= 2) { const g = { from: addDays(s.seen, 1), to: addDays(today, -1) }; if (range(g.from, g.to).some(d => live(s, d).some(h => h.type === 'quit'))) s.skip.push(g); }
    if (!s.seen || today > s.seen) s.seen = today;
  }
  const toAsk = (s, today) => s.start ? range(addDays(today, -FIX), addDays(today, -1)).filter(d => unknown(s, d) && live(s, d).some(h => h.type === 'quit')) : [];
  function answered(s, today) { const cut = addDays(today, -FIX - 1); s.skip = s.skip.map(g => ({ from: g.from, to: g.to > cut ? cut : g.to })).filter(g => g.from <= g.to); }

  // ---------- reading a backup: keep only what we know, with sane values ----------
  const clip = (x, n) => typeof x === 'string' ? Array.from(x.replace(/[\u0000-\u001f\u007f]+/g, ' ')).slice(0, n).join('').trim() : '';
  const num = x => { x = typeof x === 'string' ? parseFloat(western(x)) : x; return Number.isFinite(x) && x > 0 ? Math.min(x, 1e7) : 0; };
  const western = x => x.replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632).replace(/٫/g, '.').replace(/\s/g, '').replace(/^(\d+),(\d{1,2})$/, '$1.$2').replace(/[,٬]/g, '');
  const cleanDays = a => { const r = Array.isArray(a) ? [...new Set(a.filter(x => Number.isInteger(x) && x >= 0 && x < 7))].sort() : []; return r.length ? r : [0, 1, 2, 3, 4, 5, 6]; };
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.habits)) return null;
    const s = fresh(), ids = new Set();
    for (const r of raw.habits.slice(0, 200)) {
      if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !/^[a-z0-9]{1,20}$/i.test(r.id) || ids.has(r.id) || !isDate(r.start) || !clip(r.name, 40)) continue;
      ids.add(r.id);
      const hist = (a, f, d) => { const l = (Array.isArray(a) ? a : []).filter(x => x && isDate(x.from)).slice(0, 400).map(x => Object.assign({ from: x.from }, f(x))).sort((x, y) => x.from < y.from ? -1 : 1); return l.length ? l : [Object.assign({ from: r.start }, d)]; };
      s.habits.push({ id: r.id, n: Number.isInteger(r.n) ? r.n : s.habits.length + 1, type: r.type === 'quit' ? 'quit' : 'build', name: clip(r.name, 40), color: Number.isInteger(r.color) && r.color >= 0 && r.color < 8 ? r.color : 0, start: r.start,
        off: (Array.isArray(r.off) ? r.off : []).filter(o => o && isDate(o.from) && (o.to === null || isDate(o.to))).slice(0, 200).map(o => ({ from: o.from, to: o.to })),
        small: clip(r.small, 40), sched: hist(r.sched, x => ({ days: cleanDays(x.days) }), { days: cleanDays() }), rate: hist(r.rate, x => ({ money: num(x.money), mins: num(x.mins) }), { money: 0, mins: 0 }),
        goal: clip(r.goal, 40), price: num(r.price), plan: clip(r.plan, 200) || clip(r.note, 200) }); // older backups held a note
    }
    s.seq = s.habits.reduce((m, h) => Math.max(m, h.n), 0);
    const type = Object.fromEntries(s.habits.map(h => [h.id, h.type]));
    for (const d of Object.keys(raw.log && typeof raw.log === 'object' ? raw.log : {})) {
      if (!isDate(d) || !raw.log[d] || typeof raw.log[d] !== 'object') continue;
      for (const id of Object.keys(raw.log[d])) { const v = raw.log[d][id]; if (ids.has(id) && (v === 1 || (v === 2 && type[id] === 'build'))) (s.log[d] = s.log[d] || {})[id] = v; }
    }
    s.start = s.habits.reduce((m, h) => !m || h.start < m ? h.start : m, null);
    if (isDate(raw.start) && s.start && raw.start < s.start) s.start = raw.start;
    if (isDate(raw.opened)) s.opened = raw.opened;
    if (isDate(raw.seen)) s.seen = raw.seen;
    if (isDate(raw.backup)) s.backup = raw.backup;
    s.skip = (Array.isArray(raw.skip) ? raw.skip : []).filter(g => g && isDate(g.from) && isDate(g.to) && g.from <= g.to).slice(-400).map(g => ({ from: g.from, to: g.to }));
    s.hung = Number.isInteger(raw.hung) && raw.hung >= 0 ? raw.hung : null; // null: from before pictures were announced
    s.urges = (Array.isArray(raw.urges) ? raw.urges : []).filter(u => u && isDate(u.d) && ids.has(u.id)).slice(-5000).map(u => ({ d: u.d, id: u.id, ok: u.ok === true }));
    const t = raw.set || {};
    s.set = { remind: t.remind === true, time: TIME.test(t.time) ? t.time : '21:00', sound: t.sound !== false };
    if (t.asked === true) s.set.asked = true; // the reminder was offered
    if (isDate(t.later)) s.set.later = t.later; // the backup card was put off on this day
    return s;
  }

  const Core = { NAME, SAFE, REFILL, PANEL, FIX, MAX_BUILD, MAX_QUIT, dayOf, addDays, diff, weekday, isDate, fresh, at, unknown, resting, room, active, live, due, mark, addHabit, editHabit, archive, restore, remove, move, canEdit, setMark, day, walk, range, overall, habit, isGold, saved, panelOf, panelDays, hardDay, month, monthOf, nextMonth, noteGap, toAsk, answered, clean, num, clip };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core; else root.Core = Core;
})(typeof self !== 'undefined' ? self : this);
