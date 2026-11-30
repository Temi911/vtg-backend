const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..','..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const sql=read('supabase/migrations/20261115120000_vtg_user_id.sql');

test('every profile gets a permanent unique VTG user ID for internal account operations',()=>{
 assert.ok(sql.includes('create sequence if not exists public.vtg_user_id_seq start 100001'));
 assert.ok(sql.includes('order by created_at, id'));
 assert.ok(sql.includes("set default ('VTG-' || lpad(nextval"));
 assert.ok(sql.includes('create unique index if not exists profiles_vtg_user_id_key'));
 assert.ok(sql.includes('new.vtg_user_id := old.vtg_user_id'));
 assert.ok(sql.includes('revoke all on sequence public.vtg_user_id_seq from anon, authenticated'));
});
test('auth keeps the ID available internally while member dashboards do not display it',()=>{
 const a=read('vtg-supabase-auth.js');assert.ok(a.includes("select('vtg_user_id')"));
 for(const f of ['buyer-dashboard.html','supplier-dashboard.html','bank-trade-os.html'])assert.ok(read(f).includes('vtg-user-id.js'),f);
 const u=read('vtg-user-id.js');assert.ok(u.includes('removeVisibleIds'));
 assert.ok(!u.includes('vtg-uid--bar')&&!u.includes('vtg-uid--float'));
});
test('user ID script only removes old visible chips and never mounts a new one',()=>{
 const js=read('vtg-user-id.js');assert.ok(js.includes("querySelectorAll('.vtg-uid"));
 assert.ok(!js.includes('navigator.clipboard')&&!js.includes('insertBefore'));
});
