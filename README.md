# B3 Paisagismo | Neto Mundim — Landing page

Landing page institucional e comercial do escritório **B3 Paisagismo | Neto Mundim**.
Foco: autoridade da marca, portfólio fotográfico e geração de conversas pelo **WhatsApp**.
Preparada para tráfego pago (Google Ads / Meta Ads).

- **Sem dependências em produção.** HTML, CSS e JavaScript puros. Nenhum framework, nenhuma CDN, nenhum script de terceiros sem consentimento.
- **Mobile first.** Testada de 320 px a 1920 px.
- **Segura por padrão.** CSP restritiva, HSTS, bloqueio de iframe e demais cabeçalhos (ver [Segurança](#segurança)).

---

## Estrutura

```
index.html              Página principal
privacidade.html        Política de Privacidade (LGPD)
404.html                Página de erro
assets/
  css/styles.css        Estilos (tokens de cor e tipografia no topo)
  js/config.js          ← CONFIGURAÇÃO: WhatsApp, mensagens, rastreamento, Google
  js/main.js            Interações (menu, galeria, lightbox, antes/depois, formulário…)
  fonts/                Cormorant Garamond + Jost (hospedadas localmente, licença OFL)
  img/placeholder/      Imagens ilustrativas — substituir pelas fotografias reais
  img/og-cover.jpg      Imagem de compartilhamento (WhatsApp, Instagram, Facebook…)
_headers                Cabeçalhos de segurança — Netlify / Cloudflare Pages
vercel.json             Cabeçalhos de segurança — Vercel
.htaccess               Cabeçalhos de segurança — Apache (Hostinger, Locaweb, HostGator…)
scripts/serve.mjs       Servidor local que aplica os mesmos cabeçalhos de produção
tests/site.test.mjs     Testes de ponta a ponta (Playwright + axe-core)
```

## Rodar localmente

Requer Node.js 20 ou superior.

```bash
npm install
```

```bash
npm start
```

Abra `http://127.0.0.1:4173`.

```bash
npm test
```

Na primeira vez em uma máquina nova, o Playwright pode pedir o navegador: `npx playwright install chromium`.

---

## Antes de publicar (checklist)

| Item | Onde |
|---|---|
| Número do WhatsApp (formato `5534999998888`) | `assets/js/config.js` → `whatsappNumber` |
| Domínio definitivo (substituir `SEU-DOMINIO`) | `index.html` (canonical, og:*, JSON-LD), `robots.txt`, `sitemap.xml` |
| Fotografias dos projetos | `assets/img/placeholder/*` → ver [Fotos](#fotografias) |
| Títulos e locais de cada projeto | `index.html`, seção `02 PROJETOS` (cada `<li class="work">`) |
| Imagens de antes/depois | `index.html`, seção `04 ANTES E DEPOIS` |
| Retrato de Neto Mundim | `index.html`, seção `06 NETO MUNDIM` |
| Depoimentos autorizados (ou remover a seção) | `index.html`, seção `08 DEPOIMENTOS` |
| Miniaturas do Instagram | `index.html`, seção `INSTAGRAM` |
| Logotipo oficial (SVG) | `.brand` no cabeçalho de `index.html`, `privacidade.html` e `404.html` |
| Razão social, CNPJ e contato de privacidade | `privacidade.html`, seção 1 |
| Imagem de compartilhamento com foto real | `assets/img/og-cover.jpg` (1200×630) |
| Link do Google Meu Negócio / endereço (opcionais) | `assets/js/config.js` → `googleBusinessUrl`, `address` |

### Fotografias

As fotos são as protagonistas da página. Recomendações:

- **Formato:** JPG ou WebP, perfil sRGB, qualidade 80–85.
- **Larguras:** topo (hero) 2400 px na horizontal; galeria 1600 px; Instagram 800×800 px; retrato 1200 px na vertical.
- **Proporções usadas:** galeria livre (horizontal 4:3 ou 3:2, vertical 3:4); antes/depois devem ter **o mesmo enquadramento e tamanho**.
- Ao trocar uma imagem, atualize `width`, `height` e o texto `alt` (descrição real da foto, que ajuda no Google e na acessibilidade).
- As imagens ilustrativas trazem a marca "IMAGEM ILUSTRATIVA" e somem quando substituídas.

---

## WhatsApp e tráfego pago

### Botões de WhatsApp

Todo link com `data-wa` vira um link `https://wa.me/<número>?text=<mensagem>` gerado a partir do `config.js`.
- Mensagem padrão: apresentação + interesse em projeto de paisagismo.
- Mensagens específicas por serviço (atributo `data-wa-msg`), por projeto (no lightbox: *“Vi o projeto X…”*) e para arquitetos/construtoras.
- **Formulário:** não armazena nada. Monta uma mensagem organizada (nome, cidade, tipo de espaço, interesse e descrição) e abre o WhatsApp do escritório. No celular abre o app direto; no computador, o WhatsApp Web em nova aba.

### Links de anúncio

| Parâmetro | Efeito |
|---|---|
| `?foco=residencial` · `rural` · `corporativo` · `consultoria` | Adapta o texto do topo, a mensagem do WhatsApp e pré-seleciona o formulário (mensagem alinhada ao anúncio = mais conversão). Textos em `config.js → focos`. |
| `utm_source`, `utm_campaign` (+ `utm_medium`, `utm_content`, `utm_term`, `gclid`, `fbclid`) | A origem entra no fim da mensagem como `(ref.: instagram / verao)`, para o escritório saber de qual campanha veio cada conversa. Desative em `appendCampaignRef: false`. |

Exemplo: `https://www.SEU-DOMINIO.com.br/?foco=rural&utm_source=instagram&utm_medium=cpc&utm_campaign=fazendas-jan`

### Eventos de medição

Os eventos são enviados ao `dataLayer` e, com consentimento, ao GA4/Google Ads/Meta Pixel:

| Evento | Quando | Meta Pixel |
|---|---|---|
| `whatsapp_click` (com `placement`: hero, flutuante, servico-rural, galeria…) | clique em qualquer botão de WhatsApp | `Contact` |
| `generate_lead` (com `tipo` e `servico`) | envio válido do formulário | `Lead` (+ conversão do Google Ads, se configurada) |
| `portfolio_filter`, `portfolio_open`, `portfolio_more` | uso da galeria | — |

### Ativando rastreamento (GA4, Google Ads, Meta Pixel)

1. Preencha os IDs em `assets/js/config.js → tracking`.
2. A partir daí aparece o **banner de consentimento (LGPD)**. Os scripts só carregam após o aceite. A escolha fica salva e pode ser revista em "Preferências de cookies", no rodapé.
3. **Atualize a Content-Security-Policy** nos três arquivos (`_headers`, `vercel.json`, `.htaccess`). Sem isso o navegador bloqueia os rastreadores:

```
default-src 'self'; script-src 'self' https://www.googletagmanager.com https://connect.facebook.net; style-src 'self'; img-src 'self' data: https://www.google-analytics.com https://www.googletagmanager.com https://www.google.com https://www.google.com.br https://googleads.g.doubleclick.net https://www.facebook.com; font-src 'self'; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://www.google.com https://googleads.g.doubleclick.net https://www.facebook.com https://connect.facebook.net; media-src 'self'; manifest-src 'self'; worker-src 'none'; frame-src https://td.doubleclick.net https://www.googletagmanager.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests
```

Use apenas as origens das ferramentas que forem de fato ativadas. O Google Tag Manager (GTM) não é recomendado: ele injeta scripts inline e exige afrouxar a CSP.

---

## Publicação

| Hospedagem | Cabeçalhos de segurança | Observação |
|---|---|---|
| **Cloudflare Pages** (recomendado) | `_headers` | Gratuito, CDN no Brasil, HTTPS automático |
| **Netlify** | `_headers` | Gratuito, HTTPS automático |
| **Vercel** | `vercel.json` | Gratuito, HTTPS automático |
| Apache (Hostinger, Locaweb, HostGator…) | `.htaccess` | Requer `mod_headers`, `mod_rewrite` e certificado SSL ativo |
| GitHub Pages | ❌ não suporta cabeçalhos | Não recomendado para este projeto |

Publique a pasta raiz. `node_modules/`, `tests/`, `scripts/`, `package*.json` e `README.md` não precisam ir para o servidor; mesmo se forem, o `.htaccess` e o servidor local bloqueiam o acesso.

Depois de publicar, verifique os cabeçalhos em <https://securityheaders.com> (meta: nota A+). Para incluir o domínio na lista de pré-carregamento de HTTPS, use <https://hstspreload.org>, mas só se **todos** os subdomínios já usarem HTTPS.

---

## Segurança

| Camada | Medida |
|---|---|
| Transporte | HTTPS obrigatório (redirecionamento + HSTS de 2 anos com `includeSubDomains`) |
| Execução de código | CSP sem `unsafe-inline` e sem `unsafe-eval`: só rodam os scripts do próprio domínio. Não há scripts, estilos nem handlers inline no HTML |
| Terceiros | Zero requisições externas por padrão: fontes e imagens são locais. Rastreadores só carregam após consentimento |
| Clickjacking | `frame-ancestors 'none'` + `X-Frame-Options: DENY` |
| Vazamento de dados | `Referrer-Policy: strict-origin-when-cross-origin`; links externos com `rel="noopener noreferrer"`; isolamento `Cross-Origin-Opener/Resource-Policy` |
| APIs do navegador | `Permissions-Policy` desliga câmera, microfone, geolocalização, pagamento, USB etc. |
| Dados do usuário | Nenhum banco de dados nem envio a servidor. O formulário só monta a mensagem do WhatsApp. Entradas são normalizadas, limitadas em tamanho e inseridas apenas como texto (`textContent`), nunca como HTML |
| Parâmetros de URL | UTMs e `foco` passam por lista de caracteres permitidos; valores inválidos são descartados |
| Spam | Campo isca (honeypot), tempo mínimo de preenchimento e bloqueio de envio duplicado |
| Sem JavaScript | O botão de envio fica desativado, para não expor dados na URL; os links de WhatsApp continuam funcionando |
| Arquivos internos | `.htaccess` e o servidor local negam acesso a `.git`, `node_modules`, `tests`, `scripts`, `package.json` etc. |

Por ser um site estático, sem login, banco de dados ou back-end, a superfície de ataque é mínima. O que resta (scripts injetados, iframe malicioso, rebaixamento para HTTP) é coberto pelos cabeçalhos acima.

---

## Testes automatizados

`npm test` sobe o servidor com os cabeçalhos de produção e verifica:

- **Segurança:** cabeçalhos idênticos nos três arquivos de hospedagem; CSP sem inline/eval; HTML sem scripts/estilos inline; `noopener` em links externos; bloqueio de arquivos internos e de *path traversal*; parâmetros maliciosos na URL descartados; número de WhatsApp malformado ignorado.
- **Responsividade:** 8 tamanhos de tela (320 → 1920 px), sem rolagem lateral, sem erros de console, todas as imagens carregadas, alvos de toque ≥ 44 px, nenhuma requisição a terceiros.
- **Funções:** todos os botões de WhatsApp, UTM e `?foco=`, menu mobile (foco, Esc, âncoras), cabeçalho e botão flutuante, filtros, "ver mais" no celular, lightbox (teclado, deslize, foco), antes/depois (teclado e arraste), formulário (validação, mensagem gerada, envio duplo, celular × desktop, honeypot).
- **LGPD:** sem IDs, nenhum banner e nenhum rastreador; com IDs, rastreadores só após aceite e recusa respeitada.
- **Acessibilidade:** axe-core sem violações sérias ou críticas (celular e desktop).
- Página sem JavaScript, Política de Privacidade e 404.

As capturas de tela de cada execução ficam em `test-results/` (ignorada pelo git).
