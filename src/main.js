// Pantallas y flujo del juego.
import { RULES, packInputs, timeOf, unpackInputs } from './sim.js';
import { LEVELS, dayTrack, levelTrack, starsFor, today, trackOf, tutorialTrack } from './tracks.js';
import { PARTS, SHOP, CH, CW, GH, GW, art, loadArt, makeCar, makeGlow, sprite } from './cars.js';
import { addTime, cleanCar, cleanName, dayTable, lastDays, learn, persist, remember, save, trimDays, wipe } from './store.js';
import { Race, debug } from './race.js';
import { drive } from './bot.js';
import { Link, cleanCode, makeCode, quickMatch, ranking } from './net.js';
import { buzz, fx, music, wakeAudio } from './audio.js';
import { icon } from './icons.js';

const $ = (s) => document.querySelector(s);
const stage = $('#stage');
const ui = $('#ui');
const over = $('#over');
const cv = $('#track');
let race = null;
ranking.busy = () => !!race;
let duel = null; // { link, quick, host, me, rival, id, ... }

/* ---------- ayudas ---------- */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'html') el.innerHTML = v; // solo íconos propios, nunca texto de otra persona
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter((x) => x != null && x !== false));
  return el;
}
const ic = (n) => { const s = h('span', { class: 'i', html: icon(n) }); return s; };
const btn = (cls, name, label, fn, extra = {}) => h('button', { class: cls, type: 'button', onclick: () => { wakeAudio(); fx('tocar'); fn(); }, ...extra }, name && ic(name), label != null && h('span', { class: 't' }, label));
const iconBtn = (name, label, fn, cls = '') => btn(`round ${cls}`, name, null, fn, { 'aria-label': label, title: label });
const clock = (ms) => { const m = Math.floor(ms / 60000); return `${m}:${((ms % 60000) / 1000).toFixed(2).padStart(5, '0').replace('.', ',')}`; };
const coin = () => h('img', { class: 'coin', src: 'arte/objetos/moneda.webp', alt: 'Monedas' });
function carPic(car, cls = '') {
  // la miniatura recorta el margen y va sin neón
  const [mx, my] = cls === 'mini' ? [28, 26] : [0, 0];
  const c = h('canvas', { width: CW - mx * 2, height: CH - my * 2, class: `car ${cls}` });
  c.getContext('2d').drawImage(makeCar(car), -mx, -my);
  if (cls === 'mini') return c;
  c.className = '';
  const light = makeGlow(car);
  const g = light && h('canvas', { width: GW, height: GH, class: 'light' });
  g?.getContext('2d').drawImage(light, 0, 0);
  return h('div', { class: `car ${cls}` }, g, c);
}
let toastTimer;
function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2600); }
function screen(cls, ...kids) { over.replaceChildren(); ui.replaceChildren(h('section', { class: `screen ${cls}` }, kids)); stage.dataset.screen = cls.split(' ')[0]; cv.hidden = true; }
const head = (title, back, right) => h('header', { class: 'head' }, iconBtn('volver', 'Volver', back), h('h1', {}, title), h('div', { class: 'right' }, right));
const purse = () => h('div', { class: 'purse' }, coin(), h('b', {}, String(save.coins)));
const rate = (n) => h('span', { class: 'stars', role: 'img', 'aria-label': `${n} de 3 estrellas` }, [1, 2, 3].map((i) => h('i', { class: i <= n ? 'on' : '', html: icon('estrella') })));
const carKeys = (c) => PARTS.map((p) => c[p]);
const isMe = (pid) => pid === save.pid;

/* ---------- inicio ---------- */
const nextLevel = () => { const i = LEVELS.findIndex((l) => !save.levels[l.id]?.stars); return i < 0 ? LEVELS.length - 1 : i; };
function menu() {
  closeDuel();
  music('menu');
  // El ranking se junta de fondo desde el inicio, así ya está al abrirlo.
  setTimeout(() => ranking.start(), 400);
  const n = nextLevel();
  const fresh = !save.days[today()]?.[save.pid];
  screen('menu',
    h('header', { class: 'top' }, iconBtn('opciones', 'Opciones', options), purse()),
    h('img', { class: 'logo', src: 'arte/logo.webp', alt: 'Quinto Carril' }),
    h('div', { class: 'show' }, carPic(save.car, 'big')),
    btn('main', 'jugar', 'CORRER', () => runLevel(n), { 'aria-label': `Correr nivel ${n + 1}` }),
    h('p', { class: 'which' }, `Nivel ${n + 1}`),
    h('nav', { class: 'nav' },
      btn('tab', 'niveles', 'Niveles', levels),
      btn(`tab ${fresh ? 'new' : ''}`, 'dia', 'Carrera del día', daily),
      btn('tab', 'duelo', 'Duelo', duelMenu),
      btn('tab', 'garaje', 'Garaje', () => garage())));
}

