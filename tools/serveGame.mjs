// Serve game/ at http://localhost:8080 (or PORT) for play-testing and screenshots. Static files only.

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../game/', import.meta.url)));
const PORT = Number(process.env.PORT ?? 8080);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8',
};

/** Resolve a request path to a file inside game/, or null when it climbs out. */
export function fileFor(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0]);
  const target = normalize(join(ROOT, clean.endsWith('/') ? `${clean}index.html` : clean));
  return target.startsWith(ROOT) ? target : null;
}

const server = createServer(async (request, response) => {
  const file = fileFor(request.url ?? '/');
  try {
    if (!file || !(await stat(file)).isFile()) throw new Error('missing');
    const body = await readFile(file);
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    response.end(body);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain' });
    response.end('Not found');
  }
});

server.listen(PORT, () => console.log(`Tidelamp at http://localhost:${PORT}/  (gallery: /?gallery)`));
