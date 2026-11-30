/* VTG member dashboard sidebar identity layout. */
(function(){
 'use strict';
 if(window.__vtgSidebarMemberCard)return;window.__vtgSidebarMemberCard=true;
 const css=`.vtg-sidebar-member-card{display:flex;flex-direction:column;align-items:center;text-align:center;gap:8px;padding:18px 10px 17px;margin:0 0 12px;border-bottom:1px solid #2c343d;color:#f5f7f9;min-width:0}
 .vtg-sidebar-member-card .vtg-smc-photo,.vtg-sidebar-member-card .vtg-smc-fallback{width:104px;height:104px;flex:0 0 104px;border-radius:50%;object-fit:cover;display:grid;place-items:center;background:#f1d6d4;color:#81232a;font-size:26px;font-weight:800;border:3px solid #ffffff22;box-shadow:0 4px 16px #0003}
 .vtg-sidebar-member-card .vtg-smc-name{font-size:13px;font-weight:900;line-height:1.35;overflow-wrap:anywhere;max-width:100%}
 .vtg-sidebar-member-card .vtg-smc-meta{font-size:11px;font-weight:800;line-height:1.5;color:#aab5bf;overflow-wrap:anywhere;max-width:100%}
 .vtg-sidebar-member-card .vtg-smc-id{font-size:11px;font-weight:900;letter-spacing:.04em;color:#f0c36c;line-height:1.4}.vtg-sidebar-member-card .vtg-smc-status{font-size:10px;color:#f0c36c;line-height:1.4}
 .vtg-sidebar-member-card .vtg-smc-photo.is-editable,.vtg-sidebar-member-card .vtg-smc-fallback.is-editable{cursor:pointer}
 .vtg-sidebar-member-card .vtg-smc-photo.is-editable:hover{outline:3px solid #ffffff55;outline-offset:3px}
 .sidebar>.brand,.side>.brand{display:none!important}
 .sidebar>.profile{display:none!important}
 @media(max-width:680px){.vtg-sidebar-member-card{padding:16px 8px 14px}.vtg-sidebar-member-card .vtg-smc-photo,.vtg-sidebar-member-card .vtg-smc-fallback{width:88px;height:88px;flex-basis:88px}}
 `;
 const addStyle=()=>{if(document.getElementById('vtg-sidebar-member-card-style'))return;const s=document.createElement('style');s.id='vtg-sidebar-member-card-style';s.textContent=css;document.head.append(s)};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const initials=s=>String(s||'VTG').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'V';
 async function start(){
  try{
   const ready=window.VTG_AUTH_READY;if(!ready)return;const auth=await ready;const current=await auth.getCurrent();if(!current?.user)return;
   const user=current.user,client=auth.client;const {data:p,error}=await client.from('profiles').select('vtg_user_id,full_name,email,role,avatar_url,avatar_review_status').eq('id',user.id).maybeSingle();if(error||!p)return;
   const name=p.full_name||user.fullName||user.email||'VTG member',email=p.email||user.email||'',role=(p.role||user.role||'member').replaceAll('_',' ');
   const side=document.querySelector('.sidebar,.side');if(!side)return;
   if(side.querySelector('.vtg-sidebar-member-card'))return;
   const card=document.createElement('section');card.className='vtg-sidebar-member-card';card.setAttribute('aria-label','Your profile');
   const photo=p.avatar_url?'<img class="vtg-smc-photo" src="'+esc(p.avatar_url)+'" alt="'+esc(name)+' profile picture">':'<div class="vtg-smc-fallback" aria-label="'+esc(name)+'">'+esc(initials(name))+'</div>';
   card.innerHTML=photo+'<div class="vtg-smc-id">'+esc(p.vtg_user_id||user.vtgUserId||'VTG ID pending')+'</div><div class="vtg-smc-name">'+esc(name)+'</div><div class="vtg-smc-meta">'+esc(email)+'</div><div class="vtg-smc-meta">'+esc(role)+'</div>'+(p.avatar_review_status==='pending'?'<div class="vtg-smc-status">Photo awaiting admin approval</div>':p.avatar_review_status==='rejected'?'<div class="vtg-smc-status">Last photo was not approved</div>':'');
   const existingAvatar=document.getElementById('avatar');
   const picture=card.querySelector('.vtg-smc-photo,.vtg-smc-fallback');
   if(existingAvatar){picture?.classList.add('is-editable');picture?.addEventListener('click',()=>existingAvatar.click());existingAvatar.setAttribute('aria-hidden','true');}
   const brand=side.querySelector(':scope > .brand');
   if(brand){brand.insertAdjacentElement('afterend',card);brand.hidden=true;}
   else side.insertBefore(card,side.firstChild);
   // Remove the former bottom identity block; keep its original avatar node alive
   // (its click handler opens the approved photo upload flow).
   const oldProfile=side.querySelector(':scope > .profile');if(oldProfile){oldProfile.style.display='none';oldProfile.setAttribute('aria-hidden','true');}
   // The header is reserved for navigation and controls, not personal identifiers.
   document.querySelectorAll('.topbar .vtg-profile-identity,.topbar .vtg-buyer-header-profile,.topbar .vtg-uid,.vf-controls .vtg-uid').forEach(n=>n.remove());
  }catch(e){console.warn('VTG sidebar profile layout unavailable:',e)}
 }
 addStyle();if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
 setTimeout(()=>document.querySelectorAll('.topbar .vtg-profile-identity,.topbar .vtg-buyer-header-profile,.topbar .vtg-uid,.vf-controls .vtg-uid').forEach(n=>n.remove()),1200);
})();
