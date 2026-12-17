const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const root=path.resolve(__dirname,'..','..');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const dashboards=['buyer-dashboard.html','supplier-dashboard.html','workforce-dashboard.html','bank-trade-os.html','admin-dashboard.html'];

test('the staff dashboard has no links to other dashboards or pages',()=>{
 const h=read('workforce-dashboard.html');
 assert.doesNotMatch(h,/trade-atlas|logistics-shipping|product-verification|data-link|class="quickLink"/);
 assert.match(h,/id="wfNav"/);
});
test('each unit gets its own menu and unit admins get a team view',()=>{
 const j=read('vtg-workforce-live.js');
 for(const u of ['logistics','inspector','finance','support','compliance','manager'])assert.match(j,new RegExp(u+": \\["));
 for(const r of ['vtg_wf_unit_orders','vtg_wf_unit_inspections','vtg_wf_unit_payments','vtg_wf_unit_members','vtg_wf_task_assign','vtg_wf_set_member_status'])assert.match(j,new RegExp(r));
});
test('unit admin database layer is role-checked and not callable anonymously',()=>{
 const m=read('supabase/migrations/20261130120000_vtg_unit_admins_and_unit_tools.sql');
 assert.match(m,/unit_admin/);assert.match(m,/revoke all on function/i);assert.match(m,/Unit administrator access required/);
});
test('every dashboard loads the mature icon set, and it parses',()=>{
 for(const f of dashboards)assert.match(read(f),/vtg-dashboard-icons\.js/,f);
 assert.doesNotThrow(()=>new vm.Script(read('vtg-dashboard-icons.js')));
});
test('every browser script parses (a broken script silently disables its feature)',()=>{
 for(const f of fs.readdirSync(root).filter(x=>x.endsWith('.js')))assert.doesNotThrow(()=>new vm.Script(read(f),{filename:f}),f);
});
test('e-mail logo is centred in the shared template',()=>{
 assert.match(read('supabase/functions/_shared/vtg-email-template.ts'),/border:0;margin:0 auto">/);
 for(const f of fs.readdirSync(path.join(root,'supabase/email-templates')).filter(x=>x.endsWith('.html')))assert.match(read('supabase/email-templates/'+f),/margin:0 auto/,f);
});
