// Compact, isolated product controls. No workspace boot or product settings on page load.
(()=>{
 const panel=document.getElementById('flatCode');
 const source=panel.querySelector('.flatSnippets');
 const full=panel.querySelector('.fullScene');
 const close=panel.querySelector('[popovertargetaction]');
 AtlasUI.mountButton(close,{variant:'close'});
 let anchor;
 function place(){
  if(!anchor)return;
  const r=anchor.getBoundingClientRect(),gap=8,edge=12;
  const top=document.querySelector('.bar').getBoundingClientRect().bottom+gap;
  if(!r.width||r.bottom<=top-gap||r.top>=innerHeight){panel.hidePopover();return}
  const above=r.top-top-gap,below=innerHeight-r.bottom-gap-edge;
  const up=panel.scrollHeight>below&&above>below;
  panel.style.maxHeight=Math.max(0,up?above:below)+'px';
  const library=document.getElementById('library').getBoundingClientRect();
  const left=Math.min(r.left+(r.width-panel.offsetWidth)/2,library.right-panel.offsetWidth);
  panel.style.left=Math.max(edge,library.left,left)+'px';
  panel.style.top=(up?r.top-gap-panel.offsetHeight:r.bottom+gap)+'px';
 }
 panel.addEventListener('beforetoggle',event=>{
  if(event.newState==='closed'){
   anchor?.setAttribute('aria-expanded','false');
   anchor=null;
   window.removeEventListener('scroll',place);
   window.removeEventListener('resize',place);
  }
 });
 window.bindAtlasCode=(code,title,content,scene)=>{
    code.setAttribute('aria-haspopup','dialog');
    code.setAttribute('aria-controls',panel.id);
    code.popoverTargetElement=panel;
    code.onclick=event=>{
     event.preventDefault();
     if(code.getAttribute('aria-disabled')==='true')return;
     if(anchor===code){panel.hidePopover();return}
     if(anchor)panel.hidePopover();
     anchor=code;
     panel.querySelector('#flatCodeTitle').textContent=title;
     source.innerHTML=content();
     full.hidden=!scene;
     full.onclick=()=>{panel.hidePopover();scene()};
     AtlasUI.openPopover(panel,code,{gap:8});
     panel.scrollTop=0;
     place();
     window.addEventListener('scroll',place,{passive:true});
     window.addEventListener('resize',place);
    };
 };
})();
