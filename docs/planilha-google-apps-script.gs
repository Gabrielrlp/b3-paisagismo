/**
 * B3 Paisagismo — recebe os leads do site e grava numa Planilha Google.
 *
 * Como instalar (uma vez, cerca de 5 minutos):
 *  1. Crie uma planilha no Google Drive do escritório, por exemplo "Leads do site".
 *  2. Menu Extensões → Apps Script. Apague o conteúdo e cole este arquivo inteiro.
 *  3. Em "Configurações do projeto" (engrenagem) → "Propriedades do script", adicione:
 *       LEAD_WEBHOOK_TOKEN = um segredo longo e aleatório (o mesmo valor vai para a hospedagem)
 *  4. Implantar → Nova implantação → tipo "App da Web":
 *       Executar como: Eu  ·  Quem pode acessar: Qualquer pessoa
 *     Copie a URL gerada (termina em /exec).
 *  5. Na hospedagem do site, cadastre as variáveis de ambiente:
 *       LEAD_WEBHOOK_URL   = a URL /exec copiada
 *       LEAD_WEBHOOK_TOKEN = o mesmo segredo do passo 3
 *
 * A URL só aceita envios com o segredo correto. Mesmo assim, não a divulgue:
 * ela fica apenas nas variáveis de ambiente da hospedagem, nunca no site.
 */

var COLUNAS = [
  ['recebido_em', 'Recebido em'],
  ['nome', 'Nome'],
  ['telefone', 'WhatsApp / telefone'],
  ['cidade', 'Cidade do projeto'],
  ['tipo', 'Tipo de espaço'],
  ['servico', 'Interesse'],
  ['mensagem', 'Sobre o espaço'],
  ['foco', 'Foco do anúncio'],
  ['utm_source', 'utm_source'],
  ['utm_medium', 'utm_medium'],
  ['utm_campaign', 'utm_campaign'],
  ['utm_content', 'utm_content'],
  ['utm_term', 'utm_term'],
  ['gclid', 'gclid'],
  ['fbclid', 'fbclid'],
];

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var dados = JSON.parse(e.postData.contents);
    var segredo = PropertiesService.getScriptProperties().getProperty('LEAD_WEBHOOK_TOKEN');
    if (!segredo || dados.token !== segredo) return resposta({ ok: false, erro: 'nao autorizado' });

    lock.waitLock(10000);
    var aba = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (aba.getLastRow() === 0) {
      aba.appendRow(COLUNAS.map(function (c) { return c[1]; }));
      aba.setFrozenRows(1);
    }
    aba.appendRow(COLUNAS.map(function (c) {
      var v = dados[c[0]] == null ? '' : String(dados[c[0]]);
      // segunda barreira contra fórmulas injetadas (a primeira fica no servidor do site)
      return /^[=+\-@]/.test(v) ? "'" + v : v;
    }));
    return resposta({ ok: true });
  } catch (err) {
    return resposta({ ok: false, erro: 'falha ao registrar' });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

function resposta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
