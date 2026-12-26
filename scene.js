// Everything painted on the canvas behind the page.
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const METRES_PER_POINT = 10, PX_PER_METRE = 2;
let seabed = 10000; // a thousand metres per prompt, set when the game opens
const TIERS = {
  0: { name: 'NOTHING LANDED', colour: '#8fa3c4', emoji: '⬛', art: 'krill', line: 'The clock beat you to it.', sound: 'miss' },
  10: { name: 'PLANKTON', colour: '#9fb2d2', emoji: '🫧', art: 'plankton', line: "Anyone who's met me knows that one.", sound: 'small', seconds: 3.2 },
  15: { name: 'TOO CLEVER', colour: '#ff9f43', emoji: '🪝', art: 'clever', line: "You thought that was a deep cut. It wasn't.", sound: 'clever', seconds: 3 },
  30: { name: 'SCHOOLER', colour: '#4de3ff', emoji: '🐟', art: 'schooler', line: 'Swimming with the people who know me.', sound: 'school', seconds: 3 },
  60: { name: 'RARE', colour: '#ff5252', emoji: '🦑', art: 'rare', line: "Okay, you've been paying attention.", sound: 'rare', seconds: 3.4 },
  85: { name: 'DEEP CUT', colour: '#9d7bff', emoji: '🔦', art: 'deepcut', line: 'Almost nobody gets that one.', sound: 'deep', seconds: 4.2 },
  100: { name: 'ONE IN A LUCRILLION', colour: '#ffd166', emoji: '🦐', art: 'krill-gold', line: 'How do you even know that?', sound: 'krillion', seconds: 4.6 },
};
const MARKERS = [[60, 'small talk'], [200, 'most sunlight stops here'], [332, 'scuba record: 332m'], [520, 'you have my number'], [760, 'inside jokes start here'], [1000, 'THE MIDNIGHT ZONE'], [1450, 'you know my order'], [1950, "you've met my playlists"], [2600, "you've seen me at 02:00"], [3200, 'you know the real story'],
  [3800, 'the Titanic is down here'], [4000, 'THE ABYSSAL ZONE'], [4700, 'you could do my impression'], [5400, 'you have blackmail material'], [6000, 'THE HADAL ZONE'], [7000, 'you know too much'], [8000, 'okay, now it is weird'], [9000, 'almost nobody gets here'], [10000, 'the trench floor. are you me?']];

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
['sky', 'krill', 'reef', 'mid', 'trench', ...Object.values(TIERS).slice(1).map(t => t.art)].forEach(name => load(name));
function sprite(rows, colours) {
  const c = document.createElement('canvas'), p = c.getContext('2d'); c.width = Math.max(...rows.map(r => r.length)); c.height = rows.length;
  rows.forEach((row, y) => [...row].forEach((key, x) => { if (colours[key]) { p.fillStyle = colours[key]; p.fillRect(x, y, 1, 1); } }));
  return c;
}
const BOAT = sprite(['............f.....', '..........fffm....', '........fffffm....', '.........ffffm....', '.............m....', '.............m....', '.............m....', '.............m....', '..........mmmmmmm.', '...........mwmwm..', '...........mwmwm..', '...........mmmmm......mmmm', '.mm........mmmmm.....mmmm.', 'mmmmmmmmmmmmmmmmmmmmmmmm..', '.mmmmmmmmmmmmmmmmmmmmmm...', '..mmmmmmmmmmmmmmmmmmmm....', '...mmmmmmmmmmmmmmmmmm.....'], { f: '#ff5d8f', m: '#10263a', w: '#5fa3ad' });
const FISH = sprite(['x...xxxxx..', 'xx.xxxxxxx.', 'xxxxxxxxxxx', 'xx.xxxxxxx.', 'x...xxxxx..'], { x: '#06182a' });

/* ---------- canvas ---------- */
const root = $('root'), g = $('sea').getContext('2d');
let W, H, small;
function resize() {
  const v = window.visualViewport;
  // iOS keeps the page full height behind its keyboard, which would hide the answer box.
  root.style.height = (v ? v.height * v.scale : innerHeight) + 'px'; scrollTo(0, 0);
  W = root.clientWidth; H = root.clientHeight; small = W < 600;
  const d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(6e6 / (W * H)));
  g.canvas.width = W * d; g.canvas.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
}
addEventListener('resize', resize); window.visualViewport?.addEventListener('resize', resize); resize();

