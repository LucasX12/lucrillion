// Everything painted: #sea sits behind the page, #fx in front of it.
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const METRES_PER_POINT = 10, PX_PER_METRE = 2, SEABED = 8000;
const TIERS = {
  0: { name: 'NOTHING LANDED', colour: '#9fb2d6', emoji: '⬛', art: 'krill', line: 'The clock beat you to it.', sound: 'miss' },
  10: { name: 'PLANKTON', colour: '#b9cbe8', emoji: '🫧', art: 'plankton', line: "Anyone who's met me knows that one.", sound: 'small', seconds: 2.8 },
  15: { name: 'TOO CLEVER', colour: '#ff9f43', emoji: '💡', art: 'clever', line: "You thought that was a deep cut. It wasn't.", sound: 'clever', seconds: 3 },
  30: { name: 'SCHOOLER', colour: '#4de3ff', emoji: '🐟', art: 'schooler', line: 'Swimming with the people who know me.', sound: 'school', seconds: 3 },
  60: { name: 'RARE', colour: '#ff6b6b', emoji: '🦑', art: 'rare', line: "Okay, you've been paying attention.", sound: 'rare', seconds: 3.5 },
  85: { name: 'DEEP CUT', colour: '#b094ff', emoji: '🔦', art: 'deepcut', line: 'Almost nobody gets that one.', sound: 'deep', seconds: 4.3 },
  100: { name: 'ONE IN A LUCRILLION', colour: '#ffd166', emoji: '🦐', art: 'krill-gold', line: 'How do you even know that?', sound: 'krillion', seconds: 4.7 },
};
const MARKERS = [[60, 'small talk'], [200, 'most sunlight stops here'], [332, 'scuba record: 332m'], [520, 'you have my number'], [760, 'inside jokes start here'], [1000, 'THE MIDNIGHT ZONE'], [1450, 'you know my order'], [1950, "you've met my playlists"], [2600, "you've seen me at 02:00"], [3200, 'you know the real story'],
  [3800, 'the Titanic is down here'], [4000, 'THE ABYSSAL ZONE'], [4700, 'you could do my impression'], [5400, 'you have blackmail material'], [6000, 'THE HADAL ZONE'], [7000, 'you know too much'], [8000, 'the trench floor. are you me?']];

const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = k => k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;

/* ---------- art ---------- */
const ART = {};
async function load(name, tries = 4) {
  try { const r = await fetch(`art/${name}.webp`); if (!r.ok) throw Error(r.status); ART[name] = await createImageBitmap(await r.blob()); }
  catch { if (tries) setTimeout(load, 700, name, tries - 1); }
}
['sky', 'boat', 'krill', 'reef', 'schooler', 'jelly', 'mid', 'krill-gold', 'plankton', 'clever', 'rare', 'deepcut', 'trench', 'whale', 'floor'].forEach(name => load(name));
function pixels(width, height, inside, colour) {
  const c = document.createElement('canvas'); c.width = width; c.height = height;
  const p = c.getContext('2d');
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (inside(x, y)) { p.fillStyle = colour(x, y); p.fillRect(x, y, 1, 1); }
  return c;
}
const FISH = ['a...aaaaaa..', 'aa.aaaaaaaa.', 'aaaaaaaaaabb', 'aa.aaaaaaaa.', 'a...aaaaaa..'];
const minnow = (body, eye) => pixels(12, 5, (x, y) => FISH[y][x] !== '.', (x, y) => FISH[y][x] === 'b' ? eye : body);
const darkFish = minnow('#04203c', '#04203c'), glowFish = minnow('#12305a', '#4de3ff');
const PUFFS = [[13, 15, 9], [23, 12, 8], [27, 21, 8], [17, 25, 9], [8, 22, 6], [31, 14, 5]];
const INK = pixels(38, 38, (x, y) => PUFFS.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r), (x, y) => PUFFS.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r - 3) ? '#0c0216e6' : '#1c072d80');

/* ---------- canvas ---------- */
const root = $('root'), stage = $('stage'), g = $('sea').getContext('2d'), f = $('fx').getContext('2d');
let W, H, small;
function resize() {
  const v = window.visualViewport;
  // iOS keeps the page full height behind its keyboard, which would hide the answer box.
  root.style.height = (v ? v.height * v.scale : innerHeight) + 'px'; scrollTo(0, 0);
  W = root.clientWidth; H = root.clientHeight; small = W < 600;
  const d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(6e6 / (W * H)));
  for (const c of [g, f]) { c.canvas.width = W * d; c.canvas.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); }
}
addEventListener('resize', resize); window.visualViewport?.addEventListener('resize', resize); resize();

