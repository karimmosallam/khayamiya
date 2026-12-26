/* Khayamiya art: every day is one square of tentmaker appliqué, drawn from plain shapes.
   The date picks the pattern. Each build habit owns some of the six layers, each quit habit owns part of the frame. */
(function (root) {
  'use strict';
  const COLORS = ['#cf2030', '#f9b912', '#0b8a8f', '#1e3f97', '#ee7214', '#2f8f3a', '#8e2a6b', '#3a9fd6'];
  const NAMES = ['Red', 'Yellow', 'Teal', 'Navy', 'Orange', 'Green', 'Plum', 'Sky'];
  const CREAM = '#fffaf0', GROUND = [CREAM, '#ffe9b8', '#d9f0ec', '#fde0dc', '#e4e9fb'], PLAIN = '#eadfce';
  const f = x => +x.toFixed(1);
  const star = (n, R, r, a = 0) => Array.from({ length: n * 2 }, (_, i) => { const q = i / (n * 2) * 2 * Math.PI + a, d = i % 2 ? r : R; return f(50 + d * Math.sin(q)) + ',' + f(50 - d * Math.cos(q)); }).join(' ');
  const poly = p => `<polygon points="${p}"/>`, circ = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`, path = d => `<path d="${d}"/>`;
  const ring = (n, s, a = 0) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${f(i * 360 / n + a)} 50 50)">${s}</g>`).join('');
  const sq = (r, a) => `<rect x="${50 - r}" y="${50 - r}" width="${2 * r}" height="${2 * r}" transform="rotate(${a} 50 50)"/>`;
  // a small steady random from the date, so the same day always draws the same pattern
  function rnd(seed) { let h = 2166136261; for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; }; }

  // the six layers of a day: [cloth shapes, stitch lines]
  function layers(seed) {
    const r = rnd(seed); r(); r();
    const pick = n => Math.floor(r() * n), kind = pick(4), n = kind === 2 ? 8 : [6, 8, 8, 10, 12][pick(5)], m = n > 8 ? n / 2 : n;
    const L = [];
    L.push([
      () => [poly(star(n, 40, 28)), poly(star(n, 36, 25.6))],
      () => [ring(n, circ(50, 21.5, n > 8 ? 8 : 11)) + circ(50, 50, 29), circ(50, 50, 26.5)],
      () => [sq(27, 0) + sq(27, 45), sq(24, 0) + sq(24, 45)],
      () => [ring(n, path(n > 8 ? 'M50 50C42 36 43 20 50 10.5C57 20 58 36 50 50z' : 'M50 50C36 36 39 19 50 10.5C61 19 64 36 50 50z')) + circ(50, 50, 23), circ(50, 50, 21)]
    ][kind]());
    const pk = pick(4);
    L.push([
      () => [ring(m, path('M50 47C41 40 42 30 50 23.5C58 30 59 40 50 47z')), ring(m, path('M50 42v-12'))],
      () => [ring(m, path('M50 23.5L57.5 35.5 50 47 42.5 35.5z')), ring(m, path('M50 41v-11'))],
      () => [poly(star(m, 25.5, 15)), poly(star(m, 22, 13.4))],
      () => [ring(m, path('M50 25c3.4-4.2 9.6-1.2 8.4 4.2C57.5 33.5 53 37 50 40C47 37 42.5 33.5 41.6 29.2C40.4 23.8 46.6 20.8 50 25z')) + circ(50, 50, 13), ring(m, path('M50 36v-7'))]
    ][pk]());
    const ck = pick(3);
    L.push([
      () => [circ(50, 50, 10.5), '', poly(star(m, 7.6, 3.6))],
      () => [ring(6, circ(50, 43, 4.6)) + circ(50, 50, 6), '', circ(50, 50, 3.6)],
      () => [poly(star(m, 13, 8)), '', circ(50, 50, 4)]
    ][ck]());
    const co = pick(4), four = s => ring(4, s);
    L.push([
      () => [four(path('M8 8h18A18 18 0 0 1 8 26z')), four(path('M8 22.5A14.5 14.5 0 0 0 22.5 8'))],
      () => [four(path('M8 8h18L8 26z')), four(path('M21 9.5L9.5 21'))],
      () => [four(path('M8 8C18 7 25 13 25 25C13 25 7 18 8 8z')), four(path('M11 11l10 10'))],
      () => [four(path('M8 8h9a4 4 0 0 1 4 4a4 4 0 0 1-2.5 6.5A4 4 0 0 1 12 21a4 4 0 0 1-4-4z')), '']
    ][co]());
    const sp = pick(3);
    L.push([
      () => [four(circ(32, 11.8, 2.9) + circ(11.8, 32, 2.9)), ''],
      () => [four(path('M32 8l3.6 3.8-3.6 3.8-3.6-3.8z') + path('M8 32l3.8-3.6 3.8 3.6-3.8 3.6z')), ''],
      () => [four(path('M28 8h8l-4 7z') + path('M8 28v8l7-4z')), '']
    ][sp]());
    L.push([ring(n, circ(50, kind === 1 ? 17.5 : 19, n > 8 ? 2 : 2.7)), '']);
    return { L, ground: GROUND[pick(GROUND.length)], turn: pick(60) }; // turn: which habit leads the pattern that day
  }
  const stitchOn = c => c === '#f9b912' ? '#9c5f00' : '#fff';

  /* o: {seed, builds:[{c, v}], quits:[{c, slip}], live, gold, anim}
     v: 1 full, 2 small, 0 not done. live = a day that can still be corrected, so what is left shows as a chalk line. */
  function patch(o) {
    const { L, ground, turn } = layers(o.seed), nb = o.builds.length, nq = o.quits.length;
    const any = o.builds.some(b => b.v), full = nb && o.builds.every(b => b.v);
    let s = `<rect width="100" height="100" fill="${any || (nb && o.live) || (!nb && nq && !o.quits.some(q => q.slip)) ? ground : PLAIN}"/>`;
    if (!any && !o.live && nb) s += '<path d="M50 24 76 50 50 76 24 50z" fill="none" stroke="#b9a78f" stroke-width="1.2" stroke-dasharray="3 2.4"/>';
    if (!nb && !nq) s = `<rect width="100" height="100" fill="${PLAIN}"/><path d="M50 32 68 50 50 68 32 50z" fill="none" stroke="#c9b8a2" stroke-width="1.2" stroke-dasharray="3 2.4"/>`;
    if (nb) L.forEach(([shape, stitch, dot], j) => {
      const i = (j + turn) % nb, b = o.builds[i], second = j >= nb && nb < 3;
      const c = second ? ACCENT[b.c] : COLORS[b.c];
      const cls = o.anim === i && b.v ? ' class="sew"' : '';
      if (b.v === 1) s += `<g${cls}><g fill="${c}" stroke="${CREAM}" stroke-width="1.1" stroke-linejoin="round" paint-order="stroke">${shape}</g>` +
        (stitch ? `<g fill="none" stroke="${stitchOn(c)}" stroke-width=".9" stroke-dasharray="2.4 1.8">${stitch}</g>` : '') + (dot ? `<g fill="${CREAM}">${dot}</g>` : '') + '</g>';
      else if (b.v === 2) s += `<g${cls}><g fill="${tint(c)}" stroke="${c}" stroke-width="1.3" stroke-dasharray="3 1.6" stroke-linejoin="round">${shape}</g>${dot ? `<g fill="${c}">${dot}</g>` : ''}</g>`;
      else if (o.live) s += `<g fill="none" stroke="#c0a88c" stroke-width=".9" stroke-dasharray="2.6 2.4">${shape}</g>`;
    });
    else if (nq && !o.quits.some(q => q.slip)) L.forEach(([shape, stitch, dot], j) => { // only quit habits: a clean day sews the whole patch
      const q = o.quits[(j + turn) % nq].c, c = j % 2 && nq < 3 ? ACCENT[q] : COLORS[q];
      s += `<g fill="${c}" stroke="${CREAM}" stroke-width="1.1" stroke-linejoin="round" paint-order="stroke">${shape}</g>` + (stitch ? `<g fill="none" stroke="${stitchOn(c)}" stroke-width=".9" stroke-dasharray="2.4 1.8">${stitch}</g>` : '') + (dot ? `<g fill="${CREAM}">${dot}</g>` : '');
    });
    else if (nq) s += '<path d="M50 24 76 50 50 76 24 50z" fill="none" stroke="#b9a78f" stroke-width="1.2" stroke-dasharray="3 2.4"/>';
    // the frame: held by the quit habits, or closed by a full day when there are none
    for (let i = 0; i < 4; i++) {
      const q = nq ? o.quits[i % nq] : null, held = q ? !q.slip : full, c = o.gold ? '#f9b912' : q ? COLORS[q.c] : COLORS[3];
      const t = ` transform="rotate(${i * 90} 50 50)"`;
      if (held || (o.gold && !q)) s += `<g${t}><path d="M0 0H100L92.5 7.5H7.5z" fill="${c}"/><path d="M6 3.7H94" stroke="${o.gold ? '#cf2030' : stitchOn(c)}" stroke-width="1.9" stroke-dasharray="2.6 3.4"/></g>`;
      else if (nb || nq) s += `<path${t} d="M3 2.5H97" stroke="${q ? COLORS[q.c] : '#c0a88c'}" stroke-width="1.6" stroke-dasharray="4 3.4" fill="none"/>`;
    }
    return s;
  }
  // the second colour when one or two habits fill the whole patch
  const ACCENT = [1, 0, 4, 1, 2, 1, 1, 4].map(i => COLORS[i]);
  const TINT = { '#cf2030': '#f6c3c0', '#f9b912': '#fde6a6', '#0b8a8f': '#b5dedd', '#1e3f97': '#c2cdec', '#ee7214': '#fbd2ae', '#2f8f3a': '#c1e0c0', '#8e2a6b': '#e3c1d7', '#3a9fd6': '#c3e2f3' };
  const tint = c => TINT[c] || '#eee';
  const svg = (inner, extra = '') => `<svg viewBox="0 0 100 100" ${extra}>${inner}</svg>`;
  const EMPTY = '<rect width="100" height="100" fill="#fffdf8"/><path d="M5 5h90v90H5z" fill="none" stroke="#dccbb6" stroke-width="2" stroke-dasharray="5 5"/>';
  const demo = (seed, x = {}) => patch(Object.assign({ seed, builds: [{ c: 0, v: 1 }, { c: 1, v: 1 }, { c: 2, v: 1 }], quits: [{ c: 3 }] }, x));

  // a whole panel as one picture: cells are patch() strings
  function panel(cells, cols) {
    const rows = Math.ceil(cells.length / cols);
    return { w: cols * 100, h: rows * 100, s: cells.map((c, i) => `<g transform="translate(${i % cols * 100} ${Math.floor(i / cols) * 100})">${c}</g>`).join('') };
  }
  // a phone wallpaper, 1179 x 2556: the panel low on a red cloth, room for the clock above it
  function wallpaper(cells) {
    const p = panel(cells, 5), k = 979 / p.w, H = p.h * k, y = 2556 - H - 330;
    const fr = (yy, n, seed) => Array.from({ length: n }, (_, i) => `<svg x="${i * 1179 / n}" y="${yy}" width="${1179 / n}" height="${1179 / n}" viewBox="0 0 100 100">${demo(seed + i)}</svg>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1179" height="2556" viewBox="0 0 1179 2556"><rect width="1179" height="2556" fill="#cf2030"/>
      <g fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="4" stroke-dasharray="16 12"><path d="M50 ${y - 50}H1129V${y + H + 50}H50z"/></g>
      <rect x="78" y="${y - 22}" width="1023" height="${H + 44}" fill="#f9b912"/><rect x="90" y="${y - 10}" width="999" height="${H + 20}" fill="#1e3f97"/>
      <g transform="translate(100 ${y}) scale(${k})">${p.s}</g>${fr(2556 - 1179 / 6, 6, 'frieze')}</svg>`;
  }
  const Art = { COLORS, NAMES, patch, svg, EMPTY, panel, wallpaper, demo, star };
  if (typeof module !== 'undefined' && module.exports) module.exports = Art; else root.Art = Art;
})(typeof self !== 'undefined' ? self : this);
