const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..','..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const dashboards=['buyer-dashboard.html','supplier-dashboard.html','workforce-dashboard.html','bank-trade-os.html','admin-dashboard.html'];

test('all user dashboards fit the viewport without zoom scaling and keep the content width constrained',()=>{
 const css=read('vtg-dashboard-compact.css');
 assert.ok(css.includes('width:100%!important'));
 assert.ok(css.includes('max-width:100%!important'));
 assert.ok(css.includes('overflow-x:hidden'));
 assert.ok(css.includes('height:100dvh!important'));
 assert.ok(css.includes('overflow-y:auto!important'));
 assert.ok(css.includes('flex:1 1 auto!important'));
 assert.ok(!/zoom\s*:\s*\.75/i.test(css),'dashboard shell must not be zoom-scaled');
 assert.ok(!/width\s*:\s*133\.333333%/i.test(css),'dashboard must not use oversized width compensation');
 for(const file of dashboards){
  const html=read(file);
  assert.ok(html.includes('vtg-dashboard-compact.css?v=20261212-viewport-1'),file+' missing refreshed viewport stylesheet');
 }
});

test('all dashboard navigation rails scroll independently while profile identity remains above navigation',()=>{
 const css=read('vtg-dashboard-compact.css');
 assert.ok(css.includes('.sidebar>div:has(>nav)'));
 assert.ok(css.includes('overscroll-behavior:contain'));
 const js=read('vtg-dashboard-sidebar-profile.js');
 assert.ok(js.includes('.sidebar>div:has(>nav)'));
 assert.ok(js.includes('vtg-sidebar-member-card'));
 assert.ok(js.includes('position:relative!important'));
 for(const file of dashboards){
  const html=read(file);
  assert.ok(html.includes('vtg-dashboard-sidebar-profile.js?v=20261212-sidebar-scroll-1'),file+' missing refreshed sidebar script');
 }
});