const view = { depth: 0, cam: 0, anchor: .55, rush: 0 };
const top_ = () => H * view.anchor - view.cam * PX_PER_METRE;
const sy = m => top_() + m * PX_PER_METRE;
const middle = () => W / 2 - 24; // everything sits a little left, leaving room for the ruler

function put(img, x, y, width, { flip = false, turn = 0, alpha = 1 } = {}) {
  if (!img || alpha <= 0) return;
  const height = width * img.height / img.width;
  g.save(); g.imageSmoothingEnabled = false; g.globalAlpha *= alpha; g.translate(x, y); g.rotate(turn); g.scale(flip ? -1 : 1, 1); g.drawImage(img, -width / 2, -height / 2, width, height); g.restore();
}
function text(s, x, y, size, colour, align = 'left') {
  g.font = `${size}px VT323, monospace`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = '#02061080'; g.fillText(s, x, y + 2); g.fillStyle = colour; g.fillText(s, x, y);
}

/* ---------- bubbles ---------- */
let bits = [];
function bubble(x, y, n = 1, spread = 8) {
  if (calm) return;
  for (let i = 0; i < n && bits.length < 300; i++) bits.push({ x: x + rnd(-spread, spread), y: y + rnd(-10, 10), vy: -rnd(40, 130), size: rnd(1.5, 5), age: 0, life: rnd(.8, 2.2), turn: rnd(0, 6) });
}
const say = (s, x, y) => { if (!calm) bits.push({ s, x, y, vy: -46, age: 0, life: 1 }); };
function drawBits(dt, lift) {
  const surface = top_();
  bits = bits.filter(b => (b.age += dt) < b.life && (b.s || b.y > surface + 6));
  for (const b of bits) {
    b.y += b.vy * dt - (b.s ? 0 : lift); g.globalAlpha = Math.min(1, (1 - b.age / b.life) * 2) * .7;
    if (b.s) text(b.s, b.x, b.y, 22, krill.gold ? '#ffd166' : '#ffd3e0', 'center');
    else { g.strokeStyle = '#c9ecff'; g.lineWidth = 1.2; g.beginPath(); g.arc(b.x + Math.sin(b.age * 5 + b.turn) * 3, b.y, b.size, 0, 6.3); g.stroke(); }
  }
  g.globalAlpha = 1;
}

/* ---------- whole-screen effects ---------- */
function flash(colour, strength, ms) { if (!calm) { $('flash').style.background = colour; $('flash').animate([{ opacity: strength }, { opacity: 0 }], { duration: ms, easing: 'ease-out' }); } }
function zap() { if (!calm) $('zap').animate([{ opacity: .6, transform: 'translateY(-6%)' }, { opacity: .2, transform: 'translateY(4%)' }, { opacity: 0, transform: 'none' }], { duration: 280, easing: 'steps(3)' }); }

