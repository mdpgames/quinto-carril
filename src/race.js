// Una carrera en curso: reloj de pasos fijos, toques, rivales y dibujo.
import { DIAL, HZ, Replay, Sim, dialZone, packInputs, rivalScale, speedAt } from './sim.js';
import { View } from './view.js';
import { buzz, engineAt, engineOff, engineOn, fx } from './audio.js';
import { save } from './store.js';
import { drive } from './bot.js';

export const debug = { god: false, boxes: false, auto: false, green: false, speed: 1 };

export class Race {
  // opt: { track, car, rival:{name,car,inputs}|null, live, steps, onHud, onStep, onEnd, onTick }
  constructor(cv, opt) {
    Object.assign(this, { paused: false, over: false, inputs: [], queue: [], acc: 0, prev: { s: 0, x: 0 }, count: 3.6, said: 4, tilt: 0, step: 0, frozen: null, endWait: 0 }, opt);
    this.cv = cv;
    this.sim = new Sim(opt.track);
    this.view = new View(cv, opt.track);
    this.ghost = opt.rival ? { ...opt.rival, run: new Replay(opt.track, opt.rival.inputs), ps: 0, px: 0 } : null;
    this.net = opt.live ? { s: 0, x: 0, v: 0, tick: 0, air: 0, vs: 0, vx: 0 } : null;
    if (debug.auto && !opt.steps) this.robot = drive(opt.track, 1, 1).inputs.slice();
    this.off = new AbortController();
    this.bind();
    engineOn();
    this.last = performance.now();
    this.loop = (now) => { if (this.over) return; this.id = requestAnimationFrame(this.loop); this.frame(now); };
    this.id = requestAnimationFrame(this.loop);
  }

  /* ---------- controles ---------- */
  bind() {
    const on = (el, ev, fn, o) => el.addEventListener(ev, fn, { signal: this.off.signal, ...o });
    const touches = new Map();
    const side = (x) => { const r = this.cv.getBoundingClientRect(); return x < r.left + r.width / 2 ? 0 : 1; };
    // En la curva vale tocar cualquier lugar, también sobre los botones o fuera de la pista.
    // Cuenta al apoyar el dedo, porque importa el instante exacto.
    on(window, 'pointerdown', (e) => { if (this.sim.dial && !this.paused) { e.preventDefault(); this.press(side(e.clientX)); } }, { capture: true });
    on(this.cv, 'pointerdown', (e) => {
      e.preventDefault();
      if (this.sim.dial) return;
      const t = { x: e.clientX, y: e.clientY, a: side(e.clientX), used: false };
      t.nx = t.x;
      // si el dedo ya se está moviendo, se espera a saber si es un deslizamiento
      t.timer = setTimeout(() => { if (Math.abs(t.nx - t.x) < 6) this.tap(t); }, 140);
      touches.set(e.pointerId, t);
      try { this.cv.setPointerCapture(e.pointerId); } catch { /* puntero ya suelto */ }
    });
    on(this.cv, 'pointermove', (e) => {
      const t = touches.get(e.pointerId);
      if (!t || this.sim.dial) return;
      const dx = e.clientX - t.x;
      t.nx = e.clientX;
      // Deslizar mueve 1 carril y hay que levantar el dedo para mover otro.
      // Con la opción "Deslizar sin soltar", cada 55 px más sale otro carril.
      if (t.used && !save.opt.drag) return;
      if (Math.abs(dx) < (t.slid ? 55 : 22)) return;
      clearTimeout(t.timer);
      const a = dx > 0 ? 1 : 0;
      if (!t.used || t.slid) this.press(a);
      else if (a !== t.a) this.press(a);
      t.used = t.slid = true;
      t.x = e.clientX;
    });
    const up = (e) => { const t = touches.get(e.pointerId); if (!t) return; touches.delete(e.pointerId); clearTimeout(t.timer); if (e.type === 'pointerup') this.tap(t); };
    on(this.cv, 'pointerup', up);
    on(this.cv, 'pointercancel', up);
    on(window, 'keydown', (e) => {
      if (e.repeat || this.paused) return;
      const a = { ArrowLeft: 0, a: 0, A: 0, ArrowRight: 1, d: 1, D: 1 }[e.key];
      if (a != null) this.press(a);
      else if ((e.key === ' ' || e.key === 'ArrowUp' || e.key === 'Enter') && this.sim.dial) { e.preventDefault(); this.press(1); }
    });
    on(window, 'resize', () => this.view.resize());
  }
  tap(t) { if (!t.used && !this.sim.dial) { t.used = true; this.press(t.a); } }
  press(a) {
    if (this.paused || this.count > 0 || this.sim.done) return;
    if (this.frozen) {
      if (a !== this.frozen.dir) return;
      this.queue.push(a);
      this.sim.lane + (a ? 1 : -1) === this.frozen.lane ? this.thaw() : this.run1();
      return;
    }
    if (this.queue.length < 4) this.queue.push(a);
  }
  thaw() { this.frozen = null; this.onStep?.(null); }
  // en pausa de tutorial el auto igual se mueve de carril cuando el toque es correcto
  run1() { for (let i = 0; i < 8; i++) this.advance(); }

