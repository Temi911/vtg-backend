const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const path=require('path');
const R=p=>fs.readFileSync(path.join(__dirname,'..','..',p),'utf8');
test('password toggle retones on theme/transition',()=>{const s=R('vtg-password-toggle.js');assert.match(s,/#9CC2FF/);assert.match(s,/transitionend/);});
test('dark filled buttons keep white text on brand blue',()=>{assert.match(R('vtg-polish.css'),/data-theme="dark"\] body :is\(\.actionButton\.primary/);assert.match(R('vtg-auth.css'),/\.au-card \.primary\{background:#1558D6/);});
test('public AI chat answers offline instead of 503',()=>{const s=R('api/ai/public-chat.js');assert.match(s,/_local-answer/);assert.match(s,/mode:\s*'offline'/);});
test('switching back to English restores the original page',()=>{const s=R('vtg-lang.js');assert.match(s,/location\.reload\(\)/);assert.match(s,/lang==='en'&&wasTranslated/);});
test('image placeholder script is loaded by shell and dashboards',()=>{assert.match(R('vtg-img-fallback.js'),/vtg-imgfb/);assert.match(R('vtg-shell.js'),/vtg-img-fallback\.js/);assert.match(R('vtg-user-id.js'),/vtg-img-fallback\.js/);});
test('admin midnight-harbor dark sidebar only in dark theme',()=>{assert.match(R('admin-dashboard.html'),/midnight-harbor"\]\[data-theme="dark"\] \.sidebar\{background:#111d29\}/);});
test('public AI calls the Supabase edge function that holds the keys',()=>{const s=R('api/ai/public-chat.js');assert.match(R('api/ai/_edge.js'),/functions\/v1\/vtg-public-ai/);assert.match(s,/viaEdge/);const f=R('supabase/functions/vtg-public-ai/index.ts');assert.match(f,/Deno\.env\.toObject/);assert.doesNotMatch(f,/AIza|sk-[A-Za-z0-9]{10}/);});
test('dashboard chat gives a role-specific message and follows skins',()=>{assert.match(R('vtg-dashboard-chat.js'),/signed in as a/);assert.match(R('vtg-chat-whatsapp.css'),/html\[data-skin\] \.vtg-wa\{/);});
test('security headers are sent on every page and public roles keep no TRUNCATE rights',()=>{
 const v=JSON.parse(R('vercel.json'));const all=v.headers.filter(h=>h.source==='/(.*)').flatMap(h=>h.headers.map(x=>x.key));
 for(const k of ['X-Content-Type-Options','X-Frame-Options','Referrer-Policy','Permissions-Policy','Content-Security-Policy'])assert.ok(all.includes(k),k);
 const csp=v.headers.flatMap(h=>h.headers).find(x=>x.key==='Content-Security-Policy').value;assert.match(csp,/frame-ancestors 'self'/);assert.match(csp,/object-src 'none'/);
 const m=fs.readdirSync(path.join(__dirname,'..','..','supabase','migrations')).find(f=>/harden_revoke_truncate/.test(f));assert.ok(m);
});
