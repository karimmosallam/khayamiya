/* Khayamiya screens. State `s` follows core.js; `ui` holds what is open right now. */
(function () {
  'use strict';
  const C = Core, P = self.PREVIEW || null, VERSION = '2026-12-28a'; // the same as in sw.js
  const $ = q => document.querySelector(q), view = $('#view'), nav = $('#nav'), sheet = $('#sheet'), box = $('#sheet .box'), urgeEl = $('#urge');
  const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WEEK = [6, 0, 1, 2, 3, 4, 5]; // the week starts on Saturday
  const now = () => Date.now() + (P ? P.shift() : 0);
  const today = () => C.dayOf(now()), lateNight = () => new Date(now()).getHours() < 3;
  const nice = d => DAYS[C.weekday(d)] + ', ' + short(d), short = d => +d.slice(8) + ' ' + MON[+d.slice(5, 7) - 1];
  const count = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const egp = n => 'EGP ' + n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const hours = m => m < 60 ? m + ' min' : (Math.round(m / 6) / 10).toLocaleString('en-US') + (m === 60 ? ' hour' : ' hours');
  const HEX = c => Art.COLORS[c] || Art.COLORS[0];
  const name = h => `<bdi>${esc(h.name)}</bdi>`;

  let s = C.fresh(), shown = null; // shown = the day on screen when it was last drawn
  const ui = { tab: 'today', anim: null, open: false, day: null, form: null, urge: null, month: null, hab: null }; // day = the day whose sheet is open

  // ---------- saving ----------
  let warned = false;
  function save() {
    drawn = {};
    Store.save(s).then(ok => { if (!ok && !warned && !P) { warned = true; toast('This phone is not saving. Your marks may be lost when you close the app.'); } });
    badge(); Push.sync();
  }
  const leftToday = () => s.start ? C.day(s, today()).left : 0;
  function badge() { try { const n = leftToday(); if (navigator.setAppBadge) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {}); } catch (e) { /* no badge here */ } }

  // ---------- a day as a pattern ----------
  function spec(d, live, anim) {
    const x = C.day(s, d), sm = a => a.map(b => ({ c: b.h.color, v: b.v, slip: b.slip }));
    return { seed: d, builds: sm(x.builds), quits: sm(x.quits), live, gold: C.isGold(s, d), anim: anim ? x.builds.findIndex(b => b.h.id === anim) : null };
  }
  const patchOf = (d, live, anim) => Art.patch(spec(d, live, anim));
  function label(d) { const x = C.day(s, d), sl = x.quits.filter(q => q.slip).length; return [x.builds.length ? `${x.builds.length - x.left} of ${x.builds.length} done` : '', sl ? count(sl, 'slip') : ''].filter(Boolean).join(', ') || 'nothing to do'; }

  // ---------- today ----------
  function lineFor(d, x, o) {
    if (s.opened !== d) return "Tap to open today's pattern";
    if (!x.builds.length) return x.quits.length ? (x.quits.some(q => q.slip) ? 'Tomorrow is a new day' : 'Clean so far today') : 'Day off. Enjoy it.';
    const y = C.addDays(d, -1), missed = o.total > 0 && s.start <= y && C.day(s, y).hit === false, did = x.builds.length - x.left, hi = missed ? 'Welcome back. ' : '';
    if (!x.left) return hi + 'Everything is done today' + (hi ? '.' : '');
    if (did) return hi + count(x.left, 'habit') + ' left today' + (hi ? '.' : '');
    return missed ? (o.covered.includes(y) ? 'You missed yesterday, but your streak is safe' : 'Welcome back. Start with one habit.') : 'Tap a habit when you do it';
  }
  const flaps = d => { const k = +d.slice(8) % 4, c = [['#1e3f97', '#16307a'], ['#0b8a8f', '#08696d'], ['#f9b912', '#d99a00'], ['#8e2a6b', '#6d1d51']][k];
    return `<svg class="fold" viewBox="0 0 100 100" aria-hidden="true">${['M0 0H100L50 52z', 'M100 0V100L48 50z', 'M100 100H0L50 48z', 'M0 100V0L52 50z'].map((p, i) => `<g class="flap f${i}"><path d="${p}" fill="${c[i % 2]}"/><path d="${['M9 4H91L50 46z', 'M96 9V91L54 50z', 'M91 96H9L50 54z', 'M4 91V9L46 50z'][i]}" fill="none" stroke="#fff" stroke-width=".9" stroke-dasharray="2.4 1.8"/></g>`).join('')}<g class="seal"><circle cx="50" cy="50" r="12" fill="#cf2030" stroke="#fffaf0" stroke-width="1.4"/><polygon points="${Art.star(8, 8.5, 4)}" fill="#fffaf0"/></g></svg>`; };

  // the same rows serve Today and the sheet of any day that can still be corrected (past = true)
  function row(d, b, past) {
    const h = b.h, st = past ? null : C.habit(s, h, d), c = HEX(h.color), on = b.v > 0, at = `data-id="${h.id}" data-d="${d}"`;
    return `<li class="h${on ? ' on' : ''}" style="--c:${c};--ct:${c}${on ? '2b' : '00'};--k:${h.color === 1 ? '#2b1503' : '#fff'}">
      <button class="hit" data-a="mark" ${at} data-k="m${h.id}" aria-pressed="${on}"><i>${b.v === 1 ? CHECK : b.v === 2 ? HALF : ''}</i><span>${name(h)}${b.v === 2 ? `<small>Small version: <bdi>${esc(h.small || 'done')}</bdi></small>` : ''}</span></button>
      ${h.small && !on ? `<button class="mini" data-a="small" ${at} data-k="s${h.id}" aria-label="Do the small version: ${esc(h.small)}"><small>Or just</small><bdi>${esc(h.small)}</bdi></button>` : ''}
      ${past ? '' : `<button class="n" data-a="habit" ${at} data-k="n${h.id}" aria-label="${esc(h.name)}, ${count(st.streak, 'day')} in a row. Details"><b>${st.streak}</b>${st.streak === 1 ? 'day' : 'days'}</button>`}</li>`;
  }
  function quitRow(d, q, past) {
    const h = q.h, st = C.habit(s, h, today()), sv = C.saved(s, h, today()), kept = sv.money ? egp(sv.money) + ' saved' : sv.mins ? hours(sv.mins) + ' saved' : '', c = HEX(h.color), at = `data-id="${h.id}" data-d="${d}"`;
    const how = q.slip ? (past ? 'Slipped' : 'Slipped. Your total stays.') : past ? 'Clean' : (st.streak ? count(st.streak, 'day') + ' without it' : 'Clean so far today') + (kept ? ', ' + kept : '');
    return `<li class="h q" style="--ct:${c}${q.slip ? '00' : '2b'}"><${past ? 'div' : 'button'} class="hit"${past ? '' : ` data-a="habit" ${at} data-k="n${h.id}"`}><span>${name(h)}<small>${how}</small></span></${past ? 'div' : 'button'}>
      <div class="qb">${past ? '' : `<button data-a="urge" ${at} data-k="u${h.id}">Tempted?</button>`}<button data-a="${q.slip ? 'unslip' : 'slip'}" ${at} data-k="s${h.id}">${q.slip ? 'Undo the slip' : 'I slipped'}</button></div></li>`;
  }
  const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.7 4.7L19 7.5" fill="none" stroke="var(--k,#fff)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>', HALF = '<svg viewBox="0 0 24 24"><path d="M6 12h12" stroke="var(--k,#fff)" stroke-width="3.4" stroke-linecap="round"/></svg>';

  function drawToday() {
    const t = today(), x = C.day(s, t), o = C.overall(s, t), qo = x.quitOnly && x.hit !== null, folded = s.opened !== t, y = C.addDays(t, -1), rows = shownOrder(x, true), build = rows.filter(e => e.v !== undefined), quit = rows.filter(e => e.v === undefined);
    view.className = 'today';
    view.innerHTML = `<header class="field"><div class="hd"><div><h1>Today</h1><p>${nice(t)}${lateNight() ? ', until 3 AM' : ''}</p></div>
      <button class="streak" data-a="streak" data-k="streak" aria-label="${count(o.streak, 'day')} streak. ${qo ? '' : `You can miss ${count(o.safe, 'more day')}. `}Details"><b>${o.streak}</b><span>day streak${qo ? '' : `<small>${o.safe} free ${o.safe === 1 ? 'miss' : 'misses'}</small>`}</span></button></div>
      <button class="cloth${folded ? ' folded' : ''}${ui.open ? ' opening' : ''}${ui.party ? ' party' : ''}" data-a="cloth" data-k="cloth" aria-label="${folded ? "Open today's pattern" : 'Today, ' + label(t)}">${Art.svg(patchOf(t, true, ui.anim))}${folded || ui.open ? flaps(t) : ''}${ui.party ? bits() : ''}</button>
      <p class="line" aria-live="polite">${esc(lineFor(t, x, o))}</p></header>
      <div class="fringe"></div>
      <section class="list">${askCard(t)}<ul>${build.map(e => row(t, e)).join('')}</ul>${quit.length ? `<h2 class="sec">Quitting</h2><ul>${quit.map(e => quitRow(t, e)).join('')}</ul>` : ''}
      <div class="foot">${s.start <= y && C.day(s, y).left > 0 ? `<button data-a="day" data-d="${y}" data-k="yes">Fill in yesterday</button>` : ''}<button data-a="add" data-k="add">Add a habit</button></div></section>`;
  }
  // at most one question at a time, and only until it is answered
  function askCard(t) {
    const builds = C.live(s, t).some(h => h.type === 'build'), marked = Object.values(s.log).some(d => Object.keys(d).some(id => { const h = find(id); return h && h.type === 'build'; }));
    if (builds && marked && !s.set.remind && !s.set.asked && (P || Push.url)) return `<div class="ask"><p><b>Want one reminder a day?</b>${P ? 'This shows how it will ask. The reminder itself comes later.' : 'Only if something is still left to do.'}</p><div class="sw"><label for="f-ask">Time</label><input type="time" id="f-ask" data-c="time" value="${s.set.time}"></div><div class="qb"><button data-a="noremind" data-k="a1">No, thanks</button><button class="go" data-a="remind" data-k="a2">Turn on</button></div></div>`;
    const last = s.backup || s.start;
    if (C.diff(last, t) >= (s.backup ? 30 : 7) && !(s.set.later && C.diff(s.set.later, t) < 7)) return `<div class="ask"><p><b>Keep your days safe</b>${s.backup ? `Your last backup was ${count(C.diff(s.backup, t), 'day')} ago.` : 'They are on this phone only.'} Save one small file to iCloud or Files.</p><div class="qb"><button data-a="later" data-k="a1">Later</button><button class="go" data-a="backup" data-k="a2">Save backup</button></div></div>`;
    return '';
  }
  const shownOrder = (x, now) => { const i = h => s.habits.indexOf(h); return x.builds.slice().sort((a, b) => i(a.h) - i(b.h)).concat(x.quits.filter(q => !now || !resting(q.h)).sort((a, b) => i(a.h) - i(b.h))); };
  const bits = () => '<span class="bits" aria-hidden="true">' + Array.from({ length: 16 }, (_, i) => { const a = i / 16 * 6.283, r = 58 + (i * 37 % 30); return `<i style="--x:${Math.round(Math.cos(a) * r)}%;--y:${Math.round(Math.sin(a) * r)}%;background:${Art.COLORS[[1, 2, 3, 4, 7][i % 5]]}"></i>`; }).join('') + '</span>';

  function drawWelcome() {
    view.className = 'welcome';
    view.innerHTML = `<div class="frieze">${[1, 2, 3, 4, 5].map(i => Art.svg(Art.demo('w' + i))).join('')}</div><div class="hero">${Art.svg(Art.demo('welcome-3'))}</div>
      <div class="wtxt"><h1>Your habits, day by day</h1><p>Do a habit, and a piece of today's pattern fills in. You can miss two days without losing your streak.</p>
      <button class="btn y" data-a="add" data-t="build" data-k="b">Add a habit to build</button><button class="btn w" data-a="add" data-t="quit" data-k="q">Add a habit to quit</button>
      <button class="lnk" data-a="import" data-k="i">Restore a backup</button></div>`;
  }

  // ---------- my days: the calendar first, the picture of 30 days under it ----------
  function panelCells(i) { const t = today(); return C.panelDays(s, i).map(d => d > t || d < s.start ? Art.EMPTY : patchOf(d, d === t)); }
  const panelName = i => { const p = C.panelDays(s, i); return short(p[0]) + ' to ' + short(p[29]); };
  const uri = x => 'data:image/svg+xml,' + encodeURIComponent(x);
  // a picture is drawn once and kept until something is saved, because a year of them is slow to draw on every tap
  let drawn = {};
  const thumb = i => drawn[i + today()] || (drawn[i + today()] = drawThumb(i)), drawThumb = i => { const p = Art.panel(panelCells(i), 5); return uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${p.w} ${p.h}" width="${p.w}" height="${p.h}">${p.s}</svg>`); };
  function drawDays() {
    const t = today(), first = C.monthOf(s.start), last = C.monthOf(t) < first ? first : C.monthOf(t);
    if (!ui.month || ui.month > last || ui.month < first) ui.month = last;
    if (ui.hab && !find(ui.hab)) ui.hab = null;
    const m = ui.month, h = ui.hab && find(ui.hab), M = C.month(s, m, t, ui.hab), blank = (C.weekday(m + '-01') + 1) % 7; // the week starts on Saturday
    const words = (h ? [h] : s.habits).every(x => x.type === 'quit') ? { green: 'Clean', red: 'Slipped' } : h ? { green: 'Done', red: 'Missed' } : { green: 'Done', yellow: 'Partly', red: 'Missed' };
    const o = h ? C.habit(s, h, t) : C.overall(s, t), hard = h ? null : C.hardDay(s, t), i = C.panelOf(s, t), n = Math.max(1, Math.min(30, C.diff(C.panelDays(s, i)[0], t) + 1));
    view.className = 'mydays';
    view.innerHTML = `<header class="field">
      <div class="mon"><button data-a="month" data-by="-1" data-k="m-1" aria-label="Month before"${m > first ? '' : ' disabled'}><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h1 aria-live="polite">${MON[+m.slice(5) - 1]} ${m.slice(0, 4)}</h1><button data-a="month" data-by="1" data-k="m1" aria-label="Month after"${m < last ? '' : ' disabled'}><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>
      <div class="cal"><div class="wd" aria-hidden="true">${WEEK.map(k => `<span>${DAYS[k].slice(0, 2)}</span>`).join('')}</div><div class="cd">${'<span></span>'.repeat(blank)}${M.days.map(x => { const k = +x.d.slice(8);
        return x.d > t || x.d < s.start ? `<span class="off">${k}</span>` : `<button class="${x.c}${x.d === t ? ' now' : ''}" data-a="day" data-d="${x.d}" data-k="c${x.d}" aria-label="${nice(x.d)}${x.d === t ? ', today' : ''}${x.c ? ', ' + words[x.c] : ''}">${k}</button>`; }).join('')}</div></div></header>
      <section class="list"><p class="leg">${Object.keys(words).map(c => `<span><i class="${c}"></i>${words[c]} <b>${M[c]}</b></span>`).join('')}</p>
      <p class="sum">${count(o.total, 'day')} in total. Best streak: ${count(o.best, 'day')}.${hard !== null && hard >= 0 ? ` ${DAYS[hard]} is your hardest day.` : ''}</p>
      ${s.habits.length > 1 ? `<div class="ph"><label for="f-hab">Show</label><select id="f-hab" data-c="hab"><option value="">All habits</option>${s.habits.map(x => `<option value="${x.id}"${x === h ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>` : ''}
      <h2>Your 30-day picture</h2><p class="soft">Each day adds one square. ${n < 30 ? `${count(30 - n, 'day')} to go.` : 'Today is the last one.'}</p>
      <button class="big" data-a="pic" data-i="${i}" data-k="pic" aria-label="Open this picture"><img alt="" src="${thumb(i)}"></button><div class="gal">${Array.from({ length: ui.old ? i : Math.min(i, 2) }, (_, k) => i - 1 - k).map(k => `<button data-a="pic" data-i="${k}" data-k="g${k}"><img alt="" src="${thumb(k)}"><span>${panelName(k)}</span></button>`).join('')}</div>${i > 2 && !ui.old ? '<button class="lnk" data-a="older" data-k="older">Show older pictures</button>' : ''}</section>`;
  }

  function drawNav() {
    nav.hidden = !s.start;
    const b = (k, a, on, t, i) => `<button ${a} data-k="${k}"${on ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${i}</svg>${t}</button>`;
    nav.innerHTML = b('t1', 'data-a="tab" data-t="today"', ui.tab === 'today', 'Today', '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M12 7.5l4.5 4.5-4.5 4.5L7.5 12z"/>')
      + b('t2', 'data-a="tab" data-t="days"', ui.tab === 'days', 'My days', '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 2.8v3.7M16 2.8v3.7"/>')
      + b('t3', 'data-a="settings"', false, 'Settings', '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>');
  }
  function draw() {
    const k = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null, inView = view.contains(document.activeElement) || nav.contains(document.activeElement);
    shown = today();
    if (!s.start) drawWelcome(); else if (ui.tab === 'days') drawDays(); else drawToday();
    drawNav();
    ui.anim = null; ui.open = false; ui.party = false;
    if (inView && k) { const e = document.querySelector(`#app [data-k="${k}"]`); if (e) e.focus({ preventScroll: true }); }
    const m = $('meta[name=theme-color]'); if (m) m.content = ui.tab === 'days' && s.start ? '#1e3f97' : '#cf2030';
    document.body.className = ui.tab === 'days' && s.start ? 'navy' : '';
  }

  // ---------- sound: two soft plucks, silent when the phone is ---------
  let ac = null;
  function pluck(i) {
    if (!s.set.sound) return;
    try {
      ac = ac || new (self.AudioContext || self.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
      const T = ac.currentTime, base = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      (i >= 5 ? [0, 2, 3, 5] : [i, i + 1]).forEach((q, j) => { const o = ac.createOscillator(), g = ac.createGain(), t = T + j * .09; o.type = 'triangle'; o.frequency.value = base[Math.min(5, q)]; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.13, t + .012); g.gain.exponentialRampToValueAtTime(.0008, t + .42); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .45); });
    } catch (e) { /* no sound here */ }
  }
  let tt = 0;
  function toast(m) { const e = $('#toast'); e.textContent = m; e.className = 'on'; clearTimeout(tt); tt = setTimeout(() => { e.className = ''; }, 4200); }

  // ---------- marking ----------
  function marked(d, id, v) {
    const t = today(), before = C.day(s, d), o0 = C.overall(s, t);
    if (!C.setMark(s, d, id, v, t)) return refresh();
    if (d === t && s.opened !== t) { s.opened = t; ui.open = true; }
    const x = C.day(s, d), o1 = C.overall(s, t);
    if (v && find(id).type === 'build') { ui.anim = id; ui.party = d === t && x.full && !before.full; pluck(ui.party ? 5 : Math.min(4, x.builds.length - x.left - 1)); if ([7, 14, 30, 50, 66, 100, 150, 200, 250, 300, 365, 500, 730, 1000].includes(o1.streak) && o1.streak > o0.streak) toast(o1.streak + ' days in a row'); }
    save(); refresh();
  }
  // redraws what is open on screen: the sheet of a day, or the page
  function refresh() { if (ui.day && !sheet.hidden) { const y = box.scrollTop, k = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.k; daySheet(ui.day); box.scrollTop = y; const e = k && box.querySelector(`[data-k="${k}"]`); if (e) e.focus({ preventScroll: true }); } else draw(); }

  // ---------- sheets ----------
  let lastFocus = null;
  function openSheet(html, cls) {
    ui.day = null; if (sheet.hidden) lastFocus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : null;
    box.className = 'box ' + (cls || ''); box.innerHTML = `<button class="x" data-a="close" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></button>` + html;
    sheet.hidden = false; box.scrollTop = 0; $('#app').inert = true; const h = box.querySelector('h2'); if (h) box.setAttribute('aria-label', h.textContent); box.focus({ preventScroll: true });
  }
  function closeSheet() {
    if (sheet.hidden) return; sheet.hidden = true; box.innerHTML = ''; ui.form = null; ui.day = null; if (urgeEl.hidden) $('#app').inert = false; draw();
    const e = lastFocus && document.querySelector(`#app [data-k="${lastFocus}"]`); if (e) e.focus({ preventScroll: true });
    if (ui.pending) arrive();
  }
  const find = id => s.habits.find(h => h.id === id);
  const resting = C.resting;

  function streakSheet() {
    const t = today(), o = C.overall(s, t), x = C.day(s, t), qo = x.quitOnly && x.hit !== null;
    const first = qo ? (o.streak ? 'A slip starts it again from 0.' : 'Finish one clean day to start.') : !o.streak ? 'Do one habit to start.' : o.safe ? `You can miss ${count(o.safe, 'more day')} without losing it.` : 'You have no free misses left. If you miss one more day, it starts again from 0.';
    openSheet(`<h2>${count(o.streak, 'day')} in a row</h2><p>${first}</p>
      <ul class="rules">${qo ? '<li>A day counts when it ends with no slip.</li><li>A slip starts the streak again, but not your total.</li>' : '<li>A day counts when you do at least one habit. The small version counts too.</li><li>You can miss 2 days without losing your streak. Every 7 days you do gives one back.</li>'}<li>Your day ends at 3 AM. You can correct the last 7 days in My days.</li></ul>`);
  }

  function habitSheet(id) {
    const h = find(id), t = today(); if (!h) return;
    const st = C.habit(s, h, t), q = h.type === 'quit', sv = q ? C.saved(s, h, t) : null, rest = resting(h), r = C.at(h.rate, t), held = s.urges.filter(u => u.id === id && u.ok).length;
    openSheet(`<h2 class="hn" style="--c:${HEX(h.color)}"><i></i>${name(h)}</h2>
      <div class="nums"><div><b>${st.streak}</b>${q ? 'days without it' : 'day streak'}</div><div><b>${st.total}</b>days in total</div><div><b>${st.best}</b>best streak</div></div>
      ${q && (r.money || r.mins || sv.money || sv.mins) ? savedCard(h, sv) : ''}${q && h.plan ? planCard(h) : ''}${held ? `<p class="soft">You were tempted and held off ${count(held, 'time')}.</p>` : ''}
      ${rest ? '<p class="soft">This habit is paused.</p>' : ''}
      <div class="acts"><button class="btn r" data-a="edit" data-id="${id}">Edit</button>${rest ? `<button class="btn" data-a="wake" data-id="${id}">Start it again</button><button class="btn dan" data-a="del" data-id="${id}">Delete for good</button>` : `<button class="btn" data-a="rest" data-id="${id}">Pause it</button>`}</div>`);
  }
  function savedCard(h, sv) {
    const pc = h.price ? Math.min(100, Math.floor(sv.money / h.price * 100)) : 0, L = [], since = (h.rate.find(r => r.money || r.mins) || h.rate[0]).from;
    if (sv.money || C.at(h.rate, today()).money) L.push(egp(sv.money)); if (sv.mins) L.push(hours(sv.mins));
    return `<div class="saved"><b>${L.join(' and ') || egp(0)}</b><span>saved ${since > h.start ? 'since ' + short(since) : 'so far'}</span>${h.price ? `<div class="bar"><i style="width:${pc}%"></i></div><p>${pc >= 100 ? 'You have enough for ' : pc + '% of the way to '}<bdi>${esc(h.goal || 'your goal')}</bdi>, ${egp(h.price)}</p>` : ''}</div>`;
  }
  const planCard = h => `<div class="note"><b>Your plan: when I am tempted, I will</b><p dir="auto">${esc(h.plan)}</p></div>`;

  // ---------- add and edit ----------
  const full = t => s.start && C.room(s, t, today()) >= (t === 'quit' ? C.MAX_QUIT : C.MAX_BUILD);
  const FULL = { quit: 'You can quit up to 4 habits at a time', build: 'You can build up to 6 habits at a time' };
  function editor(type, id) {
    const h = id ? find(id) : null, r = h ? C.at(h.rate, today()) : null, used = C.live(s, today()).map(x => x.color);
    const order = (h ? h.type : type) === 'quit' ? [3, 6, 5, 2, 7, 0, 4, 1] : [0, 1, 2, 4, 5, 7, 6, 3];
    ui.form = { type: h ? h.type : type, id: id || null, days: h ? h.sched[h.sched.length - 1].days.slice() : [0, 1, 2, 3, 4, 5, 6], color: h ? h.color : (order.find(c => !used.includes(c)) ?? order[0]) };
    const q = ui.form.type === 'quit', v = (k, x) => ` value="${esc(h && x ? x : '')}" id="f-${k}" name="${k}"`;
    const extra = h && (h.small || h.price || (r && (r.money || r.mins)) || ui.form.days.length < 7);
    openSheet(`<h2>${h ? 'Edit habit' : q ? 'A habit to quit' : 'A habit to build'}</h2><form id="hf" autocomplete="off">
      ${h ? '' : `<div class="seg"><button type="button" data-a="ftype" data-t="build" aria-pressed="${!q}">Build</button><button type="button" data-a="ftype" data-t="quit" aria-pressed="${q}">Quit</button></div>`}
      <label for="f-name">${q ? 'What do you want to stop?' : 'What do you want to do?'}</label><input dir="auto" maxlength="40" required enterkeyhint="done"${v('name', h && h.name)}>
      <p class="soft">${q ? 'Every day counts as clean unless you mark a slip.' : 'Keep it easy enough for a bad day.'}</p>
      ${q ? `<label for="f-plan">When I am tempted, I will</label><input dir="auto" maxlength="200" placeholder="go for a short walk"${v('plan', h && h.plan)}>` : ''}
      <details${extra ? ' open' : ''}><summary>More options</summary>
      ${q ? `<div class="two"><div><label for="f-money">Money it costs a day</label><input inputmode="decimal" placeholder="EGP"${v('money', r && r.money)}></div><div><label for="f-mins">Minutes it takes a day</label><input inputmode="numeric"${v('mins', r && r.mins)}></div></div><p class="soft">What you save counts from the day you write this.</p>
        <div class="two"><div><label for="f-goal">Saving for</label><input dir="auto" maxlength="40"${v('goal', h && h.goal)}></div><div><label for="f-price">Its price</label><input inputmode="decimal" placeholder="EGP"${v('price', h && h.price)}></div></div>`
      : `<label for="f-small">Small version for a busy day</label><input dir="auto" maxlength="40"${v('small', h && h.small)}><p class="soft">It keeps the streak too.</p>
        <span class="lab">Which days</span><div class="days">${WEEK.map(i => `<button type="button" data-a="fday" data-i="${i}" aria-pressed="${ui.form.days.includes(i)}" aria-label="${DAYS[i]}">${DAYS[i].slice(0, 2)}</button>`).join('')}</div>`}
      <span class="lab">Colour</span><div class="cols">${Art.COLORS.map((c, i) => `<button type="button" data-a="fcol" data-i="${i}" aria-pressed="${ui.form.color === i}" aria-label="${Art.NAMES[i]}" style="background:${c}"></button>`).join('')}</div></details>
      <button class="btn r" type="submit">${h ? 'Save' : 'Add habit'}</button></form>`);
    if (!h) setTimeout(() => { const n = $('#f-name'); if (n) n.focus(); }, 60);
  }
  function submit(f) {
    const F = ui.form; if (!F) return;
    const g = k => { const e = f.elements[k]; return e ? e.value : undefined; }, o = { name: g('name'), color: F.color };
    if (!C.clip(o.name, 40)) { f.elements.name.focus(); return toast('Give it a name first'); }
    if (F.type === 'quit') Object.assign(o, { money: g('money') || 0, mins: g('mins') || 0, goal: g('goal'), price: g('price') || 0, plan: g('plan') }); else Object.assign(o, { small: g('small'), days: F.days });
    let h;
    if (F.id) h = C.editHabit(s, F.id, o, today()); else { o.type = F.type; h = C.addHabit(s, o, today()); }
    if (!h) return toast(FULL[F.type]);
    s.seen = s.seen || today();
    const n = C.live(s, today()).length; ui.tab = 'today'; save(); closeSheet();
    if (!F.id) toast(!C.due(s, h, today()) ? 'Added. It shows on the days you chose.' : n > 5 ? 'Added. Five or fewer is easier to keep.' : 'Added');
  }

  // ---------- tempted: wait three minutes with the cards, then say how it went ----------
  const X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>', clock = n => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0'), WAIT = 180;
  function urge(id) {
    if (!find(id)) return; ui.urge = { id, t0: 0, iv: 0, game: null }; urgeEl.hidden = false; $('#app').inert = true; urgeWait();
  }
  function urgeWait() {
    const U = ui.urge, h = find(U.id); U.t0 = Date.now(); clearInterval(U.iv);
    urgeEl.innerHTML = `<div class="uh"><h2>Wait 3 minutes</h2><b id="ut">3:00</b><button class="ux" data-a="uclose" aria-label="Close">${X}</button></div><p class="usub">The feeling often gets weaker if you wait. Find the matching cards until then.</p>${h.plan ? planCard(h) : ''}<div id="ug"></div>${P ? '<button class="lnk" data-a="uskip">Preview: skip the wait</button>' : ''}`;
    U.game = Game.mount($('#ug'), { sound: pluck });
    U.iv = setInterval(() => { const left = WAIT - (Date.now() - U.t0) / 1000, e = $('#ut'); if (left <= 0) urgeAsk(); else if (e) e.textContent = clock(Math.ceil(left)); }, 500);
    urgeEl.scrollTop = 0; urgeEl.querySelector('.ux').focus({ preventScroll: true });
  }
  function urgeAsk() {
    const U = ui.urge; clearInterval(U.iv); if (U.game) U.game.stop(); U.game = null; pluck(5);
    urgeEl.innerHTML = `<div class="uh"><h2>How did it go?</h2><button class="ux" data-a="uclose" aria-label="Close without answering">${X}</button></div><p class="usub">3 minutes are over.</p>
      <button class="btn y" data-a="passed" disabled>I held off</button><button class="btn w" data-a="umore" disabled>Give me 3 more minutes</button><button class="btn t" data-a="uslip" disabled>I slipped<small>Your total stays</small></button>`;
    urgeEl.scrollTop = 0; setTimeout(() => urgeEl.querySelectorAll('.btn').forEach(b => { b.disabled = false; }), P ? 0 : 700); // so a tap meant for a card is not an answer
  }
  function closeUrge() { if (!ui.urge) return; clearInterval(ui.urge.iv); if (ui.urge.game) ui.urge.game.stop(); ui.urge = null; urgeEl.hidden = true; urgeEl.innerHTML = ''; $('#app').inert = false; draw(); if (ui.pending) arrive(); }
  function endUrge(ok) {
    const id = ui.urge.id, t = today(); s.urges.push({ d: t, id, ok }); if (!ok) C.setMark(s, t, id, 1, t);
    const n = s.urges.filter(u => u.ok && u.id === id).length; ui.tab = 'today'; save(); closeUrge();
    if (ok) { pluck(5); toast(n === 1 ? 'Well done. You held off.' : `Well done. You held off ${n} times so far.`); } else slipped(id);
  }
  const slipped = id => { const n = C.habit(s, find(id), today()).total; toast(n ? `Marked. You still have ${count(n, 'day')} in total.` : 'Marked. Tomorrow is a new day.'); };

  // ---------- one day, and pictures ----------
  function daySheet(d) {
    const t = today(), x = C.day(s, d), can = C.canEdit(d, t), rows = shownOrder(x, d === t), away = C.unknown(s, d) && C.live(s, d).some(h => h.type === 'quit'), ask = C.toAsk(s, t).includes(d), empty = !rows.length && !away;
    openSheet(`<h2>${nice(d)}</h2>${empty ? '<p>Day off. There was nothing to do.</p>' : `<div class="bigp">${Art.svg(patchOf(d, can, ui.anim))}</div>`}
      ${can ? `${rows.length ? `${d === t ? '' : '<p class="soft">Tap to correct this day.</p>'}<ul class="edit">${rows.map(e => e.v !== undefined ? row(d, e, true) : quitRow(d, e, true)).join('')}</ul>` : ''}${ask ? '<div class="acts"><button class="btn" data-a="ask">Did you slip that day?</button></div>' : ''}`
      : `<ul class="what">${rows.map(e => `<li>${name(e.h)}<span>${e.v === undefined ? (e.slip ? 'Slipped' : 'Clean') : e.v === 1 ? 'Done' : e.v === 2 ? 'Small version' : 'Missed'}</span></li>`).join('')}</ul>`}
      ${away && !ask ? '<p class="soft">You were away and did not answer, so slips are not counted for this day.</p>' : ''}${C.overall(s, t).covered.includes(d) ? '<p class="soft">You used a free miss here, so your streak stayed.</p>' : ''}`);
    ui.day = d; ui.anim = null;
  }
  let pic = null;
  function picSheet(i) {
    openSheet(`<h2>Your 30-day picture</h2><p class="soft">${panelName(i)}. The size fits a phone wallpaper.</p><div class="shot"><p class="soft">Drawing the picture</p></div><div class="acts"><button class="btn r" data-a="savepic">Save picture</button></div>`);
    pic = null; const img = new Image(), src = uri(Art.wallpaper(panelCells(i)));
    const fail = () => { const e = $('.shot'); if (e) e.innerHTML = '<p>The picture could not be drawn here.</p>'; };
    img.onload = () => { try { const c = document.createElement('canvas'); c.width = 1179; c.height = 2556; c.getContext('2d').drawImage(img, 0, 0, 1179, 2556); c.toBlob(b => { if (!b) return fail(); pic = { b, n: `my-days-${i + 1}.png` }; const e = $('.shot'); if (e) { const u = URL.createObjectURL(b); e.innerHTML = `<img alt="Your picture as a wallpaper" src="${u}">`; } }, 'image/png'); } catch (e) { fail(); } };
    img.onerror = fail; img.src = src;
  }
  // the first time the app opens after 30 days: the finished picture, before a new one starts
  function finished(i) {
    const n = C.panelDays(s, i).filter(d => C.day(s, d).hit === true).length;
    openSheet(`<h2>30 days, one picture</h2><p>You kept going on ${n} of these 30 days.</p><img class="fin" alt="Your 30 days as one picture" src="${thumb(i)}"><div class="acts"><button class="btn y" data-a="pic" data-i="${i}">Save picture</button><button class="btn t" data-a="close">Start the next one</button></div><p class="soft">You can always find it in My days.</p>`, 'full');
  }
  // answers true, false, or 'check' when the browser only starts a download and cannot say how it ended
  async function saveFile(blob, fn) {
    if (P && P.save) return P.save(blob, fn);
    const f = new File([blob], fn, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fn; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return 'check';
  }

  // ---------- backup ----------
  const b64 = buf => { const u = new Uint8Array(buf); let x = ''; for (let i = 0; i < u.length; i += 8192) x += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(x); };
  // made and handed over in the same tap, because iPhone opens the share sheet only straight from one
  async function backup() {
    const b = new Blob([JSON.stringify({ app: 'khayamiya', made: today(), state: s, push: Push.tok() || undefined })], { type: 'application/json' }), ok = await saveFile(b, `khayamiya-${today()}.json`);
    if (ok === 'check') openSheet('<h2>Did the file save?</h2><p>Look for it in Files or in your downloads.</p><div class="acts"><button class="btn r" data-a="backed">Yes, I have it</button><button class="btn" data-a="close">No</button></div>'); else if (ok) backed();
  }
  function backed() { s.backup = today(); save(); if (sheet.hidden) draw(); else closeSheet(); toast('Backup saved'); }
  async function readBackup(file) {
    let j = null; try { if (file.size > 3e7) throw 0; j = JSON.parse(await file.text()); } catch (e) { j = null; }
    const st = j && j.app === 'khayamiya' ? C.clean(j.state) : null;
    if (!st || !st.habits.length) return toast('That file is not a Khayamiya backup');
    if (C.isDate(j.made) && j.made <= today() && !(st.backup > j.made)) st.backup = j.made;
    ui.restore = { st, push: typeof j.push === 'string' && /^[\w-]{20,80}$/.test(j.push) ? j.push : null };
    const go = `<div class="acts"><button class="btn r" data-a="dorestore">${s.start ? 'Replace what is here' : 'Restore'}</button><button class="btn" data-a="close">Cancel</button></div>`;
    openSheet(`<h2>Restore this backup?</h2><p>${C.isDate(j.made) ? 'Saved on ' + short(j.made) + ' ' + j.made.slice(0, 4) + '. ' : ''}It has ${count(st.habits.length, 'habit')} and ${count(Object.keys(st.log).length, 'marked day')}.</p>${s.start ? '<p><b>It replaces everything on this phone now.</b> Save a backup of it first if you are not sure.</p>' : ''}${go}`);
  }
  function doRestore() {
    const R = ui.restore; if (!R) return; ui.restore = null;
    s = R.st;
    if (R.push && !Push.tok()) { try { localStorage.setItem('khayamiya-push', R.push); } catch (e) { /* the reminder asks again */ } } // the same person on a new phone
    s.set.remind = false; delete s.set.asked; ui.tab = 'today'; ui.put = false; closeSheet(); arrive(); save(); draw(); toast('Your days are back');
  }

  // ---------- settings ----------
  function settings() {
    const kind = t => s.habits.filter(h => !resting(h) && h.type === t), old = s.habits.filter(resting), li = (h, i, a) => `<li style="--c:${HEX(h.color)}"><button class="nm" data-a="habit" data-id="${h.id}"><i></i>${name(h)}<small>${h.type === 'quit' ? 'Quit' : 'Build'}</small></button>${a ? `<button class="mv" data-a="mv" data-id="${h.id}" data-by="-1" aria-label="Move ${esc(h.name)} up"${i ? '' : ' disabled'}><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg></button><button class="mv" data-a="mv" data-id="${h.id}" data-by="1" aria-label="Move ${esc(h.name)} down"${i < a - 1 ? '' : ' disabled'}><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>` : ''}</li>`;
    const ago = s.backup ? C.diff(s.backup, today()) : null, builds = C.live(s, today()).some(h => h.type === 'build'), can = P || Push.url || s.set.remind;
    openSheet(`<h2>Settings</h2><ul class="set">${['build', 'quit'].map(t => kind(t).map((h, i, g) => li(h, i, g.length)).join('')).join('')}</ul><button class="btn" data-a="add">Add a habit</button>
      ${old.length ? `<h3>Paused</h3><ul class="set">${old.map(h => li(h, 0, 0)).join('')}</ul>` : ''}
      <h3>Daily reminder</h3>${!builds ? '<p class="soft">Reminders are only for habits you build, and you have none now.</p>' : !can ? '<p class="soft">The reminder is not ready yet.</p>' : `<div class="sw"><label for="f-rem">One reminder a day<small>${P ? 'Preview only. The reminder itself comes later.' : 'Only if something is left to do.'}</small></label><input type="checkbox" role="switch" id="f-rem" data-c="remind"${s.set.remind ? ' checked' : ''}></div>
      <div class="sw"><label for="f-time">Time</label><input type="time" id="f-time" data-c="time" value="${s.set.time}"></div>`}
      <h3>Sounds</h3><div class="sw"><label for="f-snd">Play sounds</label><input type="checkbox" role="switch" id="f-snd" data-c="sound"${s.set.sound ? ' checked' : ''}></div>
      <h3>Backup</h3><p class="soft">${ago === null ? 'Your days are on this phone only. No backup yet.' : ago <= 0 ? 'Last backup: today.' : `Last backup: ${count(ago, 'day')} ago.`}</p><div class="acts"><button class="btn" data-a="backup">Save backup</button><button class="btn" data-a="import">Restore a backup</button></div>
      <button class="lnk del" data-a="wipe">Delete everything</button><p class="soft ver">Version ${VERSION}</p>`);
  }
  const confirmSheet = (h, p, a, label, id) => openSheet(`<h2>${h}</h2><p>${p}</p><div class="acts"><button class="btn dan" data-a="${a}"${id ? ` data-id="${id}"` : ''}>${label}</button><button class="btn" data-a="close">Cancel</button></div>`);

  // ---------- back after some days away ----------
  function awaySheet(days, back) {
    ui.away = {};
    const qs = s.habits.filter(h => h.type === 'quit' && days.some(d => C.active(h, d)));
    openSheet(`<h2>${back ? 'Welcome back' : 'Did you slip?'}</h2><p>${back ? 'Did you slip on any of these days? ' : ''}Tap the days you slipped, then tap Done.</p>${qs.map(h => `<p class="hn" style="--c:${HEX(h.color)}"><i></i>${name(h)}</p><div class="aw">${days.filter(d => C.active(h, d)).map(d => `<button data-a="aw" data-id="${h.id}" data-d="${d}" aria-pressed="false">${DAYS[C.weekday(d)].slice(0, 3)}<b>${+d.slice(8)}</b></button>`).join('')}</div>`).join('')}${s.skip.some(g => g.from < days[0] && g.to >= days[0]) ? '<p class="soft">The earlier days you were away are not counted.</p>' : ''}<div class="acts"><button class="btn r" data-a="awdone">Done</button></div>`);
  }
  // what an opening may bring, one at a time: a finished picture first, then the days away. Whatever finds a sheet open waits for it to close
  function arrive() {
    ui.pending = false; if (!s.start) return;
    const t = today(), before = s.seen; C.noteGap(s, t); if (s.seen !== before) save();
    const i = C.panelOf(s, t); if (s.hung === null) s.hung = i;
    let k = i - 1; while (k >= s.hung && !C.panelDays(s, k).some(d => C.day(s, d).hit === true)) k--;
    const days = C.toAsk(s, t); if (k < s.hung && i > s.hung) { s.hung = i; save(); }
    if (i <= s.hung && (!days.length || ui.put)) return;
    if (!sheet.hidden || !urgeEl.hidden) { ui.pending = true; return; }
    if (i > s.hung) { s.hung = i; save(); finished(k); ui.pending = true; } else { ui.put = true; awaySheet(days, true); } // asked once per opening; until then, those days are not counted
  }

  // ---------- the reminder ----------
  const Push = {
    url: null, tok() { try { return localStorage.getItem('khayamiya-push'); } catch (e) { return null; } },
    async conf() { if (this.url === null) { try { this.url = (await (await fetch('server.json')).json()).url || ''; } catch (e) { this.url = null; return ''; } } return this.url; },
    async post(p, b) { const r = await fetch(this.url + p, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); if (!r.ok) throw new Error(String(r.status)); return r.json(); },
    body() { const t = today(); let tz = 'Africa/Cairo'; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz; } catch (e) { /* keep Cairo */ } const plan = {}; for (let i = 0; i < 14; i++) { const d = C.addDays(t, i); if (!C.day(s, d).left) plan[d] = 1; } return { time: s.set.time, tz, on: s.set.remind && C.live(s, t).some(h => h.type === 'build' && !resting(h)), skip: Object.keys(plan) }; },
    async on() {
      if (P) { toast('This is a preview. The reminder itself comes later.'); return false; }
      if (!('serviceWorker' in navigator) || !('PushManager' in self) || !self.Notification) { toast('Open the app from its icon on the Home Screen to turn this on'); return false; }
      if (await Notification.requestPermission() !== 'granted') { toast('Allow notifications for Khayamiya in iPhone Settings first'); return false; }
      if (!(await this.conf())) { toast('The reminder server is not set up yet'); return false; }
      try {
        const k = await (await fetch(this.url + '/vapid')).json(), reg = await navigator.serviceWorker.ready;
        const key = Uint8Array.from(atob(k.publicKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
        let sub = await reg.pushManager.getSubscription();
        if (sub && sub.options.applicationServerKey && b64(sub.options.applicationServerKey) !== b64(key.buffer)) { await sub.unsubscribe(); sub = null; }
        sub = sub || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
        const r = await this.post('/register', { token: this.tok(), subscription: sub.toJSON() }); localStorage.setItem('khayamiya-push', r.token);
        return true;
      } catch (e) { toast(e.message === '403' ? 'The reminder belongs to another phone' : 'Could not turn it on. Check the internet and try again.'); return false; }
    },
    // phones can drop a subscription: on each opening, hand the server the current one, or say plainly that it stopped
    async check() {
      if (P || !s.set.remind || !this.tok() || !('serviceWorker' in navigator)) return;
      try {
        const reg = await navigator.serviceWorker.ready, sub = reg.pushManager && await reg.pushManager.getSubscription();
        if (!sub) { s.set.remind = false; save(); draw(); return toast('The daily reminder stopped. Turn it on again in Settings.'); }
        if (await this.conf()) { await this.post('/register', { token: this.tok(), subscription: sub.toJSON() }); this.sync(); }
      } catch (e) { /* offline: next time */ }
    },
    timer: 0, last: '',
    sync() { if (P || !this.tok()) return; clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 700); },
    async flush() { if (P || !this.tok()) return; clearTimeout(this.timer); try { const b = this.body(), k = JSON.stringify(b); if (k === this.last || !(this.url || await this.conf())) return; await this.post('/sync', Object.assign({ token: this.tok() }, b)); this.last = k; } catch (e) { /* offline: the next change or opening sends it */ } }
  };

  // ---------- taps ----------
  // the two slip buttons take each other's place, so a second quick tap on the same spot would undo the first one
  let flip = { k: '', t: -1e4 };
  function again(b) { const k = b.dataset.id + b.dataset.d, t = performance.now(), r = flip.k === k && t - flip.t < 700; if (!r) flip = { k, t }; return r; }
  const A = {
    older() { ui.old = true; draw(); },
    tab(b) { ui.tab = b.dataset.t; ui.month = null; ui.old = false; draw(); view.scrollTop = 0; }, month(b) { ui.month = C.nextMonth(ui.month, +b.dataset.by); draw(); },
    mark(b) { const d = b.dataset.d; marked(d, b.dataset.id, C.mark(s, d, b.dataset.id) === 1 ? 0 : 1); }, small(b) { marked(b.dataset.d, b.dataset.id, 2); },
    slip(b) { if (again(b)) return; marked(b.dataset.d, b.dataset.id, 1); if (b.dataset.d === today()) slipped(b.dataset.id); else toast('Marked for ' + short(b.dataset.d)); }, unslip(b) { if (again(b)) return; marked(b.dataset.d, b.dataset.id, 0); toast('The slip is removed'); },
    cloth() { if (s.opened !== today()) { s.opened = today(); ui.open = true; pluck(1); save(); draw(); } else daySheet(today()); },
    streak: streakSheet, habit(b) { habitSheet(b.dataset.id); }, settings, day(b) { daySheet(b.dataset.d); }, pic(b) { picSheet(+b.dataset.i); },
    async savepic() { if (!pic) return toast('One moment, the picture is not ready'); if (await saveFile(pic.b, pic.n)) toast('Done. You can set it as your wallpaper.'); },
    close: closeSheet, add(b) { const t = b.dataset.t || (full('build') ? 'quit' : 'build'); if (full(t)) return toast('You have the most habits the app can hold. Pause one first.'); editor(t); }, edit(b) { editor(null, b.dataset.id); },
    ftype(b) { if (full(b.dataset.t)) return toast(FULL[b.dataset.t] + '. Pause one first.'); const n = $('#f-name').value; editor(b.dataset.t); $('#f-name').value = n; },
    fday(b) { const F = ui.form, i = +b.dataset.i; F.days = F.days.includes(i) ? F.days.filter(x => x !== i) : F.days.concat(i); if (!F.days.length) { F.days = [i]; toast('Pick at least one day'); } b.setAttribute('aria-pressed', F.days.includes(i)); },
    fcol(b) { ui.form.color = +b.dataset.i; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); },
    rest(b) { const h = find(b.dataset.id); C.archive(s, h.id, today()); save(); closeSheet(); toast('Paused. Its days stay in My days.'); },
    wake(b) { if (!C.restore(s, b.dataset.id, today())) return toast(find(b.dataset.id).type === 'quit' ? 'You already have 4 habits to quit. Pause one first.' : 'You already have 6 habits to build. Pause one first.'); save(); closeSheet(); toast('It is back'); },
    del(b) { confirmSheet('Delete it for good?', `${name(find(b.dataset.id))} and all its days will be deleted. This cannot be undone.`, 'dodel', 'Delete for good', b.dataset.id); },
    dodel(b) { C.remove(s, b.dataset.id); save(); closeSheet(); },
    mv(b) { C.move(s, b.dataset.id, +b.dataset.by); save(); const y = box.scrollTop; settings(); box.scrollTop = y; const e = box.querySelector(`.mv[data-id="${b.dataset.id}"][data-by="${b.dataset.by}"]:not(:disabled)`); if (e) e.focus({ preventScroll: true }); },
    urge(b) { urge(b.dataset.id); }, uskip: urgeAsk, umore: urgeWait, passed() { endUrge(true); }, uslip() { endUrge(false); }, uclose: closeUrge,
    noremind() { s.set.asked = true; save(); draw(); toast('You can turn it on later in Settings'); }, later() { s.set.later = today(); save(); draw(); },
    async remind(b) { const v = $('#f-ask').value; if (/^\d\d:\d\d$/.test(v)) s.set.time = v; b.disabled = true; const ok = await Push.on(); b.disabled = false; if (ok) s.set.remind = true; if (ok || P) s.set.asked = true; save(); if (ok || P) draw(); if (ok) toast('One reminder a day, at ' + s.set.time); },
    backup, backed,
    import() { const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json'; f.style.display = 'none'; document.body.appendChild(f); f.onchange = () => { if (f.files[0]) readBackup(f.files[0]); f.remove(); }; f.click(); }, dorestore: doRestore,
    wipe() { confirmSheet('Delete everything?', 'All your habits and days will be deleted from this phone. This cannot be undone. Save a backup first if you may want them again.', 'dowipe', 'Delete everything'); },
    async dowipe() { await Store.wipe(); s = C.fresh(); ui.tab = 'today'; closeSheet(); draw(); badge(); Push.sync(); },
    ask() { awaySheet(C.toAsk(s, today())); }, aw(b) { const k = b.dataset.id + '|' + b.dataset.d, on = !ui.away[k]; ui.away[k] = on; b.setAttribute('aria-pressed', on); },
    awdone() { const t = today(); C.answered(s, t); for (const k of Object.keys(ui.away)) if (ui.away[k]) { const [id, d] = k.split('|'); C.setMark(s, d, id, 1, t); } ui.away = null; save(); closeSheet(); }
  };
  // a double tap is one tap: the first one often changes the screen, and the second would press whatever came under the finger. Arrows may be tapped fast
  let tap = { x: 0, y: 0, t: -1e4 }; const FAST = ['month', 'mv', 'fday', 'fcol', 'aw'];
  function twice(e, a) { if (!e.clientX && !e.clientY) return false; const t = performance.now(), r = t - tap.t < 350 && Math.abs(e.clientX - tap.x) < 24 && Math.abs(e.clientY - tap.y) < 24 && !FAST.includes(a); tap = { x: e.clientX, y: e.clientY, t: r ? tap.t : t }; return r; }
  document.addEventListener('click', e => { const b = e.target.closest('[data-a]'), a = b ? b.dataset.a : ''; if (!twice(e, a) && b && !b.disabled && A[a]) A[a](b); });
  document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'hf') submit(e.target); });
  document.addEventListener('change', async e => {
    const k = e.target.dataset && e.target.dataset.c; if (!k) return;
    if (k === 'hab') { ui.hab = e.target.value || null; draw(); const f = $('#f-hab'); if (f) f.focus({ preventScroll: true }); return; }
    if (k === 'sound') { s.set.sound = e.target.checked; save(); pluck(2); }
    if (k === 'time' && /^\d\d:\d\d$/.test(e.target.value)) { s.set.time = e.target.value; save(); }
    if (k === 'remind') { const el = e.target, on = el.checked; el.disabled = true; const ok = !on || await Push.on(); el.disabled = false; if (!ok) { el.checked = false; return; } s.set.remind = on; save(); if (on) toast('One reminder a day, at ' + s.set.time); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!sheet.hidden) closeSheet(); else if (ui.urge) closeUrge(); } });

  // a new day can begin while the app is open or asleep
  function tick() { if (s.start && today() !== shown) { ui.put = false; const free = sheet.hidden && !ui.urge; arrive(); if (free) draw(); else shown = today(); badge(); } }
  setInterval(tick, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { ui.put = false; tick(); Push.sync(); } else Push.flush(); });
  self.addEventListener('pageshow', tick);

  const idle = () => sheet.hidden && !ui.urge; // an update never lands on a half-filled form

  // ---------- start ----------
  async function start() {
    s = (await Store.load()) || C.fresh(); arrive(); draw(); badge(); Push.sync();
    if (P) return;
    Push.conf().then(u => { if (u && s.start && sheet.hidden && !ui.urge) draw(); }); // the reminder is offered only once its server exists
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* not offered */ }
    const alone = self.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (!alone && /iPhone|iPad/.test(navigator.userAgent) && !s.start) openSheet('<h2>Put it on your Home Screen first</h2><p>Your days are kept in the app on your Home Screen, not here in Safari.</p><ol class="rules"><li>Tap the Share button in Safari.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open Khayamiya from its new icon.</li></ol><p class="soft ver">Version ' + VERSION + '</p>');
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.register('sw.js').catch(() => null); if (!reg) return;
      Push.check();
      let had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); had = true; });
      // a new version waits until the app is out of sight, so it never interrupts
      document.addEventListener('visibilitychange', () => { if (document.hidden && reg.waiting && idle()) reg.waiting.postMessage('skipWaiting'); else if (!document.hidden) reg.update().catch(() => {}); });
      if (reg.waiting && idle()) reg.waiting.postMessage('skipWaiting');
      // before the first habit there is nothing to interrupt, so a new version comes in at once
      const fresh = () => { if (reg.waiting && !s.start && !ui.form) reg.waiting.postMessage('skipWaiting'); };
      fresh(); reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') fresh(); }); });
    }
  }
  self.App = { start, draw, today, get state() { return s; }, set state(x) { s = x; drawn = {}; }, ui, save, arrive, close: () => { ui.pending = false; closeUrge(); closeSheet(); }, tick, toast };
  if (!P) start(); else P.boot(self.App);
})();
