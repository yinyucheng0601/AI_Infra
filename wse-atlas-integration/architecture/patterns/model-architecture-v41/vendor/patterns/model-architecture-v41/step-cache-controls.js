(function(global){
  'use strict';
  function mount(workspace,canvas,params,refresh){
    const host=document.createElement('div');
    host.className='flash-cache-controls';
    workspace.querySelector('.deepseek-guide-copy').append(host);
    let context,active,variant,lastKey,timer,frame=0;
    const motion=matchMedia('(prefers-reduced-motion:reduce)');
    const options={distribution:[['0.5','0.5'],['1','1'],['2','2']],yoco:[['off','Off'],['mask','Mask'],['compact','Compact']],prefix:[['miss','重算窗口'],['hit','恢复窗口']]};
    function paint(){
      const scene=canvas.querySelector('[data-node-id] [data-cache-scene]');
      if(!scene)return;
      scene.dataset.frame=frame;
      scene.querySelectorAll('[data-from-frame]').forEach(g=>g.classList.toggle('fc-pending',Number(g.dataset.fromFrame)>frame));
    }
    function update(sameKey){
      if(!sameKey){
        clearTimeout(timer);
        frame=motion.matches?3:0;
        function advance(){
          frame++;paint();
          if(frame<3)timer=setTimeout(advance,1100);
        }
        if(active!=='all' && frame<3)timer=setTimeout(advance,1450);
      }
      paint();
    }
    motion.addEventListener('change',()=>{if(motion.matches){clearTimeout(timer);frame=3;paint();}});
    function choose(key,value){
      if(key==='lens'){active=value;variant=null;}else variant=value;
      refresh();host.querySelector('summary[data-key="'+key+'"],[data-key="'+key+'"][aria-pressed="true"]')?.focus({preventScroll:true});
    }
    function buttons(key,entries,current){
      const row=document.createElement('div');row.className='deepseek-guide-choices';
      for(const [v,label] of entries){
        const b=document.createElement('button');b.type='button';b.className='deepseek-guide-pill';b.dataset.key=key;b.dataset.controlTip='查看'+label;
        b.textContent=label;b.setAttribute('aria-pressed',String(v===current));b.onclick=()=>choose(key,v);row.append(b);
      }
      host.append(row);
    }
    function apply(view){
      const lenses=FlashCacheScenes.available(view);
      const key=[view.step,view.layer,view.mode,!!view.overview].join('/');
      if(context!==key){
        const first=context===undefined;
        active=(first && params.get('part')) || 'all';
        if(active!=='all'&&!lenses.includes(active))active='all';
        variant=first?params.get('variant'):null;context=key;
      }
      host.replaceChildren();host.hidden=!lenses.length;
      const controls=workspace.querySelector('.deepseek-guide-options');
      controls.before(host);
      workspace.classList.toggle('has-flash-detail',lenses.length>0 && active!=='all');
      if(lenses.length){
        const entries=[['all','全貌'],...lenses.map(l=>[l,FlashCacheScenes.scenes[l].label])];
        const caption=document.createElement('span');caption.className='kv-field-title';caption.textContent='观察内容';
        host.append(caption,DeepSeekArchitectureGuide.picker('观察内容','lens',entries,active,v=>choose('lens',v)));
      }
      if(options[active]){
        if(!options[active].some(([k])=>k===variant))variant=active==='distribution'?'1':active==='yoco'?'compact':'miss';
        {
          const caption=document.createElement('span');caption.className='kv-field-title';caption.textContent=active==='distribution'?'Temperature':active==='prefix'?'前缀边界的滑窗状态':'Consumer Query 模式';host.append(caption);
        }
        buttons('variant',options[active],variant);
      }
      if(active!=='all'){
        const spec=FlashCacheScenes.scenes[active];
        workspace.querySelector('.deepseek-guide-note').textContent=active==='prefix' ? '请求 B 命中请求 A 的前缀。已保存的滑窗状态可取回时，从边界继续；状态失效时，重算边界前的 128 个位置。' : spec.note;
        const source=document.createElement('a');source.className='fc-source';source.textContent=view.step===3?'查看实现依据 ↗':'查看依据 ↗';source.href=spec.source;source.target='_blank';source.rel='noopener';source.dataset.controlTip='打开此视图的实现或部署文档';host.append(source);
      }
      return {...view,lens:active,lensOption:variant};
    }
    return {apply,afterDraw(view){
      const key=[context,active,variant].join('/');
      update(lastKey===key);lastKey=key;
    },openLens(key){choose('lens',key);},openPrefix(){choose('lens','prefix');}};
  }
  global.FlashCacheControls={mount};
})(window);
