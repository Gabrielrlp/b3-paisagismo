// Vercel (Edge Function) → POST /api/lead
// Variáveis: Project Settings → Environment Variables.
import { handleLead } from '../lib/lead.js';

export const config = { runtime: 'edge' };

export default function handler(request) {
  // x-real-ip é definido pela própria Vercel a partir da conexão do visitante
  return handleLead(request, process.env, { ip: request.headers.get('x-real-ip') || '' });
}
