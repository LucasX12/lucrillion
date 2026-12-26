// Every sound in the game. Short effects are synthesised here, long ones are files in sound/.
const Sound = (() => {
  // Loudness per file: they were recorded at very different levels.
  const FILES = { ambience: 2.4, splash: .75, fanfare: .8, whale: 8, surface: 1.4 };
  let ctx, out, hiss, rumble, muted = false;
  const clips = {};
  try { muted = localStorage.getItem('muted') === '1'; } catch { /* storage blocked: start with sound on */ }

  // Browsers only allow audio after a tap or a key.
  function wake() {
    if (ctx) { if (ctx.state === 'suspended' && !document.hidden) ctx.resume(); return; }
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = muted ? 0 : .75;
    out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = hiss.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource(), low = ctx.createBiquadFilter(); rumble = ctx.createGain();
    source.buffer = hiss; source.loop = true; low.type = 'lowpass'; low.frequency.value = 110; rumble.gain.value = 0;
    source.connect(low).connect(rumble).connect(out); source.start();
    for (const name of Object.keys(FILES)) fetch(`sound/${name}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => ctx.decodeAudioData(b))
      .then(buffer => { clips[name] = buffer; if (name === 'ambience') clip(name, true); }).catch(() => {});
  }
  for (const type of ['pointerdown', 'touchend', 'click', 'keydown']) addEventListener(type, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });

  function envelope(volume, seconds, at) {
    const g = ctx.createGain(); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(volume, at + Math.min(.012, seconds / 4)); g.gain.exponentialRampToValueAtTime(.0001, at + seconds);
    g.connect(out); return g;
  }
  function tone(type, from, to, seconds, volume, delay = 0) {
    const at = ctx.currentTime + delay, o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + seconds);
    o.connect(envelope(volume, seconds, at)); o.start(at); o.stop(at + seconds + .02);
  }
  function wash(from, to, seconds, volume, delay = 0, type = 'lowpass') {
    const at = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = hiss; s.loop = true;
    f.type = type; f.Q.value = type === 'bandpass' ? 1.4 : .7; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + seconds);
    s.connect(f).connect(envelope(volume, seconds, at)); s.start(at, Math.random()); s.stop(at + seconds + .02);
  }
  function clip(name, loop = false) {
    if (!clips[name]) return false;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = clips[name]; s.loop = loop; g.gain.value = FILES[name];
    s.connect(g).connect(out); s.start(); return true;
  }

  const EFFECTS = {
    key() { const hz = 620 + Math.random() * 420; tone('sine', hz, hz * 1.7, .055, .07); },
    unlock() { tone('sine', 880, 880, .5, .16); tone('sine', 1320, 1320, .8, .13, .14); wash(300, 1800, .5, .08); },
    reject() { wash(900, 200, .16, .3); tone('square', 150, 62, .2, .11); tone('square', 118, 50, .22, .09, .09); },
    submit() { tone('sine', 1150, 1150, .16, .2); tone('sine', 1150, 1140, .45, .06, .12); },
    sink() { wash(1500, 170, 1.4, .3); tone('sine', 300, 58, 1.3, .24); clip('splash'); },
    // Each line passed on the way down rings a little higher.
    line(i) { const hz = 520 * 2 ** (i / 5); tone('triangle', hz, hz * 2, .09, .17); tone('sine', hz * 2, hz * 2, .3, .05, .04); },
    small() { tone('sine', 150, 66, .26, .4); wash(500, 160, .24, .18); tone('triangle', 392, 370, .3, .08, .05); },
    clever() { tone('sine', 150, 66, .26, .4); [466, 440, 415, 370].forEach((hz, i) => tone('triangle', hz, hz * (i === 3 ? .8 : 1), i === 3 ? .5 : .16, .15, .08 + i * .15)); },
    school() { tone('sine', 140, 60, .3, .4); [523, 659, 784].forEach((hz, i) => tone('triangle', hz, hz, .22, .14, .05 + i * .07)); },
    rare() { tone('sine', 84, 40, .8, .6); wash(420, 70, .8, .4); [311, 466, 622].forEach((hz, i) => tone('sawtooth', hz, hz, .4, .045, .1 + i * .1)); },
    deep() { tone('sine', 66, 32, 1.4, .65); wash(260, 50, 1.2, .4); [233, 349, 466, 698].forEach((hz, i) => tone('sine', hz, hz, 1.1, .1, .15 + i * .13)); },
    krillion() {
      tone('sine', 62, 36, 1.8, .7); wash(3000, 9000, 1.6, .05, .2, 'bandpass');
      if (!clip('fanfare')) [784, 988, 1175, 1568, 1976].forEach((hz, i) => tone('triangle', hz, hz, .5, .18, i * .1));
      for (let i = 0; i < 14; i++) tone('sine', 1600 + Math.random() * 2400, 1600 + Math.random() * 2400, .18, .03, .5 + i * .09);
    },
    miss() { tone('sawtooth', 220, 52, .7, .13); wash(700, 90, .6, .25); },
    tick() { tone('square', 880, 880, .05, .06); tone('square', 880, 880, .05, .035, .1); },
    dive() { wash(2200, 220, .9, .22); tone('sine', 130, 46, .8, .3); tone('triangle', 784, 784, .1, .1); tone('triangle', 523, 523, .22, .1, .1); },
    rise() { wash(250, 3200, 2.4, .16); tone('sine', 80, 620, 2.4, .09); clip('surface'); },
    count() { const hz = 900 + Math.random() * 120; tone('square', hz, hz, .025, .025); },
    drop(i) { tone('triangle', 660 - i * 40, 330 - i * 20, .12, .12); },
    blub() { const k = .8 + Math.random() * .5; tone('sine', 260 * k, 720 * k, .13, .3); tone('sine', 380 * k, 900 * k, .1, .16, .09); },
    whale() { clip('whale'); },
  };
  return {
    play(name, arg) { if (ctx && !muted) EFFECTS[name](arg); },
    depth(metres) { if (ctx) rumble.gain.setTargetAtTime(.1 + Math.min(1, metres / 4000) * .55, ctx.currentTime, .5); },
    get muted() { return muted; },
    toggle() { muted = !muted; try { localStorage.setItem('muted', muted ? '1' : '0'); } catch { /* lasts for this visit only */ } if (ctx) out.gain.setTargetAtTime(muted ? 0 : .75, ctx.currentTime, .05); return muted; },
  };
})();
