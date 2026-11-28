// Relay to the VTG public-AI edge function. It is anonymous: no user session, no data, no tools.
const EDGE_URL = (process.env.VTG_SUPABASE_URL || 'https://lxrurbdzphqvkjprlfuv.supabase.co').replace(/\/+$/, '') + '/functions/v1/vtg-public-ai';
// Keys for the public assistant live in Supabase secrets; the edge function reads them, so Vercel never holds them.
async function viaEdge(message, history) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const up = await fetch(EDGE_URL, { method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message, history }) });
    if (!up.ok) return '';
    const j = await up.json().catch(() => ({}));
    return typeof j.reply === 'string' ? j.reply.trim() : '';
  } catch (_) { return ''; } finally { clearTimeout(timer); }
}
module.exports = { viaEdge };
