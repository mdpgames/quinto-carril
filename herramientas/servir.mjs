// Servidor local mínimo: node herramientas/servir.mjs [puerto]
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = normalize(fileURLToPath(new URL('..', import.meta.url)));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let port = Number(process.argv[2]) || 8150;
const server = http.createServer(async (q, r) => {
  try {
    const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    const file = join(root, path.endsWith('/') ? `${path}index.html` : path);
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) throw 0;
    const body = await readFile(file);
    r.writeHead(200, { 'content-type': types[extname(file)] || 'text/plain', 'cache-control': 'no-store' });
    r.end(body);
  } catch { r.writeHead(404); r.end(); }
});
// Si otro juego ya usa el puerto, prueba con el siguiente.
server.on('error', (e) => { if (e.code !== 'EADDRINUSE') throw e; server.listen(++port, '127.0.0.1'); });
server.on('listening', () => console.log(`Abrir http://localhost:${port}/`));
server.listen(port, '127.0.0.1');