const view = { depth: 0, cam: 0, anchor: .55, rush: 0, dark: 0, shake: 0, speed: 0 };
const top_ = () => H * view.anchor - view.cam * PX_PER_METRE;
const sy = m => top_() + m * PX_PER_METRE;
const camPx = () => view.cam * PX_PER_METRE - H * view.anchor;

function put(c, img, x, y, width, { flip = false, turn = 0, alpha = 1, squash = 1 } = {}) {
  if (!img || alpha <= 0) return;
  const height = width * img.height / img.width;
  c.save(); c.globalAlpha *= alpha; c.translate(x, y); c.rotate(turn); c.scale(flip ? -1 : 1, squash); c.drawImage(img, -width / 2, -height / 2, width, height); c.restore();
}
function halo(c, x, y, r, colour, alpha) {
  const glow = c.createRadialGradient(x, y, 0, x, y, r); glow.addColorStop(0, colour); glow.addColorStop(1, colour + '00');
  c.save(); c.globalAlpha *= alpha; c.fillStyle = glow; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore();
}
function text(c, s, x, y, size, colour, align = 'left') {
  c.font = `${size}px VT323, monospace`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = '#020610b3'; c.fillText(s, x + 1, y + 2); c.fillStyle = colour; c.fillText(s, x, y);
}

/* ---------- particles, in screen pixels, carried by the water when the camera moves ---------- */
let bits = [];
function spawn(n, make) {
  if (calm) return;
  for (let i = 0; i < n && bits.length < 700; i++) bits.push({ kind: 'dot', vx: 0, vy: 0, pull: 0, age: 0, life: 1, size: 3, colour: '#ffffff', turn: 0, spin: 0, ...make(i) });
}
const burst = (x, y, n, colour, speed = 240) => spawn(n, () => { const a = rnd(0, 6.3), v = rnd(.2, 1) * speed; return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, pull: 130, life: rnd(.5, 1.3), size: rnd(2, 7), colour }; });
const bubble = (x, y, n = 1, spread = 8) => spawn(n, () => ({ kind: 'ring', x: x + rnd(-spread, spread), y: y + rnd(-6, 6), vy: -rnd(50, 170), size: rnd(2, 6), life: rnd(.8, 2.2), turn: rnd(0, 6) }));
const say = (s, x, y, colour = '#e8f1ff') => spawn(1, () => ({ kind: 'text', s, x, y, vy: -46, life: 1, size: 24, colour }));
const fling = (art, x, y, n, speed, size) => spawn(n, i => { const a = i / n * 6.283, v = speed * rnd(.8, 1.2); return { kind: 'art', art, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(1.1, 1.7), size, turn: a, spin: rnd(-3, 3) }; });
function drawBits(dt, lift) {
  const surface = top_();
  bits = bits.filter(b => (b.age += dt) < b.life && !(b.kind === 'ring' && b.y < surface + 6));
  for (const b of bits) {
    b.vy += b.pull * dt; b.x += b.vx * dt; b.y += b.vy * dt - (b.kind === 'text' ? 0 : lift); b.turn += b.spin * dt;
    const k = b.age / b.life; f.globalAlpha = Math.min(1, (1 - k) * 2);
    if (b.kind === 'dot') { f.fillStyle = b.colour; const s = Math.ceil(b.size * (1 - k * .6)); f.fillRect(Math.round(b.x / 2) * 2, Math.round(b.y / 2) * 2, s, s); }
    else if (b.kind === 'ring') { const x = b.x + Math.sin(b.age * 5 + b.turn) * 4; f.strokeStyle = '#c9ecffcc'; f.lineWidth = 1.5; f.beginPath(); f.arc(x, b.y, b.size, 0, 6.3); f.stroke(); f.fillStyle = '#ffffffcc'; f.fillRect(x - b.size * .5, b.y - b.size * .5, 1.5, 1.5); }
    else if (b.kind === 'ink') { g.imageSmoothingEnabled = false; put(g, INK, b.x, b.y, b.size * (1 + k * 2.2), { turn: b.turn, alpha: .6 * Math.min(1, (1 - k) * 1.6, b.age * 5) }); g.imageSmoothingEnabled = true; }
    else if (b.kind === 'art') put(f, ART[b.art], b.x, b.y, b.size, { turn: b.turn });
    else text(f, b.s, b.x, b.y, b.size, b.colour, 'center');
  }
  f.globalAlpha = 1;
}

