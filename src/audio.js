// Sonido sintetizado: sin archivos.
import { save } from './store.js';
let ctx;
let master;
let musicBus;
let engine;
let noise;
export function wakeAudio() {
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    ctx = new A();
    master = ctx.createDynamicsCompressor();
    master.connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.2;
    musicBus.connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
}
document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });

function tone(f, { to = f, t = 0.15, type = 'square', v = 0.12, at = 0, bus = master } = {}) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const s = ctx.currentTime + at;
  o.type = type;
  o.frequency.setValueAtTime(f, s);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + t);
  g.gain.setValueAtTime(v, s);
  g.gain.exponentialRampToValueAtTime(0.0008, s + t);
  o.connect(g).connect(bus);
  o.start(s);
  o.stop(s + t + 0.02);
}
function hiss({ t = 0.3, v = 0.2, f = 1200, to = f, at = 0, type = 'bandpass', bus = master } = {}) {
  const b = ctx.createBufferSource();
  const g = ctx.createGain();
  const q = ctx.createBiquadFilter();
  const s = ctx.currentTime + at;
  b.buffer = noise;
  b.loop = true;
  q.type = type;
  q.frequency.setValueAtTime(f, s);
  q.frequency.exponentialRampToValueAtTime(to, s + t);
  g.gain.setValueAtTime(v, s);
  g.gain.exponentialRampToValueAtTime(0.0008, s + t);
  b.connect(q).connect(g).connect(bus);
  b.start(s, Math.random() * 0.5);
  b.stop(s + t + 0.02);
}
const FX = {
  tocar: () => tone(420, { to: 620, t: 0.07, v: 0.07, type: 'triangle' }),
  carril: () => hiss({ t: 0.12, v: 0.07, f: 1800, to: 700 }),
  // las monedas seguidas suben de tono
  moneda: (n = 0) => { const k = 2 ** (n / 12); tone(988 * k, { t: 0.07, v: 0.06 }); tone(1319 * k, { t: 0.16, v: 0.06, at: 0.06 }); },
  largada: () => { hiss({ t: 0.7, v: 0.2, f: 2600, to: 1300 }); tone(90, { to: 210, t: 0.5, v: 0.12, type: 'sawtooth' }); },
  suelta: () => hiss({ t: 0.22, v: 0.1, f: 5200, to: 2200 }),
  roce: () => { hiss({ t: 0.16, v: 0.24, f: 4200, to: 2600 }); tone(1900, { to: 900, t: 0.1, v: 0.03, type: 'sawtooth' }); },
  pasa: ({ dir = 0, big } = {}) => {
    let bus = master;
    if (ctx.createStereoPanner) { bus = ctx.createStereoPanner(); bus.pan.value = dir * 0.7; bus.connect(master); }
    hiss({ t: big ? 0.42 : 0.24, v: big ? 0.3 : 0.2, f: big ? 900 : 1500, to: big ? 220 : 420, bus });
  },
  choque: () => { hiss({ t: 0.45, v: 0.5, f: 900, to: 120, type: 'lowpass' }); tone(150, { to: 40, t: 0.35, v: 0.3, type: 'sawtooth' }); },
  turbo: () => { hiss({ t: 0.6, v: 0.22, f: 500, to: 3200 }); tone(180, { to: 720, t: 0.4, v: 0.08, type: 'sawtooth' }); },
  // carga sube durante los 0,37 s que tarda el impulso, y justo lo suelta
  carga: () => { tone(330, { to: 990, t: 0.37, v: 0.08, type: 'triangle' }); hiss({ t: 0.37, v: 0.1, f: 900, to: 4200 }); },
  justo: () => { hiss({ t: 0.6, v: 0.24, f: 4200, to: 700 }); tone(990, { to: 1980, t: 0.22, v: 0.1, type: 'triangle' }); tone(120, { to: 300, t: 0.35, v: 0.12, type: 'sawtooth' }); },
  aceite: () => tone(700, { to: 260, t: 0.45, v: 0.09, type: 'sine' }),
  salto: () => tone(260, { to: 900, t: 0.35, v: 0.1, type: 'triangle' }),
  aterriza: () => hiss({ t: 0.18, v: 0.3, f: 300, to: 90, type: 'lowpass' }),
  curva: () => { tone(740, { t: 0.09, v: 0.09 }); tone(740, { t: 0.09, v: 0.09, at: 0.16 }); },
  verde: () => { [784, 988, 1319].forEach((f, i) => tone(f, { t: 0.18, v: 0.09, at: i * 0.06, type: 'triangle' })); FX.turbo(); },
  amarillo: () => tone(520, { t: 0.2, v: 0.09, type: 'triangle' }),
  rojo: () => { hiss({ t: 0.8, v: 0.2, f: 2400, to: 1500 }); tone(220, { to: 130, t: 0.35, v: 0.12 }); },
  aviso: () => tone(900, { to: 640, t: 0.22, v: 0.05 }),
  cuenta: () => tone(440, { t: 0.16, v: 0.13 }),
  ya: () => tone(880, { t: 0.45, v: 0.14 }),
  meta: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, { t: 0.3, v: 0.1, at: i * 0.1, type: 'triangle' })),
  compra: () => [660, 880, 1320].forEach((f, i) => tone(f, { t: 0.15, v: 0.08, at: i * 0.07 })),
  no: () => tone(200, { to: 150, t: 0.18, v: 0.1 }),
};
export function fx(name, arg) { if (ctx && save.opt.sound && ctx.state === 'running') FX[name]?.(arg); }
export function buzz(p) { if (save.opt.vibrate) navigator.vibrate?.(p); }

