'use strict';
(()=>{
 const nav=document.querySelector('#catalogNav');
 const library=document.querySelector('#library');
 const header=document.querySelector('.bar');
 const compact=matchMedia('(max-width:960px)');
 function layout(){
  if(compact.matches)nav.setAttribute('popover','auto');
  else nav.removeAttribute('popover');
  syncSection();
 }
 function syncSection(){
  const section=library.getBoundingClientRect().top<=header.offsetHeight+32?'library':'foundations';
  if(nav.dataset.section!==section)nav.dataset.section=section;
 }
 // Native popover supplies light dismissal, Escape and keyboard focus return.
 nav.querySelector('a[href="#tokens/0"]').onclick=e=>{
  e.preventDefault();
  nav.querySelector('[data-group="0"]').click();
 };
 nav.addEventListener('click',e=>{
  if(e.target.closest('button,a')&&nav.matches(':popover-open'))nav.hidePopover();
 },true);
 nav.addEventListener('toggle',e=>{
  if(e.newState==='open'){
   const group=nav.dataset.section==='library'?'#tierFilters':'#filters';
   nav.querySelector(group+' [aria-pressed=true]')?.focus();
  }
 });
 compact.addEventListener('change',layout);
 window.addEventListener('scroll',syncSection,{passive:true});
 window.addEventListener('resize',syncSection);
 new ResizeObserver(syncSection).observe(document.querySelector('#foundations'));
 layout();
})();