/* ---------- whole-screen effects ---------- */
function flash(colour, strength = .4, ms = 420) { if (!calm) { $('flash').style.background = colour; $('flash').animate([{ opacity: strength }, { opacity: 0 }], { duration: ms, easing: 'ease-out' }); } }
function zap() { if (!calm) $('zap').animate([{ opacity: .9, transform: 'translateY(-6%)' }, { opacity: .3, transform: 'translateY(4%)' }, { opacity: .6, transform: 'translateY(-2%)' }, { opacity: 0, transform: 'none' }], { duration: 280, easing: 'steps(3)' }); }
function shake(strength) { if (!calm) view.shake = Math.max(view.shake, strength); }

/* ---------- things that live down there ---------- */
const snow = Array.from({ length: 170 }, (_, i) => ({ x: Math.random(), y: Math.random(), near: i < 125 ? rnd(.35, .9) : rnd(1.25, 1.9), drift: rnd(3, 11), wobble: rnd(0, 6) }));
const glows = Array.from({ length: 220 }, () => { const m = rnd(620, SEABED + 200); return { m, x: Math.random(), phase: rnd(0, 6), size: rnd(1.5, 4), colour: m < 2900 ? '#4de3ff' : ['#ff5d8f', '#4de3ff', '#ffd166', '#b094ff'][Math.random() * 4 | 0] }; });
const shoal = Array.from({ length: 12 }, () => ({ x: Math.random(), y: rnd(.1, .9), v: rnd(.008, .028) * (Math.random() < .6 ? 1 : -1), size: rnd(20, 36) }));
const jellies = [[430, .13, 90], [600, .88, 66], [940, .18, 110], [1010, .1, 52], [1350, .85, 96], [1900, .13, 80], [2450, .87, 104], [3300, .2, 76], [4500, .8, 92], [5600, .19, 84], [6800, .81, 98]];
const lurkers = [[2950, .68], [4250, .27], [6050, .7]];
const whale = { at: -99, m: 0 };
const krill = { x: 0, y: 0, vx: 0, vy: 0, face: 1, turn: 0, mood: '', gold: false, trick: -9, puff: 0 };
function blub(t) {
  krill.trick = t; Sound.play('blub'); say(krill.gold ? 'GOLDEN BLUB!' : 'blub!', krill.x, krill.y - 44, krill.gold ? '#ffd166' : '#ffd3e0');
  bubble(krill.x, krill.y - 10, 7, 16); burst(krill.x, krill.y, 8, krill.gold ? '#ffd166' : '#ff5d8f', 150);
}

const WATER = [[0, 30, 116, 178], [90, 20, 88, 150], [250, 11, 56, 112], [500, 7, 30, 74], [1200, 6, 23, 60], [2700, 2, 11, 30], [4500, 0, 7, 19], [8000, 0, 4, 12]];
function water(m) {
  const i = Math.max(0, WATER.findLastIndex(s => s[0] <= m)), a = WATER[i], b = WATER[i + 1] ?? a, k = b === a ? 0 : clamp((m - a[0]) / (b[0] - a[0]));
  return `rgb(${[1, 2, 3].map(n => Math.round(a[n] + (b[n] - a[n]) * k))})`;
}
// The paintings have scenery on both sides and open water between: the sides keep their shape, the middle stretches.
function walls(img, y, alpha, upsideDown = false) {
  if (!img || alpha <= 0) return;
  const sx = small ? .56 : 1, third = img.width / 3, side = third * sx, tall = img.height;
  g.save(); g.globalAlpha = alpha; g.imageSmoothingEnabled = false; g.translate(0, y + (upsideDown ? tall : 0)); if (upsideDown) g.scale(1, -1);
  g.drawImage(img, 0, 0, third, tall, 0, 0, side, tall); g.drawImage(img, third, 0, third, tall, side - .5, 0, W - side * 2 + 1, tall); g.drawImage(img, third * 2, 0, third, tall, W - side, 0, side, tall);
  g.restore(); g.imageSmoothingEnabled = true;
}
// Every other copy is mirrored, so the painting has no visible seam.
function tiled(img, fromMetre, alpha) {
  if (!img || alpha <= 0) return;
  const tall = img.height, start = sy(fromMetre);
  for (let i = Math.floor(-start / tall); start + i * tall < H; i++) walls(img, start + i * tall, alpha, i % 2 !== 0);
}