export function engineOn() {
  if (!ctx || engine || !save.opt.sound) return;
  const o = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  const q = ctx.createBiquadFilter();
  const g = ctx.createGain();
  o.type = 'sawtooth';
  o2.type = 'square';
  q.type = 'lowpass';
  q.frequency.value = 420;
  g.gain.value = 0.045;
  o.connect(q);
  o2.connect(q);
  q.connect(g).connect(master);
  o.start();
  o2.start();
  // viento: ruido que sube con la velocidad
  const w = ctx.createBufferSource();
  const wq = ctx.createBiquadFilter();
  const wg = ctx.createGain();
  w.buffer = noise;
  w.loop = true;
  wq.type = 'bandpass';
  wq.Q.value = 0.6;
  wg.gain.value = 0;
  w.connect(wq).connect(wg).connect(master);
  w.start();
  engine = { o, o2, q, g, w, wq, wg, turbo: false };
}
export function engineAt(p, turbo, draft = 0) {
  if (!engine) return;
  // 4 marchas: el motor sube, cambia y vuelve a subir hasta la velocidad de crucero
  const at = [0, 0.3, 0.58, 0.85];
  const i = p < 0.3 ? 0 : p < 0.58 ? 1 : p < 0.85 ? 2 : 3;
  const f = 50 + i * 9 + ((p - at[i]) / 0.3) * 40 + (turbo ? 22 : 0);
  engine.wg.gain.setTargetAtTime(Math.min(0.13, 0.055 * p * p) + (turbo ? 0.05 : 0) + draft * draft * 0.05, ctx.currentTime, 0.12);
  engine.wq.frequency.setTargetAtTime(350 + p * p * 650 + (turbo ? 600 : 0) + draft * draft * 700, ctx.currentTime, 0.12);
  if (engine.turbo && !turbo) fx('suelta');
  engine.turbo = turbo;
  engine.o.frequency.setTargetAtTime(f, ctx.currentTime, 0.06);
  engine.o2.frequency.setTargetAtTime(f / 2, ctx.currentTime, 0.06);
  engine.q.frequency.setTargetAtTime(300 + p * 380 + (turbo ? 500 : 0), ctx.currentTime, 0.08);
}
export function engineOff() {
  if (!engine) return;
  const { o, o2, g, w, wg } = engine;
  wg.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
  w.stop(ctx.currentTime + 0.5);
  g.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
  o.stop(ctx.currentTime + 0.5);
  o2.stop(ctx.currentTime + 0.5);
  engine = null;
}

// Música: bajo, batería y arpegio de 8 compases. calm = menú.
let song = null;
const ROOTS = [45, 45, 41, 43, 45, 45, 48, 40];
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
export function music(mode) {
  if (song) { clearInterval(song.id); song = null; }
  if (!mode || !ctx || !save.opt.music) return;
  const calm = mode === 'menu';
  const beat = 60 / (calm ? 100 : 138) / 4;
  song = { step: 0, at: ctx.currentTime + 0.08 };
  song.id = setInterval(() => {
    if (ctx.state !== 'running') return;
    if (song.at < ctx.currentTime) song.at = ctx.currentTime + 0.05;
    while (song.at < ctx.currentTime + 0.25) {
      const i = song.step++;
      const root = ROOTS[Math.floor(i / 16) % 8];
      const at = song.at - ctx.currentTime;
      const q = i % 16;
      const bus = musicBus;
      if (q % 2 === 0 && !(calm && q % 4)) tone(hz(root - (q % 8 === 6 ? -12 : 0)), { t: beat * 1.8, v: 0.4, type: 'sawtooth', at, bus });
      if (q % 8 === 0) tone(130, { to: 42, t: 0.16, v: 0.9, type: 'sine', at, bus });
      if (q % 8 === 4) hiss({ t: 0.14, v: calm ? 0.25 : 0.5, f: 1900, at, bus });
      if (!calm && q % 2 === 0) hiss({ t: 0.04, v: 0.22, f: 8000, type: 'highpass', at, bus });
      const minor = root === 45 || root === 40;
      const arp = [0, 7, 12, minor ? 15 : 16, 19, 12, 7, 12][Math.floor(q / (calm ? 2 : 1)) % 8];
      if (!calm || q % 2 === 0) if ((i >> 6) % 2 || calm) tone(hz(root + 24 + arp), { t: beat * 1.6, v: 0.13, type: 'square', at, bus });
      song.at += beat;
    }
  }, 60);
}
