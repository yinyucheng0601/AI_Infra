// These insets keep the backbone and draft-result node IDs in the cumulative graph.
(function (global) {
  'use strict';
  const layer = i => 'v41/layer/' + i;
  const groups = ['view/layers/0-19', 'view/layers/20-39'];
  const result = 'v41/dspark/result';
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = (host, tag, attrs, text) => {
    const el = document.createElementNS(svgNS, tag);
    for (const [key, val] of Object.entries(attrs)) el.setAttribute(key, val);
    if (text !== undefined) el.textContent = text;
    host.append(el);
    return el;
  };
  const label = (host, x, y, text, cls = 'ad-label', align = 'start') =>
    svg(host, 'text', {x, y, class:cls, 'text-anchor':align}, text);
  function bind(nodes, rows, view, map) {
    const draft = !view.overview && view.step === 6 && view.open?.includes('v41/dspark');
    for (const node of nodes) {
      const group = groups.indexOf(node.id);
      if (view.overview && group >= 0) {
        node.layerSet = Array.from({length:20}, (_,i) => map.get(layer(i + group*20)).attrs);
        node.width = 742;
        node.height = group === 0 ? 136 : 280;
      } else if (draft && node.id === result) {
        node.draftSize = map.get('v41/dspark').attrs.block_size;
        node.width = 590;
        node.height = 276;
      } else continue;
      rows[node.row].diagramHeight = node.height;
    }
  }
  function role(a) {
    if (!a.compress_ratio) return 'SWA';
    if (a.kv_source_layer === a.layer_id) return 'Full';
    return a.index_source_layer === a.layer_id ? 'Reindex' : 'Reuse';
  }
  function groupFor(node, root) {
    const host = root.querySelector('[data-node-id="'+node.id+'"]');
    host.querySelector(':scope > rect').style.opacity='0';
    host.querySelectorAll(':scope > text, :scope > .v41-formal-glyph').forEach(el=>el.remove());
    return svg(host,'g',{class:'flash-architecture-detail',transform:'translate('+(-node.width/2)+' '+(-node.height/2)+')'});
  }
  function layers(g,node,index,all,selected) {
    const a=all[selected], next=all[selected+1];
    const follower=role(a)==='Reindex' && next?.index_source_layer===selected ? next : null;
    const related=new Set([a.kv_source_layer,a.index_source_layer,follower?.layer_id]);
    label(g,6,18,index===0?'Causal Encoder · L0–19':'Decoder · L20–39','ad-title');
    node.layerSet.forEach((entry,i)=>{
      const id=entry.layer_id, kind=role(entry);
      const cls=id===selected?'ad-selected':related.has(id)?'ad-related':'ad-idle';
      const tile=svg(g,'g',{transform:'translate('+(i%10*74+2)+' '+(30+Math.floor(i/10)*52)+')','data-layer-slot':id,
        role:'button',tabindex:0,'aria-label':'L'+id+' · '+kind,'aria-pressed':String(id===selected),'data-control-tip':'追踪 L'+id+' 的 KV 与 Top-K 来源',class:cls});
      svg(tile,'rect',{width:69,height:47,rx:5});
      label(tile,34.5,20,'L'+id,'ad-cell','middle');
      label(tile,34.5,38,kind,'ad-role','middle');
    });
    if(index!==1) return;
    const trace=svg(g,'g',{'data-layer-trace':selected});
    label(trace,6,160,'L'+selected+' · '+role(a),'ad-title');
    if(!a.compress_ratio){label(trace,6,198,'Local SWA only');return;}
    const rows=follower?[a,follower]:[a];
    rows.forEach((entry,i)=>{
      const x=i*370+6, y=183;
      for(const [j,name,source] of [[0,'Main KV',entry.kv_source_layer],[1,'Top-K',entry.index_source_layer]]){
        const row=svg(trace,'g',{'data-dependency':name,'data-producer':source,'data-consumer':entry.layer_id});
        const top=y+j*43;
        svg(row,'rect',{x,y:top,width:135,height:32,rx:5,class:j?'ad-index':'ad-kv'});
        label(row,x+67,top+21,'L'+source+' · '+name,'ad-ink','middle');
        svg(row,'path',{d:'M'+(x+135)+' '+(top+16)+'h39m-6 -4 6 4 -6 4',class:'ad-wire'});
        label(row,x+184,top+21,'L'+entry.layer_id+' · '+(source===entry.layer_id?'Compute':'Read'));
      }
    });
  }
  function draftResult(g,node) {
    const size=node.draftSize, count=Math.min(3,size);
    PtoInferenceValueGlyph.append(g,{variant:'tensor',id:result,label:'Draft IDs / Logits / Confidence',x:146,y:0,width:298,height:35});
    label(g,8,67,'Draft positions');
    for(let i=0;i<size;i++){
      const x=142+i*81;
      const chip=svg(g,'g',{'data-draft-position':i+1,class:'ad-draft-chip'});
      svg(chip,'rect',{x,y:46,width:75,height:32,rx:4,class:'ad-kv'});
      label(chip,x+37,67,'t + '+(i+1),'ad-ink','middle');
    }
    const verify=svg(g,'g',{'data-draft-phase':'verify'});
    label(verify,8,111,'Verify prefix');
    const end=142+(count-1)*81+75;
    svg(verify,'path',{d:'M142 90v8H'+end+'v-8',class:'ad-wire'});
    label(verify,end+12,102,'Example · k = '+count,'ad-muted');
    const mid=(142+end)/2;
    svg(verify,'path',{d:'M'+mid+' 99v31m-5 -6 5 6 5 -6',class:'ad-wire'});
    const op=svg(verify,'g',{'data-draft-verify':'target'});
    op.innerHTML=PtoOpGlyph.render({id:'target-verify',label:'Target Model · Verify',category:'attention',x:mid-132,y:132,width:264,height:48,theme:document.documentElement.dataset.theme});
    svg(verify,'path',{d:'M'+mid+' 181v19m-5 -6 5 6 5 -6',class:'ad-wire'});
    const accepted=svg(g,'g',{'data-draft-phase':'accepted'});
    label(accepted,8,229,'Accepted prefix');
    for(let i=0;i<count;i++){
      const x=142+i*81;
      svg(accepted,'rect',{x,y:208,width:75,height:32,rx:4,class:i<2?'ad-index':'ad-neutral'});
      label(accepted,x+37,229,'t + '+(i+1)+(i<2?' ✓':' ×'),i<2?'ad-ink':'ad-label','middle');
    }
    label(accepted,8,264,'示例：送验前三个位置，前两个被接受。下一轮从已确认前缀继续。','ad-muted');
  }
  function decorate(root, graph, selected) {
    const atlas=graph.nodes.filter(n=>n.layerSet);
    const all=atlas.flatMap(n=>n.layerSet);
    atlas.forEach((node,i)=>layers(groupFor(node,root),node,i,all,selected));
    const n=graph.nodes.find(n=>n.draftSize);
    if(n)draftResult(groupFor(n,root),n);
  }
  function tour(canvas, focus) {
    const media=matchMedia('(prefers-reduced-motion: reduce)');
    const timers=new Set();
    let active=false;
    const stop=()=>{for(const timer of timers)clearTimeout(timer);timers.clear();};
    const finish=()=>{
      focus([result]);
      if(!media.matches){
        canvas.querySelectorAll('[data-draft-position]').forEach((chip,i)=>{
          chip.style.setProperty('--draft-delay',(i*110)+'ms');chip.classList.add('is-revealing');
        });
        for(const [i,phase] of canvas.querySelectorAll('[data-draft-phase]').entries()){
          phase.style.setProperty('--draft-delay',(750+i*670)+'ms');
          phase.classList.add('is-revealing');
        }
      }
    };
    media.addEventListener('change',()=>{if(active && media.matches){stop();finish();}});
    return {stop,enter(enabled){
      if(active===enabled)return;
      active=enabled;stop();
      if(!enabled)return;
      if(media.matches){finish();return;}
      focus(['v41/main_hidden','v41/dspark/project']);
      timers.add(setTimeout(()=>focus(['v41/dspark/stage/0','v41/dspark/stage/2','v41/dspark/head']),1650));
      timers.add(setTimeout(finish,3400));
    }};
  }
  global.FlashArchitectureDetails={groups,result,bind,decorate,tour};
})(window);