function drawSky(top, move) {
  g.fillStyle = '#5bcafe'; g.fillRect(0, 0, W, top + 12);
  if (ART.sky) { const s = Math.max((W + 40) / 1280, H * .56 / 640), w = 1280 * s; g.imageSmoothingEnabled = false; g.drawImage(ART.sky, (W - w) * (small ? .72 : .5) + Math.sin(move * .05) * 18, top + 10 - 640 * s, w, 640 * s); g.imageSmoothingEnabled = true; }
  const x = small ? W * .27 : W / 2 - 236, width = small ? 124 : 196;
  put(g, ART.boat, x, top - width * .31 + Math.sin(move * 1.3) * 2.5, width, { turn: Math.sin(move * .9) * .025 });
}
function drawWater(top, move) {
  const from = Math.max(0, top), deep = g.createLinearGradient(0, from, 0, H), wave = x => top + Math.sin(x / 140 + move) * 4 + Math.sin(x / 57 - move * .7) * 1.5;
  for (let i = 0; i <= 5; i++) deep.addColorStop(i / 5, water((from + (H - from) * i / 5 - top) / PX_PER_METRE));
  g.save(); g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, Math.max(-10, wave(x))); g.lineTo(W, H); g.clip();
  g.fillStyle = deep; g.fillRect(0, Math.max(0, top - 10), W, H);
  const c = view.cam, reefEnds = 640 - H * .62 / PX_PER_METRE;
  walls(ART.reef, top, .62 * clamp((reefEnds - c) / 160));
  tiled(ART.mid, 380, .95 * clamp((c - reefEnds + 120) / 220) * clamp((2900 - c) / 260));
  tiled(ART.trench, 2700, clamp((c - 2700) / 260));
  g.fillStyle = `rgba(0,3,12,${.42 * clamp((c - 700) / 1900) * clamp((3100 - c) / 300)})`; g.fillRect(0, 0, W, H);
  if (ART.floor && sy(SEABED) < H * 1.6) { const s = Math.max(W / 1536, small ? .62 : .8), w = 1536 * s, tall = 1024 * s; g.imageSmoothingEnabled = false; g.drawImage(ART.floor, (W - w) * .78, sy(SEABED) + H * .63 - tall, w, tall); g.imageSmoothingEnabled = true; }
  const light = clamp(1 - c / 420);
  if (light) [.24, .4, .62, .8].forEach((x, i) => {
    const lean = (x - .5) * W * .34, a = x * W + Math.sin(move * .3 + i * 2) * 16; g.fillStyle = `rgba(190,235,255,${light * (.05 + .025 * Math.sin(move * .7 + i))})`;
    g.beginPath(); g.moveTo(a, from); g.lineTo(a + 46, from); g.lineTo(a + 90 + lean, H); g.lineTo(a - 60 + lean, H); g.fill();
  });
  g.restore();
  if (top > -20) { g.strokeStyle = '#e8f1ffb3'; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, wave(x)); g.stroke(); g.strokeStyle = '#e8f1ff33'; g.beginPath(); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, wave(x + 60) + 9); g.stroke(); }
}
function drawLife(t, dt, move, top) {
  const seen = m => { const y = sy(m); return y > -140 && y < H + 140; }, scale = small ? .62 : 1;
  if (!calm && view.cam > 800 && view.cam < 3200 && t - whale.at > 80) { whale.at = t; whale.m = view.cam + rnd(20, 110); Sound.play('whale'); }
  const swum = (t - whale.at) * 46, big = 640 * scale;
  if (swum < W + big && seen(whale.m)) put(g, ART.whale, swum - big / 2, sy(whale.m) + Math.sin(move * .6) * 12, big, { alpha: .62, turn: Math.sin(move * .5) * .03 });
  for (const p of glows) if (seen(p.m)) { const y = sy(p.m) + Math.sin(move * .4 + p.phase) * 8, x = p.x * W + Math.sin(move * .2 + p.phase) * 14, a = .45 + .5 * Math.sin(move * 1.4 + p.phase); g.fillStyle = p.colour; g.globalAlpha = clamp(a) * .22; g.fillRect(x - p.size * 1.5, y - p.size * 1.5, p.size * 4, p.size * 4); g.globalAlpha = clamp(a, .15); g.fillRect(x, y, p.size, p.size); g.globalAlpha = 1; }
  for (const [i, [m, x, size]] of jellies.entries()) if (seen(m)) { const beat = Math.sin(move * 1.7 + i), y = sy(m) + Math.sin(move * .45 + i * 2) * 26 - beat * 5, px = x * W + Math.sin(move * .23 + i) * 18; halo(g, px, y - size * .2, size * 1.3, '#7d6bff', .3 + .08 * beat); put(g, ART.jelly, px, y, size * scale, { squash: 1 + beat * .07, turn: Math.sin(move * .4 + i) * .12, alpha: .92 }); }
  for (const [i, [m, x]] of lurkers.entries()) if (seen(m)) { const px = x * W + Math.sin(move * .17 + i) * W * .1, y = sy(m) + Math.sin(move * .5 + i) * 14, size = 132 * scale; put(g, ART.deepcut, px, y, size, { alpha: .6 }); halo(g, px - size * .43, y - size * .12, 70, '#fff3a8', .45 + .2 * Math.sin(move * 3 + i)); }
  for (const s of shoal) { s.x = (s.x + s.v * dt * !calm + 1.1) % 1.1; const y = s.y * H + Math.sin(move + s.y * 20) * 4; if (y > top + 26) { g.imageSmoothingEnabled = false; put(g, view.cam > 700 ? glowFish : darkFish, (s.x - .05) * W, y, s.size, { flip: s.v < 0 }); g.imageSmoothingEnabled = true; } }
}
function drawSnow(c, front, move, top) {
  const many = small ? 2 : 1, offset = camPx() + view.rush, streak = Math.min(34, Math.abs(view.speed) * .018); c.fillStyle = front ? '#cfeaff' : '#b7dcf2';
  for (let i = front ? 125 : 0; i < (front ? 170 : 125); i += many) {
    const p = snow[i], y = (((p.y * H * 1.1 + move * p.drift - offset * p.near) % (H * 1.1)) + H * 1.1) % (H * 1.1) - 10; if (y < top + 8) continue;
    const s = front ? 3 : p.near > .65 ? 2 : 1.4; c.globalAlpha = front ? .2 : .25 + p.near * .3; c.fillRect(p.x * W + Math.sin(move * .5 + p.wobble) * 9, y, s, s + streak * p.near);
  }
  c.globalAlpha = 1;
}

