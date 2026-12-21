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
lib/lead.js             Registro de leads (validação, anti-spam, planilha / e-mail)
functions/api/lead.js   Adaptador Cloudflare Pages  ┐
netlify/functions/      Adaptador Netlify           ├ todos expõem POST /api/lead
api/lead.js             Adaptador Vercel            ┘
docs/planilha-google-apps-script.gs   Script que grava os leads na Planilha Google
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

Abra `http://127.0.0.1:4173`. Também dá para abrir o `index.html` direto (duplo clique): todos os caminhos são relativos. Nesse modo, porém, os cabeçalhos de segurança e o registro de leads não funcionam, porque dependem de um servidor. Localmente, sem destino configurado, os leads aparecem só no terminal.

```bash
npm test
```

Na primeira vez em uma máquina nova, o Playwright pode pedir o navegador: `npx playwright install chromium`.

---

## Antes de publicar (checklist)

| Item | Onde |
|---|---|
| Número do WhatsApp (formato `5534999998888`) | `assets/js/config.js` → `whatsappNumber` |
| Destino dos leads (planilha e/ou e-mail) | variáveis de ambiente na hospedagem → ver [Registro de leads](#registro-de-leads) |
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

## Registro de leads

Ao enviar o formulário, duas coisas acontecem ao mesmo tempo:
1. o WhatsApp abre com a mensagem pronta (canal principal da conversa);
2. o lead é enviado a `POST /api/lead`, uma função no servidor da hospedagem que o registra na **Planilha Google** e/ou envia por **e-mail**.

Assim o escritório tem o contato (com telefone e origem da campanha) mesmo se a pessoa desistir antes de enviar a mensagem no WhatsApp. O envio usa `keepalive`, então funciona mesmo quando o celular troca de tela para o app.

### Planilha Google (recomendado, gratuito)

Siga as instruções no topo de [`docs/planilha-google-apps-script.gs`](docs/planilha-google-apps-script.gs). São cerca de 5 minutos: criar a planilha, colar o script, publicar e copiar a URL.

### Variáveis de ambiente (no painel da hospedagem; nunca no código)

| Variável | Obrigatória | Para quê |
|---|---|---|
| `LEAD_WEBHOOK_URL` | sim* | URL `/exec` do Apps Script, ou um webhook de CRM, Make ou Zapier (precisa ser https) |
| `LEAD_WEBHOOK_TOKEN` | sim, com a planilha | segredo compartilhado com o Apps Script |
| `RESEND_API_KEY` | não* | envio por e-mail via [Resend](https://resend.com) (plano gratuito) |
| `LEAD_EMAIL_TO` | com e-mail | destinatário(s), separados por vírgula |
| `LEAD_EMAIL_FROM` | com e-mail | remetente de um domínio verificado no Resend |
| `ALLOWED_ORIGINS` | não | origens aceitas (ex.: `https://www.dominio.com.br,https://dominio.com.br`). Sem ela, aceita só o próprio domínio |
| `LEAD_RATE_LIMIT` | não | envios por IP a cada 10 minutos (padrão: 5) |

\* Configure pelo menos um destino. Sem nenhum, a função responde erro e registra o aviso no log da hospedagem.

Para desligar o registro e usar só o WhatsApp, deixe `leadEndpoint: ''` em `assets/js/config.js`.

### Proteções da função
- Aceita apenas `POST` em JSON, vindo do próprio site (verificação de `Origin`), com no máximo 4 KB.
- Valida cada campo (listas fechadas para tipo e interesse, telefone com DDD, nome só com letras) e normaliza os textos.
- **Neutraliza fórmulas** (`=`, `+`, `-`, `@` no início) antes de gravar na planilha, impedindo *CSV/formula injection*. O Apps Script repete essa proteção.
- Anti-spam: campo isca, tempo mínimo de preenchimento e limite por IP (o IP vem de um cabeçalho que a própria plataforma define; o visitante não consegue falsificá-lo). No Cloudflare, uma regra de *Rate Limiting* no painel reforça esse limite.
- Os segredos (token da planilha, chave do Resend) ficam só nas variáveis de ambiente. O navegador nunca os vê.
- O Apps Script recusa envios sem o token correto, e a função trata essa recusa como falha (não "engole" o erro).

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

| Hospedagem | Cabeçalhos de segurança | Registro de leads | Observação |
|---|---|---|---|
| **Cloudflare Pages** (recomendado) | `_headers` | `functions/api/lead.js` | Gratuito, CDN no Brasil, HTTPS automático. Build: nenhum; diretório de saída: `/` |
| **Netlify** | `_headers` | `netlify/functions/lead.mjs` | Gratuito, HTTPS automático. Diretório de publicação: `/` |
| **Vercel** | `vercel.json` | `api/lead.js` | Gratuito, HTTPS automático |
| Apache (Hostinger, Locaweb, HostGator…) | `.htaccess` | ❌ (sem Node) | Use `leadEndpoint: ''` (só WhatsApp) |
| GitHub Pages | ❌ | ❌ | Não recomendado para este projeto |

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
| Dados do usuário | Sem banco de dados no site. O lead vai à planilha/e-mail do escritório por uma função com validação, verificação de origem, limite de envios e neutralização de fórmulas (ver [Registro de leads](#registro-de-leads)). No navegador, entradas são normalizadas e inseridas apenas como texto (`textContent`), nunca como HTML |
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
- **Leads:** o lead chega ao webhook com telefone e UTMs (inclusive no celular, ao trocar para o WhatsApp); fórmulas neutralizadas; recusa de origem estranha, método e conteúdo errados, corpo grande ou inválido; campos fora do padrão; robôs; limite por IP; destino ausente, segredo errado ou webhook sem https.
- **Arquivo local:** a página aberta direto do disco carrega CSS, fontes, imagens e scripts.
- **LGPD:** sem IDs, nenhum banner e nenhum rastreador; com IDs, rastreadores só após aceite e recusa respeitada.
- **Acessibilidade:** axe-core sem violações sérias ou críticas (celular e desktop).
- Página sem JavaScript, Política de Privacidade e 404.

As capturas de tela de cada execução ficam em `test-results/` (ignorada pelo git).
