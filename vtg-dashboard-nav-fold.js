/* VTG dashboard navigation: all left-rail groups start folded; users expand them manually. */
(function(){
  'use strict';
  function foldExistingGroups(root){
    root.querySelectorAll('[data-group]').forEach(function(button){
      var key=button.getAttribute('data-group');
      var items=root.querySelector('[data-items="'+key+'"]');
      button.setAttribute('aria-expanded','false');
      if(items) items.classList.add('closed');
    });
    root.querySelectorAll('.navgroup-toggle[data-navgroup]').forEach(function(button){
      var key=button.getAttribute('data-navgroup');
      var items=root.querySelector('[data-navitems="'+key+'"]');
      button.setAttribute('aria-expanded','false');
      if(items) items.classList.add('closed');
    });
  }
  function makeHeadingFoldable(root){
    root.querySelectorAll('.navlabel,.navLabel,.sideLabel').forEach(function(label,index){
      if(label.dataset.vtgFoldReady==='true') return;
      var nav=label.nextElementSibling;
      if(!nav || nav.tagName!=='NAV') return;
      var button=document.createElement('button');
      button.type='button';
      button.className='vtg-nav-fold-heading';
      button.setAttribute('aria-expanded','false');
      button.innerHTML='<span></span><span class="vtg-nav-fold-chevron" aria-hidden="true">⌄</span>';
      button.querySelector('span').textContent=label.textContent.trim();
      if(!nav.id) nav.id='vtg-fold-nav-'+index+'-'+Math.random().toString(36).slice(2,7);
      button.setAttribute('aria-controls',nav.id);
      label.replaceWith(button);
      nav.classList.add('vtg-nav-fold-items');
      nav.hidden=true;
      button.addEventListener('click',function(){
        var opening=button.getAttribute('aria-expanded')!=='true';
        button.setAttribute('aria-expanded',String(opening));
        nav.hidden=!opening;
      });
      button.dataset.vtgFoldReady='true';
    });
  }
  function init(){
    document.querySelectorAll('.sidebar,.side').forEach(function(root){
      foldExistingGroups(root);
      /* Buyer, supplier and bank already have individual user-controlled groups. */
      if(!root.querySelector('[data-group],.navgroup-toggle[data-navgroup]')) makeHeadingFoldable(root);
    });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();