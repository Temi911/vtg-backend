const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..','..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('profile image migration creates a public image bucket with owner-only upload/delete',()=>{
 const sql=read('supabase/migrations/20261130120000_vtg_shared_profile_images_branding.sql');
 assert.match(sql,/add column if not exists avatar_url text/i);
 assert.match(sql,/vtg-profile-images[^;]+true[^;]+5242880/is);
 assert.match(sql,/VTG members upload own profile images/);
 assert.match(sql,/storage\.foldername\(name\)\)\[1\].*auth\.uid/s);
 assert.match(sql,/VTG members delete own profile images/);
});

test('buyer, staff and administrator profiles can load and upload their own portrait',()=>{
 const auth=read('vtg-supabase-auth.js'),identity=read('vtg-profile-identity.js');
 assert.match(auth,/avatar_url,avatar_alt/);
 assert.match(identity,/from\('vtg-profile-images'\)\.upload/);
 assert.match(identity,/from\('profiles'\)\.update\(\{avatar_url/);
 assert.match(identity,/file\.size>5\*1024\*1024/);
 assert.match(identity,/image\/jpeg.*image\/png.*image\/webp/);
 for(const page of ['buyer-dashboard.html','workforce-dashboard.html'])assert.match(read(page),/vtg-profile-identity\.js/);
});

test('supplier and bank logos use the verified company-logo upload workflow',()=>{
 const identity=read('vtg-profile-identity.js');
 assert.match(identity,/vtg-verification\/logo-upload-url/);
 assert.match(identity,/vtg-company-logos/);
 assert.match(identity,/vtg-verification\/logo/);
 for(const page of ['supplier-dashboard.html','bank-trade-os.html'])assert.match(read(page),/vtg-profile-identity\.js/);
});

test('verified business branding appears in public marketplace and finance directory',()=>{
 assert.match(read('marketplace.html'),/supplier_logo_url/);
 assert.match(read('marketplace.html'),/supplier-logo/);
 assert.match(read('finance-payments.html'),/vtg_verified_bank_directory/);
 assert.match(read('finance-payments.html'),/vtgVerifiedBanks/);\n assert.match(read('vtg-shell.js'),/vtg-profile-identity\\.js/);
});

test('chat contacts and participant messages render profile photos and business logos',()=>{
 const sql=read('supabase/migrations/20261130120000_vtg_shared_profile_images_branding.sql');
 const js=read('vtg-messenger.js'),css=read('vtg-messenger.css');
 assert.match(sql,/returns table\(user_id uuid, display_name text, role text, avatar_url text, logo_url text\)/i);
 assert.match(sql,/'avatar_url',\\s*p\\.avatar_url/);
 assert.match(sql,/'logo_url'/);
 assert.match(js,/vtgm-pick-avatar/);
 assert.match(js,/vtgm-message-avatar/);
 assert.match(css,/\.vtgm-message-avatar img/);
});

test('newly onboarded staff member listings include their uploaded profile photos',()=>{
 assert.match(read('supabase/functions/workforce-invitations/index.ts'),/full_name,avatar_url,avatar_alt/);
 assert.match(read('vtg-workforce-admin.js'),/profile\.avatar_url/);
});
