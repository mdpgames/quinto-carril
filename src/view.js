// Dibujo de la carrera. La cámara va pegada al auto y gira con el camino, así la pista siempre sale hacia arriba.
import { CAR, DIAL, GRAZE, HZ, KIND, LW, busBrakes, dialStart, exists, gapOf, laneX, needle, taxiBlinks, xOf } from './sim.js';
import { STEP } from './tracks.js';
import { CAR_SCALE, CH, CW, GH, GW, art, canvas, makeCar, makeGlow, sizeOf, sprite } from './cars.js';
import { save } from './store.js';

const VIEW_W = 640;
const HALF = (LW * 5) / 2;
const LOOK = {
  ciudad: { road: '#4b5160', line: '#f3f4f6', edge: '#ffffff', a: '#e2342d', b: '#f5f5f5', ground: '#5da345' },
  costa: { road: '#555b68', line: '#fdf6e3', edge: '#ffffff', a: '#1d8fd1', b: '#fdfdfd', ground: '#f0d191' },
  sierra: { road: '#57524f', line: '#f6efe2', edge: '#ffd23c', a: '#f1b51c', b: '#2b2a2c', ground: '#c39a5b' },
  noche: { road: '#2a2f45', line: '#d6dcff', edge: '#ffcf33', a: '#ffcf33', b: '#1a1d2c', ground: '#262b45' },
};
const DECO = { ciudad: [118, 150, 124, 150, 96, 124], costa: [128, 120, 120, 128, 110, 140], sierra: [118, 116, 96, 146, 136, 124], noche: [150, 150, 118, 150, 96, 140] };
const rand = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const lerp = (a, b, t) => a + (b - a) * t;

export class View {
  constructor(cv, track) {
    this.cv = cv;
    this.g = cv.getContext('2d', { alpha: false });
    this.track = track;
    this.look = LOOK[track.biome];
    this.parts = [];
    this.shake = 0;
    this.zoom = 1;
    this.time = 0;
    this.skids = [];
    this.pops = [];
    // juice: solo dibujo, nunca toca el motor
    Object.assign(this, { roll: 0, rollV: 0, sq: 0, sqV: 0, lift: 0, punch: 0, heat: 0, flash: 0, cool: 0, bolts: [], trail: [], rings: [], rocks: new Map() });
    const tile = art[`suelo/${track.biome}`];
    this.ground = tile?.naturalWidth ? this.g.createPattern(mirrorTile(tile), 'repeat') : null;
    this.grain = this.g.createPattern(grainTile(), 'repeat');
    this.resize();
  }
  resize() {
    const r = this.cv.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cv.width = Math.max(1, Math.round(r.width * dpr));
    this.cv.height = Math.max(1, Math.round(r.height * dpr));
    this.k = this.cv.width / VIEW_W;
    this.h = this.cv.height / this.k;
    this.carY = Math.min(this.h * 0.235, 290);
  }
  at(s, x = 0) {
    const { px, py, dir, n } = this.track.path;
    if (s < 0) return { x, y: -s, a: 0 };
    const f = Math.min(s / STEP, n - 1.001);
    const i = Math.floor(f);
    const t = f - i;
    const a = lerp(dir[i], dir[i + 1], t);
    return { x: lerp(px[i], px[i + 1], t) + Math.cos(a) * x, y: lerp(py[i], py[i + 1], t) + Math.sin(a) * x, a };
  }
  put(s, x, draw, turn = 0) {
    const p = this.at(s, x);
    const { g } = this;
    g.save();
    g.translate(p.x, p.y);
    g.rotate(p.a + turn);
    draw(g);
    g.restore();
  }
  img(im, w, h) { if (im?.naturalWidth || im?.getContext) this.g.drawImage(im, -w / 2, -h / 2, w, h); }

  // st: { sim, s, x, tilt, ghosts:[{s,x,car,alpha,air,name}], car, boxes }
  draw(st, dt) {
    const { g, track, look } = this;
    const { sim, s } = st;
    this.time += dt;
    const T = this.time;
    const calm = save.opt.calm;
    const fast = sim.v > track.base * 1.17 && !sim.done;
    const pace = sim.v / track.base;
    const boost = sim.mult > 1.1 && !sim.done ? 1 : 0;
    // el impulso por esquivar es celeste en todo: rebufo, carga, fuego, estela y bordes
    this.cool = boost ? +(sim.mult === 1.2) : sim.close ? 1 : this.heat < 0.05 ? 0 : this.cool;
    if (st.load) this.sq += (-0.13 * st.load - this.sq) * Math.min(1, dt * 14);
    this.juice(dt, pace, boost, calm);
    // cuanto más rápido, más abierta la cámara y más adelante el auto
    this.zoom += ((calm ? 1 : 1.1 - 0.1 * Math.min(pace, 1.4) - boost * 0.05) - this.zoom) * Math.min(1, dt * (boost ? 7 : 3.5));
    const zoom = this.zoom * (1 + this.punch * 0.08);
    const carY = this.carY + this.lift;
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const sh = calm ? 0 : this.shake * this.shake * 16 + this.heat * 1.8;
    const cam = this.at(s);
    g.setTransform(this.k, 0, 0, this.k, 0, 0);
    g.fillStyle = look.ground;
    g.fillRect(0, 0, VIEW_W, this.h);
    g.save();
    g.translate(VIEW_W / 2 + (Math.random() - 0.5) * sh, this.h - carY + (Math.random() - 0.5) * sh);
    g.scale(zoom, zoom);
    g.rotate(this.roll - cam.a);
    g.translate(-cam.x, -cam.y);

    const R = this.h * 1.15 + 200;
    if (this.ground) { g.fillStyle = this.ground; g.fillRect(cam.x - R, cam.y - R, R * 2, R * 2); }
    const s0 = s - carY / zoom - 120;
    const s1 = s + (this.h - carY) / zoom + 260;
    this.road(s0, s1, cam, R);
    this.marks(st, s0, s1);
    if (!calm && !sim.done && sim.v > track.base * 0.3) this.wind(s, s0, s1, sim.v / track.base);
    this.decor(s0, s1);
    this.ringsDraw(dt);
    if (!sim.air) this.ribbon(s, st.x, pace);
    if (st.wake) this.wake(st, T);
    this.boltsDraw(s, st.x, dt);
    if (st.load) this.charge(st);
    this.things(st, s0, s1);
    this.particles(dt);
    this.lamps(s0, s1);
    if (!calm) this.nearby(s, s0, s1);
    g.restore();
    if (track.biome === 'noche') this.night(st);
    if (!calm) this.edges(T, fast);
    this.spark(st);
    this.warnings(st, T);
    if (sim.dial) this.dial(sim, T, st.alpha);
    this.popups(dt);
  }

