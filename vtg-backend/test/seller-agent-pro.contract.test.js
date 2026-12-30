const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,'..','..',f),'utf8');
test('seller agent function is private, labelled, grounded and never confirms orders itself',()=>{
  const f=read('supabase/functions/vtg-seller-agent/index.ts');
  assert.ok(f.includes('vtg_email_dispatch_auth')&&f.includes('unauthorized'));
  assert.ok(f.includes('sent_by_ai: true'));
  assert.ok(f.includes('vtg_agent_order_leads')&&!/from\("trade_orders"\)\.insert/.test(f));
  assert.ok(/CATALOGUE/.test(f)&&/Never invent prices/.test(f));
  assert.ok(f.includes('minimum_order_quantity'));
  assert.ok(read('supabase/config.toml').includes('[functions.vtg-seller-agent]'));
});
test('Pro plan, commission ledger and subscription payment are wired',()=>{
  const m=read('supabase/migrations/20261230100000_vtg_seller_agent_and_income.sql');
  assert.ok(m.includes('vtg_commission_ledger')&&m.includes('vtg_wake_seller_agent')&&m.includes("effective_plan(cp.user_id) = 'pro'"));
  assert.ok(m.includes('vtg_confirm_agent_lead')&&m.includes('vtg_admin_income_summary'));
  const p=read('supabase/functions/vtg-payments/index.ts');
  assert.ok(p.includes('p_reference: reference')&&!p.includes('p_provider_reference'));
  assert.ok(p.includes('vtg_seller_plans'));
  const h=read('supplier-dashboard.html');
  assert.ok(h.includes('id="page-sellerpro"')&&h.includes('vtg-seller-pro.js'));
  assert.ok(read('vtg-messenger.js').includes('VTG AI Agent'));
});
