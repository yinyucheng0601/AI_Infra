// One model graph. A stage opens more of the hierarchy and chooses a camera target.
(function (global) {
  'use strict';
  const layerId = n => 'v41/layer/' + n;

  const opLayout=global.frameElement?.id==='architecture-frame' && global.parent.WseOpLayout;
  const col = 322, center = 1250, opHeight = opLayout?.height || 48, nodeWidth = opLayout?.width || 288;
  const bypassGap = 36;
  function build(data, index, view) {
    const {map, parents} = index;
    const single = index.singleLayer;
    const tensorTemplate=global.frameElement?.id==='architecture-frame' && global.parent.WseTensorNode;
    const primary = single ? view.layer : 24;
    const main = layerId(primary);
    const stage = single ? [0,1,2,3,4,0,0][view.step] : view.overview ? 6 : view.step;
    const nodes = [], bands = [], rows = [], aliases = new Map();
    let row = -1;
    function add(id, lane = 0, label, options = {}) {
      const canonical = options.canonical || id;
      const n = map.get(canonical);
      if (!n) throw Error('架构资料缺少节点 ' + canonical);
      const residual = /Residual (Add|Merge)|Add Shared Expert/.test(n.label);
      const value = ['state','input','output'].includes(n.kind);
      const valueVariant=value ? (n.stateType==='cache' ? 'kv-cache' : 'tensor') : undefined;
      const text = label ?? n.label;
      const node = {...n, id, label:text, operationName:n.label, canonical, row, lane,
        height:residual ? 38 : value ? (valueVariant==='tensor' ? 35 : 38) : opHeight, valueVariant, width:residual ? 38 : nodeWidth, collapsed:false,
        hideTypeLabel:true, selectable:true, tensorName:text, tensorDetail:n.attrs?.shape || '',
        residualVariant:residual ? 'add' : undefined, kind:value ? 'tensor' : n.kind,
        colorKey:value ? 'io:state' : 'sem:linear', ...options};
      // Keep the CED and mHC boundary names readable on the tensor glyph.
      if(value && tensorTemplate){
        node.height=tensorTemplate.height;
        node.width=tensorTemplate.width();
        if(id.endsWith('/index/shared_k')){
          node.tensorName='history';
          node.tensorDetail='FP4 · 外部输入';
        }
      }else if(single && value && text.length>18)node.tensorDetail='';
      if (node.category) {
        node.kind='op'; node.presentation={...n.presentation,opCategory:node.category};
      }
      aliases.set(canonical, id);
      nodes.push(node);
      return node;
    }
    function next(id, lane, label, options) {
      row++; rows.push({kind:'op'}); return add(id, lane, label, options);
    }
    function band(id, label, first, last, members) { bands.push({id,label,first,last,members}); }
    const attrs=single ? map.get(main).attrs : {};
    const {compress_ratio:ratio,kv_source_layer:kvSource,index_source_layer:indexSource}=attrs;
    const decoder=primary>=20,full=kvSource===primary,reindex=!full&&indexSource===primary;
    const attentionName=ratio?'CSA2 ('+ratio+', '+(full?'Full':reindex?'Reindex':'Reuse')+')':'SWA';
    const inputLabel=primary===0?'X · Expand HC Streams · mHC':primary===20?'X · Encoder Hidden States · CED':'X · L'+primary+' Input';
    const outputLabel=primary===19?'Z · Encoder Hidden States · CED':primary===39?'Z · L39 Output · Final States':'Z · L'+primary+' Output';
    // Keep the original Block and both mHC residual edges. Only unfold
    // the layer-specific inputs to the attention operator here.
    const summary=single && view.step<=1;
    const expanded=key=>summary && view.localOpen?.has(key);
    // Keep the residual rail on the left. Both shared inputs use distinct
    // right-hand ports, including when the sparse operator is expanded.
    const reuse=single && ratio && !full && !reindex;
    function reuseInputs(a){
      const cache=view.step===3;
      const lane=1;
      for(const [suffix,source,path,label,side] of [
        ['shared_kv',kvSource,'cache','Main KV',-1],
        ['shared_indices',indexSource,'index/positions','Top-K',1]
      ]){
        const name='L'+source+' · '+label;
        const offsetY=side*(tensorTemplate?(tensorTemplate.height+tensorTemplate.gap)/2:27);
        add(a+'/'+suffix,lane,cache?'Read '+label:name,{offsetY,portOffset:side*9});
        if(cache){
          const canonical=layerId(source)+'/attn/'+path;
          add('view/reference/'+canonical,lane+1, name,{canonical,offsetY});
        }
      }
    }
    function attentionSummary(l){
      const a=l+'/attn';
      if(full){
        // Separate the projection, index selection and attention inputs.
        // Expose the window branch so its edge does not collapse into Norm → CSA.
        const lane=1;
        next(a+'/query',-lane,'Query Projection',{category:'linear'});
        add(a+'/compress',lane,undefined,{category:'compress'});
        aliases.set(a+'/rotate',a+'/compress');
        rows[row].diagramHeight=66;
        next(a+'/index',0,decoder?'Hierarchical Sparse Indexer':'Sparse Indexer',{category:'topk'});
        if(decoder)add(a+'/index/candidate_mask',lane,'Candidate Pool');
        rows[row].diagramHeight=66;
        next(a,0,attentionName,{category:'attention'});
        add(a+'/window',-lane,'Recent-window KV',{category:'linear',bypassSide:-1});
        add(a+'/cache',lane,'Main KV',{bypassSide:decoder?1:0});
        return;
      }
      if(reindex){
        next(a+'/query',0,'Query Projection',{category:'linear'});
        add(a+'/index/shared_k',-1,'L'+kvSource+' · Index K');
        add(a+'/index/candidate_mask',1,'L'+kvSource+' · Candidate Pool');
      }
      next(a,0,attentionName,{category:'attention'});
      if(!ratio){
        add(a+'/window',1,'Recent-window KV',{category:'linear'});
      }else if(reuse){
        reuseInputs(a);
      }else{
        add(a+'/shared_kv',-1,'L'+kvSource+' · Main KV');
        add(a+'/index',1,'Sparse Indexer',{category:'topk'});
      }
    }

    function range(lo, hi) {
      if (lo > hi) return;
      const id = lo === hi ? layerId(lo) : 'view/layers/'+lo+'-'+hi;
      const first=map.get(layerId(lo));
      next(id, 0, lo === hi ? 'Block · L'+lo : 'Blocks · L'+lo+'–'+hi, {
        canonical:first.id, attrs:lo===hi ? first.attrs : {first_layer:lo,last_layer:hi,count:hi-lo+1},
      });
      for (let i=lo;i<=hi;i++) aliases.set(layerId(i),id);
    }
    const compare = new Set();
    if(stage >= 2 && view.attentionLayer !== 24) compare.add(view.attentionLayer);
    if(stage >= 3 && view.cacheLayer !== 24) compare.add(view.cacheLayer);
    if(stage >= 5) { compare.add(1); compare.add(14); }
    if(!single && (view.overview || stage === 0 || stage >= 5)) {
      next('v41/tokens',0,'Token IDs'); add('v41/images',1);
      next('v41/embed',0,'Token Embedding'); add('v41/vision/prep',1,'Resize / Patchify');
      if (stage >= 5 && !view.overview) add('v41/hash',-1,'N-gram Hash',{category:'embedding'});
      next('v41/vision/patch',1,'Patch Projection');
      next('v41/vision/blocks',1,'ViT Blocks ×32',{category:'attention'});
      next('v41/vision/norm',1,'Vision RMSNorm');
      next('v41/vision/align',1,'Aligner',{category:'linear'});
      band('v41/vision','Vision Encoder',row-4,row,nodes.filter(n=>n.id.startsWith('v41/vision/')));
      next('v41/merge',0); next('v41/expand',0);
    }
    function cacheRef(producer, suffix, lane, label) {
      const canonical = layerId(producer)+'/attn/'+suffix;
      const display = '来自 L'+producer+' · '+label;
      // When both layers are expanded the producer is already part of the same graph.
      if(aliases.has(canonical)) return;
      add('view/reference/'+canonical,lane,'L'+producer+' · '+label,{canonical,displayLabel:display});
    }
    function attention(n, cache) {
      const a=layerId(n)+'/attn', first=row+1, start=nodes.length;
      next(a+'/query',0,undefined,{category:'linear'});
      add(a+'/window/proj',1);
      next(a+'/window/norm',1,'KV RMSNorm');
      next(a+'/window/rope',1,'KV RoPE');
      next(a+'/window/cache',1);
      next(a+'/window/values',1);
      if(single && ratio && !reuse){
        if(full){
          add(a+'/compress',-1,ratio===2?'KV Compressor · 2×':'KV Source Projection',{category:'compress'});
          next(a+'/rotate',-1);
          if(view.step===3){
            add(a+'/index/key',0);
            next(a+'/index/cache',0,'Index K');
            add(a+'/cache',-1,'Main KV');
            add(a+'/index/q',1,'Indexer Query');
            next(a+'/index/score',0);
            next(a+'/index/weight',0);
            next(a+'/index/mask',0);
            if(decoder)add(a+'/index/candidate',1);
            next(a+'/index/top',0);
            if(decoder)add(a+'/index/candidate_mask',1,'Candidate Pool');
            next(a+'/index/positions',0);
          }else{
            next(a+'/cache',-1,'Main KV');
            add(a+'/index',0,decoder?'Hierarchical Sparse Indexer':'Sparse Indexer',{category:'topk'});
            if(decoder)next(a+'/index/candidate_mask',1,'Candidate Pool');
          }
        }else{
          if(view.step===3){
            cacheRef(kvSource,'cache',-1,'Main KV');
            next(a+'/shared_kv',-1,'Read Main KV');
          }else add(a+'/shared_kv',-1,'L'+kvSource+' · Main KV');
          if(view.step!==3){
            next(a+'/index/shared_k',-1,'L'+kvSource+' · Index K');
            add(a+'/index/candidate_mask',1,'L'+kvSource+' · Candidate Pool');
            next(a+'/index',0,'Sparse Indexer · Reindex',{category:'topk'});
          }else{
            const source=layerId(kvSource)+'/attn/index/cache';
            next('view/reference/'+source,-1,'L'+kvSource+' · Index K',{canonical:source});
            cacheRef(kvSource,'index/candidate_mask',1,'Candidate Pool');
            next(a+'/index/shared_k',-1,'Read Index K');
            add(a+'/index/q',0,'Indexer Query');
            next(a+'/index/score',0,'Query × Index K');
            next(a+'/index/weight',0);
            next(a+'/index/mask',0);
            add(a+'/index/candidate_mask',1,'Read Candidate Pool');
            next(a+'/index/filter',0);
            next(a+'/index/top',0);
            next(a+'/index/positions',0);
          }
        }
      }
      if(!single && n===2) {
        add(a+'/compress',-1,undefined,{category:'compress'});
        next(a+'/cache',-1); add(a+'/index',0,'Sparse Indexer',{category:'topk'});
      }
      if(!single && cache && (n===3 || n===24)) {
        const producer=n===3 ? 2 : 20;
        next(a+'/shared_kv',-1,'L'+n+' · Read Main KV');
        cacheRef(producer,'cache',-2,'Main KV');
        if(n===3) {
          next(a+'/shared_indices',0); cacheRef(2,'index/positions',-1,'Top-K');
        } else {
          next(a+'/index/shared_k',-1,'L24 · Read Indexer K'); cacheRef(20,'index/cache',-2,'Indexer K');
          add(a+'/index/q',0,'Indexer Query');
          next(a+'/index/score',0,'Query × Index K');
          next(a+'/index/top',0);
          next(a+'/index/positions',0);
        }
      }
      next(a+'/sparse',0,(n===0 || single && n===1)?'Window Attention':'Sparse Attention');
      if(reuse)reuseInputs(a);
      next(a+'/output',0,undefined,{category:'linear'});
      band(a,'L'+n+' · '+(single?attentionName:'Attention'),first,row,nodes.slice(start));
    }
    function experts() {
      const a=main+'/moe', first=row+1, start=nodes.length;
      const pool=next(a+'/experts',0,undefined,{atlasMoe:true,width:DeepSeekAtlasMoe.width,height:DeepSeekAtlasMoe.height});
      if(single)pool.expertConfig={base:a+'/'};
      rows[row].kind='moe';
      aliases.set(a+'/gate',pool.id);
      aliases.set(a+'/reduce',pool.id);
      add(a+'/shared',0,undefined,{category:'router',sharedBranch:true});
      next(a+'/join',0);
      band(a,'L'+primary+' · MoE',first,row,nodes.slice(start));
    }
    function block(n) {
      const l=layerId(n), detail=n===primary && stage>=1;
      if(stage>=5 && [1,14].includes(n)) {
        const first=row+1,start=nodes.length;
        for(const key of ['lookup','kv','gate','add'])
          next(l+'/engram/'+key,0);
        band(l+'/engram','L'+n+' · Engram',first,row,nodes.slice(start));
        next(l+'/input',0,'X · L'+n+' Input');
        next(l,0,'Block · L'+n);
        return;
      }
      // The cache view opens only the current attention path. Its producer
      // references are tensors, not extra layer blocks.
      if(single && view.step===3){
        attention(n,true);
        return;
      }
      const outputOnly=single && (view.step===4 || view.step===6);
      if(single && !outputOnly && attrs.engram){
        if(expanded('engram')){
          const first=row+1,start=nodes.length;
          for(const key of ['lookup','kv','gate','add'])next(l+'/engram/'+key);
          band(l+'/engram','Engram',first,row,nodes.slice(start));
        }else if(view.step===5){
          for(const key of ['lookup','kv','gate','add'])next(l+'/engram/'+key);
        }else next(l+'/engram',0,'Engram',{category:'embedding'});
      }
      if(outputOnly)next(l+'/middle',0,'Y · Residual');
      else next(l+'/input',0,single?inputLabel:'X · L'+n+' Input');
      for(const [sub,operator,label] of [['attention','attn','Attention'],['ffn','moe','FFN']]) {
        if((outputOnly && operator==='attn') || (single && view.step===5 && operator==='moe'))continue;
        const first=row+1,start=nodes.length;
        if(detail) next(l+'/'+sub+'/mixes',0,'HC Mixes / Sinkhorn');
        next(l+'/'+sub+'/pre',0,'HC Pre');
        next(l+'/'+sub+'/norm',0,'RMSNorm');
        if(expanded(operator)) {
          if(operator==='attn') attention(n,false);
          else experts();
        } else if(summary && operator==='attn') attentionSummary(l);
        else if(operator==='attn' && stage>=2 && (n===24 || n===view.attentionLayer || n===3 && stage>=3)) attention(n,stage>=3);
        else if(operator==='moe' && n===primary && stage>=4) experts();
        else next(l+'/'+operator,0,operator==='attn'?(single?attentionName:'Attention'):'MoE',{category:operator==='attn'?'attention':'router'});
        next(l+'/'+sub+'/post',0,'HC Post');
        band(l+'/'+sub,'L'+n+' · '+label+' Sublayer',first,row,nodes.slice(start));
        const mid=operator==='attn';
        next(l+(mid?'/middle':'/output'),0,mid?'Y · Residual':single?outputLabel:'Z · L'+n+' Output');
      }
    }
    if(single) {
      block(primary);
    } else if(view.overview) {
      range(0,19); range(20,39);
      nodes.at(-2).label='Causal Encoder · L0–19'; nodes.at(-1).label='Decoder · L20–39';
    } else if(stage === 0) {
      range(0,23);
    } else if(compare.size || stage>=5) {
      let lo=0;
      for(const n of [...compare].sort((a,b)=>a-b)) {range(lo,n-1);block(n);lo=n+1;}
      range(lo,23);
    }
    if(!single && !view.overview) {
      block(24);
      // Only the consumer of the outgoing pre_mix is in scope at this boundary.
      if(stage>=1 && !compare.has(25)) next(layerId(25)+'/attention/pre',0,'L25 Attention · HC Pre',{mixBoundary:true});
    }
    if(view.overview) {
      next('v41/collapse',0); add('v41/main_hidden',1,'Concat L37–39 Features');
      next('v41/norm',0,'RMSNorm'); next('v41/head',0,'LM Head');
      next('v41/logits',0,'Logits');next('v41/sample',0);next('v41/output',0);
      next('v41/dspark',1,'DSpark');
    } else if(stage>=6) {
      range(25,36); range(37,37); range(38,38); range(39,39);
      next('v41/collapse',0); add('v41/main_hidden',1,'Concat L37–39 Features');
      next('v41/norm',0,'RMSNorm'); add('v41/dspark/project',1);
      next('v41/head',0,'LM Head');
      next('v41/logits',0,'Logits'); next('v41/sample',0); next('v41/output',0);
      const first=row+1,start=nodes.length;
      next('v41/dspark/input',1); next('v41/dspark/embed',1);
      for(let i=0;i<3;i++) next('v41/dspark/stage/'+i,1,'DSpark Stage '+i);
      next('v41/dspark/head',1); next('v41/dspark/result',1,'Draft IDs / Logits / Confidence');
      band('v41/dspark','DSpark · forward_spec',first,row,nodes.slice(start));
    }
    global.FlashArchitectureDetails?.bind(nodes,rows,view,map);
    const localFocus=view.lens && global.FlashCacheScenes?.bind(nodes,rows,view);
    // A stacked input lane must reserve both cards, even when the centre
    // column has just one operator. Keep the normal inter-row gap outside it.
    if(tensorTemplate)for(const n of nodes){
      if(!n.offsetY)continue;
      const r=rows[n.row];
      r.diagramHeight=Math.max(r.diagramHeight||opHeight,2*Math.abs(n.offsetY)+n.height);
    }
    const h=layoutTrainingRows(rows,{opWidth:opHeight*360/64,startY:38,gap:27,expertLayout:DeepSeekAtlasMoe.layout});
    for(const n of nodes) { n.x=center+n.lane*col; n.y=rows[n.row].cy+(n.offsetY||0); if(n.sharedBranch) n.x+=DeepSeekAtlasMoe.width/2+166; }
    // Visible groups retain their canonical identity as an operator expands into children.
    const clusters=bands.map(b=>{
      const left=Math.min(...b.members.map(n=>n.x-n.width/2));
      const right=Math.max(...b.members.map(n=>n.x+n.width/2));
      const outer=b.id.endsWith('/attention') || b.id.endsWith('/ffn');
      const compact=outer && single && summary;
      const pad=outer?128:36;
      const nested=expanded(b.id.endsWith('/ffn')?'moe':'attn');
      const leftPad=compact?(nested?66:36)+(b.members.some(n=>n.bypassSide===-1)?bypassGap:0):pad;
      const rightPad=compact?(nested?56:20)+(b.members.some(n=>n.bypassSide===1)?bypassGap:0):pad;
      const top=rows[b.first].y-(outer?31:25);
      const last=b.members.at(-1);
      // forward_spec ends at its output tensor. The verification rows belong to the engine.
      const bottom=last.draftSize ? last.y-last.height/2+35 : rows[b.last].y+rows[b.last].h;
      return {...map.get(b.id),id:b.id,label:compact?b.label.split(' · ').pop().replace(/ Sublayer$/, ''):b.label,x:left-leftPad,y:top,labelInset:compact?32:20,
        width:right-left+leftPad+rightPad,height:bottom+12-top,
        parent:null,children:[],nodes:b.members.map(n=>n.id),collapsible:false,selectable:true};
    }).sort((a,b)=>b.height-a.height);
    const visible=new Map(nodes.map(n=>[n.id,n]));
    const repMemo=new Map();
    function rep(id) {
      if(repMemo.has(id)) return repMemo.get(id);
      const parent=parents.get(id);
      const result=aliases.get(id) || (parent && rep(parent));
      repMemo.set(id,result); return result;
    }
    const edges=new Map();
    function connect(e,a,b,ids) {
      if(!a || !b || a===b) return;
      if(visible.get(a)?.mixBoundary || (visible.get(b)?.mixBoundary && e.tensor.name!=='pre_mix')) return;
      // A folded run represents the residual-stream hand-off between its layers.
      if((a.startsWith('view/layers/') || b.startsWith('view/layers/')) && e.semanticEdgeType!=='activation') return;
      const key=a+'>'+b,prior=edges.get(key);
      if(prior){prior.canonicalIds.push(...ids);return;}
      const mixOutput=a.endsWith('/mixes') && e.semanticEdgeType==='control' ? e.tensor.name : undefined;
      edges.set(key,{...e,id:'official/'+e.id,source:a,target:b,canonicalIds:ids,mixOutput});
    }
    for(const e of data.edges) connect(e,rep(e.source),rep(e.target),[e.id]);
    // Compress the intervening index scoring operations into the score → Top-K link.
    for(const n of nodes.filter(n=>n.id.endsWith('/index/score'))) {
      const index=n.id.slice(0,-5);
      const route=['score','weight','mask','filter','top'].map(s=>index+s);
      const path=route.slice(1).map((id,i)=>data.edges.find(e=>e.source===route[i] && e.target===id));
      if(path.every(Boolean)) connect(path[0],n.id,route.at(-1),path.map(e=>e.id));
    }
    const result={nodes,clusters,edges:[...edges.values()],width:center+col*2,height:h,metadata:{layer:primary,fullSummary:summary && full && !expanded('attn'),bundleOffsets:[-4.2,-1.4,1.4,4.2]}};
    route(result);
    if(localFocus)global.FlashCacheScenes.connectHeader(result,localFocus);
    const ids=prefix=>nodes.filter(n=>n.id.startsWith(prefix)).map(n=>n.id);
    const L=layerId(view.layer);
    const focus=[
      view.sublayers ? [main+'/attention',main+'/ffn',main+'/input',main+'/output'] : ['v41/images','v41/tokens','v41/vision','v41/embed','v41/merge','v41/expand','view/layers/0-23'],
      [main+'/attention',main+'/ffn',main+'/input',main+'/output',layerId(25)+'/attention/pre'],
      [L+'/attention/norm',L+'/attn',L+'/attention/post'],
      [...ids(L+'/attn/shared'),...ids(L+'/attn/index/'),...nodes.filter(n=>n.id.startsWith('view/reference/'+layerId(view.layer===3?2:20))).map(n=>n.id),L+'/attn/sparse'],
      [main+'/moe/experts',main+'/moe/shared',main+'/moe/join'],
      view.open?.includes('v41/vision')?['v41/images','v41/tokens','v41/vision','v41/merge','v41/expand']:[L+'/engram',L+'/input'],
      view.open?.includes('v41/dspark')?['v41/output','v41/dspark']:['v41/layer/39','v41/collapse','v41/head','v41/output','v41/main_hidden'],
    ];
    result.metadata.focus=localFocus ? [localFocus] : view.overview ? ['v41/tokens','v41/images','v41/vision','v41/merge',...global.FlashArchitectureDetails.groups,'v41/output','v41/dspark'] : focus[view.step];
    if(single){
      if(summary){
        result.destinations=new Map();
        for(const {id} of nodes.concat(clusters)){
          const part=id.slice(main.length+1);
          const target=part==='attn'||part==='attn/query'?2:part.startsWith('attn/')?3:
            part==='moe'?4:part==='input'||part==='engram'?5:part==='output'?6:1;
          if(target!==view.step)result.destinations.set(id,[target,0]);
        }
      }
      result.metadata.focus=nodes.concat(clusters).map(item=>item.id);
    }
    return result;
  }
  // Full attention has two nested forks. Keep their short connections inside
  // the columns and take the window and cache bypasses around the outside.
  function routeFullAttention(e,a,b) {
    const projection=n=>n.id.endsWith('/query') || n.id.endsWith('/compress');
    if(b.bypassSide){
      const side=b.bypassSide;
      const port=n=>({x:n.x+side*(n.width/2-FlashOpStyles.sideInset(n)),y:n.y});
      const x=b.x+side*(b.width/2+bypassGap);
      e.sourcePoint=port(a);e.targetPoint=port(b);
      e.waypoints=[{x,y:a.y},{x,y:b.y}];
      return true;
    }
    if(!projection(b) && !(projection(a) && (b.id.endsWith('/index') || b.id.endsWith('/attn'))))return false;
    const side=Math.sign(b.x-a.x);
    const direct=b.id.endsWith('/attn');
    e.sourcePoint={x:a.x+(direct?0:side*a.width/4),y:a.y+a.height/2};
    e.targetPoint={x:b.x-(projection(b)?0:side*b.width/4),y:b.y-b.height/2};
    const y=direct?e.targetPoint.y-18:(e.sourcePoint.y+e.targetPoint.y)/2;
    e.waypoints=[{x:e.sourcePoint.x,y},{x:e.targetPoint.x,y}];
    return true;
  }
  // Horizontal channels lie in the gaps between training rows. The middle
  // segment takes a free column so that long dependencies never cross a glyph.
  function route(graph) {
    const byId=new Map(graph.nodes.map(n=>[n.id,n]));
    const rails=[...new Set(graph.nodes.flatMap(n=>[n.x,n.x-n.width/2-16,n.x+n.width/2+16]))];
    for(const e of graph.edges) {
      const a=byId.get(e.source), b=byId.get(e.target);
      const left=n=>({x:n.x-n.width/2,y:n.y}), right=n=>({x:n.x+n.width/2,y:n.y});
      if(graph.metadata.fullSummary && routeFullAttention(e,a,b))continue;
      if(e.semanticEdgeType==='residual' && e.residualScope && graph.clusters.some(c=>c.id===e.residualScope)){
        const cluster=graph.clusters.find(c=>c.id===e.residualScope);
        const rail=cluster.x+14;
        e.sourcePoint=left(a);e.targetPoint=left(b);
        e.waypoints=[{x:rail,y:a.y},{x:rail,y:b.y}];
        e.bundlePath=[e.sourcePoint,...e.waypoints,e.targetPoint];
        e.residualLabel={x:rail-18,y:(a.y+b.y)/2,text:'B · 4×4 Stream Mix'};continue;
      }
      if(e.mixOutput) {
        const read=e.mixOutput==='pre_mix';
        const dy=read?-9:9, radius=a.height/2;
        const sx=right(a).x-radius+Math.sqrt(radius*radius-dy*dy), sy=a.y+dy;
        const tx=read?right(b).x:b.x+12;
        const ty=read?b.y:b.y-Math.sqrt((b.height/2)**2-12**2);
        const endY=read?ty:ty-14;
        // Run beside the operator column and bypass any expanded attention or expert bank.
        let rail=sx+(read?136:90);
        for(const n of graph.nodes.filter(n=>n!==a && n!==b && n.y+n.height/2>sy && n.y-n.height/2<endY).sort((u,v)=>u.x-v.x)) {
          const outer=right(n).x+(n.bypassSide===1?bypassGap:0);
          if(n.x-n.width/2-8<rail && rail<outer+8) rail=outer+(read?38:16);
        }
        e.sourcePoint={x:sx,y:sy}; e.targetPoint={x:tx,y:ty};
        e.waypoints=[{x:rail,y:sy},{x:rail,y:endY}];
        if(!read) e.waypoints.push({x:tx,y:endY});
        e.mixCaption={x:sx+8,y:sy+(read?-5:21),text:read?'Next Sublayer':'Write Back'};
        continue;
      }
      if(a.portOffset && b.x<a.x){
        e.sourcePoint=left(a);
        e.targetPoint={x:right(b).x,y:b.y+a.portOffset};
        const x=(e.sourcePoint.x+e.targetPoint.x)/2;
        e.waypoints=[{x,y:a.y},{x,y:e.targetPoint.y}];
        continue;
      }
      if(a.y===b.y) {
        e.sourcePoint=a.x<b.x?right(a):left(a); e.targetPoint=a.x<b.x?left(b):right(b);
        const direction=Math.sign(b.x-a.x);
        e.sourcePoint.x-=direction*FlashOpStyles.sideInset(a);
        e.targetPoint.x+=direction*FlashOpStyles.sideInset(b);
        e.waypoints=[];continue;
      }
      const sign=Math.sign(b.y-a.y);
      e.sourcePoint={x:a.x,y:a.y+sign*a.height/2};e.targetPoint={x:b.x,y:b.y-sign*b.height/2};
      const y1=e.sourcePoint.y+sign*10, y2=e.targetPoint.y-sign*10;
      const clear=x=>!graph.nodes.some(n=>n.y>Math.min(y1,y2) && n.y<Math.max(y1,y2) && Math.abs(n.x-x)<n.width/2+6);
      const x=[a.x,b.x,...rails.slice().sort((u,v)=>Math.abs(u-a.x)+Math.abs(u-b.x)-Math.abs(v-a.x)-Math.abs(v-b.x))].find(clear);
      e.waypoints=x===a.x && x===b.x ? [] : [{x:a.x,y:y1},{x,y:y1},{x,y:y2},{x:b.x,y:y2}];
    }
    for(const e of graph.edges) {
      const a=byId.get(e.source),b=byId.get(e.target);
      const carriesFour= /\/post$/.test(a.id) && b.valueVariant || a.valueVariant && /\/(input|middle)$/.test(a.id) && /\/(pre|mixes)$/.test(b.id);
      if(carriesFour) e.bundlePath=[e.sourcePoint,...e.waypoints,e.targetPoint];
    }
    graph.metadata.routingFailures=graph.edges.filter(e=>e.waypoints.some(p=>!Number.isFinite(p.x))).map(e=>e.id);
  }
  global.DeepSeekProgression={build,route};
})(window);