/* ---------- niveles ---------- */
function levels() {
  const open = nextLevel();
  const grid = h('div', { class: 'grid' }, LEVELS.map((l, i) => {
    const own = save.levels[l.id];
    const locked = i > open;
    const pic = l.isNew && sprite(l.isNew);
    return h('button', { class: `tile ${l.biome} ${locked ? 'locked' : ''} ${i === open && !own?.stars ? 'next' : ''}`, type: 'button', disabled: locked, 'aria-label': `Nivel ${i + 1}${locked ? ', bloqueado' : ''}`, onclick: () => { wakeAudio(); fx('tocar'); runLevel(i); } },
      h('b', {}, String(i + 1)),
      pic ? h('img', { src: pic.src, alt: '', class: l.isNew }) : h('img', { src: 'arte/objetos/trofeo.webp', alt: '' }),
      locked ? ic('candado') : rate(own?.stars || 0));
  }));
  const pick = (k, name, label) => btn(`seg ${save.rival === k ? 'on' : ''}`, name, label, () => { save.rival = k; persist(); levels(); }, { 'aria-pressed': String(save.rival === k) });
  screen('levels', head('Niveles', menu, purse()), grid, h('div', { class: 'segs' }, pick('sombra', 'sombra', 'Sombra propia'), pick('bot', 'bot', 'Bot')));
}
const botCar = (seed) => cleanCar({ body: seed % 6, color: (seed * 5) % 12, vinyl: (seed * 3) % 8, wing: (seed * 2) % 7, neon: (seed * 7) % 8 });
function makeBot(track) {
  const seed = 1 + Math.floor(Math.random() * 9999);
  const { inputs } = drive(track, Math.min(1, save.skill + 0.04), seed);
  return { name: 'Bot', car: botCar(seed), inputs };
}
function runLevel(i) {
  const l = LEVELS[i];
  const track = levelTrack(i);
  const own = save.levels[l.id];
  const mine = save.rival === 'sombra' && own?.g && unpackInputs(own.g);
  const rival = mine ? { name: 'Sombra propia', car: cleanCar(own.car), inputs: mine } : makeBot(track);
  start({ track, rival, again: () => runLevel(i), done: (r) => levelDone(i, r) });
}
function levelDone(i, r) {
  const l = LEVELS[i];
  const own = save.levels[l.id];
  const stars = starsFor(r.ms, l.par);
  const best = !own?.ms || r.ms < own.ms;
  const plus = Math.max(0, stars - (own?.stars || 0)) * 25;
  if (!r.dirty) {
    learn(r.stats, l.curves);
    save.levels[l.id] = { ...own, stars: Math.max(stars, own?.stars || 0), ...(best ? { ms: r.ms, g: packInputs(r.inputs), car: { ...save.car } } : {}) };
    save.coins += r.coins + plus;
    persist();
  }
  result({
    r, top: rate(stars), coins: r.coins + plus, record: best && own?.ms, better: own?.ms,
    next: i + 1 < LEVELS.length ? ['Siguiente', () => runLevel(i + 1)] : ['Niveles', levels],
    again: () => runLevel(i), id: l.id,
  });
}

