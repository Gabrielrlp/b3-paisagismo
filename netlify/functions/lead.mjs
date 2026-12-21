// Netlify Functions → POST /api/lead
// Variáveis: Site configuration → Environment variables.
import { handleLead } from '../../lib/lead.js';

export default (request, context) => handleLead(request, process.env, { ip: context.ip || '' });

export const config = { path: '/api/lead' };