  /* ---------- reloj ---------- */
  frame(now) {
    const dt = Math.min((now - this.last) / 1000, this.live ? 30 : 0.1);
    this.last = now;
    if (this.paused) return;
    if (this.count > 0) {
      const before = this.count;
      this.count -= dt;
      const n = Math.ceil(this.count);
      if (n !== this.said && n <= 3) { this.said = n; this.onCount?.(Math.max(0, n)); fx(n > 0 ? 'cuenta' : 'ya'); }
      if (before > 0 && this.count <= 0) this.acc = -this.count;
    } else if (!this.frozen) this.acc += dt * debug.speed;
    let guard = 0;
    while (this.acc >= 1 / HZ && !this.frozen && guard++ < 2000) {
      this.acc -= 1 / HZ;
      this.advance();
      if (this.over) return;
    }
    this.paint(dt);
  }
  advance() {
    const { sim } = this;
    const acts = this.queue.splice(0);
    if (this.robot) { acts.length = 0; while (this.robot.length && this.robot[0][0] <= sim.tick) acts.push(this.robot.shift()[1]); }
    if (debug.green && sim.dial && !sim.dial.zone) { acts.length = 0; const t = sim.tick + 1 - sim.dial.from; if (t > DIAL.grace && dialZone(sim.dial.c, t) === 'verde') acts.push(1); }
    if (debug.god) sim.safe = sim.tick + 5;
    this.prev = { s: sim.s, x: sim.x };
    if (!sim.done) {
      for (const a of acts) this.inputs.push([sim.tick, a]);
      sim.step(acts);
      this.events();
      this.checkStep();
    } else {
      // después de la meta el auto sigue de largo
      sim.tick++;
      sim.s += sim.v / HZ;
      sim.v *= 0.985;
      this.endWait++;
      if (this.endWait === 70) this.onEnd?.({ ms: sim.ms, inputs: this.inputs, stats: sim.stats, coins: sim.coins.size, sim });
    }
    const { ghost, net } = this;
    if (ghost && !ghost.run.sim.done) { ghost.ps = ghost.run.sim.s; ghost.px = ghost.run.sim.x; ghost.run.step(); }
    else if (ghost) { ghost.ps = ghost.run.sim.s; ghost.run.sim.s += ghost.run.sim.v / HZ; }
    if (net) {
      net.ps = net.vs; net.px = net.vx;
      const aim = net.s + (net.v / HZ) * Math.max(0, Math.min(40, sim.tick - net.tick));
      net.vs += net.v / HZ + (aim - net.vs - net.v / HZ) * 0.15;
      net.vx += (net.x - net.vx) * 0.35;
    }
    this.onTick?.(sim);
  }
  feed(m) { const n = this.net; if (n && [m.k, m.s, m.x, m.v].every(Number.isFinite) && m.k >= n.tick) Object.assign(n, { tick: m.k, s: m.s, x: m.x, v: m.v, air: m.a ? 1 : 0 }); }

  checkStep() {
    const st = this.steps?.[this.step];
    if (!st) return;
    if (st.dial) {
      if (this.sim.dial && !st.shown) { st.shown = true; this.onStep?.(st); }
      if (st.shown && this.sim.dial?.zone) { this.step++; this.onStep?.(null); }
      return;
    }
    if (this.sim.s < st.s) return;
    this.step++;
    if (this.sim.lane === st.lane) return;
    this.frozen = { ...st, dir: st.lane > this.sim.lane ? 1 : 0 };
    this.onStep?.({ ...st, dir: this.frozen.dir, times: Math.abs(st.lane - this.sim.lane) });
  }

