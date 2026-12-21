/*!
 * B3 Paisagismo | Neto Mundim — interações da landing page
 * Sem dependências. Nenhum dado de usuário é inserido como HTML (só textContent).
 */
(function () {
  'use strict';

  var CFG = window.B3_CONFIG || {};
  var doc = document;
  var root = doc.documentElement;
  var body = doc.body;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var LOADED_AT = Date.now();

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }

  var store = {
    get: function (area, key) { try { return window[area].getItem(key); } catch (e) { return null; } },
    set: function (area, key, val) { try { window[area].setItem(key, val); } catch (e) { /* modo privado */ } },
  };

  /* Limpa texto livre: remove caracteres de controle, normaliza espaços e limita o tamanho. */
  function clean(value, max, keepNewlines) {
    var s = String(value == null ? '' : value);
    if (s.normalize) s = s.normalize('NFC');
    s = s.replace(keepNewlines ? /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g
                               : /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, ' ');
    s = keepNewlines ? s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ');
    return s.trim().slice(0, max);
  }

  function safeHttpsUrl(value) {
    try {
      var u = new URL(String(value));
      return u.protocol === 'https:' ? u.href : '';
    } catch (e) { return ''; }
  }

  /* ------------------------------------------------------------------------
     Atribuição de campanha (UTM) e foco do anúncio
     ------------------------------------------------------------------------ */
  var ATTR_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid', 'foco'];
  var attribution = (function () {
    var saved = {};
    try { saved = JSON.parse(store.get('sessionStorage', 'b3_attr') || '{}') || {}; } catch (e) { saved = {}; }
    var params = new URLSearchParams(window.location.search);
    var fresh = {};
    var hasFresh = false;
    ATTR_KEYS.forEach(function (k) {
      var v = params.get(k);
      if (v && /^[\w\-.~ %+]{1,100}$/.test(v)) { fresh[k] = clean(v, 100); hasFresh = true; }
    });
    var result = hasFresh ? fresh : saved;
    if (hasFresh) store.set('sessionStorage', 'b3_attr', JSON.stringify(fresh));
    return result;
  })();

  var focos = CFG.focos || {};
  var foco = attribution.foco && Object.prototype.hasOwnProperty.call(focos, attribution.foco) ? focos[attribution.foco] : null;

  /* ------------------------------------------------------------------------
     Medição (só carrega rastreadores após consentimento — LGPD)
     ------------------------------------------------------------------------ */
  var T = CFG.tracking || {};
  var ids = {
    ga4: /^G-[A-Z0-9]{4,20}$/.test(T.ga4Id || '') ? T.ga4Id : '',
    ads: /^AW-\d{6,15}$/.test(T.googleAdsId || '') ? T.googleAdsId : '',
    adsLabel: /^[\w-]{4,60}$/.test(T.googleAdsLeadLabel || '') ? T.googleAdsLeadLabel : '',
    meta: /^\d{8,20}$/.test(T.metaPixelId || '') ? T.metaPixelId : '',
  };
  var trackingConfigured = !!(ids.ga4 || ids.ads || ids.meta);
  var trackersLoaded = false;

  function injectScript(src) {
    var s = doc.createElement('script');
    s.async = true;
    s.src = src;
    s.referrerPolicy = 'strict-origin-when-cross-origin';
    doc.head.appendChild(s);
  }

  function loadTrackers() {
    if (trackersLoaded || !trackingConfigured) return;
    trackersLoaded = true;
    if (ids.ga4 || ids.ads) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      if (ids.ga4) window.gtag('config', ids.ga4, { anonymize_ip: true });
      if (ids.ads) window.gtag('config', ids.ads);
      injectScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ids.ga4 || ids.ads));
    }
    if (ids.meta) {
      var n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!window._fbq) window._fbq = n;
      n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
      injectScript('https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', ids.meta);
      window.fbq('track', 'PageView');
    }
  }

  function track(event, params) {
    params = params || {};
    var payload = { event: event };
    Object.keys(params).forEach(function (k) { payload[k] = params[k]; });
    if (attribution.utm_source) payload.utm_source = attribution.utm_source;
    if (attribution.utm_campaign) payload.utm_campaign = attribution.utm_campaign;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(payload);
    try { doc.dispatchEvent(new CustomEvent('b3:track', { detail: payload })); } catch (e) { /* navegadores antigos */ }

    if (!trackersLoaded) return;
    if (typeof window.gtag === 'function') {
      window.gtag('event', event, params);
      if (event === 'generate_lead' && ids.ads && ids.adsLabel) {
        window.gtag('event', 'conversion', { send_to: ids.ads + '/' + ids.adsLabel });
      }
    }
    if (typeof window.fbq === 'function') {
      if (event === 'whatsapp_click') window.fbq('track', 'Contact');
      if (event === 'generate_lead') window.fbq('track', 'Lead');
    }
  }

  function initConsent() {
    var banner = $('#consent');
    var reopen = $('#consent-reopen');
    if (!banner || !trackingConfigured) return;
    var choice = store.get('localStorage', 'b3_consent');

    function show() {
      banner.hidden = false;
      body.classList.add('consent-open');
      body.style.setProperty('--consent-h', banner.offsetHeight + 'px');
    }
    function hide() {
      banner.hidden = true;
      body.classList.remove('consent-open');
    }

    $('#consent-reopen-item').hidden = false;
    reopen.addEventListener('click', show);
    $$('[data-consent]', banner).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var granted = btn.getAttribute('data-consent') === 'grant';
        store.set('localStorage', 'b3_consent', granted ? 'granted' : 'denied');
        hide();
        if (granted) loadTrackers();
        else if (trackersLoaded) window.location.reload();
      });
    });

    if (choice === 'granted') loadTrackers();
    else if (choice !== 'denied') show();
  }

  /* ------------------------------------------------------------------------
     WhatsApp
     ------------------------------------------------------------------------ */
  var waNumber = /^\d{10,15}$/.test(String(CFG.whatsappNumber || '')) ? String(CFG.whatsappNumber) : '';
  var defaultMessage = (foco && foco.message) || CFG.whatsappDefaultMessage ||
    'Olá! Tenho interesse em desenvolver um projeto de paisagismo. Podemos conversar?';

  function campaignRef() {
    if (CFG.appendCampaignRef === false || !attribution.utm_source) return '';
    var ref = attribution.utm_source + (attribution.utm_campaign ? ' / ' + attribution.utm_campaign : '');
    return '\n\n(ref.: ' + clean(ref, 80) + ')';
  }

  function waUrl(message) {
    var text = clean(message || defaultMessage, 1500, true) + campaignRef();
    return 'https://wa.me/' + waNumber + '?text=' + encodeURIComponent(text);
  }

  function refreshWaLinks() {
    $$('a[data-wa]').forEach(function (a) {
      a.href = waUrl(a.getAttribute('data-wa-msg') || defaultMessage);
    });
  }

  doc.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-wa]');
    if (a) track('whatsapp_click', { placement: a.getAttribute('data-wa-placement') || 'link' });
  });

  /* ------------------------------------------------------------------------
     Conteúdo dependente de configuração / campanha
     ------------------------------------------------------------------------ */
  function applyConfig() {
    $$('[data-config-show]').forEach(function (el) {
      var key = el.getAttribute('data-config-show');
      if (CFG[key]) el.hidden = false;
    });
    $$('[data-config-href]').forEach(function (el) {
      var url = safeHttpsUrl(CFG[el.getAttribute('data-config-href')]);
      if (url) el.href = url;
      else (el.closest('[data-config-show]') || el).hidden = true;
    });
    $$('[data-config-text]').forEach(function (el) {
      el.textContent = clean(CFG[el.getAttribute('data-config-text')], 200);
    });
    var year = $('#year');
    if (year) year.textContent = String(new Date().getFullYear());

    if (foco) {
      var kicker = $('#hero-kicker');
      var lead = $('#hero-lead');
      if (kicker && foco.kicker) kicker.textContent = foco.kicker;
      if (lead && foco.lead) lead.textContent = foco.lead;
    }
  }

  /* ------------------------------------------------------------------------
     Cabeçalho, navegação e menu
     ------------------------------------------------------------------------ */
  var header = $('#site-header');
  var hero = $('.hero');
  var menu = $('#menu');
  var toggle = $('#menu-toggle');
  var waFloat = $('#wa-float');
  var state = { heroVisible: true, contactVisible: false, menuOpen: false, lightboxOpen: false };

  function updateFloat() {
    if (!waFloat) return;
    var show = !state.heroVisible && !state.contactVisible && !state.menuOpen && !state.lightboxOpen;
    waFloat.classList.toggle('is-visible', show);
    waFloat.setAttribute('aria-hidden', show ? 'false' : 'true');
    waFloat.tabIndex = show ? 0 : -1;
  }

  function initHeader() {
    if (!header) return;
    if ('IntersectionObserver' in window && hero) {
      new IntersectionObserver(function (entries) {
        state.heroVisible = entries[0].isIntersecting;
        header.classList.toggle('is-solid', !state.heroVisible);
        updateFloat();
      }, { rootMargin: '-72px 0px 0px 0px' }).observe(hero);

      var contact = $('#contato');
      if (contact) {
        new IntersectionObserver(function (entries) {
          state.contactVisible = entries[0].isIntersecting;
          updateFloat();
        }, { threshold: 0.15 }).observe(contact);
      }

      var links = $$('.nav-desktop a');
      var map = {};
      links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
      var spy = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          var a = map[en.target.id];
          if (!a) return;
          if (en.isIntersecting) {
            links.forEach(function (l) { l.removeAttribute('aria-current'); });
            a.setAttribute('aria-current', 'location');
          }
        });
      }, { rootMargin: '-45% 0px -50% 0px' });
      Object.keys(map).forEach(function (id) { var s = doc.getElementById(id); if (s) spy.observe(s); });
    } else {
      header.classList.add('is-solid');
      state.heroVisible = false;
    }

    var lastY = window.scrollY;
    var ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        var y = window.scrollY;
        if (!state.menuOpen) {
          if (y > lastY + 8 && y > window.innerHeight * 0.8) header.classList.add('is-hidden');
          else if (y < lastY - 8 || y < 80) header.classList.remove('is-hidden');
        }
        lastY = y;
        ticking = false;
      });
    }, { passive: true });
    header.addEventListener('focusin', function () { header.classList.remove('is-hidden'); });
  }

  function setInert(on) {
    ['#conteudo', '.site-footer', '#wa-float'].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert');
    });
  }

  function openMenu() {
    if (state.menuOpen) return;
    state.menuOpen = true;
    menu.hidden = false;
    void menu.offsetWidth; // força o reflow para a transição
    menu.classList.add('is-open');
    body.classList.add('menu-open', 'is-locked');
    toggle.setAttribute('aria-expanded', 'true');
    $('.menu-toggle__label', toggle).textContent = 'Fechar';
    setInert(true);
    updateFloat();
    var first = $('a', menu);
    if (first) first.focus({ preventScroll: true });
  }

  function closeMenu(restoreFocus) {
    if (!state.menuOpen) return;
    state.menuOpen = false;
    menu.classList.remove('is-open');
    body.classList.remove('menu-open', 'is-locked');
    toggle.setAttribute('aria-expanded', 'false');
    $('.menu-toggle__label', toggle).textContent = 'Menu';
    setInert(false);
    updateFloat();
    window.setTimeout(function () { if (!state.menuOpen) menu.hidden = true; }, reduceMotion ? 0 : 450);
    if (restoreFocus) toggle.focus({ preventScroll: true });
  }

  function initMenu() {
    if (!menu || !toggle) return;
    toggle.addEventListener('click', function () { state.menuOpen ? closeMenu(true) : openMenu(); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) closeMenu(false); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.menuOpen) closeMenu(true); });
    window.matchMedia('(min-width: 1080px)').addEventListener('change', function (mq) { if (mq.matches) closeMenu(false); });
  }

  /* ------------------------------------------------------------------------
     Revelação ao rolar
     ------------------------------------------------------------------------ */
  function initReveal() {
    var items = $$('.reveal');
    if (!items.length || reduceMotion || !('IntersectionObserver' in window)) return;
    root.classList.add('reveal-ready');
    var io = new IntersectionObserver(function (entries) {
      var batch = entries.filter(function (en) { return en.isIntersecting; });
      batch.forEach(function (en, i) {
        en.target.style.transitionDelay = Math.min(i * 90, 360) + 'ms';
        en.target.classList.add('is-in');
        io.unobserve(en.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    items.forEach(function (el) { io.observe(el); });
  }

  /* ------------------------------------------------------------------------
     Portfólio: filtros e lightbox
     ------------------------------------------------------------------------ */
  var works = $$('.work');
  var lightbox = $('#lightbox');
  var lb = { list: [], index: 0, trigger: null };

  function visibleWorks() { return works.filter(function (w) { return !w.hidden; }); }

  /* No celular, mostra os primeiros projetos e um botão "Ver mais". */
  var MOBILE_LIMIT = 4;
  var grid = $('#works-grid');
  var moreBtn = $('#works-more');
  var expanded = false;

  function applyCollapse() {
    if (!grid || !moreBtn) return;
    var vis = visibleWorks();
    vis.forEach(function (w, i) { w.classList.toggle('is-extra', i >= MOBILE_LIMIT); });
    works.forEach(function (w) { if (w.hidden) w.classList.remove('is-extra'); });
    var extra = vis.length - MOBILE_LIMIT;
    grid.classList.toggle('is-collapsed', !expanded);
    moreBtn.hidden = expanded || extra <= 0;
    moreBtn.textContent = 'Ver mais ' + extra + (extra === 1 ? ' projeto' : ' projetos');
  }

  function initFilters() {
    var buttons = $$('.filters__btn');
    var status = $('#works-status');
    if (moreBtn) {
      moreBtn.addEventListener('click', function () {
        var firstExtra = $('.work.is-extra .work__open', grid);
        expanded = true;
        applyCollapse();
        if (firstExtra) firstExtra.focus({ preventScroll: true });
        track('portfolio_more', {});
      });
    }
    applyCollapse();
    buttons.forEach(function (btn) {
      var f = btn.getAttribute('data-filter');
      var count = f === 'todos' ? works.length : works.filter(function (w) { return w.getAttribute('data-cat') === f; }).length;
      var sup = doc.createElement('sup');
      sup.textContent = String(count);
      sup.setAttribute('aria-hidden', 'true');
      btn.appendChild(sup);
      if (!count) btn.hidden = true;

      btn.addEventListener('click', function () {
        buttons.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
        var shown = 0;
        works.forEach(function (w) {
          var match = f === 'todos' || w.getAttribute('data-cat') === f;
          w.hidden = !match;
          w.classList.remove('is-entering');
          if (match) {
            shown++;
            if (!reduceMotion) { void w.offsetWidth; w.classList.add('is-entering'); }
          }
        });
        expanded = false;
        applyCollapse();
        if (status) status.textContent = shown + (shown === 1 ? ' projeto exibido' : ' projetos exibidos');
        track('portfolio_filter', { filter: f });
      });
    });
  }

  function renderLightbox() {
    var item = lb.list[lb.index];
    if (!item) return;
    var img = $('img', item);
    var title = $('.work__title', item).textContent;
    var lbImg = $('#lb-img');
    lbImg.src = img.currentSrc || img.src;
    lbImg.alt = img.alt;
    $('#lb-title').textContent = title;
    $('#lb-cat').textContent = $('.work__cat', item).textContent;
    $('#lb-place').textContent = $('.work__place', item).textContent;
    $('#lb-count').textContent = String(lb.index + 1).padStart(2, '0') + ' / ' + String(lb.list.length).padStart(2, '0');
    var wa = $('#lb-wa');
    wa.setAttribute('data-wa-msg', 'Olá! Vi o projeto "' + clean(title, 80) + '" no site da B3 Paisagismo | Neto Mundim e gostaria de conversar sobre um projeto nesse estilo.');
    wa.href = waUrl(wa.getAttribute('data-wa-msg'));
    var single = lb.list.length < 2;
    $('#lb-prev').hidden = single;
    $('#lb-next').hidden = single;
    // pré-carrega vizinhos
    [lb.index - 1, lb.index + 1].forEach(function (i) {
      var n = lb.list[(i + lb.list.length) % lb.list.length];
      if (n) { var pre = new Image(); pre.src = $('img', n).currentSrc || $('img', n).src; }
    });
  }

  function step(dir) {
    lb.index = (lb.index + dir + lb.list.length) % lb.list.length;
    renderLightbox();
  }

  function openLightbox(item, trigger) {
    lb.list = visibleWorks();
    lb.index = Math.max(0, lb.list.indexOf(item));
    lb.trigger = trigger;
    if (!lightbox || typeof lightbox.showModal !== 'function') {
      window.open($('img', item).src, '_blank', 'noopener');
      return;
    }
    renderLightbox();
    lightbox.showModal();
    state.lightboxOpen = true;
    body.classList.add('is-locked');
    updateFloat();
    track('portfolio_open', { project: $('.work__title', item).textContent });
  }

  function onLightboxClosed() {
    state.lightboxOpen = false;
    body.classList.remove('is-locked');
    updateFloat();
    if (lb.trigger) lb.trigger.focus({ preventScroll: true });
  }

  function initLightbox() {
    works.forEach(function (w) {
      var btn = $('.work__open', w);
      var title = $('.work__title', w).textContent;
      btn.setAttribute('aria-label', 'Ampliar imagem: ' + title);
      btn.addEventListener('click', function () { openLightbox(w, btn); });
    });
    if (!lightbox) return;
    $('#lb-close').addEventListener('click', function () { lightbox.close(); });
    $('#lb-prev').addEventListener('click', function () { step(-1); });
    $('#lb-next').addEventListener('click', function () { step(1); });
    lightbox.addEventListener('close', onLightboxClosed);
    lightbox.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    });
    var stage = $('#lb-stage');
    stage.addEventListener('click', function (e) { if (e.target === stage) lightbox.close(); });

    var sx = 0, sy = 0, tracking = false;
    stage.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; tracking = true; });
    stage.addEventListener('pointerup', function (e) {
      if (!tracking) return;
      tracking = false;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) step(dx < 0 ? 1 : -1);
    });
    stage.addEventListener('pointercancel', function () { tracking = false; });
  }

  /* ------------------------------------------------------------------------
     Antes e depois
     ------------------------------------------------------------------------ */
  function initBeforeAfter() {
    $$('[data-ba]').forEach(function (el) {
      var range = $('.ba__range', el);
      var dragging = false;
      function set(p) {
        p = Math.max(0, Math.min(100, p));
        el.style.setProperty('--pos', p + '%');
        range.value = String(Math.round(p));
        range.setAttribute('aria-valuetext', Math.round(p) + '% da imagem "antes" visível');
      }
      function fromEvent(e) {
        var r = el.getBoundingClientRect();
        set(((e.clientX - r.left) / r.width) * 100);
      }
      range.addEventListener('input', function () { set(Number(range.value)); });
      el.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        dragging = true;
        try { el.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
        fromEvent(e);
      });
      el.addEventListener('pointermove', function (e) { if (dragging) fromEvent(e); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) {
        el.addEventListener(t, function () { dragging = false; });
      });
      set(50);

      // dica de interação: um leve movimento na primeira vez que aparece
      if (!reduceMotion && 'IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (entries) {
          if (!entries[0].isIntersecting) return;
          io.disconnect();
          var start = null;
          window.setTimeout(function () {
            window.requestAnimationFrame(function anim(t) {
              if (dragging) return;
              if (start === null) start = t;
              var k = Math.min(1, (t - start) / 1400);
              set(50 - Math.sin(k * Math.PI) * 18);
              if (k < 1) window.requestAnimationFrame(anim);
            });
          }, 500);
        }, { threshold: 0.6 });
        io.observe(el);
      }
    });
  }

  /* ------------------------------------------------------------------------
     Formulário → WhatsApp
     ------------------------------------------------------------------------ */
  /* Registra o lead no servidor (planilha / e-mail) sem atrasar a abertura do
     WhatsApp. keepalive garante o envio mesmo se a página for trocada. */
  var leadEndpoint = /^\/[\w\-/]*$/.test(String(CFG.leadEndpoint || '')) ? CFG.leadEndpoint : '';

  function sendLead(data, elapsed) {
    if (!leadEndpoint || !window.fetch) return;
    var payload = { elapsed: elapsed, foco: attribution.foco || '' };
    Object.keys(data).forEach(function (k) { payload[k] = data[k]; });
    ATTR_KEYS.forEach(function (k) { if (k !== 'foco' && attribution[k]) payload[k] = attribution[k]; });
    try {
      window.fetch(leadEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'same-origin',
        keepalive: true,
      }).catch(function () { /* o WhatsApp continua sendo o canal principal */ });
    } catch (e) { /* idem */ }
  }

  function initForm() {
    var form = $('#lead-form');
    if (!form) return;
    var submit = $('button[type="submit"]', form);
    var status = $('#form-status');
    var msg = $('#f-msg');
    var counter = $('#f-msg-count');
    var lastSubmit = 0;
    submit.disabled = false;

    if (foco) {
      if (foco.tipo) form.elements.tipo.value = foco.tipo;
      $$('input[name="servico"]', form).forEach(function (r) { r.checked = r.value === foco.servico; });
    }

    var rules = {
      nome: function (v) { return v.length < 2 ? 'Informe seu nome.' : (!/^[\p{L}\p{M}' .-]+$/u.test(v) ? 'Use apenas letras no nome.' : ''); },
      telefone: function (v) {
        var d = v.replace(/\D/g, '');
        return !d ? 'Informe seu WhatsApp ou telefone.' : (d.length < 10 || d.length > 13 ? 'Confira o número com DDD.' : '');
      },
      cidade: function (v) { return v.length < 2 ? 'Informe a cidade do projeto.' : ''; },
      tipo: function (v) { return v ? '' : 'Selecione o tipo de espaço.'; },
    };

    function setError(name, text) {
      var input = form.elements[name];
      var field = input.closest('.field');
      var out = $('#f-' + name + '-err');
      field.classList.toggle('has-error', !!text);
      if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
      if (out) out.textContent = text;
    }

    Object.keys(rules).forEach(function (name) {
      var input = form.elements[name];
      input.addEventListener(input.tagName === 'SELECT' ? 'change' : 'input', function () {
        if (input.getAttribute('aria-invalid')) setError(name, rules[name](clean(input.value, 120)));
      });
    });

    if (msg && counter) {
      msg.addEventListener('input', function () { counter.textContent = msg.value.length + ' / 600'; });
    }

    function showStatus(text, url) {
      status.textContent = text;
      if (url) {
        status.appendChild(doc.createTextNode(' '));
        var a = doc.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = 'Abrir o WhatsApp';
        a.setAttribute('data-wa-manual', '');
        status.appendChild(a);
        status.appendChild(doc.createTextNode('.'));
      }
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var now = Date.now();

      // Anti-spam: campo isca preenchido ou envio instantâneo = robô.
      if (form.elements.website.value || now - LOADED_AT < 1500) {
        showStatus('Obrigado! Recebemos a sua solicitação.');
        return;
      }
      if (now - lastSubmit < 4000) return; // evita duplo toque
      var data = {
        nome: clean(form.elements.nome.value, 80),
        telefone: clean(form.elements.telefone.value, 25),
        cidade: clean(form.elements.cidade.value, 60),
        tipo: clean(form.elements.tipo.value, 60),
        servico: clean((form.querySelector('input[name="servico"]:checked') || {}).value, 60),
        mensagem: clean(msg.value, 600, true),
      };

      var firstInvalid = null;
      Object.keys(rules).forEach(function (name) {
        var err = rules[name](data[name]);
        setError(name, err);
        if (err && !firstInvalid) firstInvalid = form.elements[name];
      });
      if (firstInvalid) {
        firstInvalid.focus();
        showStatus('Revise os campos destacados.');
        return;
      }
      lastSubmit = now;

      var lines = [
        'Olá! Vim pelo site da B3 Paisagismo | Neto Mundim e gostaria de conversar sobre um projeto.',
        '',
        '*Nome:* ' + data.nome,
        '*Cidade do projeto:* ' + data.cidade,
        '*Tipo de espaço:* ' + data.tipo,
      ];
      if (data.servico) lines.push('*Interesse:* ' + data.servico);
      if (data.mensagem) lines.push('*Sobre o espaço:* ' + data.mensagem);
      var url = waUrl(lines.join('\n'));

      track('generate_lead', { tipo: data.tipo, servico: data.servico || 'nao_informado' });
      sendLead(data, now - LOADED_AT);

      var mobile = window.matchMedia('(pointer: coarse)').matches;
      if (mobile) {
        showStatus('Abrindo o WhatsApp com a sua mensagem…', url);
        window.location.href = url;
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
        showStatus('Abrimos o WhatsApp em uma nova aba com a sua mensagem. Se nada apareceu:', url);
      }
    });
  }

  /* ------------------------------------------------------------------------ */
  applyConfig();
  refreshWaLinks();
  initHeader();
  initMenu();
  initReveal();
  initFilters();
  initLightbox();
  initBeforeAfter();
  initForm();
  initConsent();
  updateFloat();
})();
