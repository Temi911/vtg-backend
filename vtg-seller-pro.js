/* Seller Pro: plan, VTG AI Agent settings, drafted replies, order requests, commission. Supplier dashboard only. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const ngn=n=>'₦'+Number(n||0).toLocaleString(undefined,{maximumFractionDigits:0});
 let client=null,uid=null,busy=false;
 async function ctx(){
  if(client)return;
  let auth;try{auth=await window.VTG_AUTH_READY}catch(_){auth={client:window.VTG_SUPABASE}}
  client=auth?.client||window.VTG_SUPABASE;if(!client)throw new Error('Secure sign-in service unavailable. Refresh and try again.');
  const {data}=await client.auth.getSession();if(!data.session)throw new Error('Sign in with your supplier account.');uid=data.session.user.id;
 }
 function note(msg,bad){const n=$('sproNote');if(n){n.textContent=msg||'';n.className='notice'+(bad?' error':'');n.style.display=msg?'block':'none'}}
 const rel=d=>{const s=(Date.now()-new Date(d))/1000;return s<90?'just now':s<3600?Math.round(s/60)+' min ago':s<86400?Math.round(s/3600)+' h ago':new Date(d).toLocaleDateString()};

 async function load(){
  const root=$('sellerProRoot');if(!root||busy)return;busy=true;
  root.innerHTML='<div class="empty">Loading Seller Pro…</div>';
  try{
   await ctx();
   const [plan,settings,drafts,leads,activity,ledger]=await Promise.all([
    client.rpc('vtg_my_seller_plan'),
    client.from('vtg_seller_agent_settings').select('*').eq('supplier_id',uid).maybeSingle(),
    client.from('vtg_agent_drafts').select('id,body,created_at,conversation_id').eq('supplier_id',uid).eq('status','pending').order('created_at',{ascending:false}).limit(20),
    client.from('vtg_agent_order_leads').select('id,product_name,quantity,unit_price,currency,incoterm,destination_port,notes,status,created_at,order_id').eq('supplier_id',uid).order('created_at',{ascending:false}).limit(20),
    client.from('vtg_agent_activity').select('action,detail,created_at').eq('supplier_id',uid).order('created_at',{ascending:false}).limit(15),
    client.from('vtg_commission_ledger').select('gross_ngn,commission_ngn,commission_bps,plan_key,created_at').eq('supplier_id',uid).order('created_at',{ascending:false}).limit(50)
   ]);
   if(plan.error)throw plan.error;
   render(root,plan.data,settings.data,drafts.data||[],leads.data||[],activity.data||[],ledger.data||[]);
  }catch(e){root.innerHTML='<div class="notice error">'+esc(e.message||'Could not load Seller Pro.')+'</div>'}
  busy=false;
 }

 function render(root,plan,s,drafts,leads,activity,ledger){
  const pro=plan.plan==='pro',price=plan.monthly_price_usd,rate=(plan.commission_bps/100).toFixed(1).replace(/\.0$/,''),proRate=(plan.pro_commission_bps/100).toFixed(1).replace(/\.0$/,'');
  const gross=ledger.reduce((a,r)=>a+Number(r.gross_ngn),0),comm=ledger.reduce((a,r)=>a+Number(r.commission_ngn),0);
  const pending=leads.filter(l=>l.status==='pending');
  let h='<div id="sproNote" class="notice" style="display:none"></div>';
  h+='<div class="grid2"><section class="panel"><div class="panel-head"><h2>Your plan</h2></div><div class="panel-body">'
   +'<p style="margin:0 0 6px"><strong style="font-size:1.25rem">'+esc(plan.title)+'</strong> '+(pro?'<span class="badge" style="background:var(--soft);padding:2px 9px;border-radius:99px;font-weight:800">Active'+(plan.period_end?' until '+new Date(plan.period_end).toLocaleDateString():'')+'</span>':'')+'</p>'
   +'<p class="subtext" style="margin:0 0 12px">VTG commission on paid orders: <strong>'+rate+'%</strong>'+(pro?'':' (Seller Pro: '+proRate+'%)')+'</p>';
  if(pro){h+='<p class="subtext" style="margin:0">AI replies this month: <strong>'+Number(plan.replies_this_month||0)+'</strong></p><div style="margin-top:12px"><button class="btn" data-sp="renew" data-months="1">Extend 1 month</button> <button class="btn" data-sp="renew" data-months="12">Extend 12 months</button></div>'}
  else{h+='<ul style="margin:0 0 12px;padding-left:18px"><li>VTG AI Agent answers buyers and takes order requests for you</li><li>Lower commission: '+proRate+'% instead of '+rate+'%</li><li>Order requests you confirm with one tap</li></ul><button class="btn primary" data-sp="renew" data-months="1">Upgrade to Seller Pro · $'+Number(price)+'/month</button> <button class="btn" data-sp="renew" data-months="12">12 months · $'+(Number(price)*12)+'</button>'}
  h+='</div></section>';
  h+='<section class="panel"><div class="panel-head"><h2>Your VTG AI Agent</h2></div><div class="panel-body">';
  if(!pro){h+='<div class="empty">The agent is part of Seller Pro. It replies to buyers in your chats using only your catalogue and profile, and records order requests for you to confirm.</div>'}
  else{
   h+='<form id="sproForm" class="field-grid"><div class="field full"><label><input type="checkbox" id="sproOn" '+(s&&s.enabled?'checked':'')+'> Agent is on for my chats</label></div>'
    +'<div class="field"><label for="sproMode">When a buyer writes</label><select id="sproMode"><option value="draft"'+(!s||s.mode==='draft'?' selected':'')+'>Draft a reply for me to approve</option><option value="auto"'+(s&&s.mode==='auto'?' selected':'')+'>Reply automatically</option></select></div>'
    +'<div class="field"><label for="sproTone">Tone</label><select id="sproTone">'+['professional','friendly','concise'].map(t=>'<option value="'+t+'"'+((s&&s.tone||'professional')===t?' selected':'')+'>'+t[0].toUpperCase()+t.slice(1)+'</option>').join('')+'</select></div>'
    +'<div class="field full"><label for="sproIns">Your standing instructions (optional)</label><textarea id="sproIns" maxlength="1500" rows="4" placeholder="e.g. We ship from Guangzhou. Samples take 7 days. Never promise delivery dates; ask me.">'+esc(s&&s.instructions||'')+'</textarea></div>'
    +'<div class="field full"><button class="btn primary" type="submit">Save agent settings</button></div></form>'
    +'<p class="subtext" style="margin:10px 0 0">The agent only quotes your catalogue prices, never agrees discounts or custom terms, and every message it sends is labelled <em>VTG AI Agent</em>. Order requests become real orders only when you confirm them.</p>';
  }
  h+='</div></section></div>';

  h+='<section class="panel" style="margin-top:16px"><div class="panel-head"><h2>Order requests taken by the agent ('+pending.length+' waiting)</h2></div><div class="panel-body">';
  h+=leads.length?'<div class="table-wrap"><table><thead><tr><th>Product</th><th>Qty</th><th>Price</th><th>Terms</th><th>Status</th><th></th></tr></thead><tbody>'+leads.map(l=>'<tr><td>'+esc(l.product_name)+'</td><td>'+l.quantity+'</td><td>'+esc(l.currency)+' '+Number(l.unit_price).toLocaleString()+'</td><td>'+esc([l.incoterm,l.destination_port].filter(Boolean).join(' · ')||'—')+'</td><td>'+esc(l.status)+'</td><td>'+(l.status==='pending'?'<button class="btn primary" data-sp="confirm" data-id="'+l.id+'">Confirm order</button> <button class="btn" data-sp="decline" data-id="'+l.id+'">Decline</button>':'')+'</td></tr>').join('')+'</tbody></table></div>':'<div class="empty">No order requests yet.</div>';
  h+='</div></section>';

  h+='<section class="panel" style="margin-top:16px"><div class="panel-head"><h2>Replies waiting for your approval ('+drafts.length+')</h2></div><div class="panel-body">';
  h+=drafts.length?drafts.map(d=>'<div style="border:1px solid var(--line);border-radius:12px;padding:12px;margin-bottom:10px"><div class="subtext" style="margin-bottom:6px">'+rel(d.created_at)+'</div><div style="white-space:pre-wrap">'+esc(d.body)+'</div><div style="margin-top:10px"><button class="btn primary" data-sp="send" data-id="'+d.id+'">Send as VTG AI Agent</button> <button class="btn" data-sp="discard" data-id="'+d.id+'">Discard</button></div></div>').join(''):'<div class="empty">Nothing waiting.</div>';
  h+='</div></section>';

  h+='<div class="grid2" style="margin-top:16px"><section class="panel"><div class="panel-head"><h2>Agent activity</h2></div><div class="panel-body">'+(activity.length?activity.map(a=>'<div style="padding:7px 0;border-bottom:1px solid var(--line)"><strong>'+esc(({replied:'Replied',drafted:'Drafted a reply',order_lead:'Took an order request',skipped:'Skipped',error:'Problem'})[a.action]||a.action)+'</strong> <span class="subtext">· '+rel(a.created_at)+'</span><div class="subtext">'+esc(String(a.detail||'').slice(0,160))+'</div></div>').join(''):'<div class="empty">No activity yet.</div>')+'</div></section>'
   +'<section class="panel"><div class="panel-head"><h2>VTG commission on your paid orders</h2></div><div class="panel-body"><p style="margin:0">Paid order value: <strong>'+ngn(gross)+'</strong></p><p style="margin:6px 0 0">Commission accrued: <strong>'+ngn(comm)+'</strong></p><p class="subtext" style="margin:10px 0 0">Commission is calculated automatically when a buyer pays through VTG, at the rate of your plan on that day.</p></div></section></div>';
  root.innerHTML=h;
 }

 async function act(el){
  const a=el.dataset.sp,id=el.dataset.id;el.disabled=true;
  try{
   await ctx();
   if(a==='renew'){
    const {data,error}=await client.functions.invoke('vtg-payments/initialize',{body:{plan:'pro',months:Number(el.dataset.months||1)}});
    if(error||data?.error){let m=data?.error;try{if(!m&&error?.context)m=(await error.context.json()).error}catch(_){ }throw new Error(m||'Could not start checkout. Please try again.')}
    if(data.authorizationUrl){window.location.href=data.authorizationUrl;return}
    throw new Error('Checkout did not start.');
   }
   if(a==='confirm'){const {error}=await client.rpc('vtg_confirm_agent_lead',{p_lead_id:id});if(error)throw error;note('Order created. The buyer has been notified.')}
   if(a==='decline'){const {error}=await client.rpc('vtg_decline_agent_lead',{p_lead_id:id});if(error)throw error;note('Request declined.')}
   if(a==='send'||a==='discard'){const {error}=await client.rpc('vtg_send_agent_draft',{p_draft_id:id,p_discard:a==='discard'});if(error)throw error;note(a==='send'?'Reply sent.':'Draft discarded.')}
   busy=false;await load();
  }catch(e){note(e.message||'Something went wrong.',true);el.disabled=false}
 }
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#sellerProRoot [data-sp]');if(b)act(b)});
 document.addEventListener('submit',async e=>{
  if(e.target.id!=='sproForm')return;e.preventDefault();
  try{await ctx();const {error}=await client.rpc('vtg_set_agent_settings',{p_enabled:$('sproOn').checked,p_mode:$('sproMode').value,p_tone:$('sproTone').value,p_instructions:$('sproIns').value});if(error)throw error;note('Agent settings saved.')}
  catch(err){note(err.message||'Could not save.',true)}
 });
 function watch(){const p=$('page-sellerpro');if(!p)return;new MutationObserver(()=>{if(p.classList.contains('active')){busy=false;load()}}).observe(p,{attributes:true,attributeFilter:['class']});if(p.classList.contains('active'))load();}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
 if(location.hash==='#sellerpro')setTimeout(()=>{const b=document.querySelector('[data-page="sellerpro"]');if(b)b.click()},600);
})();