/* ---------- ruler, zone names and tier lines ---------- */
function drawRuler(top) {
  if (phase === 'done' || phase === 'rise') return;
  const home = phase === 'lock' || phase === 'intro', x = small ? W - 14 : W / 2 + 446; g.fillStyle = '#a9c4e899'; g.fillRect(x, Math.max(0, top), 2, H);
  for (let m = Math.max(0, Math.floor(-top / PX_PER_METRE / 10) * 10); sy(m) < H; m += 10) {
    const y = sy(m), big = m % 100 === 0; g.fillStyle = '#a9c4e899'; g.fillRect(x - (big ? 16 : m % 50 ? 5 : 10), y, big ? 16 : 10, big ? 2 : 1);
    if (big && (home || Math.abs(m - view.depth) > 8)) text(g, m ? `-${m}m` : '0m', x - 22, y, 15, '#b5cbea', 'right');
  }
  if (!home) { const y = sy(view.depth), beat = calm ? 0 : Math.sin(performance.now() / 160) * 3; g.fillStyle = '#ff5d8f'; g.fillRect(x - 20, y - 1, 26, 2); g.beginPath(); g.moveTo(x + 2 + beat, y); g.lineTo(x + 11 + beat, y - 6); g.lineTo(x + 11 + beat, y + 6); g.fill(); if (!small) text(g, 'YOU', x - 26, y, 16, '#ff7ea6', 'right'); }
  if (phase === 'sink' || (phase === 'landed' && !small)) MARKERS.forEach(([m, s], i) => {
    const y = sy(m); if (y < 80 || y > H) return;
    const zone = s === s.toUpperCase(), left = i % 2 === 0;
    text(g, s, left ? (small ? 12 : W / 2 - 400) : (small ? W - 70 : W / 2 + 330), y, zone ? 26 : 18, zone ? '#4de3ff' : '#b5cbea', left ? 'left' : 'right');
  });
}
// Tier lines are measured from where this dive began.
function drawLines(now) {
  if (act?.kind !== 'sink') return;
  Core.POINTS.forEach((points, i) => {
    const y = sy(act.from + points * METRES_PER_POINT), shown = calm ? 1 : clamp((now - act.began - i * 90) / 260); if (y < 60 || y > H + 20 || !shown) return;
    const passed = act.crossed[i], fresh = passed ? clamp(1 - (now - passed) / 500) : 0, colour = passed ? TIERS[points].colour : '#a9bcdc', left = small ? 0 : W / 2 - 430, right = small ? W - 60 : W / 2 + 390;
    if (fresh) { g.fillStyle = colour; g.globalAlpha = fresh * .3; g.fillRect(left, y - 9 * fresh, right - left, 18 * fresh); }
    g.globalAlpha = shown * (passed ? 1 : .6); g.strokeStyle = colour; g.lineWidth = 1 + fresh * 3; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(left + (right - left) * (1 - shown) / 2, y); g.lineTo(right - (right - left) * (1 - shown) / 2, y); g.stroke(); g.setLineDash([]);
    text(g, `${TIERS[points].name} · ${points}`, right - 4, y - 12, 18, colour, 'right'); g.globalAlpha = 1;
  });
}

