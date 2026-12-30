(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=v=>typeof window.esc==='function'?window.esc(v):String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let loading=false,queued=false,client=null,buyerId=null,liveChannel=null;
async function getClient(){
 const auth=await window.VTG_AUTH_READY;if(!auth?.client)throw new Error('VTG secure account service is unavailable. Please reload and try again.');
 const {data,error}=await auth.client.auth.getSession();if(error)throw error;if(!data.session)throw new Error('Your secure session has expired. Please sign in again.');buyerId=data.session.user.id;
 const {data:p,error:pe}=await auth.client.from('profiles').select('role,is_active').eq('id',data.session.user.id).single();if(pe)throw pe;
 if(p.role!=='buyer'||!p.is_active)throw new Error('An active buyer account is required.');return auth.client;
}
function date(v,time){if(!v)return 'Date not supplied';const d=new Date(v);if(Number.isNaN(d.getTime()))return 'Date unavailable';return d.toLocaleString(undefined,time?{dateStyle:'medium',timeStyle:'short'}:{dateStyle:'medium'});}
function label(v){return String(v||'update').replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());}
function renderEvents(a){if(!a.length)return '<p class="small muted" style="margin:9px 0 0">No logistics events have been recorded for this shipment yet.</p>';return '<div class="notice" style="margin-top:10px"><strong>Recorded logistics events</strong><div style="margin-top:6px">'+a.map(e=>'<p style="margin:6px 0"><b>'+esc(label(e.event_type))+'</b>'+(e.location?' · '+esc(e.location):'')+(e.description?' — '+esc(e.description):'')+' <small>'+esc(date(e.event_time,true))+'</small></p>').join('')+'</div></div>';}
function renderMilestones(a){if(!a.length)return '<p class="small muted" style="margin:9px 0 0">No order milestones have been recorded yet.</p>';return '<div class="notice" style="margin-top:10px"><strong>Order milestones</strong><div style="margin-top:6px">'+a.map(e=>'<p style="margin:7px 0"><b>'+esc(label(e.milestone))+'</b> · '+esc(date(e.event_at,true))+(e.location?' · '+esc(e.location):'')+'<br><span class="small muted">'+esc(e.description)+'</span></p>').join('')+'</div></div>';}
function scheduleLoad(){if(queued)return;queued=true;setTimeout(()=>{queued=false;load();},180);}
async function load(){
 const host=$('liveOrdersRows');if(!host||loading)return;
 
 loading=true;host.innerHTML='<div class="empty">Loading account-linked orders from VTG…</div>';
 try{
  client=client||await getClient();
  const {data:orders,error}=await client.from('trade_orders').select('id,reference,status,quantity,unit_price,currency,incoterm,origin_port,destination_port,created_at,supplier_id,closed_at,delivery_confirmed_by,supplier:profiles!trade_orders_supplier_id_fkey(full_name),product:products(name)').eq('buyer_id',buyerId).order('created_at',{ascending:false}).limit(100);
  if(error)throw error;if(!orders?.length){host.innerHTML='<div class="empty">No orders have been created for this buyer account yet. An accepted supplier quotation can create a linked trade order.</div>';return;}
  const payRes=await client.from('vtg_payments').select('id,purpose,order_id,description,amount_ngn,status,provider_reference,paid_at').eq('buyer_id',buyerId).order('created_at',{ascending:false});
  const pays=payRes.error?[]:(payRes.data||[]);
  const cards=await Promise.all(orders.map(async o=>{
   const [sr,mr]=await Promise.all([
    client.from('shipments').select('id,carrier,tracking_number,container_number,origin_port,destination_port,current_location,status,progress_percent,estimated_arrival,created_at').eq('order_id',o.id).order('created_at',{ascending:false}).limit(10),
    client.from('trade_order_milestones').select('id,milestone,description,location,event_at,created_by').eq('order_id',o.id).order('event_at',{ascending:false}).limit(50)
   ]);
   if(sr.error)throw sr.error;if(mr.error)throw mr.error;
   const shipCards=await Promise.all((sr.data||[]).map(async sh=>{
    const {data:ev,error:ee}=await client.from('shipment_events').select('id,event_type,description,location,event_time').eq('shipment_id',sh.id).order('event_time',{ascending:false}).limit(50);if(ee)throw ee;
    const progress=Number.isFinite(Number(sh.progress_percent))?Math.min(100,Math.max(0,Number(sh.progress_percent))):null;
    return '<div class="notice" style="margin-top:12px"><strong>Account-linked shipment record</strong><p style="margin:6px 0"><b>Status:</b> '+esc(label(sh.status||'not supplied'))+(sh.carrier?' · <b>Carrier:</b> '+esc(sh.carrier):'')+'</p>'+
    (sh.tracking_number?'<p style="margin:5px 0"><b>Tracking reference:</b> '+esc(sh.tracking_number)+'</p>':'')+(sh.container_number?'<p style="margin:5px 0"><b>Container:</b> '+esc(sh.container_number)+'</p>':'')+
    '<p style="margin:5px 0"><b>Route:</b> '+esc(sh.origin_port||'Origin not recorded')+' → '+esc(sh.destination_port||'Destination not recorded')+'</p>'+
    (sh.current_location?'<p style="margin:5px 0"><b>Last recorded location:</b> '+esc(sh.current_location)+'</p>':'')+(progress!==null?'<p style="margin:5px 0"><b>Recorded progress:</b> '+progress+'%</p>':'')+
    (sh.estimated_arrival?'<p style="margin:5px 0"><b>Estimated arrival:</b> '+esc(date(sh.estimated_arrival,false))+' (estimate)</p>':'')+(sh.origin_port&&sh.destination_port?'<p style="margin:8px 0 0"><a class="btn" href="/trade-atlas.html?o='+encodeURIComponent(sh.origin_port)+'&d='+encodeURIComponent(sh.destination_port)+(progress!==null?'&p='+progress:'')+'#routePlanner">View route on Trade Atlas</a></p>':'')+renderEvents(ev||[])+'</div>';
   }));
   const qty=Math.max(0,Number(o.quantity)||0),unit=Math.max(0,Number(o.unit_price)||0),total=(qty*unit).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
   const status=String(o.status||'pending').toLowerCase(),awaitingQuote=['draft','pending'].includes(status);
   const title=status==='pending'?'Quote request · '+(o.reference||'VTG reference'):status==='draft'?'Draft order · '+(o.reference||'VTG reference'):(o.reference||'VTG order');
   const statusLabel=status==='pending'?'QUOTE REQUEST PENDING':status==='draft'?'DRAFT — NOT CONFIRMED':label(status).toUpperCase();
   const valueLabel=awaitingQuote?'Supplier price not agreed':esc(o.currency||'USD')+' '+total;
   const milestoneHtml=awaitingQuote?'<p class="small muted" style="margin:9px 0 0">Order milestones begin after a supplier quotation is accepted and the trade order is confirmed.</p>':renderMilestones(mr.data||[]);
   const supplierMarkedDelivered=(mr.data||[]).some(m=>m.milestone==='delivered'&&m.created_by===o.supplier_id);
   const closeAction=!o.closed_at&&supplierMarkedDelivered?'<div class="notice" style="margin-top:12px"><strong>Goods marked as delivered</strong><p class="small">Confirm that you have received the goods to close this trade deal.</p><button class="btn primary" type="button" data-confirm-delivery="'+esc(o.id)+'">Confirm receipt & close deal</button></div>':o.closed_at?'<div class="notice" style="margin-top:12px"><strong>Deal closed</strong><p class="small">Buyer confirmed delivery on '+esc(date(o.closed_at,true))+'</p></div>':'';
   const naira=n=>'NGN '+Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
   const orderPay=pays.filter(x=>x.purpose==='order'&&x.order_id===o.id);const paidRow=orderPay.find(x=>x.status==='paid');
   const payAction=awaitingQuote||status==='cancelled'?'':paidRow?'<div class="notice" style="margin-top:12px"><strong>Payment received</strong><p class="small">'+esc(naira(paidRow.amount_ngn))+' paid on '+esc(date(paidRow.paid_at,true))+' · Ref '+esc(paidRow.provider_reference||'')+'</p></div>':'<div class="notice" style="margin-top:12px"><strong>Payment due</strong><p class="small">Pay securely with card, bank transfer or USSD through Paystack. VTG records the payment only after Paystack confirms it.</p><button class="btn primary" type="button" data-pay-order="'+esc(o.id)+'">Pay with Paystack</button></div>';
   const shipmentHtml=shipCards.length?shipCards.join(''):awaitingQuote?'<p class="small muted" style="margin:9px 0 0">Shipment tracking becomes relevant after the supplier quotation is accepted and a shipment is recorded.</p>':'<p class="small muted" style="margin:9px 0 0">No logistics-service shipment record is linked to this order yet. Shipment progress is not inferred from order status or trade assumptions.</p>';
   return '<article class="record-card"><div class="record-top"><div><strong>'+esc(title)+'</strong><p class="small muted">'+esc(o.supplier?.full_name||'Supplier')+' · '+esc(date(o.created_at,false))+'</p>'+(o.product?.name?'<p class="small muted">'+esc(o.product.name)+'</p>':'')+'</div><span class="chip">'+esc(statusLabel)+'</span></div>'+
   '<p style="margin:8px 0"><b>Quantity:</b> '+qty.toLocaleString()+' · <b>'+(awaitingQuote?'Quotation status:':'Order value:')+'</b> '+valueLabel+' · <b>Incoterm:</b> '+esc(o.incoterm||'Not specified')+'</p>'+
   '<p class="small muted"><b>Order route:</b> '+esc(o.origin_port||'Origin not recorded')+' → '+esc(o.destination_port||'Destination not recorded')+'</p>'+milestoneHtml+shipmentHtml+payAction+closeAction+'</article>';
  }));
  host.innerHTML=cards.join('');
 }catch(e){host.innerHTML='<div class="empty">Could not load account-linked orders. '+esc(e.message||'Supabase request failed')+' <button class="btn" type="button" id="retrySupabaseOrders">Try again</button></div>';$('retrySupabaseOrders')?.addEventListener('click',load);}
 finally{loading=false;}
}
async function connectRealtime(){try{client=client||await getClient();const {data}=await client.auth.getSession();const id=data?.session?.user?.id;if(!id||liveChannel)return;liveChannel=client.channel('buyer-orders-'+id)
 .on('postgres_changes',{event:'*',schema:'public',table:'trade_orders',filter:'buyer_id=eq.'+id},scheduleLoad)
 .on('postgres_changes',{event:'*',schema:'public',table:'trade_order_milestones'},scheduleLoad)
 .on('postgres_changes',{event:'*',schema:'public',table:'shipments'},scheduleLoad)
 .on('postgres_changes',{event:'*',schema:'public',table:'shipment_events'},scheduleLoad).subscribe();}catch(_){/* Manual refresh remains available. */}}
