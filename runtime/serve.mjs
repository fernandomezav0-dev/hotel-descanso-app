import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
};

function serveSpa(dir, port, label) {
  if (!fs.existsSync(path.join(dir, 'index.html'))) {
    console.error(`[ERROR] No se encontro build compilado en: ${dir}`);
    process.exit(1);
  }
  const server = http.createServer((req, res) => {
    const cleanUrl = decodeURIComponent((req.url || '/').split('?')[0]);
    let filePath = path.join(dir, cleanUrl === '/' ? 'index.html' : cleanUrl);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(dir, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    fs.createReadStream(filePath).pipe(res);
  });
  server.on('error', (err) => {
    console.error(`[${label}] Error en puerto ${port}: ${err.message}`);
    process.exit(1);
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`[OK] ${label} listo en http://127.0.0.1:${port}`);
  });
}

const reactDist = path.join(ROOT, 'HotelDescansoReact', 'dist');
const angBrowser = path.join(ROOT, 'hotel-descanso-angular', 'dist', 'hotel-descanso-angular', 'browser');
const angDist = fs.existsSync(angBrowser)
  ? angBrowser
  : path.join(ROOT, 'hotel-descanso-angular', 'dist', 'hotel-descanso-angular');

serveSpa(reactDist, 4173, 'React 19');
serveSpa(angDist, 4200, 'Angular 22');
