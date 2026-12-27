// Runs the app on your computer with live stats: node dev.mjs, then open http://localhost:8765
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { GET } from './api/live.mjs';
const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript', png: 'image/png', webmanifest: 'application/manifest+json' };
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/api/live') { const r = await GET(req); res.writeHead(r.status, { 'Content-Type': 'application/json' }); return res.end(await r.text()); }
  const file = path === '/' ? 'index.html' : path.slice(1);
  if (!/^[\w-]+\.(html|css|js|png|webmanifest)$/.test(file)) { res.writeHead(404); return res.end('Not found'); }
  try { const b = await readFile(new URL(file, import.meta.url)); res.writeHead(200, { 'Content-Type': TYPES[file.split('.').pop()], 'Cache-Control': 'no-cache' }); res.end(b); } catch { res.writeHead(404); res.end('Not found'); }
}).listen(8765, '127.0.0.1', () => console.log('Scout Finder: http://localhost:8765'));
