// Junta el juego en un solo archivo: node herramientas/unir.mjs → quinto-carril.html
// Los enlaces para compartir y la red apuntan al juego publicado, así se puede correr contra quien juega ahí.
import { readFileSync as leer, writeFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const SITIO = 'https://mdpgames.github.io/quinto-carril/';
const txt = (f) => leer(join(root, f), 'utf8').replaceAll('\r\n', '\n');
const TIPO = { '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const data = (f) => `data:${TIPO[extname(f)]};base64,${leer(join(root, f)).toString('base64')}`;
// cambia un texto y avisa si ya no está, para no entregar un archivo a medias
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error(`No se encontró: ${a}`); return s.split(a).join(b); };

const arte = {};
for (const d of readdirSync(join(root, 'arte'), { recursive: true })) {
  const f = `arte/${d.replaceAll('\\', '/')}`;
  if (f.endsWith('.webp') && f !== 'arte/fondo-inicio.webp') arte[f] = data(f);
}

const edits = {
  'cars.js': (s) => swap(s, 'img.src = `arte/${n}.webp`', 'img.src = ARTE[`arte/${n}.webp`]'),
  'net.js': (s) => swap(swap(s, "location.hostname.endsWith('github.io') ? '' : 'prueba-'", "''"), "new URL('./peerjs.min.js', import.meta.url).href", "''"),
  'main.js': (s) => {
    s = swap(s, 'share(`${baseUrl()}#', `share(\`${SITIO}#`);
    s = swap(s, "if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');\n", '');
    return s.replace(/'(arte\/[^']+\.webp)'/g, (_, f) => { if (!arte[f]) throw new Error(`Falta ${f}`); return `ARTE['${f}']`; });
  },
};

// Cada módulo queda en su propia función, en el orden en que se necesitan.
const orden = []; const visto = new Set();
const code = {};
function add(f) {
  if (visto.has(f)) return; visto.add(f);
  let s = txt(`src/${f}`);
  if (edits[f]) s = edits[f](s);
  s = s.replace(/^import \{([^}]+)\} from '\.\/(.+?)';$/gm, (_, n, de) => { add(de); return `const {${n}} = M['${de}'];`; });
  const salen = [];
  s = s.replace(/^export ((?:async )?function\*?|const|class) ?([\w$]+)/gm, (_, k, n) => { salen.push(n); return `${k} ${n}`; });
  // "export const A = 1, B = 2;" declara varios nombres
  s = s.replace(/^\s*(import|export)\b.*/gm, (l) => { throw new Error(`${f}: no sé unir "${l}"`); });
  code[f] = { s, salen }; orden.push(f);
}
add('main.js');
// nombres pedidos por otros módulos: se exportan todos los que se usan
const pedidos = {};
for (const f of orden) for (const [, n, de] of code[f].s.matchAll(/^const \{([^}]+)\} = M\['(.+?)'\];$/gm)) (pedidos[de] ||= new Set(), n.split(',').forEach((x) => pedidos[de].add(x.trim())));
const js = orden.map((f) => f === 'main.js' ? code[f].s : `M['${f}'] = (() => {\n${code[f].s}\nreturn { ${[...(pedidos[f] || [])].join(', ')} };\n})();`).join('\n');

const css = txt('estilos.css').replace(/url\(((?:arte|fuentes)\/[^)]+)\)/g, (_, f) => `url(${data(f)})`);
const safe = (s) => s.replace(/<\/(script|style)/gi, '<\\/$1');
let html = txt('index.html');
html = html.replace(/^<link rel="(apple-touch-icon|manifest|preload)".*\n/gm, '');
html = swap(html, 'href="arte/icono-192.png"', `href="${data('arte/icono-192.png')}"`);
html = swap(html, '<link rel="stylesheet" href="estilos.css">', `<style>\n${css}\n</style>`);
html = swap(html, 'src="arte/logo.webp"', `src="${arte['arte/logo.webp']}"`);
html = swap(html, '<script type="module" src="src/main.js"></script>',
  `<script>\n/*\n${txt('src/peerjs-LICENSE.txt')}\n*/\n${safe(txt('src/peerjs.min.js').replace(/^\/\/# source.*$/m, ''))}\n</script>\n<script type="module">\nconst ARTE = ${JSON.stringify(arte)};\nconst M = {};\n${safe(js)}\n</script>`);
const queda = html.match(/(?:src|href)="(?!data:|https:)[^"]+"|url\((?!data:)[^)]+\)/g);
if (queda) throw new Error(`Quedaron archivos afuera: ${queda.join(' ')}`);
writeFileSync(join(root, 'quinto-carril.html'), html);
console.log(`quinto-carril.html · ${(html.length / 1048576).toFixed(1)} MB`);
