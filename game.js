/* The three-minute game: matching cards. Turn over two; a pair stays open. No score, no clock of its own, no way to lose.
   Every board starts with all cards shown for a moment. When all pairs are found, a new board comes, so it never runs out early. */
(function (root) {
  'use strict';
  const p = (d, c) => `<path d="${d}" fill="${c}"/>`;
  const R = '#e2563f', Y = '#f2b632', T = '#0f9a8c', N = '#1d4ea3', O = '#ee7b30', G = '#1f8a55', P = '#c24a72', S = '#3f9fe0', K = '#10271f';
  // each picture has its own outline, so pairs can be told apart without colour
  const PICS = {
    sun: `<path d="${Array.from({ length: 8 }, (_, i) => { const q = i * Math.PI / 4, f = r => (50 + r * Math.cos(q)).toFixed(1) + ' ' + (50 + r * Math.sin(q)).toFixed(1); return 'M' + f(33) + 'L' + f(43); }).join('')}" stroke="${Y}" stroke-width="8" stroke-linecap="round"/><circle cx="50" cy="50" r="24" fill="${Y}"/>`,
    fish: p('M10 50C24 26 54 24 70 46L90 28v44L70 54C54 76 24 74 10 50z', T) + p('M44 32c8 10 8 26 0 36', 'none') + '<circle cx="27" cy="46" r="4.5" fill="#fff"/><circle cx="27" cy="46" r="2" fill="#2a191b"/>',
    boat: p('M48 10v58H18C34 54 44 34 48 10z', Y) + p('M54 22c12 14 20 30 24 46H54z', R) + p('M49 8h4v64h-4z', K) + p('M10 72h80c-6 12-14 16-24 16H34c-10 0-18-4-24-16z', N),
    moon: p('M62 12A40 40 0 1 0 88 66 32 32 0 1 1 62 12z', Y) + p('M74 24l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z', R),
    bird: p('M12 56c8-26 34-34 50-20 4-8 16-10 22 0l10 4-10 5c0 24-18 37-40 35L22 90l4-16C18 70 13 64 12 56z', S) + p('M28 54c10-10 24-10 32 0-6 12-24 14-32 0z', N) + '<circle cx="76" cy="38" r="3" fill="#2a191b"/>',
    tulip: p('M50 52v38', 'none') + '<path d="M50 50v40" stroke="#2f8f3a" stroke-width="6"/>' + p('M50 88C32 88 26 76 26 64c14 2 22 10 24 24zM50 88c18 0 24-12 24-24-14 2-22 10-24 24z', G) + p('M24 14l13 12L50 8l13 18 13-12c4 24-4 42-26 42S20 38 24 14z', R),
    heart: p('M50 88C18 64 8 48 12 32 17 12 40 10 50 28 60 10 83 12 88 32c4 16-6 32-38 56z', P),
    glass: p('M30 22h40c0 14-7 20-7 30s5 18 5 28H32c0-10 5-18 5-28s-7-16-7-30z', '#fff6dc') + p('M32 32h36c-2 8-6 13-6 20 0 9 4 15 5 22H33c1-7 5-13 5-22 0-7-4-12-6-20z', O) + p('M20 80h60l-8 9H28z', N) + '<path d="M30 22h40c0 14-7 20-7 30s5 18 5 28H32c0-10 5-18 5-28s-7-16-7-30z" fill="none" stroke="#1e3f97" stroke-width="3"/>' + '<path d="M42 15c-4-4 4-6 0-10M56 15c-4-4 4-6 0-10" fill="none" stroke="#0b8a8f" stroke-width="3" stroke-linecap="round"/>',
    palm: '<path d="M52 90c4-20 3-34-3-50" stroke="#7a3d18" stroke-width="8" fill="none"/>' + p('M49 42C36 26 18 28 8 44c16-6 28-6 41-2zM49 42C44 22 28 12 14 18c16 4 26 12 35 24zM49 42C62 26 80 28 92 44c-16-6-30-6-43-2zM49 42C54 22 70 12 84 18 68 22 58 30 49 42zM49 42c-14 2-22 14-20 28 6-12 12-20 20-28zM49 42c16 2 24 14 22 28-6-12-14-20-22-28z', G),
    cat: p('M22 14l18 14h20l18-14c6 18 8 30 4 42C78 74 66 84 50 84S22 74 18 56c-4-12-2-24 4-42z', O) + '<circle cx="37" cy="48" r="5" fill="#2a191b"/><circle cx="63" cy="48" r="5" fill="#2a191b"/>' + p('M44 60h12l-6 7z', K) + '<path d="M10 58l18 3M10 70l18-3M90 58l-18 3M90 70l-18-3" stroke="#2a191b" stroke-width="2.4" stroke-linecap="round"/>'
  };
  const GROUND = { sun: '#fdf0cc', fish: '#d5f0ea', boat: '#dce8fa', moon: '#e4e3f8', bird: '#dcedfb', tulip: '#fbe0da', heart: '#f8dfe8', glass: '#fbe6d6', palm: '#dcefe0', cat: '#fdeadb' };
  const NAMES = Object.keys(PICS);
  const face = n => `<svg class="fc" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="${GROUND[n]}"/><g transform="translate(9 9) scale(.82)">${PICS[n]}</g></svg>`;
  const BACK = `<svg class="bk" viewBox="0 0 100 100" aria-hidden="true">${root.Art ? root.Art.back : ''}</svg>`;
  function shuffle(a, rand) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const deal = (pairs, rand = Math.random) => { const k = shuffle(NAMES, rand).slice(0, pairs); return shuffle(k.concat(k), rand); };

  function mount(el, o = {}) {
    const T = o.times || { peek: 2600, back: 1000, next: 1500 }, sound = o.sound || (() => {});
    let cards = [], up = [], found = new Set(), round = 0, misses = 0, busy = true, timers = [];
    const later = (f, ms) => { const t = setTimeout(() => { timers = timers.filter(x => x !== t); f(); }, ms); timers.push(t); return t; };
    el.innerHTML = '<p class="gmsg" aria-live="polite"></p><div class="cards"></div>';
    const M = el.children[0], B = el.children[1], say = t => { M.textContent = t; };
    const show = (i, open) => { const c = B.children[i]; if (!c) return; c.classList.toggle('up', open); c.setAttribute('aria-label', `Card ${i + 1}, ${open ? cards[i] : 'face down'}`); };
    const hint = i => { [...B.children].forEach((c, j) => c.classList.toggle('hint', j === i)); };
    function board() {
      cards = deal(round++ ? 8 : 6, o.rand); up = []; found = new Set(); misses = 0; busy = true;
      B.innerHTML = cards.map((n, i) => `<button type="button" class="card up" data-i="${i}" aria-label="Card ${i + 1}, ${n}">${BACK}${face(n)}</button>`).join('');
      say('Look where the pictures are');
      later(() => { cards.forEach((n, i) => show(i, false)); busy = false; say('Now tap two cards that match'); }, T.peek);
    }
    let backT = 0;
    function closeOpen() { clearTimeout(backT); up.forEach(i => { if (!found.has(i)) show(i, false); }); up = []; }
    B.addEventListener('click', e => {
      const c = e.target.closest('.card'); if (!c || busy) return; const i = +c.dataset.i;
      if (found.has(i) || (up.length === 1 && up[0] === i)) return;
      if (up.length === 2) { const same = up.includes(i); closeOpen(); if (same) return; } // no waiting: the next tap closes the last two
      hint(-1); up.push(i); show(i, true);
      if (up.length === 1) { sound(0); say('Now find the same picture'); if (misses >= 3) hint(cards.findIndex((n, j) => n === cards[i] && j !== i)); return; }
      const [a, b] = up;
      if (cards[a] !== cards[b]) { misses++; sound(1); say('Not this time. Try another two.'); backT = later(closeOpen, T.back); return; }
      found.add(a).add(b); up = []; misses = 0; [a, b].forEach(k => B.children[k].classList.add('ok'));
      const left = cards.length / 2 - found.size / 2; sound(left ? 3 : 5); say(left ? `A pair. ${left} left.` : 'All found. Here comes a new board.');
      if (!left) { busy = true; later(board, T.next); }
    });
    board();
    return { stop() { timers.forEach(clearTimeout); timers = []; el.innerHTML = ''; } };
  }
  // what the screen needs from any game here: mount(el, {sound}) that returns { stop() }
  const Game = { NAMES, PICS, face, BACK, deal, mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = Game; else root.Game = Game;
})(typeof self !== 'undefined' ? self : this);
