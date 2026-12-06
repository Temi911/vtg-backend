const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..','..');
const html=fs.readFileSync(path.join(root,'account-help.html'),'utf8');
test('account help loads the Supabase auth bootstrap before waiting for it',()=>{
  const loader=html.indexOf('<script src="/vtg-supabase-auth.js?');
  const inline=html.indexOf('(async function(){');
  assert.notEqual(loader,-1,'Supabase auth bootstrap must be included');
  assert.ok(loader<inline,'auth bootstrap must execute before account-help logic');
  assert.match(html,/auth=await window\.VTG_AUTH_READY/);
  assert.match(html,/if\(!auth \|\| !auth\.client\) throw new Error/);
});
test('account help retains role-specific recovery and support actions',()=>{
  for(const role of ['buyer','supplier','bank']) assert.ok(html.includes(role+':{'));
  assert.ok(!html.includes('data-role="admin"'),'staff and administrator options are not offered on the public help page');
  for(const mode of ['forgot','code','trouble','contact','reset']) assert.ok(html.includes(mode+':{'));
  assert.match(html,/vtg-staff-access/);
  assert.match(html,/kind:'user'/);
  assert.match(html,/client\.auth\.resend/);
  assert.match(html,/client\.functions\.invoke\('vtg-account-support'/);
});

test('account support permits descriptions that mention a password problem but blocks submitted credential values',()=>{
  const fn=fs.readFileSync(path.join(root,'supabase','functions','vtg-account-support','index.ts'),'utf8');
  assert.match(fn, /password\\)\\s*\\[:=]\\s*\\S\+/i);
  assert.doesNotMatch(fn, /if \\(\\/\\(password\\|verification code\\|one\\.time code\\|otp/);
});
