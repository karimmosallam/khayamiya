/* The drawings: a card of 30 days with one stamp a day, and full cards kept behind it.
   A day arrives as facts from app.js: { builds, quits, hit, now, anim }, or null for a day to come. */
(function (root) {
  'use strict';
  const COLORS = ['#c24a72', '#efb92e', '#0d8183', '#2f56b5', '#b6561b', '#1e8552', '#8a4fb5', '#2777b6'], NAMES = ['Rose', 'Yellow', 'Teal', 'Blue', 'Orange', 'Green', 'Purple', 'Sky'], f = x => +x.toFixed(2);
  const V = { card: 'var(--sc)', ink: 'var(--sci)', slot: 'var(--slot)', on: 'var(--stamp)', part: 'var(--part)', tick: 'var(--tick)', now: 'var(--now)' }, P = { card: '#fffdf6', ink: '#0f3d2f', slot: '#cfd8cd', on: '#0f8556', part: '#a9dcc0', tick: '#fff', now: '#ff7d3b' };
  const ok = s => { const n = s.builds.length + s.quits.length; return n ? (s.builds.filter(b => b.v).length + s.quits.filter(q => !q.slip).length) / n : null; };
  // a stamp: dark with a tick when everything was done, light when a part was. Missed is a grey place, and a day off or a day to come is a ring
  function stamp(s, x, y, r, K, anim) {
    const ring = (c, w, R) => `<circle cx="${x}" cy="${y}" r="${f(R)}" fill="none" stroke="${c}" stroke-width="${f(w)}"/>`;
    if (!s) return ring(K.slot, r * .14, r * .9);
    const now = s.now ? ring(K.now, r * .2, r * 1.12) : '';
    if (!s.hit) return (s.now ? '' : s.hit === null && !s.quits.some(q => q.slip) ? ring(K.slot, r * .14, r * .9) : `<circle cx="${x}" cy="${y}" r="${r}" fill="${K.slot}"/>`) + now;
    const all = ok(s) === 1;
    return `<g${anim ? ' class="sew"' : ''}><circle cx="${x}" cy="${y}" r="${r}" fill="${all ? K.on : K.part}"/><path d="M${f(x - r * .42)} ${f(y + r * .04)}l${f(r * .3)} ${f(r * .32)} ${f(r * .56)} ${f(-r * .62)}" fill="none" stroke="${all ? K.tick : K.on}" stroke-width="${f(r * .24)}" stroke-linecap="round" stroke-linejoin="round"/></g>` + now;
  }
  function card(list, n, w, h, cols, K, o = {}) {
    const rows = Math.ceil(30 / cols), top = o.top || 46, sx = (w - 28) / cols, sy = (h - top - 12) / rows, r = f(Math.min(sx, sy) * .39);
    return `<rect width="${w}" height="${h}" rx="${o.rx || 18}" fill="${K.card}"/><text x="18" y="${top * .66}" fill="${K.ink}" font-size="${top * .4}" font-weight="800" font-family="Figtree,system-ui,sans-serif">Card ${n}</text><text x="${w - 18}" y="${top * .66}" text-anchor="end" fill="${K.ink}" font-size="${top * .36}" font-weight="700" font-family="Figtree,system-ui,sans-serif">${list.filter(s => s && s.hit).length} of 30</text>` + list.map((s, i) => stamp(s, f(14 + sx * (i % cols + .5)), f(top + sy * (Math.floor(i / cols) + .5)), r, K, s && s.now && o.anim)).join('');
  }
  function hero(o) {
    const back = Math.min(2, o.i), y = 14 + back * 9; let g = '';
    if (back > 1) g += `<rect x="42" y="14" width="306" height="60" rx="16" fill="var(--b2)"/>`; if (back) g += `<rect x="33" y="${y - 9}" width="324" height="60" rx="17" fill="var(--b1)"/>`;
    return `<svg viewBox="0 0 390 ${y + 172}" aria-hidden="true">${g}<g transform="translate(24 ${y})">${card(o.days, o.i + 1, 342, 158, 10, V, { anim: o.day.anim !== null && o.day.anim >= 0 })}</g></svg>`;
  }
  const picture = (list, old) => { const b = Math.min(2, old.length), t = 20 + b * 14; return { w: 400, h: t + 500, s: `<rect width="400" height="${t + 500}" fill="#0f3d2f"/>${b > 1 ? '<rect x="44" y="20" width="312" height="80" rx="20" fill="#2f7a5f"/>' : ''}${b ? `<rect x="32" y="${t - 14}" width="336" height="80" rx="20" fill="#8cc9ab"/>` : ''}<g transform="translate(20 ${t})">${card(list, old.length + 1, 360, 480, 5, P, { top: 58, rx: 22 })}</g>` }; };
  const wallpaper = (list, old) => { const p = picture(list, old); return `<svg xmlns="http://www.w3.org/2000/svg" width="1179" height="2556" viewBox="0 0 1179 2556"><rect width="1179" height="2556" fill="#0f3d2f"/><g transform="translate(59 ${2556 - p.h * 2.65 - 220}) scale(2.65)">${p.s}</g></svg>`; };
  const icon = `<rect width="100" height="100" fill="#0f3d2f"/><rect x="24" y="19" width="52" height="30" rx="7" fill="#3f9a78"/><rect x="17" y="28" width="66" height="54" rx="9" fill="#fffdf6"/>${[0, 1, 2, 3, 4, 5].map(i => { const x = 31 + i % 3 * 19, y = 45 + (i > 2) * 20; return i < 5 ? `<circle cx="${x}" cy="${y}" r="7.6" fill="#0f8556"/><path d="M${x - 3.2} ${y + .3}l2.3 2.4 4.3-4.7" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>` : `<circle cx="${x}" cy="${y}" r="6.7" fill="none" stroke="#ff7d3b" stroke-width="2.4"/>`; }).join('')}`;
  const Art = { COLORS, NAMES, BAR: '#0f3d2f', hero, picture, wallpaper, icon, cell: s => `<svg viewBox="0 0 100 100" aria-hidden="true">${stamp(s.now && !s.hit ? null : Object.assign({}, s, { now: false }), 50, 50, 42, V, s.anim !== null && s.anim >= 0)}</svg>`,
    back: '<rect width="100" height="100" fill="#c8f169"/><circle cx="50" cy="50" r="24" fill="#0f3d2f"/><path d="M39 51l8 8 15-17" fill="none" stroke="#c8f169" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>',
    welcome: () => { const D = (v, q) => ({ hit: true, builds: [{ c: 0, v }, { c: 1, v: 1 }], quits: [{ c: 2, slip: !!q }] }), l = Array.from({ length: 30 }, (_, i) => i < 23 ? Object.assign(D([6, 13].includes(i) ? 0 : 1), i === 22 ? { now: true } : {}) : null); return hero({ days: l, i: 2, day: { anim: null } }); },
    T: { welcome: 'Do your habits and stamp the day. 30 days fill a card.', pic: 'Your stamp card', each: 'Each day gets one stamp.', done: 'This card is finished' } };
  if (typeof module !== 'undefined' && module.exports) module.exports = Art; else root.Art = Art;
})(typeof self !== 'undefined' ? self : this);
