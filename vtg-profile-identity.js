/* VTG shared identity: member portraits and verified organisation marks across the platform. */
(function(){
 'use strict';
 if(window.VTGProfileIdentity)return;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const initials=s=>String(s||'VTG').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'V';
 const style=`
 .vtg-profile-identity{display:flex;align-items:center;gap:9px;min-width:0;margin-left:6px;padding:4px 7px 4px 4px;border:1px solid var(--line,#dfe5ec);border-radius:999px;background:var(--surface,#fff);color:var(--ink,#17212b);font:600 11px/1.25 Inter,Arial,sans-serif}
 .vtg-profile-identity .vtg-pi-image,.vtg-profile-identity .vtg-pi-fallback{width:36px;height:36px;flex:0 0 36px;border-radius:50%;object-fit:cover;display:grid;place-items:center;background:#f1e4e2;color:#702a30;font-weight:800}
 .vtg-profile-identity .vtg-pi-copy{display:grid;min-width:0;max-width:150px;text-align:left}
 .vtg-profile-identity .vtg-pi-copy strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px}
 .vtg-profile-identity .vtg-pi-copy small{color:var(--muted,#687687);font-size:9px;text-transform:capitalize}
 .vtg-profile-identity button{border:0;background:transparent;color:inherit;cursor:pointer;font:700 10px/1.2 Inter,Arial,sans-serif;padding:5px 6px;border-radius:6px}
 .vtg-profile-identity button:hover{background:var(--surface2,#f2f5f8)}
  .vtg-profile-identity input,.vtg-pi-file{display:none!important}
 .vtg-profile-editable{cursor:pointer}
 .vtg-pi-status{font-size:10px;color:var(--muted,#687687);margin-left:4px}
  .vtg-profile-identity .vtg-pi-image{border:1px solid #0001}
 .vtg-buyer-header-profile{display:flex;align-items:center;gap:9px;margin-left:8px;padding:3px 10px 3px 4px;border-left:1px solid var(--line,#dfe5ec);min-width:0;color:var(--ink,#17212b)}
 .vtg-buyer-header-profile img,.vtg-buyer-header-profile .vtg-bhp-fallback{width:36px;height:36px;flex:0 0 36px;border-radius:50%;object-fit:cover;display:grid;place-items:center;background:#f1e4e2;color:#702a30;font-weight:800}
 .vtg-buyer-header-profile .vtg-bhp-copy{display:grid;min-width:0;max-width:160px;line-height:1.25}
 .vtg-buyer-header-profile strong{font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .vtg-buyer-header-profile small{font-size:10px;color:var(--muted,#687687);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .vtg-buyer-header-profile em{font-size:9px;color:#9a6a18;font-style:normal}
 @media(max-width:760px){.vtg-buyer-header-profile{gap:5px;padding:2px 4px;margin-left:2px}.vtg-buyer-header-profile img,.vtg-buyer-header-profile .vtg-bhp-fallback{width:30px;height:30px;flex-basis:30px}.vtg-buyer-header-profile .vtg-bhp-copy{max-width:92px}.vtg-buyer-header-profile small{display:none}}
 @media(max-width:480px){.vtg-buyer-header-profile .vtg-bhp-copy{display:none}.vtg-buyer-header-profile{border-left:0;padding:0}}
 html[data-vtg-role="buyer"] .profile .avatar{position:relative;cursor:pointer;overflow:hidden;isolation:isolate}
 html[data-vtg-role="buyer"] .profile .avatar:after{content:'＋';position:absolute;right:0;bottom:0;width:15px;height:15px;border-radius:50%;display:grid;place-items:center;background:#1558D6;color:#fff;border:2px solid var(--panel,#fff);font:800 11px/1 Arial,sans-serif;z-index:2}
 html[data-vtg-role="buyer"] .profile .avatar[data-uploading='true']:after{content:'…';background:#687687}
 .vtg-pi-existing-change{border:0;background:transparent;color:var(--muted,#687687);font:700 9px/1.2 Inter,Arial,sans-serif;cursor:pointer;padding:4px 6px;border-radius:6px}
 .vtg-pi-existing-change:hover{background:var(--surface2,#f2f5f8)}
 @media(max-width:640px){.vtg-profile-identity{gap:5px;padding:3px}.vtg-profile-identity .vtg-pi-copy{max-width:90px}.vtg-profile-identity .vtg-pi-copy small{display:none}.vtg-profile-identity button{font-size:9px;padding:4px}}
 `;
 function addStyle(){if(document.getElementById('vtg-profile-identity-style'))return;const s=document.createElement('style');s.id='vtg-profile-identity-style';s.textContent=style;document.head.append(s);}
 function injectAuth(){
  if(window.VTG_AUTH_READY)return Promise.resolve();
  return new Promise((resolve,reject)=>{
   const existing=document.querySelector('script[data-vtg-profile-auth],script[src*="vtg-supabase-auth.js"]');
   if(existing){existing.addEventListener('load',()=>resolve(),{once:true});existing.addEventListener('error',reject,{once:true});return;}
   const s=document.createElement('script');s.src='/vtg-supabase-auth.js?v=20261130-profile-1';s.dataset.vtgProfileAuth='1';s.onload=resolve;s.onerror=()=>reject(new Error('Sign-in service could not load'));document.head.append(s);
  });
 }
 async function start(){
  try{
   await injectAuth();
   const auth=await window.VTG_AUTH_READY;
   const current=await auth.getCurrent();if(!current?.user)return;
   const client=auth.client,user=current.user;
   const {data:profile,error}=await client.from('profiles').select('id,full_name,email,role,account_environment,avatar_url,avatar_alt,pending_avatar_url,avatar_review_status,avatar_review_note').eq('id',user.id).maybeSingle();
   if(error)throw error;if(!profile)return;
   let imageUrl=profile.avatar_url||'',imageAlt=profile.avatar_alt||'Member profile photo',displayName=profile.full_name||user.fullName||user.email||'VTG member';
   const role=profile.role||user.role||'buyer',isBusiness=['supplier','bank','agent'].includes(role)&&profile.account_environment!=='staff';
   if(isBusiness){
    const table=({supplier:'supplier_profiles',bank:'bank_profiles',agent:'agent_profiles'})[role];
    const nameColumn=({supplier:'company_name',bank:'bank_name',agent:'agency_name'})[role];
    const {data:business,error:businessError}=await client.from(table).select('logo_url,'+nameColumn).eq('user_id',user.id).maybeSingle();
    if(!businessError&&business){imageUrl=business.logo_url||'';imageAlt=role==='bank'?'Bank logo':role==='supplier'?'Company logo':'Agency logo';displayName=business[nameColumn]||displayName;}
   }
   const roleLabel=role==='admin'?'Administrator':role.replaceAll('_',' '),identitySub=isBusiness&&profile.full_name&&profile.full_name!==displayName?profile.full_name+' · '+roleLabel:roleLabel;
   const avatarHtml=imageUrl?'<img class="vtg-pi-image" src="'+esc(imageUrl)+'" alt="'+esc(imageAlt)+'">':'<span class="vtg-pi-fallback">'+esc(initials(displayName))+'</span>';
   const chip=document.createElement('div');chip.className='vtg-profile-identity';chip.innerHTML=avatarHtml+'<span class="vtg-pi-copy"><strong>'+esc(displayName)+'</strong><small>'+esc(identitySub)+'</small></span><button type="button" class="vtg-pi-change">'+(isBusiness?'Change logo':'Change photo')+'</button><input type="file" accept="image/jpeg,image/png,image/webp" aria-label="'+(isBusiness?'Upload organisation logo':'Upload profile photo')+'">';
   const fileInput=chip.querySelector('input'),change=chip.querySelector('button');fileInput.className='vtg-pi-file';
   const edit=()=>fileInput.click();change.addEventListener('click',edit);chip.querySelector('.vtg-pi-image,.vtg-pi-fallback')?.addEventListener('click',edit);
   change.disabled=false;
   const imageHost=chip.querySelector('.vtg-pi-image,.vtg-pi-fallback');
   if(imageHost)imageHost.classList.add('vtg-profile-editable');
   // Upgrade existing avatar slots and keep a visible upload control beside them.
   const oldAvatar=document.getElementById('avatar');
   const nameSlot=document.getElementById('profileName')||document.getElementById('userName');
   const target=document.querySelector('#vsHeader .vtg-inner-actions')||document.querySelector('header.topbar .topActions,header.topbar .topactions,header.topbar .top-controls,header.topbar .actions,header.topbar .topActions');
   let visibleChange=change;
   if(target&&(!oldAvatar||!nameSlot)){const old=target.querySelector('.vtg-profile-identity');if(old)old.remove();target.append(chip);if(oldAvatar&&!nameSlot)oldAvatar.hidden=true;}
   else if(oldAvatar){
    // The existing circular sidebar avatar is the upload control. Do not add a
    // second Change photo/logo button elsewhere in the profile row.
    visibleChange=change;document.body.append(fileInput);
    oldAvatar.setAttribute('role','button');oldAvatar.setAttribute('tabindex','0');
    oldAvatar.setAttribute('aria-label',isBusiness?'Upload organisation logo':'Upload profile photo');
    oldAvatar.title=isBusiness?'Change organisation logo':'Change profile photo';
    oldAvatar.addEventListener('click',edit);
    oldAvatar.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();edit();}});
   }
   if(oldAvatar){
    oldAvatar.innerHTML=imageUrl?'<img src="'+esc(imageUrl)+'" alt="'+esc(imageAlt)+'">':esc(initials(displayName));
    oldAvatar.setAttribute('aria-label',displayName+' profile image');oldAvatar.title='Your VTG profile image';
    oldAvatar.style.overflow='hidden';
    const img=oldAvatar.querySelector('img');if(img){img.style.width='100%';img.style.height='100%';img.style.objectFit='cover';img.style.borderRadius='inherit';}
   }
   if(nameSlot)nameSlot.textContent=displayName;
   let headerStatus=null;
   if(role==='buyer'){
    const headerTarget=document.querySelector('.topbar .actions');
    if(headerTarget){
     const header=document.createElement('div');header.className='vtg-buyer-header-profile';
     header.innerHTML=(imageUrl?'<img src="'+esc(imageUrl)+'" alt="'+esc(imageAlt)+'">':'<span class="vtg-bhp-fallback">'+esc(initials(displayName))+'</span>')+
      '<span class="vtg-bhp-copy"><strong>'+esc(displayName)+'</strong><small>'+esc(profile.email||user.email||'Buyer account')+'</small><em data-avatar-review-status></em></span>';
     headerTarget.append(header);headerStatus=header.querySelector('[data-avatar-review-status]');
     if(headerStatus&&profile.avatar_review_status==='pending')headerStatus.textContent='Photo awaiting admin approval';
     else if(headerStatus&&profile.avatar_review_status==='rejected')headerStatus.textContent='Last photo was not approved';
    }
   }
   // Keep identity available to other dashboard modules in this tab.
   user.avatarUrl=profile.avatar_url||null;user.logoUrl=isBusiness?imageUrl:null;
   try{const saved=JSON.parse(localStorage.getItem('vtg-auth')||'{}');if(saved.user){saved.user.avatarUrl=user.avatarUrl;saved.user.logoUrl=user.logoUrl;localStorage.setItem('vtg-auth',JSON.stringify(saved));}}catch(_){}
   fileInput.addEventListener('change',async()=>{
    const file=fileInput.files?.[0];if(!file)return;
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){alert('Choose a JPG, PNG or WebP image no larger than 5 MB.');fileInput.value='';return;}
    visibleChange.disabled=true;visibleChange.textContent='Uploading…';if(oldAvatar){oldAvatar.dataset.uploading='true';oldAvatar.title='Uploading image…';}
    try{
     let nextUrl='';
     if(isBusiness){
      const signed=await client.functions.invoke('vtg-verification/logo-upload-url',{body:{fileName:file.name,mimeType:file.type,fileSize:file.size}});
      if(signed.error||!signed.data?.path||!signed.data?.token)throw signed.error||new Error(signed.data?.error||'Could not prepare the logo upload.');
      const uploaded=await client.storage.from('vtg-company-logos').uploadToSignedUrl(signed.data.path,signed.data.token,file,{contentType:file.type,upsert:false});
      if(uploaded.error)throw uploaded.error;
      const saved=await client.functions.invoke('vtg-verification/logo',{body:{path:signed.data.path}});
      if(saved.error||!saved.data?.logoUrl)throw saved.error||new Error(saved.data?.error||'Could not save the new logo.');
      nextUrl=saved.data.logoUrl;
     }else{
      const ext=file.type==='image/jpeg'?'jpg':file.type==='image/png'?'png':'webp';
      const path=user.id+'/'+crypto.randomUUID()+'.'+ext;
      const uploaded=await client.storage.from('vtg-profile-images').upload(path,file,{cacheControl:'3600',contentType:file.type,upsert:false});
      if(uploaded.error)throw uploaded.error;
      nextUrl=client.storage.from('vtg-profile-images').getPublicUrl(path).data.publicUrl;
      const updated=await client.from('profiles').update({pending_avatar_url:nextUrl,avatar_review_status:'pending',avatar_review_note:null,updated_at:new Date().toISOString()}).eq('id',user.id);
      if(updated.error)throw updated.error;
      if(headerStatus)headerStatus.textContent='Photo awaiting admin approval';
     }
     if(isBusiness){
      const newImg=chip.querySelector('.vtg-pi-image');
      if(newImg){newImg.src=nextUrl;}else{const fallback=chip.querySelector('.vtg-pi-fallback');if(fallback){const img=document.createElement('img');img.className='vtg-pi-image';img.alt=imageAlt;img.src=nextUrl;fallback.replaceWith(img);img.classList.add('vtg-profile-editable');img.addEventListener('click',edit);}}
      if(oldAvatar){oldAvatar.innerHTML='<img src="'+esc(nextUrl)+'" alt="'+esc(imageAlt)+'">';const im=oldAvatar.querySelector('img');im.style.width='100%';im.style.height='100%';im.style.objectFit='cover';im.style.borderRadius='inherit';}
     }
     user.avatarUrl=isBusiness?user.avatarUrl:profile.avatar_url||null;user.logoUrl=isBusiness?nextUrl:null;
     try{const saved=JSON.parse(localStorage.getItem('vtg-auth')||'{}');if(saved.user){saved.user.avatarUrl=user.avatarUrl;saved.user.logoUrl=user.logoUrl;localStorage.setItem('vtg-auth',JSON.stringify(saved));}}catch(_){}
     visibleChange.textContent=isBusiness?'Change logo':'Change photo';if(oldAvatar){delete oldAvatar.dataset.uploading;oldAvatar.title=isBusiness?'Change organisation logo':'Change profile photo';}
     const note=document.createElement('span');note.className='vtg-pi-status';note.textContent=isBusiness?'Saved':'Submitted for admin approval';chip.append(note);setTimeout(()=>note.remove(),3500);
    }catch(error){alert(error?.message||'The image could not be uploaded. Please try again.');visibleChange.textContent=isBusiness?'Change logo':'Change photo';if(oldAvatar){delete oldAvatar.dataset.uploading;oldAvatar.title=isBusiness?'Change organisation logo':'Change profile photo';}}
    finally{visibleChange.disabled=false;fileInput.value='';}
   });
  }catch(error){console.warn('VTG profile identity unavailable:',error);}
 }
 window.VTGProfileIdentity={refresh:start};addStyle();if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();