/*
 * Testes de ponta a ponta da landing page.
 * Executar: npm test   (requer as dependências de desenvolvimento: npm install)
 *
 * Sobe o servidor local com os mesmos cabeçalhos de produção (_headers) e
 * verifica segurança, links, funções e responsividade em vários tamanhos de tela.
 */
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { start, parseHeadersFile } from '../scripts/serve.mjs';
import { handleLead, sheetSafe } from '../lib/lead.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.env.TEST_PORT || 4199);
const BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = join(ROOT, 'test-results');
const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');

let server;
let browser;

/* Webhook falso (faz o papel da planilha Google) para conferir o que chega. */
const HOOK_PORT = PORT - 1;
const HOOK_URL = `http://127.0.0.1:${HOOK_PORT}/hook`;
const received = [];
let hook;
const LEAD_ENV = { LEAD_WEBHOOK_URL: HOOK_URL, LEAD_WEBHOOK_TOKEN: 'segredo-de-teste', LEAD_RATE_LIMIT: '100' };

before(async () => {
  hook = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const data = JSON.parse(body);
      received.push(data);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: data.token === 'segredo-de-teste', erro: data.token === 'segredo-de-teste' ? undefined : 'nao autorizado' }));
    });
  });
  await new Promise((ok) => hook.listen(HOOK_PORT, '127.0.0.1', ok));
  server = await start(PORT, { env: LEAD_ENV });
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  mkdirSync(SHOTS, { recursive: true });
});
after(async () => {
  await browser?.close();
  await new Promise((ok) => server?.close(ok));
  await new Promise((ok) => hook?.close(ok));
});

const MOBILE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1440, height: 900 } };

/* Abre a página coletando erros de console, exceções e requisições externas. */
async function open(url = '/', opts = {}, { configPatch, bypassCSP = false } = {}) {
  const ctx = await browser.newContext({ deviceScaleFactor: 1, bypassCSP, ...opts });
  const page = await ctx.newPage();
  const issues = [];
  const external = [];
  page.on('console', (m) => { if (m.type() === 'error') issues.push('console: ' + m.text()); });
  page.on('pageerror', (e) => issues.push('pageerror: ' + e.message));
  page.on('dialog', (d) => { issues.push('dialog: ' + d.message()); d.dismiss(); });
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) external.push(r.url()); });
  await page.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (r) => r.fulfill({ status: 200, contentType: 'text/plain', body: 'whatsapp' }));
  if (configPatch) {
    await page.route(`${BASE}/assets/js/config.js`, async (route) => {
      const res = await route.fetch();
      let body = await res.text();
      body = configPatch(body);
      await route.fulfill({ response: res, body });
    });
  }
  await page.goto(BASE + url, { waitUntil: 'networkidle' });
  return { ctx, page, issues, external };
}

async function scrollThrough(page) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= h; y += 800) {
    await page.evaluate((yy) => window.scrollTo(0, yy), y);
    await page.waitForTimeout(30);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function waitFor(fn, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return; await new Promise((r) => setTimeout(r, 50)); }
  assert.fail('condição não atendida a tempo');
}

const decodeWa = (href) => decodeURIComponent(new URL(href).searchParams.get('text') || '');