/* ---------- sky and water ---------- */
const snow = Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random(), near: rnd(.35, 1), drift: rnd(3, 11), wobble: rnd(0, 6) }));
const shoal = Array.from({ length: 10 }, (_, i) => i < 7 ? { x: .04 + i * .065 + rnd(0, .03), m: 86 + rnd(-7, 9), v: .012, size: 22 } : { x: rnd(0, 1), m: rnd(140, 420), v: -.009, size: rnd(20, 30) });
const WATER = [[0, 29, 85, 128], [40, 24, 75, 114], [110, 19, 62, 97], [220, 30, 88, 131], [400, 15, 50, 80], [800, 8, 27, 48], [1400, 5, 17, 32], [2600, 3, 10, 21], [5200, 2, 6, 14]];
function water(m) {
  const i = Math.max(0, WATER.findLastIndex(s => s[0] <= m)), a = WATER[i], b = WATER[i + 1] ?? a, k = b === a ? 0 : clamp((m - a[0]) / (b[0] - a[0]));
  return `rgb(${[1, 2, 3].map(n => Math.round(a[n] + (b[n] - a[n]) * k))})`;
}
// The paintings have scenery on both sides and open water between: the sides keep their shape, the middle stretches.
function walls(img, y, alpha, upsideDown = false) {
  if (!img || alpha <= 0) return;
  const third = img.width / 3, side = third * (small ? .5 : .8), tall = img.height;
  g.save(); g.globalAlpha = alpha; g.imageSmoothingEnabled = false; g.translate(0, y + (upsideDown ? tall : 0)); if (upsideDown) g.scale(1, -1);
  g.drawImage(img, 0, 0, third, tall, 0, 0, side, tall); g.drawImage(img, third, 0, third, tall, side - .5, 0, W - side * 2 + 1, tall); g.drawImage(img, third * 2, 0, third, tall, W - side, 0, side, tall); g.restore();
}
// Every other copy is mirrored, so the painting has no visible seam.
function tiled(img, fromMetre, alpha) {
  if (!img || alpha <= 0) return;
  const tall = img.height, start = sy(fromMetre);
  for (let i = Math.floor(-start / tall); start + i * tall < H; i++) walls(img, start + i * tall, alpha, i % 2 !== 0);
}
function drawSky(top, move) {
  g.fillStyle = '#86c9e6'; g.fillRect(0, 0, W, top + 12);
  if (ART.sky) { const s = Math.max((W + 40) / 1280, H * .56 / 640), w = 1280 * s; g.imageSmoothingEnabled = false; g.drawImage(ART.sky, (W - w) * (small ? .72 : .5), top + 10 - 640 * s, w, 640 * s); g.imageSmoothingEnabled = true; }
  const width = small ? 52 : 128; put(BOAT, small ? W * .3 : W / 2 - 256, top - width * .31 + Math.sin(move * 1.3) * 2, width, { turn: Math.sin(move * .9) * .02 });
}
function drawWater(top, move) {
  const from = Math.max(0, top), deep = g.createLinearGradient(0, from, 0, H), wave = x => top + Math.sin(x / 140 + move) * 3 + Math.sin(x / 57 - move * .7);
  for (let i = 0; i <= 8; i++) deep.addColorStop(i / 8, water((from + (H - from) * i / 8 - top) / PX_PER_METRE));
  g.save(); g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, Math.max(-10, wave(x))); g.lineTo(W, H); g.clip();
  g.fillStyle = deep; g.fillRect(0, Math.max(0, top - 10), W, H);
  g.fillStyle = '#0716261c'; for (const m of [15, 40]) g.fillRect(0, sy(m), W, H); // hard-edged bands of colour just under the surface
  const c = view.cam, reefEnds = 640 - H * .62 / PX_PER_METRE, light = clamp(1 - c / 420);
  if (light) [.22, .36, .66, .8].forEach((x, i) => {
    const lean = (x - .5) * -W * .3, a = x * W, y = sy(60), beam = g.createLinearGradient(0, y, 0, y + 260); beam.addColorStop(0, '#bee1f500'); beam.addColorStop(1, `rgba(190,225,245,${light * (.04 + .012 * Math.sin(move * .6 + i))})`); g.fillStyle = beam;
    g.beginPath(); g.moveTo(a, y); g.lineTo(a + 40, y); g.lineTo(a + 70 - lean, y + H); g.lineTo(a - 40 - lean, y + H); g.fill();
  });
  walls(ART.reef, top, small ? .85 : .7);
  tiled(ART.mid, 380, .9 * clamp((c - reefEnds + 120) / 220) * clamp((2900 - c) / 260));
  tiled(ART.trench, 2700, clamp((c - 2700) / 260));
  g.fillStyle = '#01040a'; g.fillRect(0, sy(seabed) + H * .34, W, H);
  g.restore();
}
function drawLife(dt, move, top) {
  for (const s of shoal) { s.x = (s.x + s.v * dt * !calm + 1.1) % 1.1; put(FISH, (s.x - .05) * W, sy(s.m) + Math.sin(move + s.m) * 3, s.size, { flip: s.v < 0 }); }
  g.fillStyle = '#c8dcff';
  for (let i = 0; i < snow.length; i += small ? 2 : 1) {
    const p = snow[i], y = (((p.y * H * 1.1 + move * p.drift - (view.cam * PX_PER_METRE + view.rush) * p.near) % (H * 1.1)) + H * 1.1) % (H * 1.1) - 10; if (y < top + 8) continue;
    g.globalAlpha = .15 + p.near * .3; const s = p.near > .7 ? 2 : 1; g.fillRect(p.x * W + Math.sin(move * .5 + p.wobble) * 9, y, s, s);
  }
  g.globalAlpha = 1;
}

