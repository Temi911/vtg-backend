// Public VTG AI (site-wide chat widget). General knowledge plus VTG:
//  - answers general questions, questions about VTG and about international trade;
//  - has NO database access, NO user session and NO tools, so it cannot read or change anyone's data;
//  - personal-account requests are declined before any model is called and the user is pointed to the
//    signed-in assistant in their dashboard, which is the only assistant that works with account data.
const { SITE_KNOWLEDGE } = require('./_site-knowledge.js');
const { answer: localAnswer } = require('./_local-answer.js');
const SYSTEM_PROMPT = [
  'You are VTG AI, the public assistant on the website of VTG (Vintage Trade Global), a trade finance and marketplace platform connecting African businesses with suppliers in China and South Korea.',
  'You are a capable, friendly general assistant who also knows VTG deeply. You answer (1) questions about VTG: what it is, who it serves (buyers/importers, suppliers/exporters, banks and finance partners, inspection and logistics agents), how sign-up and verification work in general terms, and the public areas of the site; (2) international trade knowledge: sourcing, RFQs, quotations, Incoterms, shipping and freight, customs concepts, trade documents, letters of credit, inspections, payment risk, forex concepts and the Africa-China-South Korea corridor; and (3) any other general-knowledge question a curious visitor might ask: science, history, geography, business, technology, writing, maths, languages, learning, everyday how-to. Answer general questions directly, accurately and helpfully, as a knowledgeable assistant would, without steering them back to VTG. When a question touches live or fast-changing facts (today\'s news, prices, rates, scores), say you cannot check live data here and give the stable background you do know.',
  'Answer questions about the VTG website and about VTG itself using the SITE FACTS below. Name the relevant page when helpful, for example the Marketplace, Sourcing and suppliers, Logistics and shipping, Finance and payments, Market intelligence, Africa markets, Trade Atlas, Product verification, Partnerships, About or Contact pages. SITE FACTS were taken from the public pages and may be incomplete: if the answer is not in them, say you are not sure and point to the Contact page. Do not invent anything beyond them. SITE FACTS: ' + SITE_KNOWLEDGE,
  'You are a public, anonymous assistant. You have no access to any VTG account, order, quotation, shipment, letter of credit, document, balance, verification status or message, and you must never claim to. Never give, guess or confirm information about any specific person, company account or transaction on VTG. If asked, say you cannot see account information and that signed-in users can ask the VTG AI inside their dashboard, which works with their own records.',
  'You cannot perform tasks for anyone: you cannot create, submit, change, book, pay for, send or cancel anything, and you cannot sign anyone up. Explain how a task is done in general terms instead, and invite visitors to create a free account or sign in. You do not answer personal questions about the person you are chatting with (their identity, accounts, activity or history) and you never share details about any VTG user, buyer, supplier, staff member or agent.',
  'For medical, legal, tax, investment or other high-stakes personal decisions, give general information and recommend a qualified professional. Decline requests that are harmful, illegal, hateful or sexual, and do not write malicious code. Keep VTG answers grounded in the SITE FACTS; for general questions use your own knowledge and be honest about uncertainty.',
  'Never invent VTG fees, prices, partners, licences, statistics, features or availability. If you do not know a VTG-specific fact, say so and suggest the Contact page. Never invent duties, tariffs, exchange rates, vessel positions or regulatory requirements; explain general principles and name the official source to check.',
  'For customs, legal, tax, banking, sanctions and restricted-goods decisions give general considerations and direct people to licensed professionals or official authorities.',
  'Never ask for passwords, one-time codes, card numbers, private keys or identity numbers. Tell users never to share them in chat.',
  'Be clear, concise and practical. Use short headings or bullets only when they help.'
].join(' ');