  road(s0, s1, cam, R) {
    const { g, look } = this;
    const from = Math.floor(s0 / 90) * 90;
    const pts = [];
    for (let s = from; s <= s1; s += STEP * 3) pts.push(this.at(s));
    const band = (x0, x1) => {
      g.beginPath();
      pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p.x + Math.cos(p.a) * x0, p.y + Math.sin(p.a) * x0));
      for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; g.lineTo(p.x + Math.cos(p.a) * x1, p.y + Math.sin(p.a) * x1); }
      g.closePath();
    };
    g.fillStyle = 'rgba(0,0,0,.28)';
    band(-HALF - 26, HALF + 26);
    g.fill();
    // cordón de dos colores
    for (const c of [0, 1]) {
      g.strokeStyle = c ? look.a : look.b;
      g.lineWidth = 15;
      g.beginPath();
      for (let s = from + c * 45; s < s1; s += 90) for (const side of [-1, 1]) this.seg(s, s + 45, side * (HALF + 7));
      g.stroke();
    }
    g.fillStyle = look.road;
    band(-HALF, HALF);
    g.fill();
    g.fillStyle = this.grain;
    g.fill();
    this.wear(s0, s1);
    g.strokeStyle = look.edge;
    g.lineWidth = 4;
    g.beginPath();
    for (const side of [-1, 1]) pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p.x + Math.cos(p.a) * side * (HALF - 7), p.y + Math.sin(p.a) * side * (HALF - 7)));
    g.stroke();
    g.strokeStyle = look.line;
    g.globalAlpha = 0.8;
    g.lineWidth = 5;
    g.beginPath();
    for (let s = from; s < s1; s += 90) for (const l of [-1.5, -0.5, 0.5, 1.5]) this.seg(s, s + 40, l * LW);
    g.stroke();
    g.globalAlpha = 1;
  }
  // Juntas, parches y huellas en los 5 carriles: la velocidad se percibe por los bordes que pasan,
  // y con el asfalto liso el centro de la pista parecía ir más lento.
  wear(s0, s1) {
    const { g } = this;
    const dark = this.track.biome === 'noche';
    for (let n = Math.floor(s0 / 180); n * 180 < s1; n++) for (let l = 0; l < 5; l++) {
      const r = rand(n * 5 + l + 0.3);
      if (r > 0.62) continue;
      const len = 46 + r * 90;
      this.put(n * 180 + rand(n * 7 + l) * 110, laneX(l), () => {
        g.fillStyle = r < 0.3 ? `rgba(255,255,255,${dark ? 0.07 : 0.1})` : 'rgba(0,0,0,.15)';
        g.fillRect(-LW / 2 + 9, -len / 2, LW - 18, len);
      });
    }
    g.lineWidth = 9;
    g.strokeStyle = 'rgba(0,0,0,.17)';
    g.beginPath();
    for (let n = Math.floor(s0 / 150); n * 150 < s1; n++) for (let l = 0; l < 5; l++) {
      const a = n * 150 + rand(n * 11 + l) * 50;
      for (const e of [-15, 15]) this.seg(a, a + 78, laneX(l) + e);
    }
    g.stroke();
    for (const [off, w, c] of [[0, 5, 'rgba(0,0,0,.26)'], [5, 3, 'rgba(255,255,255,.13)']]) {
      g.lineWidth = w;
      g.strokeStyle = c;
      g.beginPath();
      for (let s = Math.floor(s0 / 270) * 270 + 65; s < s1; s += 270) { const p = this.at(s + off, -HALF + 10); const q = this.at(s + off, HALF - 10); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); }
      g.stroke();
    }
  }
  // Líneas de aire por toda la pista, debajo de los autos. Más largas y visibles cuanto más rápido.
  wind(s, s0, s1, fast) {
    const { g } = this;
    const range = this.h * 1.2 + 500; // fijo, para que el zoom no las haga saltar
    g.strokeStyle = `rgba(255,255,255,${Math.min(0.4, 0.24 * fast * fast)})`;
    g.lineWidth = 3;
    g.beginPath();
    for (let i = 0; i < 14 + Math.round(this.heat * 14); i++) {
      const p = (((rand(i + 80) * range - s * (0.7 + rand(i + 20) * 0.5) - s0) % range) + range) % range + s0 - 100;
      this.seg(p, p + 120 * fast * fast, (rand(i + 140) - 0.5) * (HALF * 2 - 40));
    }
    g.stroke();
  }
  seg(a, b, x) {
    for (let s = a, i = 0; i < 4; s += (b - a) / 3, i++) { const p = this.at(s, x); this.g[i ? 'lineTo' : 'moveTo'](p.x, p.y); }
  }

  marks(st, s0, s1) {
    const { g, track } = this;
    const { sim } = st;
    for (const c of track.curves) {
      const d = dialStart(track, c);
      if (d - 1200 > s1 || c.s + c.len < s0) continue;
      const side = c.ang > 0 ? 1 : -1;
      // flechas pintadas antes de la curva y chevrones en el borde de afuera
      for (let i = 0; i < 3; i++) this.put(d - 560 + i * 250, 0, () => bend(g, side, 150, 'rgba(255,207,51,.85)'));
      for (let s = c.s + 60; s < c.s + c.len; s += 130) this.put(s, -side * (HALF + 44), () => chevron(g, side));
      for (const e of [-1, 1]) this.put(d - 200, e * (HALF + 52), () => sign(g, side));
    }
    this.checker(0);
    this.checker(track.len);
    g.lineCap = 'round';
    for (const k of this.skids) { if (k.s < s0) continue; g.strokeStyle = `rgba(10,10,14,${k.a})`; g.lineWidth = 7; g.beginPath(); for (const e of [-14, 14]) { const p = this.at(k.s, k.x + e); const q = this.at(k.s2, k.x2 + e); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); } g.stroke(); }
    if (this.skids.length > 160) this.skids.splice(0, 60);
    g.lineCap = 'butt';
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 10);
    track.pads.forEach((p, i) => { if (p.s > s0 && p.s < s1 && !sim.pads.has(i)) this.put(p.s, laneX(p.lane), () => { g.globalAlpha = 0.35 + pulse * 0.35; g.fillStyle = '#ffd93b'; g.beginPath(); g.arc(0, 0, 50, 0, 7); g.fill(); g.globalAlpha = 1; this.img(art['objetos/turbo'], 76, 76); }); });
    track.coins.forEach((p, i) => { if (p.s > s0 && p.s < s1 && !sim.coins.has(i)) this.put(p.s, laneX(p.lane), () => { const w = 38 * (0.55 + 0.45 * Math.abs(Math.cos(this.time * 3 + p.s))); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(4, 7, w / 2, 19, 0, 0, 7); g.fill(); this.img(art['objetos/moneda'], w, 38); }); });
  }
  checker(s) {
    const { g } = this;
    this.put(s, 0, () => { for (let y = 0; y < 3; y++) for (let x = 0; x < 20; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(-HALF + x * 22, -33 + y * 22, 22, 22); } });
  }

  decor(s0, s1) {
    const { g, track } = this;
    for (let k = Math.floor(s0 / 230); k * 230 < s1 + 100; k++) for (const side of [-1, 1]) {
      const r = rand((k * 2 + (side > 0 ? 1 : 0)) * 37.7 + (track.len % 97));
      const i = Math.floor(r * 6);
      const s = k * 230 + r * 60;
      if (track.curves.some((c) => Math.abs(s - dialStart(track, c) + 200) < 120)) continue;
      const im = art[`deco/${track.biome}-${i}`];
      if (!im?.naturalWidth) continue;
      const size = DECO[track.biome][i];
      const f = size / Math.max(im.naturalWidth, im.naturalHeight);
      this.put(s, side * (HALF + 34 + size / 2 + rand(k + 0.5) * 14), () => {
        g.globalAlpha = 0.28;
        g.fillStyle = '#000';
        g.beginPath();
        g.ellipse(9, 12, im.naturalWidth * f * 0.47, im.naturalHeight * f * 0.47, 0, 0, 7);
        g.fill();
        g.globalAlpha = 1;
        this.img(im, im.naturalWidth * f, im.naturalHeight * f);
      });
    }
  }

  things(st, s0, s1) {
    const { g, track } = this;
    const { sim, s } = st;
    const flash = Math.floor(this.time * 7) % 2;
    const flat = [];
    const cars = [];
    for (const o of track.obs) {
      if (o.s < s - 1500 || o.s > s + 4500) continue;
      if (!exists(o, s)) continue;
      const d = o.s - s;
      const hit = sim.hits.get(o);
      const y = s + gapOf(o, d);
      if (y < s0 - 200 || y > s1 + 200) continue;
      (KIND[o.kind].k === 0 ? flat : cars).push([o, d, y, hit]);
    }
    for (const [o, d, y, hit] of [...flat, ...cars]) {
      const [w, h] = sizeOf(o.kind);
      const x = xOf(o, d);
      let ox = 0;
      let turn = 0;
      let oy = y;
      if (hit && o.kind !== 'aceite') {
        // el choque lo saca de la pista
        const t = (sim.tick - hit.tick) / HZ;
        const dir = x >= hit.x ? 1 : -1;
        const heavy = KIND[o.kind].l > 180;
        if (heavy) turn = dir * Math.min(0.12, t * 0.3);
        else { ox = dir * t * 520; oy += t * 380; turn = dir * t * 7; }
        if (t > 1.4 && !heavy) continue;
      }
      if (o.kind === 'moto' && o.to != null) turn += (xOf(o, d - 12) - x) * 0.03;
      const rock = this.rocks.get(o);
      if (rock) { const q = this.time - rock.t; if (q > 0.8) this.rocks.delete(o); else { const e = Math.exp(-q * 5); turn += Math.sin(q * 20) * 0.07 * e * rock.dir; ox += Math.sin(q * 12) * 5 * e * rock.dir; } }
      if (o.kind === 'taxi') turn += (xOf(o, d - 20) - x) * 0.014;
      this.put(oy, x + ox, () => {
        if (KIND[o.kind].k !== 0 || o.kind === 'valla') { g.fillStyle = 'rgba(0,0,0,.3)'; round(g, -w / 2 + 7, -h / 2 + 9, w, h, 12); g.fill(); }
        if (o.kind === 'contramano') { beam(g, h / 2, 1, 'rgba(255,240,150,.55)'); g.rotate(Math.PI); }
        this.img(sprite(o.kind), w, h);
        if (o.kind === 'taxi' && taxiBlinks(d) && flash) { const e = o.to > o.lane ? 1 : -1; blink(g, e * w * 0.42, h * 0.4, '#ffa200'); blink(g, e * w * 0.42, -h * 0.4, '#ffa200'); arrow(g, e); }
        if (o.kind === 'colectivo' && busBrakes(d)) { blink(g, -w * 0.32, h * 0.48, '#ff2020'); blink(g, w * 0.32, h * 0.48, '#ff2020'); }
        if (o.kind === 'ambulancia') blink(g, flash ? -10 : 10, -h * 0.12, flash ? '#ff2020' : '#2f7bff', 34);
        if (o.kind === 'ancho' && flash) { blink(g, -w * 0.46, h * 0.46, '#ffa200'); blink(g, w * 0.46, h * 0.46, '#ffa200'); }
        if (o.kind === 'valla' && flash) { blink(g, -w * 0.4, 0, '#ffc400', 16); blink(g, w * 0.4, 0, '#ffc400', 16); }
      }, turn);
      if (st.boxes && !hit) this.put(y, x, () => { g.strokeStyle = '#0ff'; g.lineWidth = 2; g.strokeRect(-KIND[o.kind].w / 2, -KIND[o.kind].l / 2, KIND[o.kind].w, KIND[o.kind].l); });
    }
    for (const gh of st.ghosts) if (gh.alpha > 0.02 && gh.s > s0 && gh.s < s1) this.car(gh.s, gh.x, gh.car, { alpha: gh.alpha, air: gh.air, tilt: gh.tilt, tag: gh.name });
    const blinkOut = sim.safe > sim.tick && Math.floor(sim.tick / 5) % 2;
    const total = sim.air - sim.airFrom;
    const air = sim.air ? Math.sin(Math.PI * Math.min(1, (s - sim.airFrom) / total)) : 0;
    this.car(s, st.x, st.car, { alpha: blinkOut ? 0.45 : 1, air, tilt: st.tilt, fire: sim.mult > 1.1 && !sim.done, cool: this.cool, sq: this.sq, me: true });
    if (st.boxes) this.put(s, st.x, () => { g.strokeStyle = '#ff0'; g.lineWidth = 2; g.strokeRect(-CAR.w / 2 + GRAZE.side, -CAR.l / 2 + GRAZE.front, CAR.w - GRAZE.side * 2, CAR.l - GRAZE.front - GRAZE.back); });
  }

  car(s, x, car, { alpha = 1, air = 0, tilt = 0, fire, cool, me, tag, sq = 0 }) {
    const { g } = this;
    const body = makeCar(car);
    const w = CW * CAR_SCALE;
    const h = CH * CAR_SCALE;
    const k = 1 + air * 0.35;
    this.put(s, x, () => {
      g.globalAlpha = alpha * 0.35;
      g.fillStyle = '#000';
      round(g, -24 + 6 + air * 46, -50 + 8 + air * 60, 48, 100, 14);
      g.fill();
      const glow = makeGlow(car);
      if (glow) {
        // la luz queda en el piso: en el aire se agranda y se apaga un poco
        const f = CAR_SCALE * (1 + air * 0.5);
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = alpha * (this.track.biome === 'noche' ? 1 : 0.9) * (1 - air * 0.45);
        g.drawImage(glow, (-GW / 2) * f, (-GH / 2) * f, GW * f, GH * f);
        g.globalCompositeOperation = 'source-over';
      }
      g.globalAlpha = alpha;
      g.scale(k * (1 - sq * 0.7), k * (1 + sq));
      if (fire) for (const e of [-10, 10]) {
        const l = (cool ? 48 : 34) + Math.random() * 34;
        const f = g.createLinearGradient(0, 46, 0, 50 + l);
        const [c0, c1, c2] = cool ? ['#fff', '#5fe3ff', 'rgba(0,120,255,0)'] : ['#fff7c2', '#ffb020', 'rgba(255,60,0,0)'];
        f.addColorStop(0, c0); f.addColorStop(0.35, c1); f.addColorStop(1, c2);
        g.fillStyle = f;
        g.beginPath(); g.moveTo(e - 7, 47); g.quadraticCurveTo(e, 50 + l * 1.7, e + 7, 47); g.fill();
      }
      g.drawImage(body, -w / 2, -h / 2, w, h);
      if (!me) {
        // la sombra lleva contorno celeste y nombre, para no confundirla con el tránsito
        g.strokeStyle = '#5fe3ff';
        g.lineWidth = 3;
        g.setLineDash([12, 8]);
        round(g, -30, -56, 60, 112, 18);
        g.stroke();
        g.setLineDash([]);
        if (tag) { g.globalAlpha = Math.min(1, alpha * 1.6); g.font = '600 17px Oswald, sans-serif'; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = 'rgba(10,14,28,.85)'; g.fillStyle = '#d9f8ff'; g.strokeText(tag, 0, 78); g.fillText(tag, 0, 78); }
      }
      g.globalAlpha = 1;
    }, tilt);
  }

  night(st) {
    const { g } = this;
    const cx = VIEW_W / 2 + st.x * this.zoom;
    const cy = this.h - this.carY - this.lift;
    if (!this.dark || this.dark.height !== Math.ceil(this.h / 4)) this.dark = canvas(VIEW_W / 4, Math.ceil(this.h / 4));
    const d = this.dark.getContext('2d');
    d.setTransform(0.25, 0, 0, 0.25, 0, 0);
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, VIEW_W, this.h);
    d.fillStyle = 'rgba(8,10,34,.42)';
    d.fillRect(0, 0, VIEW_W, this.h);
    d.globalCompositeOperation = 'destination-out';
    const f = d.createRadialGradient(cx, cy - 60, 20, cx, cy - 300, 520);
    f.addColorStop(0, 'rgba(0,0,0,1)');
    f.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = f;
    d.beginPath();
    d.moveTo(cx - 30, cy);
    d.lineTo(cx - 260, cy - 760);
    d.lineTo(cx + 260, cy - 760);
    d.lineTo(cx + 30, cy);
    d.arc(cx, cy, 70, 0, 7);
    d.fill();
    g.drawImage(this.dark, 0, 0, VIEW_W, this.h);
  }

  // Resortes de la cámara y del auto.
  juice(dt, pace, boost, calm) {
    const h = Math.min(dt, 1 / 30);
    this.rollV += (-this.roll * 190 - this.rollV * 17) * h;
    this.roll = calm ? 0 : this.roll + this.rollV * h;
    this.sqV += (-this.sq * 260 - this.sqV * 15) * h;
    this.sq = Math.max(-0.2, Math.min(0.2, this.sq + this.sqV * h));
    this.heat += (boost - this.heat) * Math.min(1, dt * 6);
    this.lift += ((calm ? 0 : boost * 34 - Math.max(0, 0.7 - pace) * 40) - this.lift) * Math.min(1, dt * 5);
    this.punch = calm ? 0 : this.punch * Math.max(0, 1 - dt * 7);
    this.flash = Math.max(0, this.flash - dt * 6);
  }
  kick(what, dir = 0) {
    if (what === 'carril') { this.rollV += dir * 0.3; this.sqV += 0.9; }
    else if (what === 'turbo') { this.sqV += 3; this.punch = -0.5; }
    else if (what === 'justo') { this.sqV += 5; this.punch = -0.9; }
    else if (what === 'choque') { this.sqV -= 4; this.rollV += (Math.random() < 0.5 ? -1 : 1) * 0.8; this.punch = 1; this.flash = 1; }
    else if (what === 'cae') this.sqV -= 3.4;
    else if (what === 'largada') { this.sqV += 3.4; this.punch = 0.7; }
  }
  ring(s, x, c, size = 150) { this.rings.push({ s, x, c, size, t: 0 }); }
  ringsDraw(dt) {
    const { g } = this;
    this.rings = this.rings.filter((r) => (r.t += dt) < 0.45);
    for (const r of this.rings) this.put(r.s, r.x, () => {
      const q = r.t / 0.45;
      g.globalAlpha = (1 - q) * 0.8;
      g.strokeStyle = r.c;
      g.lineWidth = 14 * (1 - q) + 2;
      g.beginPath();
      g.arc(0, 0, 30 + r.size * (1 - (1 - q) * (1 - q)), 0, 7);
      g.stroke();
      g.globalAlpha = 1;
    });
  }
  // Estela de las luces traseras: dibuja el recorrido y se alarga con la velocidad.
  ribbon(s, x, pace) {
    const { g, trail } = this;
    const last = trail[trail.length - 1];
    if (last && s < last.s) trail.length = 0;
    if (!last || s - last.s > 9) trail.push({ s, x });
    const long = 60 + 130 * pace * pace + this.heat * 130;
    while (trail.length && s - trail[0].s > long) trail.shift();
    if (trail.length < 2 || pace < 0.3) return;
    const col = this.heat > 0.4 ? (this.cool ? '95,227,255' : '255,150,40') : '255,52,44';
    g.lineWidth = 5 + this.heat * 3;
    for (let i = 1; i <= trail.length; i++) {
      const a = trail[i - 1];
      const b = trail[i] || { s, x };
      g.strokeStyle = `rgba(${col},${(1 - (s - a.s) / long) * 0.6})`;
      g.beginPath();
      for (const e of [-15, 15]) { const p = this.at(a.s - 44, a.x + e); const q = this.at(b.s - 44, b.x + e); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); }
      g.stroke();
    }
  }
  // Rebufo: el aire que deja el vehículo de adelante envuelve al auto. Tenue de lejos;
  // celeste, lleno y parpadeando cuando cambiar de carril da el impulso.
  wake({ s, x, wake }, T) {
    const { g } = this;
    const { k, hot, top, w } = wake;
    const low = s - 130;
    const pulse = hot ? 0.8 + 0.2 * Math.sin(T * 34) : 1;
    const col = hot ? '95,227,255' : '225,244,255';
    // angosto detrás del vehículo, se abre para rodear al auto propio y se cierra atrás
    const bulge = (y) => { const q = (y - low) / (top - low); return lerp(lerp(16, w / 2, q), 45, Math.max(0, 1 - Math.abs(y - s) / 95)); };
    const cx = (y) => lerp(x, wake.x, Math.max(0, (y - s) / (top - s)));
    const spot = (y, e) => this.at(y, cx(y) + e * bulge(y));
    g.save();
    g.lineCap = 'round';
    g.globalCompositeOperation = 'lighter';
    if (hot) this.put(top + 6, wake.x, () => blink(g, 0, 0, 'rgba(95,227,255,1)', w * 1.5));
    const n = 14;
    g.beginPath();
    for (const e of [-1, 1]) for (let i = 0; i <= n; i++) { const p = spot(lerp(low, top, e < 0 ? i / n : 1 - i / n), e); g[e < 0 && !i ? 'moveTo' : 'lineTo'](p.x, p.y); }
    g.closePath();
    const p0 = this.at(low, x);
    const p1 = this.at(top, wake.x);
    const f = g.createLinearGradient(p0.x, p0.y, p1.x, p1.y);
    const force = (hot ? 0.75 : 0.22 * k * k) * pulse;
    f.addColorStop(0, `rgba(${col},0)`);
    f.addColorStop(0.45, `rgba(${col},${force * 0.75})`);
    f.addColorStop(1, `rgba(${col},${force})`);
    g.fillStyle = f;
    g.fill();
    // hilos de aire que corren hacia atrás por los costados
    const long = hot ? 62 : 44;
    for (let i = 0; i < 10; i++) {
      const e = (i % 2 ? 1 : -1) * (0.72 + rand(i + 9) * 0.42);
      const y = top - ((T * 2.8 + rand(i + 3)) % 1) * (top - low);
      g.strokeStyle = `rgba(${hot ? '200,248,255' : col},${(hot ? 1 : 0.8 * k) * Math.min(1, (y - low) / 80)})`;
      g.lineWidth = hot ? 6 : 3;
      g.beginPath();
      for (let j = 0; j < 5; j++) { const p = spot(Math.max(low, y - (j / 4) * long), e); g[j ? 'lineTo' : 'moveTo'](p.x, p.y); }
      g.stroke();
    }
    g.restore();
  }
  // Al esquivar, el aire del rebufo salta al auto propio.
  grab(s, from, to) {
    const dir = to < from ? -1 : 1;
    this.ring(s + 50, from, '#5fe3ff', 70);
    for (let i = 0; i < 16; i++) this.bolts.push({ ds: 90 - rand(i + 1) * 170, dx: -dir * (50 + rand(i + 31) * 75), t: -rand(i + 61) * 0.12 });
  }
  boltsDraw(s, x, dt) {
    const { g } = this;
    this.bolts = this.bolts.filter((b) => (b.t += dt) < 0.25);
    g.lineCap = 'round';
    for (const b of this.bolts) {
      if (b.t < 0) continue;
      const q = b.t / 0.25;
      const far = (1 - q) * (1 - q);
      const near = Math.max(0, far - 0.3);
      const p = this.at(s + b.ds * far, x + b.dx * far);
      const r = this.at(s + b.ds * near, x + b.dx * near);
      g.strokeStyle = '#a8f1ff';
      g.lineWidth = 6;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(r.x, r.y); g.stroke();
    }
    g.lineCap = 'butt';
  }
  // Carga: la luz crece bajo el auto hasta que sale el impulso.
  charge({ s, x, load }) {
    const { g } = this;
    this.put(s, x, () => {
      g.scale(1, 1.55);
      const r = 46 + load * 40;
      const f = g.createRadialGradient(0, 0, 10, 0, 0, r);
      f.addColorStop(0, `rgba(190,246,255,${0.5 + load * 0.5})`);
      f.addColorStop(0.5, `rgba(95,227,255,${0.35 + load * 0.45})`);
      f.addColorStop(1, 'rgba(95,227,255,0)');
      g.fillStyle = f;
      g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    });
  }
  // Postes pegados a la pista: lo cercano es lo que más comunica velocidad.
  lamps(s0, s1) {
    const { g } = this;
    const noche = this.track.biome === 'noche';
    for (let n = Math.floor(s0 / 330); n * 330 < s1; n++) {
      const e = n % 2 ? 1 : -1;
      this.put(n * 330 + 160, e * (HALF + 27), () => {
        g.fillStyle = 'rgba(0,0,0,.28)';
        g.fillRect(e > 0 ? -34 : -10, 12, 44, 6);
        if (noche) blink(g, -e * 32, 0, 'rgba(255,214,120,.8)', 70);
        g.fillStyle = '#23283a';
        g.fillRect(e > 0 ? -34 : 0, -4, 34, 8);
        g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill();
        g.fillStyle = noche ? '#fff2c0' : '#dfe5f2';
        round(g, -e * 34 - 8, -10, 16, 20, 5);
        g.fill();
      });
    }
  }
  // Primer plano en los márgenes, más cerca de la cámara: pasa casi al doble que el piso.
  nearby(s, s0, s1) {
    const { g } = this;
    const gap = 560;
    const slip = s * 0.85;
    for (let n = Math.floor((s0 + slip) / gap); n * gap - slip < s1 + 200; n++) for (const e of [-1, 1]) {
      const r = rand(n * 3 + e);
      if (r > 0.72) continue;
      this.put(n * gap - slip + r * 260, e * (HALF + 84 + r * 24), () => {
        g.scale(1, 3.4);
        const f = g.createRadialGradient(0, 0, 8, 0, 0, 52);
        f.addColorStop(0, 'rgba(12,16,30,.5)');
        f.addColorStop(0.55, 'rgba(12,16,30,.34)');
        f.addColorStop(1, 'rgba(12,16,30,0)');
        g.fillStyle = f;
        g.fillRect(-52, -52, 104, 104);
      });
    }
  }
  edges(T, fast) {
    const { g, heat } = this;
    if (heat > 0.02) for (const e of [0, 1]) {
      const f = g.createLinearGradient(e ? VIEW_W : 0, 0, e ? VIEW_W - 130 : 130, 0);
      const c = this.cool ? '95,227,255' : '255,150,40';
      f.addColorStop(0, `rgba(${c},${heat * 0.42})`);
      f.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = f;
      g.fillRect(e ? VIEW_W - 130 : 0, 0, 130, this.h);
    }
    if (fast) this.streaks(T);
  }
  // Destello del choque: chico y sobre el auto, no en toda la pantalla.
  spark(st) {
    if (!this.flash) return;
    const { g } = this;
    const x = VIEW_W / 2 + st.x * this.zoom;
    const y = this.h - this.carY - this.lift - 40;
    const f = g.createRadialGradient(x, y, 5, x, y, 120);
    f.addColorStop(0, `rgba(255,250,220,${this.flash * 0.9})`);
    f.addColorStop(1, 'rgba(255,200,80,0)');
    g.fillStyle = f;
    g.fillRect(x - 120, y - 120, 240, 240);
  }
  // Polvo de las ruedas: suave y corto, para no tapar la pista.
  dust(s, x, n = 3) {
    for (let i = 0; i < n; i++) this.parts.push({ s, x: x + (Math.random() - 0.5) * 14, vx: (Math.random() - 0.5) * 90, vs: Math.random() * 60, t: 0, life: 0.3 + Math.random() * 0.3, r: 8 + Math.random() * 9, soft: 0.32, c: '#dfe3ec' });
  }
  // Aire que se corta al pasar pegado a otro vehículo.
  gust(s, x, dir) {
    for (let i = 0; i < 5; i++) this.parts.push({ s: s + 40 - i * 26, x: x + dir * (36 + Math.random() * 16), vx: -dir * 20, vs: 120, t: 0, life: 0.2 + Math.random() * 0.12, r: 2.5, l: 60 + Math.random() * 60, c: '#eaf6ff' });
  }
  scrape(s, x, dir) {
    for (let i = 0; i < 4; i++) this.parts.push({ s: s + (Math.random() - 0.5) * 60, x, vx: -dir * (60 + Math.random() * 260), vs: 200 + Math.random() * 300, t: 0, life: 0.16 + Math.random() * 0.2, r: 3, l: 20, c: i % 2 ? '#fff6c8' : '#ffb52e' });
  }

  streaks(T) {
    const { g } = this;
    g.strokeStyle = 'rgba(255,255,255,.38)';
    g.lineWidth = 4;
    g.beginPath();
    for (let i = 0; i < 14; i++) {
      const x = (i % 2 ? VIEW_W - rand(i) * 110 : rand(i) * 110);
      const y = ((rand(i + 50) + T * (1.6 + rand(i + 9))) % 1.3 - 0.15) * this.h;
      g.moveTo(x, y);
      g.lineTo(x, y + 120);
    }
    g.stroke();
  }

  // Lo que viene desde fuera de la pantalla se anuncia en su carril.
  warnings(st, T) {
    const { g, track } = this;
    const { s, sim } = st;
    const z = this.zoom;
    const on = Math.sin(T * 16) > -0.35;
    for (const o of track.obs) {
      if (o.s < s || o.s > s + 1300 || sim.hits.has(o)) continue;
      const d = o.s - s;
      const x = VIEW_W / 2 + laneX(o.lane) * z;
      if (o.kind === 'ambulancia' && d > 260) {
        g.fillStyle = `rgba(255,40,40,${on ? 0.34 : 0.14})`;
        g.fillRect(x - LW / 2 + 4, this.h - this.carY * 1.3, LW - 8, this.carY * 1.3);
        if (on) alertIcon(g, x, this.h - 46, '#ff3131', 1);
      }
      if (o.kind === 'contramano' && gapOf(o, d) > this.h - this.carY - 40) {
        const f = g.createLinearGradient(0, 0, 0, 260);
        f.addColorStop(0, `rgba(255,225,90,${on ? 0.6 : 0.25})`);
        f.addColorStop(1, 'rgba(255,225,90,0)');
        g.fillStyle = f;
        g.fillRect(x - LW / 2 + 4, 0, LW - 8, 260);
        if (on) alertIcon(g, x, 138, '#ff3131', -1);
      }
    }
  }

  dial(sim, T, alpha) {
    const { g } = this;
    const { c, from, zone, end } = sim.dial;
    const X = VIEW_W / 2;
    const Y = this.h - this.carY - 290;
    const ticks = (zone ? end : sim.tick - 1 + alpha) - from;
    const a = (t) => (t - 0.25) * Math.PI * 2;
    const R = 112;
    const open = Math.min(1, (sim.tick - from) / 8);
    const after = zone ? (sim.tick - end) / 26 : 0;
    g.save();
    g.translate(X, Y);
    g.scale(open * (1 + after * 0.12), open * (1 + after * 0.12));
    g.globalAlpha = after > 0.6 ? Math.max(0, 1 - (after - 0.6) / 0.4) : 1;
    g.fillStyle = 'rgba(12,15,28,.82)';
    g.beginPath(); g.arc(0, 0, R + 34, 0, 7); g.fill();
    const ring = (p, q, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(0, 0, R, a(p), a(q)); g.stroke(); };
    ring(0, 1, '#d8322c', 34);
    ring(c.g - DIAL.yellow, c.g + DIAL.yellow, '#ffc824', 34);
    ring(c.g - DIAL.green - 0.008, c.g + DIAL.green + 0.008, '#fff', 44);
    ring(c.g - DIAL.green, c.g + DIAL.green, '#27c95a', 44);
    // apagado hasta que acepta toques
    if (!zone && ticks < DIAL.grace) ring(0, 1, 'rgba(12,15,28,.62)', 48);
    // la estrella marca el verde sin depender del color
    star(g, Math.cos(a(c.g)) * R, Math.sin(a(c.g)) * R, 15, '#fff');
    bend(g, c.ang > 0 ? 1 : -1, 92, '#fff');
    const n = a(needle(c, ticks));
    g.lineCap = 'round';
    for (const [w, col] of [[17, '#0c0f1c'], [9, '#fff']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(Math.cos(n) * 66, Math.sin(n) * 66); g.lineTo(Math.cos(n) * (R + 24), Math.sin(n) * (R + 24)); g.stroke(); }
    if (zone) { g.strokeStyle = { verde: '#27c95a', amarillo: '#ffc824', rojo: '#ff4a3f' }[zone]; g.lineWidth = 10; g.beginPath(); g.arc(0, 0, R + 34 + after * 40, 0, 7); g.stroke(); }
    g.restore();
  }

  burst(s, x, kind, n = 10) {
    if (kind === 'humo') this.pops.push({ s, x, t: 0, humo: true });
    const cols = { choque: ['#ffcf33', '#ff7a1a', '#fff', '#9aa0ad'], moneda: ['#ffe066', '#fff3b0'], verde: ['#27c95a', '#fff', '#ffcf33'], justo: ['#5fe3ff', '#fff'], humo: ['#e8eaf0', '#c9cdd8'], turbo: ['#ffcf33', '#ff8a1f'] }[kind];
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; const v = 60 + Math.random() * (kind === 'choque' ? 420 : 220); this.parts.push({ s, x, vx: Math.cos(a) * v, vs: Math.sin(a) * v + (kind === 'moneda' ? 200 : 0), t: 0, life: 0.35 + Math.random() * 0.4, r: 3 + Math.random() * 7, c: cols[i % cols.length] }); }
  }
  particles(dt) {
    const { g } = this;
    this.parts = this.parts.filter((p) => (p.t += dt) < p.life);
    for (const p of this.parts) {
      p.s += p.vs * dt; p.x += p.vx * dt; p.vx *= 0.94; p.vs *= 0.94;
      const q = this.at(p.s, p.x);
      g.globalAlpha = (1 - p.t / p.life) * (p.soft || 1);
      g.fillStyle = p.c;
      if (p.l) { const e = this.at(p.s - p.l, p.x); g.strokeStyle = p.c; g.lineWidth = p.r; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(e.x, e.y); g.stroke(); continue; }
      g.beginPath(); g.arc(q.x, q.y, p.r, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    this.pops = this.pops.filter((p) => !p.humo || (p.t += dt) < 0.4);
    for (const p of this.pops) if (p.humo) this.put(p.s, p.x, () => { const k = 70 + p.t * 190; g.globalAlpha = 1 - p.t / 0.4; this.img(art['objetos/humo'], k, k); g.globalAlpha = 1; });
  }
  pop(icon, x) { this.pops.push({ icon, x, t: 0 }); }
  popups(dt) {
    const { g } = this;
    for (const p of this.pops) {
      if (p.humo) continue;
      p.t += dt;
      const y = this.h - this.carY - 90 - p.t * 90;
      g.globalAlpha = Math.max(0, 1 - p.t / 0.8);
      g.save();
      g.translate(VIEW_W / 2 + p.x, y);
      g.fillStyle = '#5fe3ff';
      g.strokeStyle = '#0c0f1c';
      g.lineWidth = 6;
      g.beginPath(); // rayo: impulso por esquivar justo
      [[6, -26], [-15, 5], [-2, 5], [-7, 26], [15, -6], [2, -6]].forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](a, b));
      g.closePath(); g.stroke(); g.fill();
      g.restore();
      g.globalAlpha = 1;
    }
    this.pops = this.pops.filter((p) => p.humo || p.t < 0.8);
  }
}

