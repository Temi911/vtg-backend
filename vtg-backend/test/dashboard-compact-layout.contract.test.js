const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..','..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const dashboards=['buyer-dashboard.html','supplier-dashboard.html','workforce-dashboard.html','bank-trade-os.html','admin-dashboard.html'];

test('all user dashboards preserve normal scale and use a full-height readable desktop sidebar',()=>{
 const css=read('vtg-dashboard-compact.css');
 assert.ok(css.includes('zoom:1!important'));
 assert.ok(css.includes('height:100dvh!important'));
 assert.ok(css.includes('top:0!important'));
 assert.ok(css.includes('font-size:14px!important'));
 assert.ok(!/zoom:\s*\.?(?:69|75|92|96)/.test(css),'dashboard scale must not be reduced');
 for(const file of dashboards)assert.ok(read(file).includes('vtg-dashboard-compact.css'),file+' missing shared sidebar layout');
});
test('all dashboards mount the shared top-sidebar profile identity with readable black user ID',()=>{
 for(const file of dashboards)assert.ok(read(file).includes('vtg-dashboard-sidebar-profile.js'),file+' missing sidebar identity');
 const js=read('vtg-dashboard-sidebar-profile.js');
 assert.ok(js.includes('avatar_review_status,vtg_user_id'));
 assert.ok(js.includes('vtg-smc-user-id'));
 assert.ok(js.includes('const userId=p.vtg_user_id||user.vtgUserId'));
 assert.ok(js.includes('width:100px;height:100px'));
 assert.ok(js.includes('font-size:15px;font-weight:800'));
 assert.ok(js.includes('color:#17191b'));\n assert.ok(js.includes('html[data-theme=\\"dark\\"] .vtg-sidebar-member-card .vtg-smc-user-id'));\n assert.ok(js.includes('color:#f4f7fb!important'));
 assert.ok(js.includes('height:100dvh!important'));
});
