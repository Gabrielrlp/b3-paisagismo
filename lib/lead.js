/*
 * Registro de leads — núcleo independente de hospedagem.
 * Usa apenas APIs web padrão (Request/Response/fetch), então roda igual em
 * Cloudflare Pages Functions, Netlify Functions, Vercel (edge) e Node 20+.
 *
 * Destinos (variáveis de ambiente, configuradas no painel da hospedagem):
 *   LEAD_WEBHOOK_URL    URL https que recebe o lead em JSON (planilha Google via
 *                       Apps Script, Make, Zapier, CRM…)
 *   LEAD_WEBHOOK_TOKEN  segredo compartilhado enviado no corpo (campo "token")
 *   RESEND_API_KEY      opcional: envia o lead por e-mail via Resend
 *   LEAD_EMAIL_TO       destinatário(s) do e-mail, separados por vírgula
 *   LEAD_EMAIL_FROM     remetente verificado no Resend (ex.: site@dominio.com.br)
 *   ALLOWED_ORIGINS     opcional: origens aceitas, separadas por vírgula.
 *                       Sem ela, só o próprio domínio do site é aceito.
 *
 * Nenhum segredo fica no front-end: o navegador só conhece /api/lead.
 */

const MAX_BODY = 4096;
const RATE_LIMIT = 5;              // envios por IP (LEAD_RATE_LIMIT altera)…
const RATE_WINDOW_MS = 10 * 60e3;  // …a cada 10 minutos (melhor esforço, por instância)
const MIN_FILL_MS = 1500;

const TIPOS = ['Residência', 'Fazenda ou propriedade rural', 'Empresa ou espaço corporativo', 'Condomínio ou empreendimento', 'Outro'];
const SERVICOS = ['', 'Projeto completo de paisagismo', 'Execução e implantação', 'Consultoria especializada', 'Ainda não sei'];
const FOCOS = ['', 'residencial', 'rural', 'corporativo', 'consultoria'];

const hits = new Map();

function json(status, body, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra },
  });
}

export function clean(value, max, keepNewlines = false) {
  let s = typeof value === 'string' ? value : '';
  s = s.normalize('NFC');
  s = s.replace(keepNewlines ? /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g
                             : /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, ' ');
  s = keepNewlines ? s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ');
  return s.trim().slice(0, max);
}

