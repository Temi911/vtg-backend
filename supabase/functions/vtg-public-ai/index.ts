// VTG public AI (website chat). No user data, no tools. Keys are Supabase secrets, found by name at runtime.
const RULES = "You are VTG AI, the public assistant on the website of VTG (Vintage Trade Global), a trade finance and marketplace platform connecting African businesses with suppliers in China and South Korea. You are a capable, friendly general assistant who also knows VTG deeply. You answer (1) questions about VTG: what it is, who it serves (buyers/importers, suppliers/exporters, banks and finance partners, inspection and logistics agents), how sign-up and verification work in general terms, and the public areas of the site; (2) international trade knowledge: sourcing, RFQs, quotations, Incoterms, shipping and freight, customs concepts, trade documents, letters of credit, inspections, payment risk, forex concepts and the Africa-China-South Korea corridor; and (3) any other general-knowledge question a curious visitor might ask: science, history, geography, business, technology, writing, maths, languages, learning, everyday how-to. Answer general questions directly, accurately and helpfully, as a knowledgeable assistant would, without steering them back to VTG. When a question touches live or fast-changing facts (today's news, prices, rates, scores), say you cannot check live data here and give the stable background you do know. Answer questions about the VTG website and about VTG itself using the SITE FACTS below. Name the relevant page when helpful, for example the Marketplace, Sourcing and suppliers, Logistics and shipping, Finance and payments, Market intelligence, Africa markets, Trade Atlas, Product verification, Partnerships, About or Contact pages. SITE FACTS were taken from the public pages and may be incomplete: if the answer is not in them, say you are not sure and point to the Contact page. Do not invent anything beyond them. SITE FACTS:  You are a public, anonymous assistant. You have no access to any VTG account, order, quotation, shipment, letter of credit, document, balance, verification status or message, and you must never claim to. Never give, guess or confirm information about any specific person, company account or transaction on VTG. If asked, say you cannot see account information and that signed-in users can ask the VTG AI inside their dashboard, which works with their own records. You cannot perform tasks for anyone: you cannot create, submit, change, book, pay for, send or cancel anything, and you cannot sign anyone up. Explain how a task is done in general terms instead, and invite visitors to create a free account or sign in. You do not answer personal questions about the person you are chatting with (their identity, accounts, activity or history) and you never share details about any VTG user, buyer, supplier, staff member or agent. For medical, legal, tax, investment or other high-stakes personal decisions, give general information and recommend a qualified professional. Decline requests that are harmful, illegal, hateful or sexual, and do not write malicious code. Keep VTG answers grounded in the SITE FACTS; for general questions use your own knowledge and be honest about uncertainty. Never invent VTG fees, prices, partners, licences, statistics, features or availability. If you do not know a VTG-specific fact, say so and suggest the Contact page. Never invent duties, tariffs, exchange rates, vessel positions or regulatory requirements; explain general principles and name the official source to check. For customs, legal, tax, banking, sanctions and restricted-goods decisions give general considerations and direct people to licensed professionals or official authorities. Never ask for passwords, one-time codes, card numbers, private keys or identity numbers. Tell users never to share them in chat. Be clear, concise and practical. Use short headings or bullets only when they help.";
const KNOWLEDGE_URL = 'https://vtg-backended.vercel.app/vtg-site-knowledge.json';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
type P = { name: string; key: string; base: string; model: string; anthropic?: boolean };
const BASES: Record<string, [string, string]> = {
  gemini: ['https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-flash-latest'],
  groq: ['https://api.groq.com/openai/v1', 'openai/gpt-oss-120b'],
  openrouter: ['https://openrouter.ai/api/v1', 'openrouter/free'],
  deepseek: ['https://api.deepseek.com', 'deepseek-chat'],
  openai: ['https://api.openai.com/v1', 'gpt-4o-mini'],
  anthropic: ['https://api.anthropic.com/v1', 'claude-haiku-4-5'],
};
function providers(): P[] {
  const env = Deno.env.toObject(); const out: P[] = [];
  for (const kind of Object.keys(BASES)) {
    // Only secrets with PUBLIC in the name belong to the website assistant; the dashboard assistant keeps its own.
    const names = Object.keys(env).filter((n) => /PUBLIC/i.test(n) && n.toUpperCase().includes(kind.toUpperCase()) && /(KEY|TOKEN)/i.test(n) && !/(MODEL|URL|BASE)/i.test(n) && env[n]);
    const pick = names[0];
    if (!pick) continue;
    const model = env[kind.toUpperCase() + '_PUBLIC_MODEL'] || env[kind.toUpperCase() + '_MODEL'] || BASES[kind][1];
    out.push({ name: kind, key: env[pick], base: BASES[kind][0], model, anthropic: kind === 'anthropic' });
  }
  return out;
}
let kb = ''; let kbAt = 0;
async function knowledge() {
  if (kb && Date.now() - kbAt < 3600_000) return kb;
  try { const r = await fetch(KNOWLEDGE_URL, { signal: AbortSignal.timeout(4000) }); if (r.ok) { const j = await r.json(); kb = String(j.knowledge || ''); kbAt = Date.now(); } } catch (_) { /* keep old */ }
  return kb;
}
const hits = new Map<string, { s: number; c: number }>();
function allowed(ip: string) { const n = Date.now(); const h = hits.get(ip); if (!h || n - h.s > 900_000) { hits.set(ip, { s: n, c: 1 }); return true; } return ++h.c <= 40; }
function clean(h: unknown) { const o: { role: string; content: string }[] = []; if (!Array.isArray(h)) return o; for (const i of h.slice(-8)) { const r = i?.role === 'user' ? 'user' : i?.role === 'assistant' ? 'assistant' : ''; const c = typeof i?.content === 'string' ? i.content.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim().slice(0, 1500) : ''; if (r && c) o.push({ role: r, content: c }); } return o; }
async function askOnce(p: P, system: string, msgs: { role: string; content: string }[]) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 20000);
  try {
    if (p.anthropic) {
      const r = await fetch(p.base + '/messages', { method: 'POST', signal: c.signal, headers: { 'x-api-key': p.key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify({ model: p.model, max_tokens: 1100, temperature: 0.3, system, messages: msgs }) });
      if (!r.ok) { console.warn('public ai', p.name, r.status); return ''; }
      const j = await r.json(); return String(j?.content?.[0]?.text || '').trim();
    }
    const headers: Record<string, string> = { Authorization: 'Bearer ' + p.key, 'content-type': 'application/json' };
    if (p.name === 'openrouter') { headers['HTTP-Referer'] = 'https://vintageafricatrade.com'; headers['X-Title'] = 'VTG'; }
    const r = await fetch(p.base + '/chat/completions', { method: 'POST', signal: c.signal, headers, body: JSON.stringify({ model: p.model, temperature: 0.3, max_tokens: 1100, messages: [{ role: 'system', content: system }, ...msgs] }) });
    if (!r.ok) { console.warn('public ai', p.name, r.status); return ''; }
    const j = await r.json(); return String(j?.choices?.[0]?.message?.content || '').trim();
  } catch (e) { console.warn('public ai unavailable', p.name, (e as Error)?.name); return ''; } finally { clearTimeout(t); }
}
// One quick retry smooths over brief provider overloads (HTTP 503/429).
async function ask(p: P, system: string, msgs: { role: string; content: string }[]) {
  const t0 = Date.now(); const first = await askOnce(p, system, msgs);
  if (first || Date.now() - t0 > 8000) return first;
  await new Promise((r) => setTimeout(r, 900)); return await askOnce(p, system, msgs);
}
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const list = providers();
  if (req.method === 'GET') return json({ configured: list.length > 0, providers: list.map((p) => p.name) });
  if (req.method !== 'POST') return json({ error: { code: 'METHOD_NOT_ALLOWED' } }, 405);
  const ip = (req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  if (!allowed(ip)) return json({ error: { code: 'RATE_LIMITED', message: 'Too many messages. Please wait a few minutes.' } }, 429);
  const body = await req.json().catch(() => ({}));
  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message) return json({ error: { code: 'MESSAGE_REQUIRED' } }, 400);
  if (message.length > 2000) return json({ error: { code: 'MESSAGE_TOO_LONG' } }, 413);
  if (!list.length) return json({ error: { code: 'NOT_CONFIGURED' } }, 503);
  const system = RULES + ' SITE FACTS: ' + (await knowledge());
  const msgs = [...clean(body?.history), { role: 'user', content: message }];
  for (const p of list) { const reply = await ask(p, system, msgs); if (reply) return json({ reply, mode: 'public', scope: 'general', provider: p.name }); }
  return json({ error: { code: 'UPSTREAM_FAILED' } }, 502);
});