/* ---------- carrera ---------- */
function start({ track, rival = null, live = null, steps = null, done, again, quit = menu }) {
  race?.stop();
  over.replaceChildren();
  cv.hidden = false;
  stage.dataset.screen = 'race';
  music('race');
  const time = h('b', { class: 'time' }, '0:00,00');
  const me = h('i', { class: 'dot me' });
  const other = (rival || live) && h('i', { class: 'dot other' });
  const gap = (rival || live) && h('span', { class: 'gap' });
  const hint = h('div', { class: 'hint' });
  const big = h('div', { class: 'count' });
  const left = live ? iconBtn('salir', 'Salir', () => { closeDuel(); leave(); menu(); }) : steps && !save.tutorial ? null : iconBtn('pausa', 'Pausa', () => pause());
  ui.classList.remove('dialing');
  ui.replaceChildren(h('section', { class: 'hud' }, h('div', { class: `hudtop ${left ? '' : 'bare'}` }, left, h('div', { class: 'way' }, h('div', { class: 'line' }, other, me), gap), time), hint, big));
  const leave = () => { race?.stop(); race = null; over.replaceChildren(); };
  let shown = '';
  race = new Race(cv, {
    track, rival, live, steps, car: save.car,
    onCount: (n) => { big.textContent = n || ''; big.classList.remove('pop'); void big.offsetWidth; big.classList.add('pop'); },
    onHud: (d) => {
      time.textContent = clock(d.ms);
      const p = (v) => `${Math.max(0, Math.min(1, v / d.len)) * 100}%`;
      me.style.left = p(d.s);
      if (other && d.rs != null) {
        other.style.left = p(d.rs);
        const text = `${d.gap >= 0 ? '+' : '−'}${Math.abs(d.gap).toFixed(1).replace('.', ',')}`;
        if (text !== shown && d.s > 400) { shown = text; gap.textContent = text; gap.classList.toggle('behind', d.gap < 0); }
      }
    },
    onStep: (st) => {
      if (!st) { hint.replaceChildren(); return; }
      if (st.dial) { hint.replaceChildren(h('div', { class: 'say' }, 'Tocar en la zona verde')); return; }
      hint.replaceChildren(h('div', { class: 'say' }, st.text), h('div', { class: `hand ${st.dir ? 'r' : 'l'} ${st.slide ? 'slide' : ''}`, html: icon('mano') }));
    },
    onTick: live?.tick,
    onDial: (on) => ui.classList.toggle('dialing', on),
    onEnd: (r) => {
      r.dirty = race.dirty || debug.god || debug.auto || debug.green || debug.speed !== 1;
      r.rival = rival && { ...rival, ms: timeOf(track, rival.inputs)?.ms };
      r.track = track;
      race.stop();
      race = null;
      if (!live) music('menu');
      done(r);
    },
  });
  race.dirty = debug.god || debug.auto || debug.green || debug.speed !== 1;
  function pause() {
    if (!race || race.over || race.sim.done || race.paused) return;
    race.pause(true);
    over.replaceChildren(h('div', { class: 'veil' }, h('div', { class: 'card' },
      h('h2', {}, 'Pausa'),
      btn('main', 'jugar', 'Seguir', () => { over.replaceChildren(); race.pause(false); }),
      h('div', { class: 'row' }, btn('side', 'repetir', 'Repetir', () => { leave(); again(); }), btn('side', 'inicio', 'Inicio', () => { leave(); quit(); })))));
  }
  race.ask = live || !left ? null : pause; // la primera vez el tutorial se corre entero
}
document.addEventListener('visibilitychange', () => { if (document.hidden) race?.ask?.(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'p') race?.ask?.(); });

function versus(r) {
  if (!r.rival?.ms) return null;
  const won = r.ms <= r.rival.ms;
  const row = (car, name, ms, first) => h('div', { class: `vs ${first ? 'first' : ''}` }, h('em', {}, first ? '1' : '2'), carPic(car, 'mini'), h('span', { class: 'nm' }, name), h('b', {}, clock(ms)));
  const a = row(save.car, save.name, r.ms, won);
  const b = row(r.rival.car, r.rival.name, r.rival.ms, !won);
  return h('div', { class: 'table' }, won ? [a, b] : [b, a]);
}
function result({ r, top, coins, record, better, next, again, id, note }) {
  const diff = better ? r.ms - better : null;
  screen('result',
    h('div', { class: 'card' },
      top,
      h('div', { class: 'finish' }, h('b', { class: 'huge' }, clock(r.ms)), diff ? h('span', { class: `diff ${diff < 0 ? 'good' : ''}` }, `${diff < 0 ? '−' : '+'}${(Math.abs(diff) / 1000).toFixed(2).replace('.', ',')}`) : null),
      record ? h('p', { class: 'tag' }, 'Tiempo récord') : null,
      versus(r),
      note,
      r.dirty ? h('p', { class: 'warn' }, 'Prueba activa: resultado sin guardar') : h('div', { class: 'gain' }, coin(), h('b', {}, `+${coins}`))),
    btn('main', 'jugar', next[0], next[1]),
    h('div', { class: 'row' }, btn('side', 'repetir', 'Repetir', again), !r.dirty && id && btn('side', 'compartir', 'Retar', () => challenge(id, r)), btn('side', 'inicio', 'Inicio', menu)));
}