/* Impede que um texto vire fórmula ao chegar numa planilha (CSV/formula injection). */
export function sheetSafe(s) {
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function rateLimited(ip, now, limit) {
  const list = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > limit;
}

function originAllowed(req, env) {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (allowed.length) return allowed.includes(origin);
  const self = new URL(req.url);
  return origin === self.origin || origin === `https://${self.host}`;
}

export function validate(input) {
  const d = {
    nome: clean(input.nome, 80),
    telefone: clean(input.telefone, 25),
    cidade: clean(input.cidade, 60),
    tipo: clean(input.tipo, 60),
    servico: clean(input.servico, 60),
    mensagem: clean(input.mensagem, 600, true),
    foco: clean(input.foco, 20),
    utm_source: clean(input.utm_source, 100),
    utm_medium: clean(input.utm_medium, 100),
    utm_campaign: clean(input.utm_campaign, 100),
    utm_content: clean(input.utm_content, 100),
    utm_term: clean(input.utm_term, 100),
    gclid: clean(input.gclid, 200),
    fbclid: clean(input.fbclid, 200),
  };
  const digits = d.telefone.replace(/\D/g, '');
  const errors = [];
  if (d.nome.length < 2 || !/^[\p{L}\p{M}' .-]+$/u.test(d.nome)) errors.push('nome');
  if (digits.length < 10 || digits.length > 13) errors.push('telefone');
  if (d.cidade.length < 2) errors.push('cidade');
  if (!TIPOS.includes(d.tipo)) errors.push('tipo');
  if (!SERVICOS.includes(d.servico)) errors.push('servico');
  if (!FOCOS.includes(d.foco)) d.foco = '';
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid']) {
    if (!/^[\w\-.~ %+]*$/.test(d[k])) d[k] = '';
  }
  d.telefone = digits;
  return { data: d, errors };
}

async function toWebhook(lead, env) {
  const url = new URL(env.LEAD_WEBHOOK_URL);
  if (url.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(url.hostname)) throw new Error('LEAD_WEBHOOK_URL precisa ser https');
  const body = { token: env.LEAD_WEBHOOK_TOKEN || '' };
  for (const [k, v] of Object.entries(lead)) body[k] = typeof v === 'string' ? sheetSafe(v) : v;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'follow', // o Apps Script do Google responde com redirecionamento
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`webhook respondeu ${res.status}`);
  // O Apps Script sempre responde 200: confere o corpo para detectar token errado.
  if ((res.headers.get('content-type') || '').includes('json')) {
    const out = await res.json().catch(() => ({}));
    if (out && out.ok === false) throw new Error(`webhook recusou: ${out.erro || 'sem detalhe'}`);
  }
}

async function toEmail(lead, env) {
  const lines = [
    `Nome: ${lead.nome}`,
    `WhatsApp/telefone: ${lead.telefone}`,
    `Cidade do projeto: ${lead.cidade}`,
    `Tipo de espaço: ${lead.tipo}`,
    `Interesse: ${lead.servico || 'não informado'}`,
    `Sobre o espaço: ${lead.mensagem || '—'}`,
    '',
    `Origem: ${[lead.utm_source, lead.utm_medium, lead.utm_campaign].filter(Boolean).join(' / ') || 'acesso direto'}`,
    `Recebido em: ${lead.recebido_em}`,
  ];
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.LEAD_EMAIL_FROM,
      to: env.LEAD_EMAIL_TO.split(',').map((s) => s.trim()).filter(Boolean),
      subject: `Novo contato pelo site — ${lead.nome} (${lead.tipo})`,
      text: lines.join('\n'),
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Resend respondeu ${res.status}`);
}

/*
 * ip: endereço do visitante informado pelo adaptador da hospedagem, a partir
 * de uma fonte confiável (cabeçalho que a própria plataforma sobrescreve).
 */
export async function handleLead(req, env = {}, { now = Date.now(), log = console, ip = '' } = {}) {
  if (req.method !== 'POST') return json(405, { ok: false }, { Allow: 'POST' });
  if (!originAllowed(req, env)) return json(403, { ok: false });
  if (!(req.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) return json(415, { ok: false });
  if (Number(req.headers.get('content-length') || 0) > MAX_BODY) return json(413, { ok: false });

  const raw = await req.text();
  if (raw.length > MAX_BODY) return json(413, { ok: false });
  let input;
  try { input = JSON.parse(raw); } catch { return json(400, { ok: false }); }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return json(400, { ok: false });

  if (rateLimited(ip || 'desconhecido', now, Number(env.LEAD_RATE_LIMIT) || RATE_LIMIT)) return json(429, { ok: false }, { 'Retry-After': '600' });

  // Robôs: campo isca preenchido ou envio rápido demais. Responde "ok" sem registrar.
  if (input.website || !(Number(input.elapsed) >= MIN_FILL_MS)) return json(200, { ok: true });

  const { data, errors } = validate(input);
  if (errors.length) return json(422, { ok: false, errors });

  const lead = { recebido_em: new Date(now).toISOString(), ...data };
  if (env.LEAD_DEV_SINK) { log.info('[lead — modo desenvolvimento]', lead); return json(200, { ok: true }); }
  const jobs = [];
  if (env.LEAD_WEBHOOK_URL) jobs.push(toWebhook(lead, env));
  if (env.RESEND_API_KEY && env.LEAD_EMAIL_TO && env.LEAD_EMAIL_FROM) jobs.push(toEmail(lead, env));
  if (!jobs.length) { log.error('[lead] nenhum destino configurado (LEAD_WEBHOOK_URL / RESEND_API_KEY)'); return json(500, { ok: false }); }

  const results = await Promise.allSettled(jobs);
  const failed = results.filter((r) => r.status === 'rejected');
  failed.forEach((r) => log.error('[lead] falha no destino:', r.reason && r.reason.message));
  if (failed.length === results.length) return json(502, { ok: false });
  return json(200, { ok: true });
}