/* ---------- each tier sinks in its own way ---------- */
const pill = { x: 0, y: 0, half: 80 };
function troupe(k, move, dt) {
  const points = act.hit.points, cx = W / 2, cy = H * .38, s = small ? .7 : 1, calmly = calm ? 0 : 1; let dx = 0, dy = 0, turn = 0;
  if (points === 10) { dx = Math.sin(k * 11) * 36; turn = Math.sin(k * 11 + 1) * 6; for (let i = 0; i < 6; i++) put(g, ART.plankton, cx + Math.sin(i * 2.4 + move * .6) * 210 * s, cy + Math.cos(i * 1.7) * 120 + Math.sin(move + i) * 12, (24 + i % 3 * 8) * s, { alpha: .85 * clamp(k * 6), turn: Math.sin(move + i) * .3 }); }
  else if (points === 15) { dx = rnd(-3, 3); dy = rnd(-3, 3); turn = rnd(-2, 2); for (let i = 0; i < 11; i++) put(g, ART.clever, W + 80 - (W + 380) * (k * 1.45 - i * .035), cy + Math.sin(i * 2.1) * 150 * s + Math.sin(move * 5 + i) * 10, (34 + i % 4 * 12) * s, { flip: true, turn: Math.sin(move * 6 + i) * .16 }); }
  else if (points === 30) { dx = Math.sin(k * 7) * 16; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + move * .35; put(g, ART.schooler, cx + dx + Math.cos(a) * (pill.half + 80 * s) , cy + Math.sin(a) * 96 * s + Math.sin(move * 4 + i) * 5, (44 + i % 3 * 8) * s, { alpha: clamp(k * 7), flip: Math.sin(a) > 0, turn: Math.sin(move * 7 + i) * .1 }); } }
  else if (points === 60) {
    dx = Math.sin(move * 13) * 2; const up = smooth(clamp((k - .12) / .6)), y = H + 160 + (cy + 150 * s - H - 160) * up; halo(g, cx, y, 210 * s, '#ff2d3d', .3); put(f, ART.rare, cx, y, 210 * s, { squash: 1 + Math.sin(move * 5) * .05, turn: Math.sin(move * 1.4) * .08 });
    if (k > .3 && Math.random() < dt * 26) spawn(1, () => ({ kind: 'ink', x: cx + rnd(-150, 150) * s, y: y + rnd(-60, 60), vx: rnd(-60, 60), vy: rnd(-20, 40), size: rnd(90, 170) * s, life: rnd(1.4, 2.4), spin: rnd(-.5, .5) }));
  }
  else if (points === 85) { dy = Math.sin(move * 1.2) * 6; }
  else if (points === 100) {
    turn = Math.sin(move * 9) * 1.5; halo(g, cx, cy + 14, (190 + Math.sin(move * 8) * 24) * s, '#ffd166', .5); const n = small ? 12 : 18, r = (90 + 330 * (1 - smooth(clamp(k * 1.25)))) * s;
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + move * (1.5 + k * 3); put(f, ART['krill-gold'], cx + Math.cos(a) * (r + pill.half * .7), cy + 14 + Math.sin(a) * r * .62, (30 + i % 3 * 6) * s, { turn: a + 1.9, alpha: clamp(k * 5) }); }
    if (Math.random() < dt * 70) spawn(1, () => ({ x: cx + rnd(-pill.half, pill.half), y: cy + rnd(-6, 40), vy: rnd(-70, 10), life: rnd(.5, 1.2), size: rnd(2, 6), colour: Math.random() < .3 ? '#ffffff' : '#ffd166' }));
  }
  pill.x = dx * calmly; pill.y = dy * calmly; $('pill').style.transform = `translate(calc(-50% + ${pill.x}px),${pill.y}px) rotate(${turn * calmly}deg)`;
  if (Math.random() < dt * 34) bubble(cx + pill.x, cy, 1, pill.half * .8);
}
// Deep cut: the lights go out except around the answer, and something swims in.
function drawDark(k, move) {
  if (view.dark < .01) return;
  const cx = W / 2 + pill.x, cy = H * .38 + 20, r = (small ? 190 : 270) + Math.sin(move * 2) * 8, hole = f.createRadialGradient(cx, cy, r * .35, cx, cy, r);
  hole.addColorStop(0, '#01030a00'); hole.addColorStop(1, '#01030a'); f.globalAlpha = view.dark; f.fillStyle = hole; f.fillRect(0, 0, W, H); f.globalAlpha = 1;
  const near = smooth(clamp((k - .3) / .6)), size = small ? 130 : 190, x = W + 160 + (cx + (small ? 60 : 150) - W - 160) * near, y = cy + 130 + Math.sin(move * 1.6) * 8, here = act ? view.dark : view.dark ** 9; // gone before the score appears
  put(f, ART.deepcut, x, y, size, { alpha: here * clamp(near * 1.6 - .5), turn: Math.sin(move * 1.1) * .06 }); halo(f, x - size * .43, y - size * .12, 110, '#fff3a8', here * (.6 + .15 * Math.sin(move * 7)));
}