/* ---------- ruler, zone names and tier lines ---------- */
function drawRuler(top) {
  if (phase === 'done' || phase === 'rise') return;
  const home = phase === 'lock' || phase === 'intro', x = small ? W - 16 : W / 2 + 446, ink = '#7d93b88c'; g.fillStyle = ink; g.fillRect(x, Math.max(0, top), 2, H);
  for (let m = Math.max(0, Math.floor(-top / PX_PER_METRE / 10) * 10); sy(m) < H; m += 10) {
    const y = sy(m), big = m % 100 === 0; g.fillStyle = ink; g.fillRect(x - (big ? 16 : m % 50 ? 4 : 9), y, big ? 16 : 9, big ? 2 : 1);
    if (big && (home || Math.abs(m - view.depth) > 8)) text(m ? `-${m}m` : '0m', x - 21, y, 13, '#8fa6cc', 'right');
  }
  if (!home) { const y = sy(view.depth); g.fillStyle = '#ff5d8f'; g.fillRect(x - 18, y - 1, 22, 2); g.beginPath(); g.moveTo(x + 2, y); g.lineTo(x + 11, y - 5); g.lineTo(x + 11, y + 5); g.fill(); text('YOU', x - 24, y, 13, '#ff5d8f', 'right'); }
}
// Shown while an answer sinks, then left to fade. Tier lines are measured from where the dive began.
const last = { sink: null, alpha: 0 };
function drawLines(now, dt) {
  if (act?.kind === 'sink') { last.sink = act; last.alpha = clamp((now - act.began) / 500); } else last.alpha -= dt * 1.4;
  if (last.alpha <= 0) return;
  g.globalAlpha = last.alpha;
  MARKERS.forEach(([m, s], i) => {
    const y = sy(m); if (y < 80 || y > H) return;
    const zone = s === s.toUpperCase(), left = i % 2 === 0; text(s, left ? (small ? 10 : W / 2 - 415) : (small ? W - 62 : W / 2 + 364), y, zone ? 19 : small ? 14 : 17, zone ? '#4de3ff' : '#7d93b8', left ? 'left' : 'right');
  });
  Core.POINTS.forEach((points, i) => {
    const y = sy(last.sink.from + points * METRES_PER_POINT), passed = last.sink.crossed[i]; if (y < 60 || y > H + 20) return;
    const fresh = passed ? clamp(1 - (now - passed) / 600) : 0, colour = passed ? TIERS[points].colour : '#7d93b8', left = small ? 8 : W / 2 - 430, right = small ? W - 54 : W / 2 + 390;
    g.globalAlpha = last.alpha * (passed ? 1 : .6); g.strokeStyle = colour; g.lineWidth = 2 + fresh * 2; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(left, y); g.lineTo(right, y); g.stroke(); g.setLineDash([]);
    text(`${TIERS[points].name} · ${points}`, right, y - 12, 15, colour, 'right');
  });
  g.globalAlpha = 1;
}

