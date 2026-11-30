const test=require('node:test');const assert=require('node:assert/strict');const fs=require('fs');const path=require('path');
const root=path.join(__dirname,'..','..');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const sql=read('supabase/migrations/20261130090000_vtg_workforce_live_rpcs.sql');
test('staff RPCs check the caller, are definer-only for signed-in users and closed to anon',()=>{
  for(const fn of ['vtg_wf_overview','vtg_wf_tasks','vtg_wf_task_create','vtg_wf_task_set_status','vtg_wf_task_claim','vtg_wf_handoff_create','vtg_wf_handoffs','vtg_wf_handoff_decide','vtg_wf_activity','vtg_wf_support_list','vtg_wf_support_set_status','vtg_wf_team'])assert.ok(sql.includes('function public.'+fn),fn);
  assert.match(sql,/private\.vtg_wf_gate\(\)/);
  assert.match(sql,/revoke all on function public\.%s from public, anon/);
  assert.match(sql,/grant execute on function public\.%s to authenticated/);
  assert.equal((sql.match(/set search_path to ''/g)||[]).length>=14,true);
});
test('handoff rules: no self-approval, receiving team decides, one pending per task, activity recorded',()=>{
  assert.match(sql,/You cannot approve your own handoff/);
  assert.match(sql,/Only the receiving team can decide this handoff/);
  assert.match(sql,/already has a pending handoff/);
  assert.match(sql,/vtg_workforce_activity/);
  assert.match(sql,/Support access required/);
});
test('staff dashboard loads the live script and no longer shows placeholder toasts',()=>{
  const html=read('workforce-dashboard.html'),js=read('vtg-workforce-live.js');
  assert.match(html,/vtg-workforce-live\.js/);
  assert.doesNotMatch(html,/will work when the live task service is connected/);
  for(const f of ['vtg_wf_overview','vtg_wf_tasks','vtg_wf_task_create','vtg_wf_handoff_decide','vtg_wf_support_list','vtg_wf_activity'])assert.ok(js.includes(f),f);
  assert.doesNotMatch(js,/service_role|SERVICE_ROLE|localStorage\.setItem\([^)]*task/i);
});
