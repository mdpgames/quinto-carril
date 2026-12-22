// Pasa las láminas de Codex (fondo magenta o verde) a WEBP con transparencia.
// Uso: node herramientas/recortar.cjs <carpeta node_modules con sharp> <carpeta de láminas> [lámina...]
const path = require('path');
const fs = require('fs');
const [mods, src, ...only] = process.argv.slice(2);
const sharp = require(path.join(mods, 'sharp'));
const out = path.join(__dirname, '..', 'arte');
const six = (p) => [0, 1, 2, 3, 4, 5].map((i) => `${p}${i}`);
const sheets = {
  autos: ['autos', 3, 2, 520, six('')],
  alerones: ['alerones', 2, 3, 360, six('')],
  'trafico-a': ['trafico', 3, 2, 300, ['auto', 'rural', 'pickup', 'taxi', 'ambulancia', 'contramano']],
  'trafico-b': ['trafico', 4, 1, 640, ['colectivo', 'camion', 'ancho', 'rampa']],
  objetos: ['objetos', 3, 3, 220, ['moto', 'valla', 'caja', 'aceite', 'moneda', 'cono', 'turbo', 'humo', 'trofeo']],
  'deco-ciudad': ['deco', 2, 3, 300, six('ciudad-')],
  'deco-costa': ['deco', 2, 3, 300, six('costa-')],
  'deco-sierra': ['deco', 2, 3, 300, six('sierra-')],
  'deco-noche': ['deco', 2, 3, 300, six('noche-')],
  logo: ['.', 1, 1, 900, ['logo']],
};
const find = (n) => path.join(src, fs.readdirSync(src).find((f) => f.endsWith(`_${n}.png`)));
const want = (n) => !only.length || only.includes(n);

async function cut(name) {
  const [dir, cols, rows, size, names] = sheets[name];
  const { data, info } = await sharp(find(name)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const green = name === 'logo';
  for (let i = 0; i < W * H * 4; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const m = green ? g - Math.max(r, b) : Math.min(r, b) - g;
    if (m <= 42) continue;
    const a = Math.max(0, 1 - (m - 20) / 200);
    data[i + 3] = a < 0.06 ? 0 : Math.round(a * 255);
    if (green) data[i + 1] = Math.max(r, b);
    else { data[i] = Math.max(0, r - m); data[i + 2] = Math.max(0, b - m); }
  }
  // Manchas conectadas: cada una va a la celda donde cae su centro.
  const label = new Int32Array(W * H);
  const blobs = [null];
  const stack = [];
  for (let s = 0; s < W * H; s++) {
    if (label[s] || data[s * 4 + 3] < 40) continue;
    const id = blobs.length;
    const b = { n: 0, x0: W, x1: 0, y0: H, y1: 0 };
    label[s] = id;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop();
      const x = p % W;
      const y = (p / W) | 0;
      b.n++;
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
      for (const q of [x && p - 1, x < W - 1 && p + 1, y && p - W, y < H - 1 && p + W]) if (q && !label[q] && data[q * 4 + 3] >= 40) { label[q] = id; stack.push(q); }
    }
    blobs.push(b);
  }
  // Cada celda la define su mancha más grande: así una pieza ancha no se confunde con la vecina.
  const big = blobs.map((b, i) => [b, i]).filter(([b]) => b && b.n > 60).sort((p, q) => q[0].n - p[0].n);
  const main = big.slice(0, names.length);
  const cy = ([b]) => (b.y0 + b.y1) / 2;
  const cx = ([b]) => (b.x0 + b.x1) / 2;
  main.sort((p, q) => cy(p) - cy(q));
  const order = [];
  for (let r = 0; r < rows; r++) order.push(...main.slice(r * cols, (r + 1) * cols).sort((p, q) => cx(p) - cx(q)));
  const owner = new Map(order.map(([, i], c) => [i, c]));
  for (const e of big.slice(names.length)) {
    const near = order.map((m, c) => [Math.hypot(Math.max(m[0].x0 - cx(e), 0, cx(e) - m[0].x1), Math.max(m[0].y0 - cy(e), 0, cy(e) - m[0].y1)), c]).sort((p, q) => p[0] - q[0])[0];
    owner.set(e[1], near[1]);
  }
  fs.mkdirSync(path.join(out, dir), { recursive: true });
  for (let c = 0; c < names.length; c++) {
    const own = blobs.map((b, i) => [b, i]).filter(([, i]) => owner.get(i) === c);
    const ids = new Set(own.map(([, i]) => i));
    const x0 = Math.max(0, Math.min(...own.map(([b]) => b.x0)) - 1);
    const y0 = Math.max(0, Math.min(...own.map(([b]) => b.y0)) - 1);
    const x1 = Math.min(W - 1, Math.max(...own.map(([b]) => b.x1)) + 1);
    const y1 = Math.min(H - 1, Math.max(...own.map(([b]) => b.y1)) + 1);
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const buf = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (y + y0) * W + x + x0; if (ids.has(label[p])) data.copy(buf, (y * w + x) * 4, p * 4, p * 4 + 4); }
    await sharp(buf, { raw: { width: w, height: h, channels: 4 } }).resize(size, size, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 86 }).toFile(path.join(out, dir, `${names[c]}.webp`));
  }
  console.log(name, names.length, 'manchas', blobs.length - 1);
}
(async () => {
  await Promise.all(Object.keys(sheets).filter(want).map(cut));
  if (want('suelos')) {
    const { width, height } = await sharp(find('suelos')).metadata();
    const [w, h] = [width >> 1, height >> 1];
    fs.mkdirSync(path.join(out, 'suelo'), { recursive: true });
    await Promise.all(['ciudad', 'costa', 'sierra', 'noche'].map((n, i) => sharp(find('suelos')).extract({ left: (i % 2) * w + 14, top: (i >> 1) * h + 14, width: w - 28, height: h - 28 }).resize(384, 384).webp({ quality: 74 }).toFile(path.join(out, 'suelo', `${n}.webp`))));
  }
  if (want('fondo-inicio')) await sharp(find('fondo-inicio')).webp({ quality: 78 }).toFile(path.join(out, 'fondo-inicio.webp'));
  if (want('app')) {
    // Ícono de la app y vista previa del enlace, armados con las piezas ya recortadas.
    const car = await sharp(path.join(out, 'trafico/contramano.webp')).png().toBuffer();
    const bg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="#ffc81f"/><path d="M96 0h320v512H96z" fill="#2b3146"/><path d="M170 20v90m0 60v90m0 60v90m0 60v90M342 20v90m0 60v90m0 60v90m0 60v90" stroke="#fff" stroke-width="12"/></svg>');
    const icon = await sharp(bg).composite([{ input: await sharp(car).resize(400, 420, { fit: 'inside' }).toBuffer() }]).png().toBuffer();
    await sharp(icon).toFile(path.join(out, 'icono-512.png'));
    await sharp(icon).resize(192).toFile(path.join(out, 'icono-192.png'));
    await sharp(find('fondo-inicio')).resize(1200, 630, { position: 'centre' }).composite([{ input: await sharp(path.join(out, 'logo.webp')).resize(800, 560, { fit: 'inside' }).toBuffer() }]).jpeg({ quality: 82 }).toFile(path.join(out, 'compartir.jpg'));
  }
})();
