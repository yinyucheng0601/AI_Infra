// Measure in viewport coordinates so the same task can move between two SVG cameras.
window.WseTaskMotion = (() => {
  let key, frame;
  function anchors(layer) {
    const points=new Map();
    const put=(id,node,dx=0,dy=0)=>{
      const r=node.getBoundingClientRect();
      if(r.width && r.height) points.set(id,{node,x:r.x+dx+r.width/2,y:r.y+dy+r.height/2,w:r.width,h:r.height});
    };
    const guide=document.querySelector('#architecture-frame');
    if(guide?.getClientRects().length){
      const r=guide.getBoundingClientRect();
      for(const n of guide.contentDocument?.querySelectorAll('.is-op[data-wse-ops]')||[]){
        if(n.dataset.wseLayer===layer) for(const id of n.dataset.wseOps.split(' '))put('op:'+id,n,r.x,r.y);
      }
    }
    for(const n of document.querySelectorAll('#atlas-svg [data-op-id],#atlas-svg [data-op-task-host],.task-card')){
      if(n.hasAttribute('data-task-id'))put('task:'+n.dataset.taskId,n);
      else if(n.dataset.opTaskHost)put('op:'+n.dataset.opTaskHost,n);
      else if(!n.closest('[data-op-task-host]'))put('op:'+n.dataset.opId,n);
    }
    return points;
  }
  function prepare(layer,mode,open){
    const next=layer+'|'+mode+'|'+(mode==='inline'?[...open].join(','):'');
    const previous=key;
    key=next;
    if(!previous || previous===next || matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    cancelAnimationFrame(frame);
    const from=anchors(layer);
    const pill=document.querySelector('.graph-mode-seg [aria-pressed=true]')?.getBoundingClientRect();
    return ()=>{
      const active=document.querySelector('.graph-mode-seg [aria-pressed=true] .mode-fill');
      if(active && pill){
        const r=active.getBoundingClientRect();
        if(r.width)active.animate([{transform:'translateX('+(pill.left-r.left)+'px) scaleX('+pill.width/r.width+')'},{transform:'none'}],{duration:270,easing:'cubic-bezier(.2,.8,.2,1)'});
      }
      // The graph and DAG fit their cameras in the preceding animation frame.
      frame=requestAnimationFrame(()=>{
        if(key!==next)return;
        const targets=anchors(layer);
        const timing={duration:410,easing:'cubic-bezier(.22,.8,.24,1)'};
        for(const edges of document.querySelectorAll('.front-task-edges,.tdag-edges')){
          edges.animate([{opacity:0},{opacity:0,offset:.45},{opacity:1}],timing);
        }
        // Keep the outgoing task surfaces just long enough to fold back into their parent.
        if(mode==='inline' && previous.split('|')[1]==='inline')for(const [id,old] of from){
          if(!id.startsWith('task:') || targets.has(id))continue;
          const parent=targets.get('op:'+old.node.dataset.operator);
          if(!parent || parent.node.ownerDocument!==document)continue;
          const ghost=document.createElementNS('http://www.w3.org/2000/svg','svg');
          const copy=old.node.cloneNode(true);
          for(const attr of ['transform','tabindex','role','data-task-id','data-tooltip'])copy.removeAttribute(attr);
          copy.classList.replace('task-card','task-fold');
          copy.classList.remove('tdag-node','tdag-inline-node','wse-iso-hit');
          ghost.setAttribute('aria-hidden','true');
          const {width,height}=WseTaskDag.taskSize;
          ghost.setAttribute('viewBox',[0,0,width,height].join(' '));
          Object.assign(ghost.style,{position:'fixed',pointerEvents:'none',left:(old.x-old.w/2)+'px',top:(old.y-old.h/2)+'px',width:old.w+'px',height:old.h+'px'});
          ghost.append(copy);
          document.body.append(ghost);
          const fold=ghost.animate([{opacity:.85},{opacity:0,transform:'translate('+(parent.x-old.x)+'px,'+(parent.y-old.y)+'px) scale(.72)'}],{...timing,duration:285});
          fold.onfinish=fold.oncancel=()=>ghost.remove();
        }
        for(const [id,to] of targets){
          const n=to.node;
          const task=id.startsWith('task:');
          const origin=from.get(id) || (task && from.get('op:'+n.dataset.operator));
          const host=n.hasAttribute('data-op-task-host');
          if(host){
            n.querySelector('.task-host-bg').animate([{clipPath:'inset(0 0 100% 0) fill-box'},{clipPath:'inset(0) fill-box'}],timing);
          }
          if(!origin || n.ownerDocument!==document){
            if(task)n.animate([{opacity:0},{opacity:getComputedStyle(n).opacity}],timing);
            continue;
          }
          // Animate the header separately so children never inherit a second translation.
          const item=host?n.querySelector('[data-op-id]'):n;
          const r=item.getBoundingClientRect(), m=item.getScreenCTM();
          if(!m?.a || !m.d)continue;
          const dx=(origin.x-r.x-r.width/2)/m.a, dy=(origin.y-r.y-r.height/2)/m.d;
          const entering=task&&!from.has(id);
          const toggle=!host && !task && item.nextElementSibling?.matches('[data-op-toggle]') && item.nextElementSibling;
          if(toggle)toggle.animate([{translate:dx+'px '+dy+'px'},{translate:'0px 0px'}],timing);
          item.animate([{translate:dx+'px '+dy+'px',opacity:entering?0:0.75},{translate:'0px 0px',opacity:getComputedStyle(item).opacity}],
            {...timing,delay:entering?55:0,fill:'backwards'});
        }
      });
    };
  }
  return {prepare};
})();
