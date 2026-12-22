// Imágenes y armado de autos: carrocería blanca + color + vinilo + alerón. El neón va aparte, porque ilumina el piso.
import { KIND } from './sim.js';

export const SHOP = {
  body: [['Hatch', 0], ['Coupé', 250], ['Muscle', 400], ['Superauto', 900], ['Sedán', 300], ['Pickup', 500]],
  color: [
    ['Rojo', 0, '#e8262b'], ['Azul', 0, '#1f6fe0'], ['Blanco', 0, '#f4f4f0'], ['Amarillo', 60, '#ffc400'], ['Verde', 60, '#25b04a'], ['Negro', 80, '#34363c'],
    ['Naranja', 80, '#ff6a13'], ['Turquesa', 100, '#12c2bd'], ['Violeta', 120, '#8a3be0'], ['Atardecer', 250, '#ff3d6e', '#ffb300'], ['Hielo', 250, '#3b5bff', '#5ff2ff'], ['Camaleón', 400, '#7a2bff', '#16d68a'],
  ],
  vinyl: [['Sin vinilo', 0], ['Doble', 60], ['Lateral', 60], ['Cuadros', 100], ['Fuego', 150], ['Rayo', 150], ['Diagonal', 120], ['Tigre', 180]],
  wing: [['Sin alerón', 0], ['Cola', 60], ['Clásico', 100], ['GT', 160], ['Doble', 200], ['Murciélago', 260], ['Competición', 350]],
  neon: [['Sin neón', 0], ['Blanco', 80, '#ffffff'], ['Celeste', 120, '#2fd6ff'], ['Verde', 120, '#4dff5e'], ['Rosa', 120, '#ff4fc3'], ['Rojo', 120, '#ff3030'], ['Amarillo', 120, '#ffd92e'], ['Violeta', 160, '#a45bff']],
};
export const PARTS = ['body', 'color', 'vinyl', 'wing', 'neon'];

export const art = {};
const list = [];
for (let i = 0; i < 6; i++) list.push(`autos/${i}`, `alerones/${i}`);
for (const k of ['auto', 'rural', 'pickup', 'taxi', 'ambulancia', 'contramano', 'colectivo', 'camion', 'ancho', 'rampa']) list.push(`trafico/${k}`);
for (const k of ['moto', 'valla', 'caja', 'aceite', 'moneda', 'cono', 'turbo', 'humo', 'trofeo']) list.push(`objetos/${k}`);
for (const b of ['ciudad', 'costa', 'sierra', 'noche']) { list.push(`suelo/${b}`); for (let i = 0; i < 6; i++) list.push(`deco/${b}-${i}`); }
export function loadArt(progress) {
  let done = 0;
  return Promise.all(list.map((n) => new Promise((ok) => {
    const img = new Image();
    img.onload = img.onerror = () => { done++; progress(done / list.length); ok(); };
    img.src = `arte/${n}.webp`;
    art[n] = img;
  })));
}
export const sprite = (kind) => art[`trafico/${kind}`] || art[`objetos/${kind}`];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// Vinilos en un espacio de 100 x 200 (trompa arriba).
const VINYL = [
  null,
  (g) => { g.fillStyle = '#fff'; g.fillRect(35, 0, 11, 200); g.fillRect(54, 0, 11, 200); },
  (g) => { g.fillStyle = '#17181c'; g.fillRect(16, 0, 14, 200); g.fillStyle = '#fff'; g.fillRect(32, 0, 4, 200); },
  (g) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#17181c' : '#fff'; g.fillRect(x * 12.5, 112 + y * 12.5, 12.5, 12.5); } },
  (g) => {
    for (const [c, k] of [['#ff7a00', 1], ['#ffd400', 0.62]]) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(-5, -5);
      g.lineTo(105, -5);
      const tips = [[105, 120], [92, 50], [80, 96], [68, 44], [58, 82], [50, 40], [42, 82], [32, 44], [20, 96], [8, 50], [-5, 120]];
      let [px, py] = [105, -5];
      for (const [x, y] of tips) { g.quadraticCurveTo(px, (py + y) * 0.5 * k, x, y * k); px = x; py = y * k; }
      g.fill();
    }
  },
  (g) => { g.fillStyle = '#ffe100'; g.strokeStyle = '#17181c'; g.lineWidth = 4; g.beginPath(); [[72, -5], [28, 92], [52, 92], [22, 205], [84, 74], [56, 74], [98, -5]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke(); g.fill(); },
  (g) => { [['#17181c', 0, 34], ['#fff', 40, 10], ['#17181c', 56, 6]].forEach(([c, y, h]) => { g.fillStyle = c; g.beginPath(); g.moveTo(-5, 110 + y); g.lineTo(105, 50 + y); g.lineTo(105, 50 + y + h); g.lineTo(-5, 110 + y + h); g.fill(); }); },
  (g) => { g.fillStyle = '#17181c'; for (let y = 8; y < 200; y += 24) for (const s of [0, 1]) { const m = (x) => (s ? 100 - x : x); const o = s * 12; g.beginPath(); g.moveTo(m(-2), y + o); g.quadraticCurveTo(m(26), y + o + 2, m(44), y + o + 13); g.quadraticCurveTo(m(20), y + o + 9, m(-2), y + o + 12); g.fill(); } },
];

