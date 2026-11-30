const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..','..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const dashboards=['buyer-dashboard.html','supplier-dashboard.html','workforce-dashboard.html','bank-trade-os.html','admin-dashboard.html'];

test('all user dashboards load the shared compact responsive layout',()=>{
 const css=read('vtg-dashboard-compact.css');
 assert.ok(css.includes('body{zoom:.92}'));assert.ok(css.includes('grid-template-columns:220px minmax(0,1fr)'));
 assert.match(css,/max-width:760px/);
 for(const file of dashboards)assert.ok(read(file).includes('vtg-dashboard-compact.css'),file+' missing compact layout');
});
test('all dashboards mount the shared top-sidebar profile identity',()=>{
 for(const file of dashboards)assert.ok(read(file).includes('vtg-dashboard-sidebar-profile.js'),file+' missing sidebar identity');
 const js=read('vtg-dashboard-sidebar-profile.js');
 assert.ok(js.includes('avatar_review_status,vtg_user_id'));
 assert.ok(js.includes('vtg-smc-user-id'));
 assert.ok(js.includes('const userId=p.vtg_user_id||user.vtgUserId'));
 assert.ok(js.includes('width:100px;height:100px'));
 assert.ok(js.includes('font-weight:800'));
});
