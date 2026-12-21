// Cloudflare Pages Functions → POST /api/lead
// Variáveis: Settings → Environment variables (marque as chaves como "Encrypt").
import { handleLead } from '../../lib/lead.js';

export const onRequest = ({ request, env }) =>
  handleLead(request, env, { ip: request.headers.get('cf-connecting-ip') || '' });
