/* Admin-only buyer profile photo review queue. */
(function(){
 'use strict';
 const rows=document.getElementById('profilePhotoReviewRows');
 const count=document.getElementById('profilePhotoReviewCount');
 if(!rows||!count)return;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let client;
 async function load(){
  count.textContent='Loading…';rows.innerHTML='<tr><td colspan="5" class="emptyHint">Loading profile photo requests…</td></tr>';
  const result=await client.rpc('vtg_admin_profile_photo_queue');
  if(result.error)throw result.error;
  const items=Array.isArray(result.data)?result.data:[];
  count.textContent=items.length+' awaiting review';
  if(!items.length){rows.innerHTML='<tr><td colspan="5" class="emptyHint">No buyer profile photos are waiting for approval.</td></tr>';return;}
  rows.innerHTML=items.map((item,i)=>'<tr>'+
   '<td><strong>'+esc(item.full_name||'Buyer')+'</strong></td>'+
   '<td>'+esc(item.email||'—')+'</td>'+
   '<td><a href="'+esc(item.pending_avatar_url)+'" target="_blank" rel="noopener"><img src="'+esc(item.pending_avatar_url)+'" alt="Submitted buyer profile photo" loading="lazy" style="width:76px;height:76px;object-fit:cover;border-radius:50%;border:1px solid var(--line)"></a></td>'+
   '<td>'+esc(item.submitted_at?new Date(item.submitted_at).toLocaleString():'—')+'</td>'+
   '<td style="white-space:nowrap"><button class="btn primary" type="button" data-photo-decision="approved" data-index="'+i+'">Approve</button> <button class="btn" type="button" data-photo-decision="rejected" data-index="'+i+'">Disapprove</button></td></tr>').join('');
  rows._items=items;
 }
 async function init(){
  try{
   const auth=await window.VTG_AUTH_READY;
   const current=await auth.getCurrent();
   if(!current||current.user.role!=='admin'||current.user.accountEnvironment!=='staff'){
    rows.innerHTML='<tr><td colspan="5" class="emptyHint">Administrator access is required.</td></tr>';count.textContent='Restricted';return;
   }
   client=auth.client;
   await load();
  }catch(error){rows.innerHTML='<tr><td colspan="5" class="emptyHint">'+esc(error.message||'Could not load photo review queue.')+'</td></tr>';count.textContent='Unavailable';}
 }
 rows.addEventListener('click',async event=>{
  const button=event.target.closest('[data-photo-decision]');
  if(!button||!client)return;
  const item=(rows._items||[])[Number(button.dataset.index)];
  if(!item)return;
  let note=null;
  if(button.dataset.photoDecision==='rejected'){
   note=window.prompt('Why is this profile photo being disapproved? Please provide a short reason.');
   if(note===null)return;
   note=note.trim();
   if(!note){window.alert('A reason is required when disapproving a photo.');return;}
  }else if(!window.confirm('Approve this buyer profile photo? It will become visible in the buyer dashboard and chat messages.'))return;
  button.disabled=true;
  const decision=button.dataset.photoDecision;
  try{
   const result=await client.rpc('vtg_admin_review_profile_photo',{p_user_id:item.user_id,p_decision:decision,p_note:note});
   if(result.error)throw result.error;
   window.alert(decision==='approved'?'Profile photo approved.':'Profile photo disapproved. The buyer can submit another photo.');
   await load();
  }catch(error){window.alert(error.message||'The profile photo review could not be saved.');button.disabled=false;}
 });
 window.addEventListener('focus',()=>{if(client)load().catch(()=>{});});
 init();
})();