/* ------------------------------------------------------------------------ */
describe('Configuração de segurança', () => {
  const headersFile = parseHeadersFile(readFileSync(join(ROOT, '_headers'), 'utf8'));
  const global = Object.fromEntries(headersFile.find((r) => r.pattern === '/*').headers);
  const vercel = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8'));
  const vercelGlobal = Object.fromEntries(vercel.headers.find((h) => h.source === '/(.*)').headers.map((h) => [h.key, h.value]));
  const htaccess = readFileSync(join(ROOT, '.htaccess'), 'utf8');

  const REQUIRED = ['Content-Security-Policy', 'Strict-Transport-Security', 'X-Content-Type-Options', 'X-Frame-Options',
    'Referrer-Policy', 'Permissions-Policy', 'Cross-Origin-Opener-Policy', 'Cross-Origin-Resource-Policy'];

  test('os três arquivos de hospedagem definem os mesmos cabeçalhos', () => {
    for (const name of REQUIRED) {
      assert.ok(global[name], `_headers sem ${name}`);
      assert.equal(vercelGlobal[name], global[name], `vercel.json difere em ${name}`);
      assert.ok(htaccess.includes(`Header always set ${name} "${global[name]}"`), `.htaccess difere em ${name}`);
    }
  });

  test('CSP restritiva: só origens explícitas, sem inline e sem eval', () => {
    const csp = global['Content-Security-Policy'];
    const dir = Object.fromEntries(csp.split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
    assert.deepEqual(dir['default-src'], ["'self'"]);
    assert.deepEqual(dir['object-src'], ["'none'"]);
    assert.deepEqual(dir['frame-ancestors'], ["'none'"]);
    assert.deepEqual(dir['base-uri'], ["'self'"]);
    // scripts: apenas o próprio site e, se o rastreamento for ativado, hosts https exatos
    for (const src of dir['script-src']) assert.match(src, /^('self'|https:\/\/[a-z0-9.-]+)$/, `script-src inseguro: ${src}`);
    assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval|unsafe-hashes|(^|\s)\*(\s|;|$)|\bhttp:|\bdata:[^;]*script/);
  });

  test('HTML sem scripts inline, estilos inline ou handlers on*', () => {
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    for (const [, attrs, body] of scripts) {
      if (/type="application\/ld\+json"/.test(attrs)) { JSON.parse(body); continue; }
      assert.match(attrs, /src="assets\/js\/[\w-]+\.js"/, 'script sem src local');
      assert.equal(body.trim(), '', 'script inline encontrado');
    }
    assert.doesNotMatch(html, /\sstyle="/, 'atributo style inline');
    assert.doesNotMatch(html, /\son[a-z]+="/i, 'handler on* inline');
    assert.doesNotMatch(html, /javascript:/i);
  });

  test('links externos com target=_blank usam rel="noopener noreferrer"', () => {
    for (const [tag] of html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)) {
      assert.match(tag, /rel="noopener noreferrer"/, tag);
    }
  });

  test('todas as imagens têm alt, largura e altura; todos os arquivos locais existem', () => {
    for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
      assert.match(tag, /\salt="/, tag);
      if (!tag.includes('id="lb-img"')) assert.match(tag, /width="\d+" height="\d+"/, tag);
    }
    for (const [, path] of html.matchAll(/\s(?:src|href)="((?!https?:|#|data:|mailto:)[^"#?]+)"/g)) {
      assert.ok(!path.startsWith('/'), `caminho absoluto quebra fora da raiz do domínio: ${path}`);
      assert.ok(existsSync(join(ROOT, path)), `arquivo ausente: ${path}`);
    }
  });
});

/* ------------------------------------------------------------------------ */
describe('Servidor e cabeçalhos HTTP', () => {
  test('página principal responde com os cabeçalhos de segurança', async () => {
    const res = await fetch(BASE + '/');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(res.headers.get('permissions-policy'));
  });

  test('arquivos internos e tentativas de path traversal não são servidos', async () => {
    for (const p of ['/lib/lead.js', '/functions/api/lead.js', '/docs/planilha-google-apps-script.gs', '/package.json', '/tests/site.test.mjs', '/scripts/serve.mjs', '/.git/config', '/.htaccess', '/_headers', '/%2e%2e/%2e%2e/etc/passwd', '/..%2f..%2fetc/passwd']) {
      const res = await fetch(BASE + p);
      assert.equal(res.status, 404, p);
      assert.doesNotMatch(await res.text(), /root:|"devDependencies"/, p);
    }
  });

  test('métodos diferentes de GET/HEAD são recusados', async () => {
    const res = await fetch(BASE + '/', { method: 'POST', body: 'x' });
    assert.equal(res.status, 405);
  });
});

/* ------------------------------------------------------------------------ */
describe('Responsividade, erros e recursos', () => {
  const sizes = [
    ['320x568 (iPhone SE 1ª)', { width: 320, height: 568 }, true],
    ['375x667 (iPhone SE)', { width: 375, height: 667 }, true],
    ['390x844 (iPhone 14)', { width: 390, height: 844 }, true],
    ['412x915 (Android)', { width: 412, height: 915 }, true],
    ['768x1024 (tablet)', { width: 768, height: 1024 }, true],
    ['1024x768 (tablet deitado)', { width: 1024, height: 768 }, false],
    ['1440x900 (notebook)', { width: 1440, height: 900 }, false],
    ['1920x1080 (desktop)', { width: 1920, height: 1080 }, false],
  ];
  for (const [label, viewport, touch] of sizes) {
    test(`${label}: sem erros, sem rolagem lateral, imagens carregadas`, async () => {
      const { ctx, page, issues, external } = await open('/', { viewport, isMobile: touch, hasTouch: touch });
      await scrollThrough(page);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 0, `rolagem horizontal de ${overflow}px`);
      const broken = await page.$$eval('img', (imgs) => imgs.filter((i) => i.id !== 'lb-img' && i.offsetParent && !(i.complete && i.naturalWidth > 0)).map((i) => i.src));
      assert.deepEqual(broken, []);
      // alvos de toque confortáveis nos CTAs principais
      const small = await page.$$eval('.btn, .filters__btn, .menu-toggle', (els) => els.filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim()));
      assert.deepEqual(small, []);
      assert.deepEqual(issues, []);
      assert.deepEqual(external, [], 'nenhuma requisição a terceiros sem consentimento');
      await page.screenshot({ path: join(SHOTS, `tela-${viewport.width}x${viewport.height}.png`) });
      await ctx.close();
    });
  }

  test('âncoras internas apontam para seções existentes', async () => {
    const { ctx, page } = await open('/', DESKTOP);
    const missing = await page.$$eval('a[href^="#"]', (as) => as.map((a) => a.getAttribute('href')).filter((h) => h.length > 1 && !document.getElementById(h.slice(1))));
    assert.deepEqual(missing, []);
    await ctx.close();
  });

  test('páginas de privacidade e 404 carregam sem erros', async () => {
    for (const p of ['/privacidade.html', '/nao-existe']) {
      const { ctx, issues, page } = await open(p, MOBILE);
      // a própria 404 responde com status 404 (esperado); qualquer outro erro falha o teste
      assert.deepEqual(issues.filter((i) => !(p === '/nao-existe' && /status of 404/.test(i))), [], p);
      assert.ok(await page.locator('h1').isVisible(), p);
      await ctx.close();
    }
  });

  test('aberta direto do arquivo (duplo clique): estilos, fontes, imagens e scripts carregam', async () => {
    const ctx = await browser.newContext({ ...MOBILE, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('file://' + join(ROOT, 'index.html'), { waitUntil: 'load' });
    await scrollThrough(page);
    await page.waitForTimeout(300);
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    assert.equal(bg, 'rgb(246, 243, 236)', 'CSS não aplicado');
    const font = await page.evaluate(() => document.fonts.check('300 40px "Cormorant Garamond"'));
    assert.ok(font, 'fonte não carregada');
    const broken = await page.$$eval('img', (imgs) => imgs.filter((i) => i.id !== 'lb-img' && i.offsetParent && !(i.complete && i.naturalWidth > 0)).map((i) => i.src));
    assert.deepEqual(broken, []);
    assert.ok(await page.evaluate(() => document.documentElement.classList.contains('reveal-ready')), 'JavaScript não executou');
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  test('sem JavaScript: conteúdo visível, links de WhatsApp funcionais, envio do formulário bloqueado', async () => {
    const { ctx, page } = await open('/', { ...MOBILE, javaScriptEnabled: false });
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('reveal-ready')), false);
    const href = await page.getAttribute('.hero a[data-wa]', 'href');
    assert.match(href, /^https:\/\/wa\.me\/\?text=/);
    assert.ok(await page.locator('#lead-form button[type=submit]').isDisabled());
    await ctx.close();
  });
});

/* ------------------------------------------------------------------------ */
describe('WhatsApp e campanhas', () => {
  test('todos os botões de WhatsApp geram links válidos com mensagem', async () => {
    const { ctx, page, issues } = await open('/', DESKTOP);
    const hrefs = await page.$$eval('a[data-wa]', (as) => as.map((a) => a.href));
    assert.ok(hrefs.length >= 12, `apenas ${hrefs.length} links`);
    for (const h of hrefs) {
      assert.match(h, /^https:\/\/wa\.me\/\?text=/);
      assert.match(decodeWa(h), /B3 Paisagismo \| Neto Mundim/);
    }
    const rural = await page.getAttribute('[data-wa-placement="servico-rural"]', 'href');
    assert.match(decodeWa(rural), /fazenda/);
    assert.deepEqual(issues, []);
    await ctx.close();
  });

  test('com número configurado, os links usam o número do escritório', async () => {
    const { ctx, page } = await open('/', MOBILE, { configPatch: (s) => s.replace("whatsappNumber: ''", "whatsappNumber: '5534999990000'") });
    const hrefs = await page.$$eval('a[data-wa]', (as) => as.map((a) => a.href));
    for (const h of hrefs) assert.match(h, /^https:\/\/wa\.me\/5534999990000\?text=/);
    await ctx.close();
  });

  test('número malformado é ignorado (sem injeção na URL)', async () => {
    const { ctx, page } = await open('/', MOBILE, { configPatch: (s) => s.replace("whatsappNumber: ''", "whatsappNumber: '55/../evil?x='") });
    const href = await page.getAttribute('.hero a[data-wa]', 'href');
    assert.match(href, /^https:\/\/wa\.me\/\?text=/);
    await ctx.close();
  });

  test('UTM de anúncio entra como referência na mensagem e persiste na sessão', async () => {
    const { ctx, page } = await open('/?utm_source=instagram&utm_medium=cpc&utm_campaign=verao', MOBILE);
    assert.match(decodeWa(await page.getAttribute('.hero a[data-wa]', 'href')), /\(ref\.: instagram \/ verao\)$/);
    await page.goto(BASE + '/');
    assert.match(decodeWa(await page.getAttribute('.hero a[data-wa]', 'href')), /\(ref\.: instagram \/ verao\)$/);
    await ctx.close();
  });

  test('parâmetros maliciosos na URL são descartados', async () => {
    const { ctx, page, issues } = await open('/?utm_source=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E&foco=%3Cscript%3E', MOBILE);
    assert.doesNotMatch(decodeWa(await page.getAttribute('.hero a[data-wa]', 'href')), /ref\.|<img/);
    assert.equal(await page.textContent('#hero-kicker'), 'Paisagismo autoral · Desde 2011');
    assert.deepEqual(issues, []);
    await ctx.close();
  });

  test('link do Google Meu Negócio: oculto sem URL, exibido com URL https, ignorado se inválido', async () => {
    let r = await open('/', DESKTOP);
    assert.equal(await r.page.locator('[data-config-show="googleBusinessUrl"]').first().isVisible(), false);
    await r.ctx.close();
    r = await open('/', DESKTOP, { configPatch: (s) => s.replace("googleBusinessUrl: ''", "googleBusinessUrl: 'https://g.page/r/teste/review'") });
    const links = await r.page.$$eval('a[data-config-href="googleBusinessUrl"]', (as) => as.map((a) => [a.href, !!a.offsetParent]));
    assert.equal(links.length, 2);
    for (const [href] of links) assert.equal(href, 'https://g.page/r/teste/review');
    assert.ok(await r.page.locator('#contato [data-config-show="googleBusinessUrl"]').isVisible());
    await r.ctx.close();
    r = await open('/', DESKTOP, { configPatch: (s) => s.replace("googleBusinessUrl: ''", "googleBusinessUrl: 'javascript:alert(1)'") });
    assert.equal(await r.page.locator('#contato [data-config-show="googleBusinessUrl"]').isVisible(), false);
    assert.doesNotMatch(await r.page.getAttribute('#contato a[data-config-href]', 'href'), /javascript/);
    await r.ctx.close();
  });

  test('?foco=rural adapta o topo, a mensagem e o formulário', async () => {
    const { ctx, page } = await open('/?foco=rural', MOBILE);
    assert.match(await page.textContent('#hero-kicker'), /fazendas e propriedades rurais/);
    assert.match(decodeWa(await page.getAttribute('.hero a[data-wa]', 'href')), /fazenda/);
    assert.equal(await page.inputValue('#f-tipo'), 'Fazenda ou propriedade rural');
    assert.ok(await page.isChecked('input[name="servico"][value="Projeto completo de paisagismo"]'));
    await ctx.close();
  });
});

/* ------------------------------------------------------------------------ */
describe('Navegação', () => {
  test('menu mobile abre, prende o foco, fecha com Esc e ao escolher um link', async () => {
    const { ctx, page, issues } = await open('/', MOBILE);
    const toggle = page.locator('#menu-toggle');
    await toggle.click();
    await page.waitForTimeout(500);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.ok(await page.locator('#menu').isVisible());
    assert.equal(await page.getAttribute('#conteudo', 'inert'), '');
    assert.equal(await page.evaluate(() => document.activeElement.closest('#menu') !== null), true);
    await page.screenshot({ path: join(SHOTS, 'menu-mobile.png') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.ok(await page.locator('#menu').isHidden());
    assert.equal(await page.evaluate(() => document.activeElement.id), 'menu-toggle');

    await toggle.click();
    await page.waitForTimeout(300);
    await page.click('#menu a[href="#projetos"]');
    await page.waitForTimeout(900);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(new URL(page.url()).hash, '#projetos');
    const top = await page.evaluate(() => document.getElementById('projetos').getBoundingClientRect().top);
    assert.ok(Math.abs(top) < 120, `seção não alinhada (${top}px)`);
    assert.deepEqual(issues, []);
    await ctx.close();
  });

  test('cabeçalho fica sólido após o topo e o botão flutuante aparece/some', async () => {
    const { ctx, page } = await open('/', MOBILE);
    const float = page.locator('#wa-float');
    assert.equal(await float.evaluate((e) => e.classList.contains('is-visible')), false);
    await page.evaluate(() => document.getElementById('escritorio').scrollIntoView({ behavior: 'instant' }));
    await page.waitForTimeout(600);
    assert.ok(await page.locator('#site-header').evaluate((e) => e.classList.contains('is-solid')));
    assert.ok(await float.evaluate((e) => e.classList.contains('is-visible')));
    await page.evaluate(() => document.getElementById('contato').scrollIntoView({ behavior: 'instant' }));
    await page.waitForTimeout(600);
    assert.equal(await float.evaluate((e) => e.classList.contains('is-visible')), false);
    await ctx.close();
  });
});

/* ------------------------------------------------------------------------ */
describe('Portfólio', () => {
  test('filtros por categoria exibem só os projetos correspondentes', async () => {
    const { ctx, page } = await open('/', DESKTOP);
    const visible = () => page.$$eval('.work', (ws) => ws.filter((w) => !w.hidden).map((w) => w.dataset.cat));
    assert.equal((await visible()).length, 8);
    await page.click('[data-filter="rural"]');
    assert.deepEqual(await visible(), ['rural', 'rural']);
    assert.equal(await page.getAttribute('[data-filter="rural"]', 'aria-pressed'), 'true');
    await page.click('[data-filter="corporativo"]');
    assert.deepEqual(await visible(), ['corporativo', 'corporativo', 'corporativo']);
    await page.click('[data-filter="todos"]');
    assert.equal((await visible()).length, 8);
    assert.equal(await page.isVisible('#works-more'), false, 'botão "ver mais" não aparece no desktop');
    await ctx.close();
  });

  test('no celular mostra 4 projetos e o botão "Ver mais" revela o restante', async () => {
    const { ctx, page } = await open('/', MOBILE);
    const shown = () => page.$$eval('.work', (ws) => ws.filter((w) => w.offsetParent).length);
    assert.equal(await shown(), 4);
    assert.equal(await page.textContent('#works-more'), 'Ver mais 4 projetos');
    await page.click('#works-more');
    assert.equal(await shown(), 8);
    assert.equal(await page.isVisible('#works-more'), false);
    await page.click('[data-filter="residencial"]');
    assert.equal(await shown(), 2);
    assert.equal(await page.isVisible('#works-more'), false);
    await ctx.close();
  });

  test('lightbox abre, navega por teclado e toque, fecha e devolve o foco', async () => {
    const { ctx, page, issues } = await open('/', DESKTOP);
    const titles = await page.$$eval('.work__title', (t) => t.map((x) => x.textContent));
    await page.click('.work >> nth=0 >> .work__open');
    const dialog = page.locator('#lightbox');
    assert.ok(await dialog.isVisible());
    assert.equal(await page.textContent('#lb-title'), titles[0]);
    assert.equal(await page.textContent('#lb-count'), '01 / 08');
    assert.match(decodeWa(await page.getAttribute('#lb-wa', 'href')), new RegExp(`"${titles[0]}"`));
    await page.waitForTimeout(450);
    await page.screenshot({ path: join(SHOTS, 'lightbox-desktop.png') });
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.textContent('#lb-title'), titles[1]);
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.textContent('#lb-title'), titles[titles.length - 1]);
    await page.click('#lb-next');
    assert.equal(await page.textContent('#lb-title'), titles[0]);
    await page.keyboard.press('Escape');
    assert.equal(await dialog.isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains('work__open')), true);
    assert.deepEqual(issues, []);
    await ctx.close();
  });

  test('lightbox no celular: deslizar troca de projeto', async () => {
    const { ctx, page } = await open('/', MOBILE);
    const titles = await page.$$eval('.work__title', (t) => t.map((x) => x.textContent));
    await page.click('.work >> nth=0 >> .work__open');
    const box = await page.locator('#lb-stage').boundingBox();
    const y = box.y + box.height / 2;
    await page.locator('#lb-stage').dispatchEvent('pointerdown', { clientX: box.x + box.width * 0.8, clientY: y, pointerType: 'touch' });
    await page.locator('#lb-stage').dispatchEvent('pointerup', { clientX: box.x + box.width * 0.2, clientY: y + 5, pointerType: 'touch' });
    assert.equal(await page.textContent('#lb-title'), titles[1]);
    // nenhum controle do lightbox pode se sobrepor ao botão de WhatsApp
    const wa = await page.locator('#lb-wa').boundingBox();
    for (const id of ['#lb-prev', '#lb-next', '#lb-close']) {
      const b = await page.locator(id).boundingBox();
      const overlap = b.x < wa.x + wa.width && b.x + b.width > wa.x && b.y < wa.y + wa.height && b.y + b.height > wa.y;
      assert.equal(overlap, false, `${id} sobrepõe o botão de WhatsApp`);
    }
    await page.waitForTimeout(450);
    await page.screenshot({ path: join(SHOTS, 'lightbox-mobile.png') });
    await page.click('#lb-close');
    assert.equal(await page.locator('#lightbox').isVisible(), false);
    await ctx.close();
  });

  test('comparador antes/depois responde ao teclado e ao arraste', async () => {
    const { ctx, page } = await open('/', DESKTOP, {});
    const ba = page.locator('[data-ba]');
    await ba.scrollIntoViewIfNeeded();
    await page.waitForTimeout(2300); // aguarda a animação de dica terminar
    const pos = () => ba.evaluate((e) => parseFloat(e.style.getPropertyValue('--pos')));
    await page.focus('.ba__range');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    assert.equal(await pos(), 52);
    const box = await ba.boundingBox();
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.25, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    assert.ok(Math.abs((await pos()) - 25) < 1.5, `posição ${await pos()}`);
    await ctx.close();
  });
});

/* ------------------------------------------------------------------------ */
describe('Formulário de orçamento', () => {
  async function stubOpen(page) {
    await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
  }

  test('valida campos obrigatórios com mensagens acessíveis', async () => {
    const { ctx, page } = await open('/', DESKTOP);
    await stubOpen(page);
    await page.waitForTimeout(1600);
    await page.click('#lead-form button[type=submit]');
    assert.equal(await page.getAttribute('#f-nome', 'aria-invalid'), 'true');
    assert.equal(await page.getAttribute('#f-telefone', 'aria-invalid'), 'true');
    assert.equal(await page.getAttribute('#f-cidade', 'aria-invalid'), 'true');
    assert.equal(await page.getAttribute('#f-tipo', 'aria-invalid'), 'true');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'f-nome');
    assert.equal(await page.textContent('#f-nome-err'), 'Informe seu nome.');
    assert.deepEqual(await page.evaluate(() => window.__opened), []);
    await page.fill('#f-nome', '<img src=x onerror=alert(1)>');
    await page.click('#lead-form button[type=submit]');
    assert.equal(await page.textContent('#f-nome-err'), 'Use apenas letras no nome.');
    await page.fill('#f-telefone', '9999');
    await page.click('#lead-form button[type=submit]');
    assert.equal(await page.textContent('#f-telefone-err'), 'Confira o número com DDD.');
    await page.locator('#contato').screenshot({ path: join(SHOTS, 'formulario-erros.png') });
    await ctx.close();
  });

  test('envio no desktop abre o WhatsApp com a mensagem completa (uma única vez)', async () => {
    const { ctx, page, issues } = await open('/?utm_source=google&utm_campaign=fazendas', DESKTOP, {
      configPatch: (s) => s.replace("whatsappNumber: ''", "whatsappNumber: '5534999990000'"),
    });
    await stubOpen(page);
    const events = [];
    await page.exposeFunction('__ev', (e) => events.push(e));
    await page.evaluate(() => document.addEventListener('b3:track', (e) => window.__ev(e.detail)));
    await page.waitForTimeout(1600);
    await page.fill('#f-nome', 'Maria José da Silva');
    await page.fill('#f-telefone', '(34) 99999-1234');
    await page.fill('#f-cidade', 'Uberlândia');
    await page.selectOption('#f-tipo', 'Residência');
    await page.check('input[name="servico"][value="Execução e implantação"]', { force: true });
    await page.fill('#f-msg', 'Área de 800 m² <script>alert(1)</script>\nCom piscina.');
    await page.click('#lead-form button[type=submit]');
    await page.click('#lead-form button[type=submit]'); // duplo clique não pode abrir duas abas
    const opened = await page.evaluate(() => window.__opened);
    assert.equal(opened.length, 1);
    assert.match(opened[0], /^https:\/\/wa\.me\/5534999990000\?text=/);
    const text = decodeWa(opened[0]);
    assert.match(text, /\*Nome:\* Maria José da Silva/);
    assert.match(text, /\*Cidade do projeto:\* Uberlândia/);
    assert.match(text, /\*Tipo de espaço:\* Residência/);
    assert.match(text, /\*Interesse:\* Execução e implantação/);
    assert.match(text, /\*Sobre o espaço:\* Área de 800 m² <script>alert\(1\)<\/script>\nCom piscina\./);
    assert.match(text, /\(ref\.: google \/ fazendas\)$/);
    assert.match(await page.textContent('#form-status'), /Abrimos o WhatsApp/);
    assert.equal(await page.$$eval('#form-status script, #form-status img', (n) => n.length), 0);
    assert.ok(events.some((e) => e.event === 'generate_lead' && e.tipo === 'Residência'));
    // o lead também chega à planilha (webhook), com origem da campanha e sem fórmulas
    await waitFor(() => received.find((r) => r.nome === 'Maria José da Silva'));
    const lead = received.find((r) => r.nome === 'Maria José da Silva');
    assert.equal(lead.token, 'segredo-de-teste');
    assert.equal(lead.telefone, '34999991234');
    assert.equal(lead.cidade, 'Uberlândia');
    assert.equal(lead.servico, 'Execução e implantação');
    assert.equal(lead.utm_source, 'google');
    assert.equal(lead.utm_campaign, 'fazendas');
    assert.match(lead.recebido_em, /^\d{4}-\d\d-\d\dT/);
    assert.equal(received.filter((r) => r.nome === 'Maria José da Silva').length, 1, 'lead duplicado');
    assert.deepEqual(issues, []);
    await page.locator('#contato').screenshot({ path: join(SHOTS, 'formulario-enviado.png') });
    await ctx.close();
  });

  test('envio no celular navega direto para o WhatsApp', async () => {
    const { ctx, page } = await open('/', MOBILE);
    await page.waitForTimeout(1600);
    await page.fill('#f-nome', 'João');
    await page.fill('#f-telefone', '34 98888-7777');
    await page.fill('#f-cidade', 'Patrocínio');
    await page.selectOption('#f-tipo', 'Fazenda ou propriedade rural');
    const nav = page.waitForRequest(/^https:\/\/wa\.me\//);
    await page.click('#lead-form button[type=submit]');
    const req = await nav;
    assert.match(decodeWa(req.url()), /\*Tipo de espaço:\* Fazenda ou propriedade rural/);
    // keepalive: o lead é registrado mesmo com a página indo para o WhatsApp
    await waitFor(() => received.find((r) => r.nome === 'João'));
    assert.equal(received.find((r) => r.nome === 'João').telefone, '34988887777');
    await ctx.close();
  });

  test('robôs (campo isca preenchido) não geram contato', async () => {
    const { ctx, page } = await open('/', DESKTOP);
    await stubOpen(page);
    await page.waitForTimeout(1600);
    await page.fill('#f-nome', 'Bot');
    await page.fill('#f-telefone', '34999990000');
    await page.fill('#f-cidade', 'X');
    await page.selectOption('#f-tipo', 'Outro');
    await page.evaluate(() => { document.getElementById('f-site').value = 'http://spam.example'; });
    await page.click('#lead-form button[type=submit]');
    assert.deepEqual(await page.evaluate(() => window.__opened), []);
    await page.waitForTimeout(300);
    assert.equal(received.some((r) => r.nome === 'Bot'), false);
    await ctx.close();
  });
});

/* ------------------------------------------------------------------------ */
describe('Registro de leads (servidor /api/lead)', () => {
  const SITE = 'https://b3.example';
  const silent = { info() {}, error() {} };
  const valid = (extra = {}) => ({
    nome: 'Ana Paula', telefone: '(34) 3333-4444', cidade: 'Monte Carmelo', tipo: 'Condomínio ou empreendimento',
    servico: 'Consultoria especializada', mensagem: 'Área comum', elapsed: 5000, ...extra,
  });
  function req(body, { origin = SITE, type = 'application/json', method = 'POST' } = {}) {
    const headers = { 'content-type': type };
    if (origin) headers.origin = origin;
    return new Request(SITE + '/api/lead', { method, headers, body: method === 'GET' ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
  }
  const call = (body, opts, env = LEAD_ENV, ip = '10.0.0.1') => handleLead(req(body, opts), env, { log: silent, ip });

  test('lead válido é normalizado e entregue com o segredo', async () => {
    const before = received.length;
    const res = await call(valid({ nome: '  Ana   Paula ', utm_source: 'meta', utm_campaign: 'condominios' }));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const lead = received[before];
    assert.equal(lead.nome, 'Ana Paula');
    assert.equal(lead.telefone, '3433334444');
    assert.equal(lead.token, 'segredo-de-teste');
    assert.equal(lead.utm_source, 'meta');
  });

  test('textos que viram fórmula na planilha são neutralizados', async () => {
    const before = received.length;
    await call(valid({ cidade: '=HYPERLINK("http://golpe.example","clique")', mensagem: '+cmd|calc', utm_source: '=x' }));
    const lead = received[before];
    assert.equal(lead.cidade, `'=HYPERLINK("http://golpe.example","clique")`);
    assert.equal(lead.mensagem, "'+cmd|calc");
    assert.equal(lead.utm_source, '', 'UTM com caracteres inválidos é descartado');
    assert.equal(sheetSafe('@SUM(A1)'), "'@SUM(A1)");
    assert.equal(sheetSafe('Uberlândia'), 'Uberlândia');
  });

  test('origem estranha, sem origem, tipo de conteúdo ou método errados são recusados', async () => {
    assert.equal((await call(valid(), { origin: 'https://site-falso.example' })).status, 403);
    assert.equal((await call(valid(), { origin: '' })).status, 403);
    assert.equal((await call(valid(), { type: 'text/plain' })).status, 415);
    assert.equal((await call(valid(), { method: 'GET' })).status, 405);
    const env = { ...LEAD_ENV, ALLOWED_ORIGINS: 'https://www.b3.example' };
    assert.equal((await call(valid(), {}, env)).status, 403);
    assert.equal((await call(valid(), { origin: 'https://www.b3.example' }, env)).status, 200);
  });

  test('corpo inválido ou grande demais é recusado', async () => {
    assert.equal((await call('{nao é json')).status, 400);
    assert.equal((await call('[1,2]')).status, 400);
    assert.equal((await call(valid({ mensagem: 'x'.repeat(5000) }))).status, 413);
  });

  test('campos fora do padrão retornam 422 sem registrar', async () => {
    const before = received.length;
    const res = await call(valid({ telefone: '123', tipo: '<script>', servico: 'Outra coisa' }));
    assert.equal(res.status, 422);
    assert.deepEqual((await res.json()).errors, ['telefone', 'tipo', 'servico']);
    assert.equal(received.length, before);
  });

  test('robôs (isca ou envio instantâneo) recebem "ok" mas não são registrados', async () => {
    const before = received.length;
    assert.equal((await call(valid({ website: 'http://spam' }))).status, 200);
    assert.equal((await call(valid({ elapsed: 200 }))).status, 200);
    assert.equal((await call(valid({ elapsed: undefined }))).status, 200);
    assert.equal(received.length, before);
  });

  test('limite de envios por IP', async () => {
    const env = { ...LEAD_ENV, LEAD_RATE_LIMIT: '3' };
    const statuses = [];
    for (let i = 0; i < 5; i++) statuses.push((await call(valid(), {}, env, '10.9.9.9')).status);
    assert.deepEqual(statuses, [200, 200, 200, 429, 429]);
    assert.equal((await call(valid(), {}, env, '10.9.9.10')).status, 200, 'outro IP não é afetado');
  });

  test('falhas de configuração não passam despercebidas', async () => {
    assert.equal((await call(valid(), {}, {}, '10.7.0.1')).status, 500, 'sem destino configurado');
    assert.equal((await call(valid(), {}, { ...LEAD_ENV, LEAD_WEBHOOK_TOKEN: 'errado' }, '10.7.0.2')).status, 502, 'segredo errado');
    assert.equal((await call(valid(), {}, { LEAD_WEBHOOK_URL: 'http://planilha.example/hook' }, '10.7.0.3')).status, 502, 'webhook sem https');
  });

  test('pelo servidor do site: POST sem origem é recusado e a rota não aceita GET', async () => {
    assert.equal((await fetch(BASE + '/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(valid()) })).status, 403);
    assert.equal((await fetch(BASE + '/api/lead')).status, 405);
  });
});

/* ------------------------------------------------------------------------ */
describe('Privacidade e medição (LGPD)', () => {
  const withTracking = (s) => s.replace("ga4Id: ''", "ga4Id: 'G-TESTE1234'").replace("metaPixelId: ''", "metaPixelId: '123456789012345'");

  test('sem IDs configurados: nenhum banner e nenhum rastreador', async () => {
    const { ctx, page, external } = await open('/', MOBILE);
    await scrollThrough(page);
    assert.equal(await page.isVisible('#consent'), false);
    assert.equal(await page.isVisible('#consent-reopen'), false);
    assert.deepEqual(external, []);
    await ctx.close();
  });

  test('com IDs: rastreadores só carregam após o aceite e a recusa é respeitada', async () => {
    const { ctx, page, external } = await open('/', MOBILE, { configPatch: withTracking, bypassCSP: true });
    await ctx.route(/googletagmanager|facebook\.net/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    assert.ok(await page.isVisible('#consent'));
    await page.screenshot({ path: join(SHOTS, 'consentimento-mobile.png') });
    assert.deepEqual(external, [], 'nada externo antes do consentimento');
    await page.click('[data-consent="deny"]');
    assert.equal(await page.isVisible('#consent'), false);
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.isVisible('#consent'), false, 'recusa lembrada');
    assert.deepEqual(external, []);

    await page.click('#consent-reopen');
    await page.click('[data-consent="grant"]');
    await page.waitForTimeout(300);
    assert.ok(external.some((u) => u.includes('googletagmanager.com/gtag/js?id=G-TESTE1234')));
    assert.ok(external.some((u) => u.includes('connect.facebook.net')));
    await ctx.close();
  });
});

/* ------------------------------------------------------------------------ */
describe('Acessibilidade (axe-core)', () => {
  for (const [label, opts] of [['celular', MOBILE], ['desktop', DESKTOP]]) {
    test(`sem violações sérias ou críticas — ${label}`, async () => {
      const { ctx, page } = await open('/', { ...opts, reducedMotion: 'reduce' }, { bypassCSP: true });
      await scrollThrough(page);
      await page.addScriptTag({ content: AXE });
      const result = await page.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
      const serious = result.violations.filter((v) => ['serious', 'critical'].includes(v.impact))
        .map((v) => `${v.id}: ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
      assert.deepEqual(serious, []);
      await ctx.close();
    });
  }
});