window.VTGBuyerOrders={load,refresh:load};
document.addEventListener('DOMContentLoaded',()=>{
 $('refreshLiveOrders')?.addEventListener('click',load);
 $('liveOrdersRows')?.addEventListener('click',async event=>{
  const pay=event.target.closest('[data-pay-order]');
  if(pay){pay.disabled=true;const old=pay.textContent;pay.textContent='Opening secure checkout…';
   try{client=client||await getClient();const {data,error}=await client.functions.invoke('vtg-payments/initialize',{body:{orderId:pay.dataset.payOrder}});if(error)throw error;if(data?.error)throw new Error(data.error);if(data?.paid){await load();return;}if(!data?.authorizationUrl)throw new Error('Checkout could not be opened.');location.assign(data.authorizationUrl);}
   catch(e){pay.disabled=false;pay.textContent=old;const note=document.createElement('p');note.className='small';note.textContent=e.message||'Could not start payment.';pay.insertAdjacentElement('afterend',note);}
   return;}
  const button=event.target.closest('[data-confirm-delivery]');if(!button)return;
  if(!window.confirm('Confirm that the goods for this order have been received? This will close the trade deal.'))return;
  button.disabled=true;
  try{const {data,error}=await client.rpc('vtg_confirm_order_delivery',{p_order_id:button.dataset.confirmDelivery});if(error)throw error;if(!data?.ok)throw new Error('Delivery confirmation was not completed.');await load();}
  catch(error){button.disabled=false;const note=document.createElement('p');note.className='small';note.textContent=error.message||'Could not close the deal.';button.insertAdjacentElement('afterend',note);}
 });
 load();connectRealtime();
},{once:true});
})();