/* ---------- the answer on its way down, and the krill ---------- */
const pill = { half: 80 };
function drawSinking(k, dt) {
  const sway = calm ? 0 : Math.sin(k * 16) * (1 - k) * 14; $('pill').style.transform = `translate(calc(-50% + ${sway}px)) rotate(${sway * .4}deg)`;
  if (Math.random() < dt * 22) bubble(middle() + sway, H * .38, 1, pill.half * .8);
}
const krill = { x: 0, y: 0, vx: 0, vy: 0, face: 1, turn: 0, gold: false, trick: -9, puff: 0 };
function blub(t) { krill.trick = t; Sound.play('blub'); say('blub!', krill.x, krill.y - 40); bubble(krill.x, krill.y - 10, 5, 14); }
function drawKrill(t, dt, move, top) {
  if (phase === 'done') return;
  // After a krillion the krill takes the place of the icon.
  const sinking = act?.kind === 'sink', perched = phase === 'landed' && dives.at(-1).points === 100, sway = Math.sin(move * .5), size = perched ? (small ? 66 : 88) : small ? 48 : 64;
  let x = W * .2 + sway * (small ? 30 : 60), y = H * .67 + Math.cos(move * .8) * 20;
  if (sinking) { x = Math.min(middle() + pill.half + 40, W - 34); y = H * .38 - 24; }
  else if (perched) { x = middle(); y = H * .38 - (small ? 72 : 82); }
  else if (phase === 'landed') { x = middle() - (small ? 104 : 190) + sway * 14; y = H * (small ? .25 : .27) + Math.cos(move * .9) * 10; }
  else if (phase === 'dive' || phase === 'rise') { x = middle(); y = H * .5; }
  else if (phase !== 'prompt') { x = middle() + 110 + sway * 40; y = H * .62 + Math.cos(move * .8) * 8; }
  const pull = 1 - Math.exp(-dt * (calm ? 60 : 3.4)), oldX = krill.x, oldY = krill.y; krill.x += (x - krill.x) * pull; krill.y += (Math.max(y, top + 34) - krill.y) * pull;
  krill.vx = (krill.x - oldX) / (dt || 1); krill.vy = (krill.y - oldY) / (dt || 1); if (Math.abs(krill.vx) > 9) krill.face = Math.sign(krill.vx);
  krill.turn += (clamp(krill.vy / 260, -.7, .7) - krill.turn) * (1 - Math.exp(-dt * 5));
  const spin = t - krill.trick < .7 && !calm ? smooth((t - krill.trick) / .7) * 6.283 : 0, kick = calm ? 0 : Math.sin(t * 5), colour = krill.gold ? '#ffd166' : '#ff5d8f', glow = g.createRadialGradient(krill.x, krill.y, 0, krill.x, krill.y, size * .8);
  glow.addColorStop(0, colour + '47'); glow.addColorStop(1, colour + '00'); g.fillStyle = glow; g.fillRect(krill.x - size, krill.y - size, size * 2, size * 2);
  put(ART[krill.gold ? 'krill-gold' : 'krill'], krill.x, krill.y + kick * 1.5, size, { flip: krill.face < 0, turn: krill.face * (krill.turn + kick * .05) + spin });
  if ((krill.puff -= dt) < 0) { krill.puff = 2.6; bubble(krill.x + krill.face * size * .4, krill.y - 8, 1, 4); }
}

let lastTop = null;
function draw(now, dt) {
  const t = now / 1000, move = calm ? 0 : t, moving = act && act.kind !== 'dive', ease = 1 - Math.exp(-dt * (calm ? 60 : 4)), rush = phase === 'dive' && !calm ? 900 * dt : 0;
  const want = { lock: .55, intro: .55, done: .5, prompt: small ? .2 : .24, dive: small ? .2 : .24 }[phase] ?? .38;
  view.anchor += (want - view.anchor) * ease; view.cam = moving ? view.depth : view.cam + (view.depth - view.cam) * ease; view.rush += rush;
  const top = top_(), lift = lastTop === null ? 0 : lastTop - top + rush; lastTop = top;
  g.clearRect(0, 0, W, H); if (top > -20) drawSky(top, move);
  drawWater(top, move); drawLife(dt, move, top); drawRuler(top); drawLines(now, dt);
  if (act?.kind === 'sink') drawSinking(clamp((now - act.began) / act.lasts), dt);
  if (act?.kind === 'rise' && Math.random() < dt * 14) bubble(rnd(0, W), H * rnd(.4, 1), 1, 20);
  drawBits(dt, lift); drawKrill(t, dt, move, top);
  $('veil').classList.toggle('dim', act?.kind === 'sink' && act.hit.points === 85);
}
addEventListener('pointerdown', e => { if (e.target === $('sea') && Math.hypot(e.clientX - krill.x, e.clientY - krill.y) < 48) blub(performance.now() / 1000); });