/* ---------- the krill ---------- */
function drawKrill(t, dt, move, top) {
  if (phase === 'done') return;
  const sinking = act?.kind === 'sink', sway = Math.sin(move * .5), size = small ? 54 : 72, mood = krill.mood;
  let x, y;
  if (sinking) { x = Math.min(W / 2 + pill.half + 50, W - 34); y = H * .38 - 34; if (mood === 'sad') y += 70; if (mood === 'loop') { x = W / 2 + Math.cos(move * 4) * (pill.half + 60); y = H * .38 + 10 + Math.sin(move * 4) * 84; } }
  else if (phase === 'landed') { x = small ? W * .8 : W / 2 + 270 + sway * 18; y = H * (small ? .66 : .42) + Math.cos(move * .9) * 14; if (mood === 'loop') { x = W / 2 + Math.cos(move * 2.2) * (small ? 150 : 330); y = H * .42 + Math.sin(move * 2.2) * (small ? 210 : 110); } }
  else if (phase === 'dive') { x = W / 2; y = H * .6; } else if (phase === 'rise') { x = W / 2 + Math.sin(move * 3) * 30; y = H * .45; }
  else if (phase === 'prompt') { x = W * (small ? .24 : .19) + sway * (small ? 50 : 70); y = H * .66 + Math.cos(move * .8) * 24; }
  else { x = small ? W / 2 + sway * 120 : W / 2 + 130 + sway * 120; y = H * .65 + Math.cos(move * .8) * 14; }
  const pull = 1 - Math.exp(-dt * (calm ? 60 : 3.4)), oldX = krill.x, oldY = krill.y; krill.x += (x - krill.x) * pull; krill.y += (Math.max(y, top + 34) - krill.y) * pull;
  krill.vx = (krill.x - oldX) / (dt || 1); krill.vy = (krill.y - oldY) / (dt || 1); if (Math.abs(krill.vx) > 9) krill.face = Math.sign(krill.vx);
  const steep = phase === 'dive' ? .9 : phase === 'rise' ? -1.1 : mood === 'sad' ? .55 : mood === 'faint' ? Math.PI : clamp(krill.vy / 260, -.7, .7); krill.turn += (steep - krill.turn) * (1 - Math.exp(-dt * 5));
  const spin = t - krill.trick < .7 && !calm ? smooth((t - krill.trick) / .7) * 6.283 : 0, kick = calm ? 0 : Math.sin(t * (sinking ? 16 : 8));
  halo(g, krill.x, krill.y, size * 1.2, krill.gold ? '#ffd166' : '#ff5d8f', krill.gold ? .5 : .32);
  put(g, ART[krill.gold ? 'krill-gold' : 'krill'], krill.x, krill.y + kick * 1.5, size * (1 + kick * .03), { flip: krill.face < 0, turn: krill.face * (krill.turn + kick * .05) + spin, squash: 1 - kick * .04 });
  if ((krill.puff -= dt) < 0) { krill.puff = sinking ? .25 : 2.2; bubble(krill.x + krill.face * size * .4, krill.y - 8, sinking ? 1 : 3, 5); }
  if (krill.gold && Math.random() < dt * 9) spawn(1, () => ({ x: krill.x + rnd(-24, 24), y: krill.y + rnd(-20, 20), vy: 14, life: .8, size: 3, colour: '#ffe7a3' }));
}

