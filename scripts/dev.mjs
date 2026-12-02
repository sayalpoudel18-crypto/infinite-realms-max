// Local server that mimics Vercel: static files from /public, and the real api/index.js handler.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import handler from '../api/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const ROUTES = { '/api/health': 'health', '/api/worlds': 'worlds', '/api/story': 'story', '/api/roll': 'roll' };
const LIMIT = 1024 * 1024; // Vercel allows far larger bodies; the handler enforces its own limit.

export function createServer() {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const route = ROUTES[url.pathname];
    if (route) {
      const chunks = []; let size = 0, dead = false;
      req.on('data', c => { size += c.length; if (size > LIMIT) { dead = true; res.writeHead(413, { 'content-type': 'application/json' }); res.end('{"error":"Request too large","code":"too_large"}'); req.destroy(); } else chunks.push(c); });
      req.on('end', async () => {
        if (dead) return;
        let body;
        const raw = Buffer.concat(chunks).toString('utf8');
        if (raw && /json/.test(req.headers['content-type'] || '')) { try { body = JSON.parse(raw); } catch { body = raw; } } else if (raw) body = raw;
        req.body = body; req.query = { route };
        res.status = c => { res.statusCode = c; return res; };
        res.json = o => { res.setHeader('content-type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); };
        try { await handler(req, res); } catch (e) { res.statusCode = 500; res.end('{"error":"crash"}'); }
      });
      return;
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const full = path.resolve(root, file);
    if (!full.startsWith(root + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(full)] || 'application/octet-stream', 'cache-control': 'no-store', 'content-security-policy': "default-src 'self'; connect-src 'self'; style-src 'self'; script-src 'self'" });
    fs.createReadStream(full).pipe(res);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  createServer().listen(port, () => console.log(`http://localhost:${port}`));
}