  events() {
    const { sim, view } = this;
    for (const e of sim.ev) {
      if (e.t === 'choque') { view.shake = 1; view.burst(sim.s + 40, sim.x, 'choque', 26); view.burst(sim.s + 45, sim.x, 'humo', 0); fx('choque'); buzz([60, 30, 60]); }
      else if (e.t === 'moneda') { view.burst(sim.s, sim.x, 'moneda', 5); fx('moneda'); }
      else if (e.t === 'turbo') { view.burst(sim.s - 40, sim.x, 'turbo', 12); fx('turbo'); buzz(20); }
      else if (e.t === 'justo') { view.pop('justo', sim.x); view.burst(sim.s, sim.x, 'justo', 10); fx('justo'); }
      else if (e.t === 'dial-abre') { fx('curva'); buzz(30); }
      else if (e.t === 'dial') { fx(e.zone); if (e.zone === 'verde') view.burst(sim.s, sim.x, 'verde', 24); if (e.zone === 'rojo') { view.shake = 0.6; buzz(80); } }
      else if (e.t === 'aterriza') { view.shake = 0.45; view.burst(sim.s - 20, sim.x, 'humo', 10); fx('aterriza'); }
      else if (e.t === 'meta') { fx('meta'); view.burst(sim.s + 60, 0, 'verde', 40); }
      else fx(e.t);
    }
    sim.ev.length = 0;
    // marcas de goma: curva mal tomada, choque o aceite
    if ((sim.hold > sim.tick || (sim.mult < 0.7 && sim.multEnd > sim.tick)) && !sim.air) view.skids.push({ s: this.prev.s, x: this.prev.x, s2: sim.s, x2: sim.x, a: 0.5 });
    if (sim.mult < 0.7 && sim.tick % 4 === 0) view.burst(sim.s - 40, sim.x, 'humo', 2);
    // avisos de ambulancia
    for (const o of this.track.obs) if (o.kind === 'ambulancia' && !o.said?.has(this) && o.s > sim.s && o.s - sim.s < 1300) { (o.said ||= new WeakSet()).add(this); fx('aviso'); }
  }

  paint(dt) {
    const dialing = !!this.sim.dial;
    if (dialing !== this.dialing) { this.dialing = dialing; this.onDial?.(dialing); }
    const { sim, prev, ghost, net, view } = this;
    const t = Math.max(0, Math.min(1, this.acc * HZ));
    const s = prev.s + (sim.s - prev.s) * t;
    const x = prev.x + (sim.x - prev.x) * t;
    const slide = Math.max(-1, Math.min(1, (sim.x - prev.x) / 11));
    const skid = sim.mult < 0.7 && sim.multEnd > sim.tick ? Math.sin(sim.tick * 0.32) * 0.35 : 0;
    this.tilt += (slide * 0.24 + skid - this.tilt) * Math.min(1, dt * 18);
    const ghosts = [];
    const spot = (rx) => {
      const f = rivalScale(this.track, s, this.rs, rx);
      this.scale = this.scale == null ? f : this.scale + (f - this.scale) * Math.min(1, dt * 9);
      return s + (this.rs - s) * this.scale;
    };
    if (ghost) { const g = ghost.run.sim; this.rs = ghost.ps + (g.s - ghost.ps) * t; const gx = ghost.px + (g.x - ghost.px) * t; ghosts.push({ s: spot(gx), x: gx, car: ghost.car, alpha: g.safe > g.tick && Math.floor(g.tick / 5) % 2 ? 0.25 : 0.6, air: g.air ? 0.7 : 0, name: ghost.name }); }
    if (net) { this.rs = (net.ps || 0) + (net.vs - (net.ps || 0)) * t; ghosts.push({ s: spot(net.vx), x: net.vx, car: this.live.car, alpha: 0.85, air: net.air ? 0.7 : 0, name: this.live.name }); }
    view.draw({ sim, s, x, tilt: this.tilt, ghosts, car: this.car, boxes: debug.boxes, alpha: t }, dt);
    engineAt(sim.v / this.track.base, sim.mult > 1.1);
    this.onHud?.({ s, rs: this.rs, len: this.track.len, ms: sim.done ? sim.ms : Math.max(0, ((sim.tick + t) * 1000) / HZ), gap: this.rs == null ? null : (s - this.rs) / speedAt(this.track, s), coins: sim.coins.size });
  }
  pause(on) { if (this.live) return; this.paused = on; this.last = performance.now(); if (on) engineOff(); else engineOn(); }
  stop() { this.over = true; cancelAnimationFrame(this.id); this.off.abort(); engineOff(); }
  get code() { return packInputs(this.inputs); }
}