let lastTop = null;
function draw(now, dt) {
  const t = now / 1000, move = calm ? 0 : t, moving = act && act.kind !== 'dive', ease = 1 - Math.exp(-dt * (calm ? 60 : 4));
  const want = { lock: .55, intro: .55, done: .5, prompt: small ? .2 : .24, dive: small ? .2 : .24 }[phase] ?? .38;
  view.anchor += (want - view.anchor) * ease; view.cam = moving ? view.depth : view.cam + (view.depth - view.cam) * ease; view.rush += (phase === 'dive' && !calm ? 900 : 0) * dt;
  const swayed = view.cam; if (!calm) view.cam += Math.sin(t * .45) * 1.2;
  const top = top_(), lift = lastTop === null ? 0 : lastTop - top + (phase === 'dive' && !calm ? 900 * dt : 0); lastTop = top; view.speed += ((dt ? lift / dt : 0) - view.speed) * ease;
  const k = act?.kind === 'sink' ? clamp((now - act.began) / act.lasts) : 1;
  view.dark += ((act?.kind === 'sink' && act.hit.points === 85 ? .94 : 0) - view.dark) * (1 - Math.exp(-dt * (act ? 4 : 1.6)));
  g.clearRect(0, 0, W, H); f.clearRect(0, 0, W, H);
  if (top > -20) drawSky(top, move);
  drawWater(top, move); drawSnow(g, false, move, top); drawLife(t, dt, move, top); drawRuler(top); drawLines(now);
  if (act?.kind === 'sink') troupe(k, move, dt);
  drawKrill(t, dt, move, top); drawDark(k, move); drawBits(dt, lift); drawSnow(f, true, move, top);
  if (act?.kind === 'rise' && Math.random() < dt * 60) bubble(rnd(0, W), H * rnd(.3, 1), 1, 20);
  view.shake = view.shake > .4 ? view.shake * Math.exp(-dt * 7) : 0;
  stage.style.transform = view.shake ? `translate(${rnd(-1, 1) * view.shake}px,${rnd(-1, 1) * view.shake}px)` : '';
  $('veil').style.opacity = (.25 + .5 * clamp(view.cam / 4000)).toFixed(2);
  view.cam = swayed;
}

/* ---------- playing with the water ---------- */
let trail = 0;
addEventListener('pointermove', e => {
  const y = e.clientY; if (y < top_() + 10 || performance.now() - trail < 28 || phase === 'done') return; trail = performance.now();
  // Below the sunlight, moving water glows.
  if (view.cam > 550) spawn(2, () => ({ x: e.clientX + rnd(-8, 8), y: y + rnd(-8, 8), vy: rnd(-16, 16), vx: rnd(-16, 16), life: rnd(.5, 1.1), size: rnd(2, 5), colour: Math.random() < .7 ? '#4de3ff' : '#b094ff' }));
  else if (Math.random() < .3) bubble(e.clientX, y, 1, 6);
});
addEventListener('pointerdown', e => {
  if (e.target !== $('sea') && e.target !== stage) return;
  if (Math.hypot(e.clientX - krill.x, e.clientY - krill.y) < 56) blub(performance.now() / 1000); else if (e.clientY > top_()) { bubble(e.clientX, e.clientY, 6, 12); Sound.play('key'); }
});