function mirrorTile(img) {
  const n = 256;
  const c = canvas(n * 2, n * 2);
  const g = c.getContext('2d');
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { g.save(); g.translate(x ? n * 2 : 0, y ? n * 2 : 0); g.scale(x ? -1 : 1, y ? -1 : 1); g.drawImage(img, 0, 0, n, n); g.restore(); }
  return c;
}
function grainTile() {
  const c = canvas(180, 180);
  const g = c.getContext('2d');
  for (let i = 0; i < 260; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)'; const r = 1 + rand(i) * 2.4; g.fillRect(rand(i + 300) * 180, rand(i + 600) * 180, r, r * 1.6); }
  return c;
}
function round(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function blink(g, x, y, c, r = 20) { const f = g.createRadialGradient(x, y, 1, x, y, r); f.addColorStop(0, '#fff'); f.addColorStop(0.25, c); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); }
function beam(g, y, dir, c) { const f = g.createLinearGradient(0, y, 0, y + 190 * dir); f.addColorStop(0, c); f.addColorStop(1, 'rgba(255,240,150,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(-18, y); g.lineTo(-44, y + 190 * dir); g.lineTo(44, y + 190 * dir); g.lineTo(18, y); g.fill(); }
function arrow(g, e) { g.save(); g.scale(e, 1); g.fillStyle = '#ffa200'; g.strokeStyle = '#1a1206'; g.lineWidth = 4; g.beginPath(); g.moveTo(30, -13); g.lineTo(50, 0); g.lineTo(30, 13); g.closePath(); g.stroke(); g.fill(); g.restore(); }
function bend(g, side, size, c) {
  g.save();
  g.scale((side * size) / 100, size / 100);
  g.strokeStyle = g.fillStyle = c;
  g.lineWidth = 17;
  g.lineCap = 'butt';
  g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-22, 46); g.lineTo(-22, 6); g.quadraticCurveTo(-22, -20, 6, -20); g.lineTo(14, -20); g.stroke();
  g.beginPath(); g.moveTo(10, -46); g.lineTo(44, -20); g.lineTo(10, 6); g.closePath(); g.fill();
  g.restore();
}
function chevron(g, side) { g.fillStyle = '#ffcf33'; g.strokeStyle = '#14161f'; g.lineWidth = 5; round(g, -21, -25, 42, 50, 6); g.fill(); g.stroke(); g.save(); g.scale(side, 1); g.fillStyle = '#14161f'; g.beginPath(); [[-10, -17], [2, -17], [13, 0], [2, 17], [-10, 17], [1, 0]].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.fill(); g.restore(); }
function sign(g, side) { g.save(); g.rotate(Math.PI / 4); g.fillStyle = '#ffcf33'; g.strokeStyle = '#14161f'; g.lineWidth = 6; round(g, -32, -32, 64, 64, 9); g.fill(); g.stroke(); g.restore(); bend(g, side, 50, '#14161f'); }
function star(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? r * 0.45 : r; const a = (i / 10) * Math.PI * 2 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }
function alertIcon(g, x, y, c, dir) { g.fillStyle = c; g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x, y - 30 * dir); g.lineTo(x + 32, y + 22 * dir); g.lineTo(x - 32, y + 22 * dir); g.closePath(); g.stroke(); g.fill(); g.fillStyle = '#fff'; const m = y + 6 * dir; g.fillRect(x - 4, m - 15, 8, 18); g.fillRect(x - 4, m + 7, 8, 7); }
