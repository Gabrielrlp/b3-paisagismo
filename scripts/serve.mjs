#!/usr/bin/env node
/*
 * Servidor local de desenvolvimento/teste.
 * Serve os arquivos estáticos aplicando os MESMOS cabeçalhos definidos em
 * _headers (a configuração de produção), para que a CSP e os demais
 * cabeçalhos de segurança sejam exercitados durante os testes.
 *
 * Uso: node scripts/serve.mjs  (PORT=4173 por padrão)
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleLead } from '../lib/lead.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.env.PORT || 4173);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.ico': 'image/x-icon',
};

// Mesmo bloqueio do .htaccess: nada de arquivos de desenvolvimento.
const BLOCKED = /(^|\/)(\.[^/]*|node_modules|tests|scripts|lib|functions|netlify|api|docs)(\/|$)|(^|\/)(package(-lock)?\.json|README\.md|vercel\.json|_headers)$/;

export function parseHeadersFile(text) {
  const rules = [];
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    if (!/^\s/.test(raw)) {
      current = { pattern: raw.trim(), headers: [] };
      rules.push(current);
    } else if (current) {
      const i = raw.indexOf(':');
      current.headers.push([raw.slice(0, i).trim(), raw.slice(i + 1).trim()]);
    }
  }
  return rules;
}

function matches(pattern, path) {
  if (pattern.endsWith('*')) return path.startsWith(pattern.slice(0, -1));
  return path === pattern;
}

const rules = parseHeadersFile(readFileSync(join(ROOT, '_headers'), 'utf8'));

function headersFor(path) {
  const out = {};
  for (const rule of rules) {
    if (!matches(rule.pattern, path)) continue;
    for (const [k, v] of rule.headers) out[k] = v;
  }
  // Em http://localhost não há TLS: remove o que só faz sentido em HTTPS.
  delete out['Strict-Transport-Security'];
  if (out['Content-Security-Policy']) {
    out['Content-Security-Policy'] = out['Content-Security-Policy'].replace(/;\s*upgrade-insecure-requests/, '');
  }
  return out;
}

async function send(res, status, path, file) {
  const body = await readFile(file);
  res.writeHead(status, {
    ...headersFor(path),
    'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
    'Content-Length': body.length,
  });
  res.end(body);
}

/* Encaminha /api/lead para o mesmo código usado em produção. Sem destino
   configurado, registra o lead só no terminal (modo desenvolvimento). */
async function apiLead(req, res, env) {
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > 65536) break; chunks.push(c); }
  const request = new Request(`http://${req.headers.host}${req.url}`, {
    method: req.method,
    headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string'),
    body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
  });
  const response = await handleLead(request, env, { ip: req.socket.remoteAddress || "" });
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}

export function start(port = PORT, { env } = {}) {
  const leadEnv = env || { ...process.env };
  if (!leadEnv.LEAD_WEBHOOK_URL && !leadEnv.RESEND_API_KEY) leadEnv.LEAD_DEV_SINK = '1';
  const server = createServer(async (req, res) => {
    try {
      if (req.url.split('?')[0] === '/api/lead') { await apiLead(req, res, leadEnv); return; }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD' }).end();
        return;
      }
      let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (path.endsWith('/')) path += 'index.html';
      const file = resolve(ROOT, '.' + normalize(path));
      if (!file.startsWith(ROOT + sep) || BLOCKED.test(path.slice(1))) throw Object.assign(new Error('blocked'), { code: 'ENOENT' });
      const info = await stat(file);
      if (!info.isFile()) throw Object.assign(new Error('dir'), { code: 'ENOENT' });
      await send(res, 200, path, file);
    } catch (err) {
      if (err.code === 'ENOENT' || err instanceof URIError) await send(res, 404, '/404.html', join(ROOT, '404.html'));
      else { res.writeHead(500).end(); console.error(err); }
    }
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start().then(() => console.log(`B3 Paisagismo em http://127.0.0.1:${PORT}`));
}
