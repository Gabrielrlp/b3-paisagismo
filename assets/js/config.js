/*!
 * B3 Paisagismo | Neto Mundim — configuração do site
 * ---------------------------------------------------------------
 * Este é o ÚNICO arquivo que precisa ser editado para:
 *   - definir o número do WhatsApp do escritório;
 *   - ajustar as mensagens automáticas;
 *   - ligar Google Analytics 4 / Google Ads / Meta Pixel (tráfego pago);
 *   - informar links do Google Meu Negócio e endereço (opcionais).
 * Nada aqui é secreto: tudo que está no front-end é público por natureza.
 */
(function () {
  'use strict';

  window.B3_CONFIG = Object.freeze({
    /* Número no formato internacional, só dígitos: 55 + DDD + número.
       Ex.: "5534999998888". Enquanto estiver vazio, os botões abrem o
       WhatsApp com a mensagem pronta para o visitante escolher o contato. */
    whatsappNumber: '',

    /* Mensagem padrão (apresentação + interesse em projeto). */
    whatsappDefaultMessage:
      'Olá! Conheci o trabalho da B3 Paisagismo | Neto Mundim e tenho interesse em desenvolver um projeto de paisagismo. Podemos conversar?',

    /* Acrescenta à mensagem uma referência curta da campanha (utm_source /
       utm_campaign) quando o visitante chega por um link de anúncio.
       Permite ao escritório saber de qual campanha veio cada conversa. */
    appendCampaignRef: true,

    /* Endereço (no próprio site) que registra os leads do formulário numa
       planilha e/ou e-mail. Vazio = o formulário só abre o WhatsApp.
       Os destinos são configurados na hospedagem (ver README → Leads). */
    leadEndpoint: '/api/lead',

    instagramUrl: 'https://www.instagram.com/netomundim_/',

    /* Opcional: link público do perfil no Google (avaliações). Ex.:
       "https://g.page/r/XXXXXXXX/review". Vazio = bloco oculto. */
    googleBusinessUrl: '',

    /* Opcional: endereço para exibição. Vazio = bloco oculto. */
    address: '',

    /* Tráfego pago — deixe vazio para manter o site 100% sem rastreadores.
       Ao preencher qualquer ID, o banner de consentimento (LGPD) passa a
       aparecer e os scripts só carregam após o aceite do visitante.
       IMPORTANTE: ao ativar, atualize a Content-Security-Policy conforme
       a seção "Ativando rastreamento" do README. */
    tracking: {
      ga4Id: '',            // ex.: 'G-XXXXXXXXXX'
      googleAdsId: '',      // ex.: 'AW-XXXXXXXXX'
      googleAdsLeadLabel: '', // rótulo da conversão de lead no Google Ads
      metaPixelId: '',      // ex.: '123456789012345'
    },

    /* Variações de mensagem por campanha: use ?foco=rural (ou residencial,
       corporativo, consultoria) no link do anúncio. O topo da página, a
       mensagem do WhatsApp e o formulário se ajustam ao interesse. */
    focos: {
      residencial: {
        kicker: 'Paisagismo residencial de alto padrão',
        lead: 'Projetos autorais que integram arquitetura, natureza e experiências — e valorizam o seu imóvel, da concepção artística à implantação completa do jardim.',
        tipo: 'Residência',
        servico: 'Projeto completo de paisagismo',
        message: 'Olá! Conheci o trabalho da B3 Paisagismo | Neto Mundim e tenho interesse em um projeto de paisagismo para minha residência. Podemos conversar?',
      },
      rural: {
        kicker: 'Paisagismo para fazendas e propriedades rurais',
        lead: 'Projetos que integram arquitetura, natureza e experiências na escala da paisagem rural — da concepção artística à implantação completa.',
        tipo: 'Fazenda ou propriedade rural',
        servico: 'Projeto completo de paisagismo',
        message: 'Olá! Conheci o trabalho da B3 Paisagismo | Neto Mundim e tenho interesse em um projeto de paisagismo para minha fazenda / propriedade rural. Podemos conversar?',
      },
      corporativo: {
        kicker: 'Paisagismo para empresas e empreendimentos',
        lead: 'Ambientes planejados para proporcionar experiências e valorizar espaços corporativos, condomínios e empreendimentos — do projeto à implantação.',
        tipo: 'Empresa ou espaço corporativo',
        servico: 'Projeto completo de paisagismo',
        message: 'Olá! Conheci o trabalho da B3 Paisagismo | Neto Mundim e tenho interesse em um projeto de paisagismo para uma empresa / empreendimento. Podemos conversar?',
      },
      consultoria: {
        kicker: 'Consultoria especializada em paisagismo',
        lead: 'Conhecimento técnico, botânico e estético para orientar decisões sobre o seu espaço — com mais de 15 anos de experiência no mercado.',
        tipo: '',
        servico: 'Consultoria especializada',
        message: 'Olá! Conheci o trabalho da B3 Paisagismo | Neto Mundim e tenho interesse em uma consultoria especializada em paisagismo. Podemos conversar?',
      },
    },
  });
})();