/* ---------- retos por enlace ---------- */
const enc = (o) => { const b = new TextEncoder().encode(JSON.stringify(o)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const dec = (t) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
const baseUrl = () => location.href.split('#')[0].split('?')[0];
async function share(url, text) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: 'Quinto Carril', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Enlace copiado'); }
  catch { over.replaceChildren(h('div', { class: 'veil', onclick: (e) => { if (e.target === e.currentTarget) over.replaceChildren(); } }, h('div', { class: 'card' }, h('h2', {}, 'Copiar enlace'), h('textarea', { readonly: true, rows: 5, onfocus: (e) => e.target.select() }, url), btn('main', 'ok', 'Listo', () => over.replaceChildren())))); }
}
const challenge = (id, r) => share(`${baseUrl()}#reto=${enc([RULES, id, save.pid, save.name, carKeys(save.car), r.ms, packInputs(r.inputs)])}`, `Tiempo a superar: ${clock(r.ms)}`);
function readChallenge(text) {
  try {
    const [v, id, pid, name, car, ms, g] = dec(text);
    if (v !== RULES) return { old: true };
    const track = trackOf(String(id));
    const inputs = unpackInputs(g);
    if (!track || !inputs || !/^[0-9a-f]{16}$/.test(pid) || timeOf(track, inputs)?.ms !== ms) return null;
    return { id, pid, name: cleanName(name) || 'Piloto', car: cleanCar(Object.fromEntries(PARTS.map((p, i) => [p, car[i]]))), ms, g };
  } catch { return null; }
}
const trackName = (id) => (id[0] === 'n' ? `Nivel ${id.slice(1)}` : `Día ${id.slice(9)}/${id.slice(6, 8)}`);
function runShadow(e, back = duelMenu) {
  const track = trackOf(e.id);
  start({
    track, rival: { name: e.name, car: e.car, inputs: unpackInputs(e.g) }, again: () => runShadow(e, back), quit: back,
    done: (r) => {
      if (!r.dirty) { save.coins += r.coins; learn(r.stats, track.curves.length); persist(); }
      const won = r.ms <= e.ms;
      result({ r, top: h('h2', { class: won ? 'won' : '' }, won ? 'Victoria' : 'Derrota'), coins: r.coins, next: ['Repetir', () => runShadow(e, back)], again: () => runShadow(e, back), id: e.id });
    },
  });
}

/* ---------- carrera del día y ranking ---------- */
let rankTab = 'hoy';
function daily() {
  ranking.start();
  const list = h('div', { class: 'list' });
  const net = h('div', { class: 'net' });
  const tab = (k, label) => btn(`seg ${rankTab === k ? 'on' : ''}`, null, label, () => { rankTab = k; daily(); }, { 'aria-pressed': String(rankTab === k) });
  const fill = () => {
    if (!list.isConnected && list.dataset.used) { ranking.watch = null; return; }
    list.dataset.used = 1;
    net.replaceChildren(...(ranking.state === 'conectado' ? [ic('gente'), String(ranking.people + 1)] : ranking.state === 'buscando' ? [h('i', { class: 'spin' })] : [h('span', {}, 'Sin conexión')]));
    net.title = ranking.state === 'conectado' ? 'Personas conectadas' : '';
    const rows = rankTab === 'hoy' ? dayTable(today()).map((e) => ({ ...e, value: clock(e.ms) })) : week();
    list.replaceChildren(...(rows.length ? rows.map((e, i) => h('div', { class: `rank ${isMe(e.pid) ? 'me' : ''} p${i + 1}` },
      h('em', {}, String(i + 1)), carPic(e.car, 'mini'), h('span', { class: 'nm' }, isMe(e.pid) ? save.name : e.name), h('b', {}, e.value),
      rankTab === 'hoy' ? iconBtn('jugar', `Correr contra ${isMe(e.pid) ? 'la sombra propia' : e.name}`, () => runDay(e), 'small') : null)) : [h('div', { class: 'empty' }, h('img', { src: 'arte/objetos/trofeo.webp', alt: '' }), h('p', {}, 'Sin tiempos todavía'))]));
  };
  const left = 864e5 - ((Date.now() - 3 * 3600e3) % 864e5);
  screen('daily', head('Carrera del día', menu, net),
    h('div', { class: 'segs' }, tab('hoy', 'Hoy'), tab('semana', 'Semana')),
    list,
    h('p', { class: 'left' }, ic('reloj'), `${Math.floor(left / 3600e3)} h ${Math.floor((left % 3600e3) / 60e3)} min`),
    btn('main', 'jugar', 'CORRER', () => runDay()));
  ranking.watch = fill;
  fill();
}
// Semana: cada día suma puntos; 55 segundos valen 1000.
function week() {
  const sum = new Map();
  for (const d of lastDays()) for (const e of Object.values(save.days[d] || {})) { const o = sum.get(e.pid) || { pid: e.pid, name: e.name, car: e.car, n: 0 }; o.n += Math.round((55000 * 1000) / e.ms); sum.set(e.pid, o); }
  return [...sum.values()].sort((a, b) => b.n - a.n).map((o) => ({ ...o, value: `${o.n} pts` }));
}
function runDay(pick) {
  const date = today();
  const track = dayTrack(date);
  const table = dayTable(date);
  const at = table.findIndex((e) => isMe(e.pid));
  // Sin elegir, el rival es quien está justo arriba.
  const e = pick || (at > 0 ? table[at - 1] : at === 0 ? table[0] : table[table.length - 1]);
  const rival = e ? { name: isMe(e.pid) ? 'Sombra propia' : e.name, car: e.car, inputs: unpackInputs(e.g) } : makeBot(track);
  start({
    track, rival, again: () => runDay(pick), quit: daily,
    done: (r) => {
      const old = save.days[date]?.[save.pid]?.ms;
      let bonus = 0;
      if (!r.dirty) {
        if (save.dailyPaid !== date) { save.dailyPaid = date; bonus = 40; }
        save.coins += r.coins + bonus;
        learn(r.stats, track.curves.length);
        if (addTime(date, { pid: save.pid, name: save.name, car: save.car, ms: r.ms, g: packInputs(r.inputs) })) ranking.share(date, save.days[date][save.pid]);
        persist();
      }
      const place = dayTable(date).findIndex((x) => isMe(x.pid)) + 1;
      result({ r, top: place ? h('div', { class: 'place' }, h('img', { src: 'arte/objetos/trofeo.webp', alt: '' }), h('div', {}, h('small', {}, 'Ranking'), h('b', {}, `${place}.º`))) : null, coins: r.coins + bonus, record: old && r.ms < old, better: old, next: ['Ranking', () => { rankTab = 'hoy'; daily(); }], again: () => runDay(pick), id: `d${date}` });
    },
  });
}

/* ---------- duelo ---------- */
function closeDuel() { if (!duel) return; const d = duel; duel = null; d.quick?.stop(); d.link?.shut(); if (location.hash.startsWith('#sala')) history.replaceState(null, '', baseUrl()); }
function duelMenu() {
  closeDuel();
  music('menu');
  const code = h('input', { class: 'code', maxlength: 4, placeholder: 'CÓDIGO', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Código de sala', oninput: (e) => { e.target.value = cleanCode(e.target.value); if (e.target.value.length === 4) { e.target.blur(); join(e.target.value); } } });
  screen('duel', head('Duelo', menu),
    btn('main', 'buscar', 'Buscar rival', findRival),
    h('div', { class: 'row two' }, btn('side wide', 'invitar', 'Invitar', invite), code),
    h('h3', {}, 'Sombras recientes'),
    h('div', { class: 'list' }, save.recent.length ? save.recent.map((e) => h('div', { class: 'rank' }, carPic(e.car, 'mini'), h('span', { class: 'nm' }, e.name, h('small', {}, trackName(e.id))), h('b', {}, clock(e.ms)), iconBtn('jugar', `Correr contra ${e.name}`, () => runShadow(e), 'small'))) : h('div', { class: 'empty' }, ic('sombra'), h('p', {}, 'Los rivales de cada duelo quedan aquí'))));
}
const on = (d) => ({
  message: (m) => { if (duel === d) hear(d, m); },
  close: () => { if (duel === d) lost(d); },
  online: () => { d.online = true; },
  offline: () => { if (duel === d) fail('Sin conexión'); },
  error: (e) => { if (duel === d) fail({ 'no-existe': 'Sala no encontrada', 'sin-conexion': 'Sin conexión', 'codigo-usado': 'Código en uso. Crear otra sala' }[e] || 'Sin conexión'); },
});
function fail(text) { closeDuel(); duelMenu(); toast(text); }
const newDuel = (o) => (duel = { ready: {}, rival: null, wins: [0, 0], ping: 0, ...o });
function findRival() {
  const d = newDuel({ mode: 'azar' });
  waiting(d);
  d.quick = quickMatch({ ...on(d), open: (host) => { if (duel !== d) return; d.link = d.quick.link; d.host = host; opened(d); } });
}
function invite() {
  const d = newDuel({ mode: 'sala', host: true, code: makeCode() });
  d.link = new Link(d.code, true, { ...on(d), open: () => opened(d) });
  waiting(d);
}
function join(code) {
  const d = newDuel({ mode: 'sala', host: false, code });
  d.link = new Link(code, false, { ...on(d), open: () => opened(d) });
  waiting(d);
}
function waiting(d) {
  const link = () => share(`${baseUrl()}#sala=${d.code}`, 'Duelo en Quinto Carril');
  screen('room', head('Duelo', duelMenu),
    h('div', { class: 'pair' }, h('div', { class: 'who' }, carPic(save.car, 'big'), h('span', {}, save.name)), h('b', { class: 'x' }, 'VS'), h('div', { class: 'who off' }, h('i', { class: 'spin' }), h('span', {}, d.mode === 'azar' ? 'Buscando' : d.host ? 'Esperando' : 'Conectando'))),
    d.host && d.mode === 'sala' ? [h('div', { class: 'bigcode', 'aria-label': `Código ${d.code}` }, d.code), btn('main', 'compartir', 'Enviar enlace', link)] : null,
    d.mode === 'azar' ? btn('side wide', 'bot', 'Correr contra un bot', () => { closeDuel(); runLevel(nextLevel()); }) : null);
}
function opened(d) {
  if (d.host) {
    d.id = `n${1 + Math.floor(Math.random() * (d.mode === 'azar' ? Math.max(4, nextLevel() + 1) : nextLevel() + 1))}`;
    let n = 0;
    d.pinger = setInterval(() => { if (duel !== d || n++ > 4) return clearInterval(d.pinger); d.link.send({ t: 'ping', at: performance.now() }); }, 300);
  }
  d.link.send({ t: 'yo', v: RULES, pid: save.pid, name: save.name, car: save.car, id: d.id });
}
function hear(d, m) {
  if (m.t === 'yo') {
    if (m.v !== RULES) return fail('Versión distinta. Recargar la página en ambos equipos');
    d.rival = { pid: /^[0-9a-f]{16}$/.test(m.pid) ? m.pid : '0'.repeat(16), name: cleanName(m.name) || 'Piloto', car: cleanCar(m.car) };
    if (!d.host && trackOf(String(m.id))) d.id = m.id;
    fx('ya'); buzz(40);
    room(d);
  } else if (m.t === 'ping') d.link.send({ t: 'pong', at: m.at });
  else if (m.t === 'pong') { const p = performance.now() - m.at; d.ping = d.ping ? Math.min(d.ping, p) : p; }
  else if (!d.rival) return;
  else if (m.t === 'pista' && !d.host && trackOf(String(m.id))) { d.id = m.id; d.ready = {}; room(d); }
  else if (m.t === 'listo') { d.ready.other = !!m.si; if (!d.racing) { if (d.ready.me) room(d); go(d); } }
  else if (m.t === 'ya' && !d.host) runDuel(d);
  else if (m.t === 's') race?.feed(m);
  else if (m.t === 'fin') {
    const inputs = unpackInputs(m.g);
    const real = inputs && timeOf(trackOf(d.id), inputs);
    d.end = { ms: real ? real.ms : null, g: m.g };
    if (real) remember({ ...d.rival, id: d.id, ms: real.ms, g: m.g });
    if (d.mine) duelResult(d);
  }
}
function go(d) {
  if (!d.host || !d.ready.me || !d.ready.other) return;
  d.link.send({ t: 'ya' });
  // el que invita espera lo que tarda en llegar el aviso, así los dos arrancan juntos
  setTimeout(() => { if (duel === d) runDuel(d); }, Math.min(400, d.ping / 2));
}
function room(d) {
  const i = +d.id.slice(1) - 1;
  const max = Math.max(nextLevel(), i);
  const move = (n) => { d.id = `n${((i + n + max + 1) % (max + 1)) + 1}`; d.ready = {}; d.link.send({ t: 'pista', id: d.id }); room(d); };
  const who = (car, name, ok, w) => h('div', { class: `who ${ok ? 'ok' : ''}` }, carPic(car, 'big'), h('span', {}, name), h('em', {}, ok ? ic('ok') : null), d.wins[0] + d.wins[1] ? h('small', {}, String(w)) : null);
  screen('room', head('Duelo', duelMenu),
    h('div', { class: 'pair' }, who(save.car, save.name, d.ready.me, d.wins[0]), h('b', { class: 'x' }, 'VS'), who(d.rival.car, d.rival.name, d.ready.other, d.wins[1])),
    h('div', { class: 'pick' }, d.host ? iconBtn('volver', 'Nivel anterior', () => move(-1)) : null, h('b', {}, `Nivel ${i + 1}`), d.host ? iconBtn('volver', 'Nivel siguiente', () => move(1), 'flip') : null),
    d.ready.me ? h('p', { class: 'wait' }, h('i', { class: 'spin' }), 'Esperando al rival') : btn('main', 'ok', 'LISTO', () => { d.ready.me = true; d.link.send({ t: 'listo', si: 1 }); room(d); go(d); }));
}
function runDuel(d) {
  d.racing = true;
  d.mine = d.end = null;
  const track = trackOf(d.id);
  start({
    track,
    live: { ...d.rival, tick: (sim) => { if (sim.tick % 4 === 0) d.link.send({ t: 's', k: sim.tick, s: Math.round(sim.s), x: Math.round(sim.x), v: Math.round(sim.v), a: sim.air ? 1 : 0 }); } },
    done: (r) => {
      d.mine = r;
      if (!r.dirty) { save.coins += r.coins; learn(r.stats, track.curves.length); }
      persist();
      d.link.send({ t: 'fin', g: packInputs(r.inputs) });
      if (d.end) duelResult(d);
      else screen('result', h('div', { class: 'card' }, h('div', { class: 'finish' }, h('b', { class: 'huge' }, clock(r.ms))), h('p', { class: 'wait' }, h('i', { class: 'spin' }), 'Esperando al rival')), btn('side wide', 'inicio', 'Inicio', menu));
    },
  });
}
function duelResult(d) {
  const r = d.mine;
  d.racing = false;
  d.ready = {};
  music('menu');
  r.rival = d.end?.ms ? { ...d.rival, ms: d.end.ms } : null;
  const won = !r.rival || r.ms <= r.rival.ms;
  if (won && !r.dirty) { save.coins += 20; persist(); }
  d.wins[won ? 0 : 1]++;
  screen('result',
    h('div', { class: 'card' }, h('h2', { class: won ? 'won' : '' }, won ? 'Victoria' : 'Derrota'), versus(r) || h('b', { class: 'huge' }, clock(r.ms)), h('div', { class: 'gain' }, coin(), h('b', {}, `+${r.coins + (won ? 20 : 0)}`))),
    d.link.ended ? btn('main', 'duelo', 'Duelo', duelMenu) : btn('main', 'repetir', 'Revancha', () => room(d)),
    h('div', { class: 'row' }, btn('side', 'inicio', 'Inicio', menu)));
}
function lost(d) {
  if (d.mine && !d.end) { d.end = {}; duelResult(d); toast('El rival salió'); return; }
  if (d.racing) { toast('El rival salió'); return; } // la carrera sigue y termina normal
  if (stage.dataset.screen === 'result') { toast('El rival salió'); $('.result .main')?.replaceWith(btn('main', 'duelo', 'Duelo', duelMenu)); return; }
  fail('El rival salió');
}

/* ---------- garaje ---------- */
const TABS = { body: ['auto', 'Auto'], color: ['color', 'Color'], vinyl: ['vinilo', 'Vinilo'], wing: ['aleron', 'Alerón'], neon: ['neon', 'Neón'] };
function garage(part = 'body', look = null) {
  const now = look || { ...save.car };
  const i = now[part];
  const [name, price] = SHOP[part][i];
  const own = save.owned[part].includes(i);
  const choose = (n) => {
    const next = { ...save.car, [part]: n };
    if (save.owned[part].includes(n)) { save.car = next; persist(); }
    garage(part, next);
  };
  const thumb = (n) => {
    const it = SHOP[part][n];
    if (part === 'color') return h('i', { class: 'sw', style: `background:linear-gradient(${it[2]},${it[3] || it[2]})` });
    if (part === 'neon') return h('i', { class: `sw glow ${n ? '' : 'none'}`, style: n ? `--c:${it[2]}` : null });
    return carPic({ ...save.car, [part]: n }, 'mini');
  };
  const buy = () => {
    if (save.coins < price) { fx('no'); toast(`Faltan ${price - save.coins} monedas`); return; }
    save.coins -= price;
    save.owned[part].push(i);
    save.car = { ...now };
    persist();
    fx('compra');
    garage(part);
  };
  screen('garage', head('Garaje', menu, purse()),
    h('div', { class: 'show' }, carPic(now, 'big')),
    h('div', { class: 'offer' }, h('b', {}, name), own ? null : h('button', { class: `buy ${save.coins < price ? 'poor' : ''}`, type: 'button', onclick: buy }, 'Comprar', coin(), String(price))),
    h('div', { class: 'parts', role: 'tablist' }, PARTS.map((p) => btn(`part ${p === part ? 'on' : ''}`, TABS[p][0], TABS[p][1], () => garage(p), { role: 'tab', 'aria-selected': String(p === part) }))),
    h('div', { class: `shelf ${part}` }, SHOP[part].map((it, n) => h('button', { type: 'button', class: `item ${n === i ? 'on' : ''}`, 'aria-label': `${it[0]}${save.owned[part].includes(n) ? '' : `, ${it[1]} monedas`}`, onclick: () => { fx('tocar'); choose(n); } }, thumb(n), save.owned[part].includes(n) ? (save.car[part] === n ? h('small', { class: 'eq' }, ic('ok')) : null) : h('small', {}, coin(), String(it[1]))))));
}

/* ---------- opciones y pruebas ---------- */
function options() {
  const flip = (k, name, label, after) => btn(`switch ${save.opt[k] ? 'on' : ''}`, name, label, () => { save.opt[k] = !save.opt[k]; persist(); after?.(); options(); }, { role: 'switch', 'aria-checked': String(!!save.opt[k]) });
  screen('options', head('Opciones', menu),
    h('label', { class: 'field' }, h('span', {}, 'Nombre'), h('input', { maxlength: 12, value: save.name, autocomplete: 'off', spellcheck: 'false', onchange: (e) => { save.name = cleanName(e.target.value) || save.name; e.target.value = save.name; persist(); } })),
    flip('music', 'musica', 'Música', () => music(save.opt.music ? 'menu' : null)),
    flip('sound', 'sonido', 'Sonido'),
    navigator.vibrate ? flip('vibrate', 'vibrar', 'Vibración') : null,
    flip('drag', 'deslizar', 'Deslizar sin soltar'),
    flip('calm', 'calma', 'Menos movimiento'),
    btn('side wide', 'repetir', 'Repetir tutorial', tutorial),
    h('button', { class: 'probe', type: 'button', onclick: tests }, 'Pruebas'));
}
function tests() {
  const flip = (k, label) => btn(`switch slim ${debug[k] ? 'on' : ''}`, null, label, () => { debug[k] = !debug[k]; tests(); }, { role: 'switch', 'aria-checked': String(debug[k]) });
  const slim = (label, fn) => btn('side slim', null, label, fn);
  let sure = false;
  const free = (track) => start({ track, rival: makeBot(track), again: () => free(track), quit: tests, done: (r) => result({ r: { ...r, dirty: true }, coins: 0, next: ['Pruebas', tests], again: () => free(track) }) });
  const soon = (n) => today(Date.now() + n * 864e5);
  screen('tests', head('Pruebas', options),
    h('div', { class: 'cols' }, flip('god', 'Sin choques'), flip('auto', 'Piloto automático'), flip('green', 'Curva perfecta'), flip('boxes', 'Ver colisiones')),
    h('h3', {}, 'Velocidad'),
    h('div', { class: 'segs' }, [0.5, 1, 2].map((v) => btn(`seg ${debug.speed === v ? 'on' : ''}`, null, `×${String(v).replace('.', ',')}`, () => { debug.speed = v; tests(); }))),
    h('h3', {}, 'Correr nivel'),
    h('div', { class: 'nums' }, LEVELS.map((l, i) => slim(String(i + 1), () => free(levelTrack(i))))),
    h('h3', {}, 'Correr día'),
    h('div', { class: 'nums four' }, [0, 1, 2, 3].map((n) => slim(soon(n).slice(8) + '/' + soon(n).slice(5, 7), () => free(dayTrack(soon(n)))))),
    h('h3', {}, 'Datos'),
    h('div', { class: 'cols' },
      slim('+1000 monedas', () => { save.coins += 1000; persist(); toast(`${save.coins} monedas`); }),
      slim('Abrir niveles', () => { LEVELS.forEach((l) => { save.levels[l.id] ||= { stars: 1 }; }); persist(); toast('Niveles abiertos'); }),
      slim('Abrir garaje', () => { for (const p of PARTS) save.owned[p] = SHOP[p].map((_, i) => i); persist(); toast('Garaje abierto'); }),
      btn('side slim danger', null, 'Borrar todo', () => { if (sure) wipe(); else { sure = true; toast('Tocar de nuevo para borrar todo'); } })),
    h('p', { class: 'state' }, `Habilidad ${Math.round(save.skill * 100)} · Ranking: ${ranking.state} · Motor ${RULES}`));
}

/* ---------- tutorial ---------- */
function tutorial() {
  start({
    track: tutorialTrack(),
    steps: [
      // se detiene pegado al auto: el primer toque ya da el impulso por esquivar justo
      { s: 2015, lane: 3, text: 'Tocar a la derecha' },
      { s: 2820, lane: 1, text: 'Tocar 2 veces a la izquierda' },
      { s: 4200, lane: 3, text: 'Deslizar 2 veces a la derecha', slide: true },
      { dial: true },
      { s: 10900, lane: 2, text: 'Subir a la rampa' },
    ],
    again: tutorial,
    done: (r) => {
      const first = !save.tutorial;
      save.tutorial = true;
      if (first) save.coins += 60;
      persist();
      result({ r: { ...r, rival: null }, top: h('img', { class: 'cup', src: 'arte/objetos/trofeo.webp', alt: '' }), coins: first ? 60 : 0, next: ['CORRER', () => runLevel(nextLevel())], again: tutorial });
    },
  });
}

/* ---------- arranque ---------- */
addEventListener('pointerdown', () => { const cold = !document.body.dataset.audio; wakeAudio(); if (cold) { document.body.dataset.audio = 1; setTimeout(() => music(race ? 'race' : 'menu'), 60); } }, { capture: true });
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());

function route() {
  const hash = location.hash;
  if (hash.startsWith('#sala=')) { const c = cleanCode(hash.slice(6)); if (c.length === 4) { race?.stop(); race = null; closeDuel(); join(c); return true; } }
  if (hash.startsWith('#reto=')) {
    const e = readChallenge(hash.slice(6));
    history.replaceState(null, '', baseUrl());
    if (e?.pid) { if (!isMe(e.pid)) remember(e); race?.stop(); closeDuel(); runShadow(e); return true; }
    toast(e?.old ? 'Enlace de una versión anterior' : 'Enlace no válido');
  }
  return false;
}
addEventListener('hashchange', route);
trimDays();
await loadArt((p) => { const b = $('#loadbar'); if (b) b.style.width = `${p * 100}%`; });
await document.fonts.ready;
if (!route()) { if (save.tutorial) menu(); else tutorial(); }
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
globalThis.__qc = { save, get race() { return race; }, get duel() { return duel; }, ranking, debug, art };