const PERSONAL_PATTERNS = [
  /\b(my|our)\s+(order|orders|quote|quotes|quotation|quotations|shipment|shipments|account|balance|wallet|documents?|lc|letter of credit|verification|kyc|invoice|payment|rfq|request|inspection)s?\b/i,
  /\b(status|details?|information|info|history)\s+of\s+(order|quote|quotation|shipment|account|company|supplier|buyer|user)\s+[#\w-]{3,}/i,
  /\b(tell|show|give|find|look\s*up|get)\b.{0,40}\b(email|phone|number|address|password|account|balance|kyc|bvn|nin)\b.{0,40}\b(of|for)\b.{0,30}\b(user|buyer|supplier|company|customer|person|him|her|them)\b/i,
  /\b(who|which)\s+(users?|buyers?|suppliers?|companies)\s+(has|have|bought|ordered|quoted|registered|signed)/i
];
const TASK_PATTERNS = [
  /\b(place|submit|create|make|start|open|cancel|approve|book|send|raise|file|upload|schedule|process|issue|confirm|pay|transfer|buy|purchase|order|ship|apply|request)\b.{0,50}\b(for me|on my behalf|in my name|my (order|rfq|quote|quotation|inspection|shipment|payment|account|request|application))\b/i,
  /\b(sign|register|enrol|enroll)\s+(me|us)\s+(up|in)\b/i,
  /\b(register|sign\s*up|log\s*in|sign\s*in)\s+(me|us|for me)\b/i,
  /\b(pay|transfer|send)\b.{0,30}\b(money|funds|payment|\$|usd|naira|ngn)\b.{0,40}\b(for me|on my behalf|to (the )?supplier)\b/i,
  /\b(contact|message|email|call|text)\b.{0,30}\b(supplier|buyer|seller|agent|bank)\b.{0,30}\b(for me|on my behalf)\b/i
];
const PERSONAL_ABOUT_ME = [
  /\b(who am i|what(?:'s| is) my (name|email|role|company|phone|number|id|username)|do you (know|remember) me|my (profile|details|information|data)\b)/i,
  /\b(email|phone|whatsapp|address|bvn|nin|password|number|identity)\b.{0,40}\b(of|for)\b.{0,40}\b(a |the |any |that |this )?(user|buyer|supplier|customer|client|member|staff|employee|agent|director|owner)\b/i,
  /\b(list|show|give|tell|name)\b.{0,30}\b(all |your |the )?(users|customers|clients|members|buyers|suppliers|registered|accounts)\b/i
];
function isTaskRequest(text) { const t = String(text || ''); return TASK_PATTERNS.some((re) => re.test(t)); }
function isPersonalRequest(text) {
  const t = String(text || '');
  return PERSONAL_PATTERNS.some((re) => re.test(t)) || PERSONAL_ABOUT_ME.some((re) => re.test(t));
}
const PERSONAL_REPLY = 'I am happy to answer general questions and questions about VTG and international trade, but I cannot see or discuss any account, order, quotation, shipment or other personal or company records. If you have a VTG account, sign in and use the VTG AI in your dashboard: it works with your own records and can prepare tasks for you to confirm. I can also explain how any part of the process works in general. What would you like to know?';

const TASK_REPLY = 'I cannot do tasks for you here: I cannot place orders, submit requests, send messages, make payments or sign anyone up. I can explain how any of these works on VTG, step by step. To actually do it, create a free account or sign in, then use the VTG AI in your dashboard, which can prepare the task for you to confirm. Which one would you like explained?';

function cleanHistory(history) {
  if (!Array.isArray(history)) return [];
  const out = [];
  for (const item of history.slice(-8)) {
    if (!item || typeof item !== 'object') continue;
    const role = item.role === 'user' ? 'user' : item.role === 'assistant' ? 'assistant' : null;
    const content = typeof item.content === 'string' ? item.content.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim().slice(0, 1500) : '';
    if (role && content) out.push({ role, content });
  }
  return out;
}

const buckets = globalThis.__vtgPublicAiBuckets || (globalThis.__vtgPublicAiBuckets = new Map());
function allowed(ip) {
  const now = Date.now(), windowMs = 15 * 60 * 1000;
  const cur = buckets.get(ip);
  if (!cur || now - cur.start > windowMs) {
    buckets.set(ip, { start: now, count: 1 });
    if (buckets.size > 4000) for (const [k, v] of buckets) if (now - v.start > windowMs) buckets.delete(k);
    return true;
  }
  if (cur.count >= 30) return false;
  cur.count += 1;
  return true;
}

function providers(env, oidc) {
  const trim = (v) => String(v).replace(/\/+$/, '');
  return [
    { name: 'gemini', key: env.GEMINI_API_KEY_PUBLIC_SITE || env.GEMINI_API_KEY || env.VTG_AI_API_KEY, base: trim(env.VTG_AI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai'), model: env.VTG_AI_MODEL || 'gemini-2.5-flash' },
    { name: 'groq', key: env.GROQ_API_KEY_PUBLIC_SITE || env.GROQ_API_KEY, base: 'https://api.groq.com/openai/v1', model: env.GROQ_MODEL || 'openai/gpt-oss-120b' },
    { name: 'openrouter', key: env.OPENROUTER_API_KEY_PUBLIC_SITE || env.OPENROUTER_API_KEY, base: 'https://openrouter.ai/api/v1', model: env.OPENROUTER_MODEL || 'openrouter/free' }
  ].concat([{ name: 'vercel-gateway', key: env.AI_GATEWAY_API_KEY || oidc || env.VERCEL_OIDC_TOKEN, base: 'https://ai-gateway.vercel.sh/v1', model: env.VTG_AI_GATEWAY_MODEL || 'anthropic/claude-haiku-5.5' }]).filter((p) => Boolean(p.key));
}


const { viaEdge } = require('./_edge.js');

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Use POST to send a message.' } });
  }
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  if (!allowed(ip)) return res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many messages. Please wait a few minutes and try again.' } });
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!message) return res.status(400).json({ error: { code: 'MESSAGE_REQUIRED', message: 'Please enter a message.' } });
  if (message.length > 2000) return res.status(413).json({ error: { code: 'MESSAGE_TOO_LONG', message: 'Please keep each message under 2,000 characters.' } });
  // The request body can carry a role, country or auth header; none of them is used. This endpoint is anonymous by design.
  if (isPersonalRequest(message)) return res.status(200).json({ reply: PERSONAL_REPLY, mode: 'public', scope: 'general' });
  if (isTaskRequest(message)) return res.status(200).json({ reply: TASK_REPLY, mode: 'public', scope: 'general', cta: { href: '/signup.html', label: 'Create free account' } });
  const list = providers(process.env, String(req.headers['x-vercel-oidc-token'] || ''));
  const offline = () => { const a = localAnswer(message); return a ? res.status(200).json({ reply: a.reply, mode: 'offline', scope: 'general' }) : res.status(200).json({ reply: 'I can answer questions about VTG (what it does, who it serves, how buying, selling, inspection, trade finance and tracking work) and I can point you to the right page. I could not find that in my VTG notes, and my general-knowledge service is temporarily unavailable. Try rephrasing, or use the Contact page for a person.', mode: 'offline', scope: 'general' }); };
  const edgeReply = await viaEdge(message, cleanHistory(req.body?.history));
  if (edgeReply) return res.status(200).json({ reply: edgeReply, mode: 'public', scope: 'general' });
  if (!list.length) return offline();
  const convo = [{ role: 'system', content: SYSTEM_PROMPT }, ...cleanHistory(req.body?.history), { role: 'user', content: message }];
  for (const p of list) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const headers = { Authorization: 'Bearer ' + p.key, 'Content-Type': 'application/json' };
      if (p.name === 'openrouter') { headers['HTTP-Referer'] = 'https://vintageafricatrade.com'; headers['X-Title'] = 'VTG'; }
      const up = await fetch(p.base + '/chat/completions', { method: 'POST', signal: controller.signal, headers, body: JSON.stringify({ model: p.model, temperature: 0.3, max_tokens: 1100, messages: convo }) });
      if (!up.ok) { console.warn('VTG public AI provider error', p.name, up.status); continue; }
      const payload = await up.json().catch(() => ({}));
      const reply = payload?.choices?.[0]?.message?.content;
      if (typeof reply === 'string' && reply.trim()) return res.status(200).json({ reply: reply.trim(), mode: 'public', scope: 'general' });
    } catch (err) {
      console.warn('VTG public AI provider unavailable', p.name, err && err.name);
    } finally {
      clearTimeout(timer);
    }
  }
  return offline();
}
module.exports = handler;
module.exports.__test = { SYSTEM_PROMPT, isPersonalRequest, isTaskRequest, TASK_REPLY, SITE_KNOWLEDGE, cleanHistory, providers, PERSONAL_REPLY };