function tint(img, w, h, colorAt) {
  const c = canvas(w, h);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, w, h);
  const data = g.getImageData(0, 0, w, h);
  const d = data.data;
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    if (!d[i + 3]) continue;
    const max = Math.max(d[i], d[i + 1], d[i + 2]);
    const min = Math.min(d[i], d[i + 1], d[i + 2]);
    if (max - min > 26 || max < 60) continue; // vidrios, luces y contorno quedan como están
    const mix = Math.min(1, (max - 60) / 50);
    const lum = Math.min(1, max / 232);
    const col = colorAt(p % w, (p / w) | 0);
    const shine = Math.max(0, (max - 238) / 17) * 0.45;
    for (let k = 0; k < 3; k++) {
      const v = col[k] * lum * lum;
      d[i + k] = d[i + k] * (1 - mix) + (v + (255 - v) * shine) * mix;
    }
  }
  g.putImageData(data, 0, 0);
  return c;
}

const made = new Map();
// Devuelve un canvas de 200 x 330 con el auto centrado (largo 260).
export const CW = 200;
export const CH = 330;
export function makeCar(car) {
  const key = PARTS.filter((p) => p !== 'neon').map((p) => car[p]).join();
  if (made.has(key)) return made.get(key);
  const out = canvas(CW, CH);
  const img = art[`autos/${car.body}`];
  if (!img?.naturalWidth) return out;
  const g = out.getContext('2d');
  const h = 260;
  const w = Math.round((img.naturalWidth / img.naturalHeight) * h);
  const vin = canvas(w, h);
  const vg = vin.getContext('2d', { willReadFrequently: true });
  vg.scale(w / 100, h / 200);
  VINYL[car.vinyl]?.(vg);
  const vd = vg.getImageData(0, 0, w, h).data;
  const [, , c1, c2] = SHOP.color[car.color];
  const a = rgb(c1);
  const b = rgb(c2 || c1);
  const paint = (x, y) => {
    const t = y / h;
    const base = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t);
    const i = (y * w + x) * 4;
    const m = vd[i + 3] / 255;
    return m ? base.map((v, k) => v + (vd[i + k] - v) * m) : base;
  };
  const body = tint(img, w, h, paint);
  const x0 = (CW - w) / 2;
  const y0 = (CH - h) / 2;
  g.drawImage(body, x0, y0);
  if (car.wing) {
    const wi = art[`alerones/${car.wing - 1}`];
    if (wi?.naturalWidth) {
      const ww = Math.round(w * 0.92);
      const wh = Math.min(64, Math.round((wi.naturalHeight / wi.naturalWidth) * ww));
      const light = a[0] + a[1] + a[2] > 600;
      const wc = light ? [70, 72, 80] : b;
      const wing = tint(wi, ww, wh, () => wc);
      g.save();
      g.shadowColor = 'rgba(0,0,0,.55)';
      g.shadowOffsetY = -5;
      g.shadowBlur = 5;
      g.drawImage(wing, (CW - ww) / 2, y0 + h - wh * 0.72 - 8);
      g.restore();
    }
  }
  made.set(key, out);
  if (made.size > 90) made.delete(made.keys().next().value);
  return out;
}
// Neón: tubos escondidos bajo el auto que tiñen el piso. Solo se ve la luz: fuerte junto a la carrocería
// y cada vez más tenue hacia afuera. Se dibuja debajo del auto, sumando luz a lo que haya.
export const GW = 460;
export const GH = 580;
const glows = new Map();
export function makeGlow(car) {
  const color = SHOP.neon[car.neon]?.[2];
  const img = art[`autos/${car.body}`];
  if (!color || !img?.naturalWidth) return null;
  const key = `${car.body},${car.neon}`;
  if (glows.has(key)) return glows.get(key);
  const out = canvas(GW, GH);
  const g = out.getContext('2d');
  const w = (img.naturalWidth / img.naturalHeight) * 260;
  const [r, gr, b] = rgb(color);
  const mix = (k) => [r, gr, b].map((v) => Math.round(v + (255 - v) * k)).join();
  g.globalCompositeOperation = 'lighter';
  // la figura se dibuja fuera del lienzo y solo cae adentro su resplandor
  const light = (c, blur, x, y, ww, hh, rad) => {
    g.shadowColor = c;
    g.shadowBlur = blur;
    g.shadowOffsetX = 2000;
    g.fillStyle = '#000';
    g.beginPath();
    g.roundRect(GW / 2 + x - ww / 2 - 2000, GH / 2 + y - hh / 2, ww, hh, rad);
    g.fill();
  };
  for (let i = 0; i < 2; i++) light(`rgba(${mix(0)},.8)`, 135, 0, 0, w + 34, 268, 60);
  light(`rgba(${mix(0)},.4)`, 75, 0, 0, w + 10, 250, 50);
  for (const e of [-1, 1]) light(`rgba(${mix(0.3)},.55)`, 54, e * (w / 2 - 8), 6, 26, 120, 13);
  glows.set(key, out);
  return out;
}
// Largo visible en la pista, en unidades del motor.
export const CAR_SCALE = 114 / 260;
export const sizeOf = (kind) => {
  const img = sprite(kind);
  const K = KIND[kind];
  const ratio = img?.naturalWidth ? img.naturalWidth / img.naturalHeight : K.w / K.l;
  if (['valla', 'caja', 'aceite'].includes(kind)) { const w = { valla: 86, caja: 56, aceite: 78 }[kind]; return [w, w / ratio]; }
  const l = K.l * 1.16;
  return [kind === 'ancho' ? 158 : Math.min(l * ratio, 78), l];
};
