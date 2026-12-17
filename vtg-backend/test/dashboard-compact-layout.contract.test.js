const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..','..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const dashboards=['buyer-dashboard.html','supplier-dashboard.html','workforce-dashboard.html','bank-trade-os.html','admin-dashboard.html'];

test('all user dashboards fit the viewport at the agreed 25% smaller desktop scale and keep the content width constrained',()=>{
 const css=read('vtg-dashboard-compact.css');
 assert.ok(css.includes('width:100%!important'));
 assert.ok(css.includes('max-width:100%!important'));
 assert.ok(css.includes('overflow-x:hidden'));
 assert.ok(css.includes('height:100dvh!important'));
 assert.ok(css.includes('overflow-y:auto!important'));
 assert.ok(/min-width:791px\)\{html\{zoom:\.75!important\}/.test(css),'desktop dashboards use the agreed 25% reduction');
 assert.ok(/133\.333333%/.test(css),'width compensation keeps the scaled layout filling the screen');
 for(const file of dashboards){
  const html=read(file);
  assert.ok(html.includes('vtg-dashboard-compact.css'),file+' missing refreshed viewport stylesheet');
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
  assert.ok(html.includes('vtg-dashboard-sidebar-profile.js'),file+' missing refreshed sidebar script');
 }
});
