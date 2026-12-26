// One figure lives inside the selected graph node. Coordinates are local to that node.
(function(global){
  'use strict';
  const svgNS='http://www.w3.org/2000/svg';
  const model='https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1017/blob/1bae0e1088993b9b82de08f59de5be5a34e42170/inference/model.py#L488';
  const engine='https://github.com/deepseek-ai/DeepInfer/blob/main/doc/inference_deployment_qa.md';
  const scenes={
    channel:{label:'单通道计算',anchor:'sparse',height:310,source:'https://github.com/bbycroft/llm-viz',note:'跟随输出通道 d。三个示例位置的注意力权重分别乘以同一通道的 V，再沿位置求和。'},
    distribution:{label:'采样分布',anchor:'v41/sample',height:306,source:'https://github.com/poloclub/transformer-explainer',note:'固定三个示例候选词的 logits，切换温度，比较下一 token 的采样概率。'},
    blocks:{label:'请求共享物理块',anchor:'shared_kv',height:385,source:'https://docs.vllm.ai/en/latest/design/prefix_caching/',note:'对照两个请求的块表。完整前缀相同可以命中同一个物理块；分叉后，即使下一块的 token 相同，父块也已不同。'},
    yoco:{label:'YoCo 尾段',anchor:'sparse',height:390,source:'https://github.com/deepseek-ai/DeepInfer/blob/main/deepinfer/environ.py',note:'沿同一段 prompt 对照 Encoder 的全部位置和 Consumer 的尾部 Query。'},
    candidates:{label:'候选块',anchor:'index/top',height:578,source:model,note:'沿编号追踪 L20 发布的候选块、L24 重新选出的位置，以及 L25 复用的下标。'},
    capacity:{label:'容量',anchor:'shared_kv',height:412,source:engine+'#low-precision-computation',note:'给序列追加两个 token，对照源层新增的压缩条目、读取共享条目的层及各自定长的滑窗。'},
    prefix:{label:'前缀复用',anchor:'shared_kv',height:540,source:engine+'#kv-cache-hits-and-recomputation',note:'跟随第 29 号分页块，查看请求 A 留下的状态，以及请求 B 如何复用它。'},
  };
  function available(v){
    if(v.overview)return [];
    if(v.step===2 && v.layer===24 && v.mode==='prefill')return ['yoco','channel'];
    if(v.step===2)return ['channel'];
    if(v.step===6 && !v.open?.includes('v41/dspark'))return ['distribution'];
    if(v.step===3)return v.layer===24?['candidates','capacity','prefix','blocks']:['capacity','prefix','blocks'];
    return [];
  }
  function bind(nodes,rows,v){
    const spec=scenes[v.lens];
    if(!spec)return;
    const id=spec.anchor.startsWith('v41/')?spec.anchor:'v41/layer/'+v.layer+'/attn/'+spec.anchor;
    const n=nodes.find(n=>n.id===id);
    if(!n)return;
    n.cacheScene={type:v.lens,option:v.lensOption,layer:v.layer,mode:v.mode};
    n.width=780;n.height=spec.height+(v.lens==='candidates' && v.mode==='decode'?118:0);rows[n.row].diagramHeight=n.height;
    // Leave the producer reference in its own lane when the consumer expands.
    for(const sibling of nodes.filter(s=>s!==n && s.row===n.row && s.lane<n.lane))sibling.lane-=1;
    return id;
  }
  function element(host,tag,attrs,content){
    const n=document.createElementNS(svgNS,tag);
    for(const [key,value] of Object.entries(attrs))n.setAttribute(key,value);
    if(content!==undefined)n.textContent=content;
    host.append(n);return n;
  }
  function txt(g,x,y,s,cls='label',align='start'){return element(g,'text',{x,y,class:'fc-'+cls,'text-anchor':align},s);}
  function rect(g,x,y,width,height,cls){return element(g,'rect',{x,y,width,height,rx:3,class:'fc-'+cls});}
  function line(g,d){return element(g,'path',{d,class:'fc-wire'});}
  function phase(g,n){return element(g,'g',{'data-from-frame':n});}
  function value(g,x,y,width,label,variant='kv-cache'){
    return PtoInferenceValueGlyph.append(g,{id:label,variant,x,y,width,height:35,label});
  }
  function band(g,x,y,w,label,cls='blue'){
    rect(g,x,y,w,25,cls);
    if(label)txt(g,x+w/2,y+17,label,'ink','middle');
  }
  function yoco(g,{option}){
    const keep=140,len=4096,start=len-keep;
    const compact=option==='compact',off=option==='off';
    const x=176,w=570,tail=w*keep/len;
    txt(g,22,74,'Prompt · 4096 token','title');
    txt(g,x,101,'0','mono');txt(g,x+w,101,'4095','mono','end');
    txt(g,22,136,'L0–19 · Encoder');band(g,x,119,w,'4096 个 Query');
    const consumer=phase(g,1);
    txt(consumer,22,195,'L20–39 · Consumer');rect(consumer,x,177,w-tail,26,compact?'empty':'blue');rect(consumer,x+w-tail,177,tail,26,'violet');
    txt(consumer,x+(w-tail)/2,195,compact?'截去 3956 个 Query':'保留前 3956 个 Query',compact?'label':'ink','middle');
    const keys=phase(g,2);
    txt(keys,22,247,'SWA 可见域');rect(keys,x,229,w-tail,25,off?'blue':'empty');rect(keys,x+w-tail,229,tail,25,'violet');
    txt(keys,x+(w-tail)/2,247,off?'各位置的因果滑窗':'截断区',off?'ink':'muted','middle');
    line(keys,'M736 255V275H550');
    txt(keys,540,280,'尾段 [3956,4096) · 140 个位置','mono','end');
    const end=phase(g,3);
    txt(end,22,330,'Consumer Query 数','muted');txt(end,196,330,compact?'140':'4096','title');
    txt(end,300,330,off?'off · 原始滑窗':compact?'compact · 仅为尾段执行 Consumer':'mask · 保留全部 Query，收窄 SWA 可见域');
    txt(end,22,363,'窗口宽度 128　·　KEEP = 140 为本例的引擎配置','muted');
  }
  function candidates(g,{mode}){
    const selected=[482,500], first=480, x=206, pitch=22;
    txt(g,390,68,'L20 · 未加 RoPE 的压缩 latent','title','middle');
    line(g,'M390 78V88H202V99 M390 88H572V99');
    value(g,68,99,268,'L20 · Main KV [512]');value(g,438,99,268,'L20 · Indexer K [128]');
    txt(g,22,165,'长上下文局部 · 每块 8 个位置，最多选 2048 个候选块','muted');
    function row(host,y,label,kind){
      txt(host,22,y+18,label);
      for(let i=0;i<24;i++){
        const p=first+i, eligible=i<8 || i>=16;
        const on=selected.includes(p);
        rect(host,x+i*pitch,y,pitch-2,24,kind==='mask'?(eligible?'blue':'empty'):(on?'violet':eligible?'idle':'empty'));
        if(on && kind!=='mask')txt(host,x+i*pitch+10,y+16,String(p),'position','middle');
      }
    }
    const a=phase(g,1);
    ['B60 · 480–487','B61 · 488–495','B62 · 496–503'].forEach((s,i)=>txt(a,x+(i*8+4)*pitch,190,s,'mono','middle'));
    row(a,201,'L20 · 候选掩码','mask');
    const b=phase(g,2);row(b,254,'L24 · Q × Index K','top');
    for(const p of selected){const cx=x+(p-first)*pitch+10;line(b,'M'+cx+' 278v23');}
    row(b,301,'L20 · 读取主 KV','kv');
    const c=phase(g,3);
    txt(c,22,367,'L24 → L25');value(c,206,343,528,'L24 Position IDs · 482, 500 …','tensor');
    txt(c,22,407,'图中追踪两个示例位置 · L24 在候选范围内取最多 512 个位置，按位置排序','muted');
    txt(c,22,445,'页表读取 · FlashInfer 布局示例','title');
    txt(c,22,470,'每页 16 个压缩位置；物理页号为示例映射。','muted');
    const pageSize=16, pageTable=new Map([[30,7],[31,3]]);
    selected.forEach((position,rowIndex)=>{
      const logicalPage=Math.floor(position/pageSize), offset=position%pageSize;
      const y=489+rowIndex*39;
      txt(c,22,y+17,String(position),'mono');
      txt(c,85,y+17,'逻辑页 '+logicalPage+' → 物理页 '+pageTable.get(logicalPage));
      for(let slot=0;slot<pageSize;slot++){
        const left=350+slot*24;
        rect(c,left,y,22,24,slot===offset?'violet':'idle');
        if(slot===offset)txt(c,left+11,y+16,String(offset),'position','middle');
      }
    });

    if(mode==='decode'){
      txt(c,22,585,'Decode · 连续追加两个压缩位置','title');
      const appendRows=[
        {position:511,page:pageTable.get(31),label:'填满末页'},
        {position:512,page:12,label:'分配新页'},
      ];
      appendRows.forEach(({position,page,label},index)=>{
        const y=603+index*38, offset=position%pageSize;
        txt(c,22,y+17,position+' · '+label);
        txt(c,167,y+17,'逻辑页 '+Math.floor(position/pageSize)+' → 物理页 '+page);
        for(let slot=0;slot<pageSize;slot++){
          const left=350+slot*24;
          rect(c,left,y,22,24,slot===offset?'violet':slot<offset?'blue':'empty');
          if(slot===offset)txt(c,left+11,y+16,String(offset),'position','middle');
        }
      });
    }

  }
  function capacity(g,{layer}){
    txt(g,22,76,'每个压缩位置','title');
    function bytes(y,name,data,scale,total){
      const x=200,w=460;
      txt(g,22,y+17,name);band(g,x,y,w*data/total,data+' B 数据');band(g,x+w*data/total+2,y,w*scale/total-2,String(scale),'violet');
      txt(g,750,y+17,total+' B','mono','end');
    }
    bytes(95,'主 KV · FP4',256,32,288);bytes(136,'Indexer K · FP4',64,4,68);
    txt(g,200,183,'紫色为 scale 字节 · 每个位置合计 356 B','muted');
    const after=phase(g,1);
    txt(after,22,223,'P = 4096 → 4098','title');
    const source=layer===3?2:20,ratio=source===2?2:1;
    txt(after,22,259,'L'+source+' · '+ratio+'× 源层');
    const older=4096/ratio,added=2/ratio;
    band(after,200,240,171,'… '+older+' 条');
    for(let i=0;i<added;i++)band(phase(after,2),374+i*57,240,54,'+'+(i+older),'violet');
    txt(phase(after,2),521,258,'+'+(added*356)+' B 历史','mono');
    const reuse=phase(g,2);
    txt(reuse,22,298,'L'+layer+' · 共享层');band(reuse,200,279,290,'读取同一份 L'+source+' 缓存','violet');
    txt(reuse,521,297,'+0 B 历史','mono');
    txt(reuse,22,331,'每层 SWA');txt(reuse,200,331,'134 槽 × 528 B = 70,752 B · 窗口定长');
    const end=phase(g,3);txt(end,22,377,'整模平均增量','title');txt(end,200,377,'(3 × ½ + 1) × 356 = 890 B / 输入 token','mono');
  }
  function prefix(g,{option}){
    const hit=option==='hit';
    const seam=3840,start=seam-128;
    txt(g,22,72,'请求 A · 写入','title');
    value(g,22,86,310,'Block B29 · Main KV + Indexer K');txt(g,352,109,'→　3FS');
    txt(g,22,153,'StateBlock');band(g,169,135,292,'前 20 层 SWA → 产出机内存');band(g,465,135,277,'Consumer SWA / 边界状态','idle');
    txt(g,169,182,'20 × 134 × 528 B = 1,415,040 B');txt(g,470,182,'短时驻留','muted');
    const match=phase(g,1);
    txt(match,22,223,'请求 B · 前缀匹配','title');
    txt(match,222,223,'4096 − 134，再按 128 对齐 → 最远命中 3840','mono');
    const x=172,w=570,block=w/32;
    for(let i=0;i<32;i++)rect(match,x+i*block,242,block-1,20,i<30?'blue':'empty');
    txt(match,22,257,'Block KV');
    txt(match,22,292,'SWA 接缝');
    band(match,x,275,245,'… 已复用前缀');band(match,x+249,275,160,hit?'恢复窗口':'重放 B29','violet');band(match,x+414,275,156,'未命中后缀','idle');
    txt(match,x+328,322,'['+start+','+seam+')','mono','middle');txt(match,x+492,322,'[3840,4096)','mono','middle');
    line(match,'M'+(x+29.5*block)+' 263L'+(x+328)+' 273');
    txt(match,22,352,hit?'从 3840 继续 Prefill，窗口快照可按目录从产出机取回。':'从 3712 有界重放 128 个位置，近似恢复 SWA；B29 的分页 KV 保留。','muted');
    const transfer=phase(g,2);
    txt(transfer,22,393,'B29 · 回填与换入','title');txt(transfer,255,393,'3FS → 主机共享内存 → HBM → Attention','mono');
    txt(transfer,22,428,'路由 / 存储');band(transfer,172,410,118,'元数据匹配','idle');band(transfer,294,410,185,'Fetching · B29');
    const compute=phase(g,3);
    txt(compute,22,463,'引擎换入');band(compute,483,446,155,'Swap-in · B29','violet');
    txt(compute,22,499,'引擎计算');band(compute,482,482,260,'可执行的前向计算','idle');
    txt(compute,22,526,'泳道表示依赖与可重叠区间','muted');
  }
  function channel(g){
    txt(g,22,76,'Attention · 固定一个 head 和通道 d','title');
    const scores=[Math.log(2),0,0],values=[4,8,-2];
    const total=scores.reduce((sum,z)=>sum+Math.exp(z),0);
    const weights=scores.map(z=>Math.exp(z)/total);
    ['位置','Score','Softmax','V[:, d]','贡献'].forEach((t,i)=>txt(g,28+i*145,108,t,'muted'));
    values.forEach((v,i)=>{
      const y=125+i*38;
      [i,i===0?'ln 2':'0',weights[i],v,weights[i]*v].forEach((a,j)=>
        band(phase(g,j<2?0:j===2?1:2),22+j*145,y,115,String(a),j===4?'violet':'idle'));
    });
    txt(phase(g,3),22,277,'Output[d] = 2 + 2 − 0.5 = 3.5','title');
  }
  function distribution(g,{option}){
    const temperature=Number(option)||1, logits=[2,1,0],words=['缓存','模型','请求'];
    const exp=logits.map(z=>Math.exp((z-logits[0])/temperature)), sum=exp.reduce((a,b)=>a+b);
    txt(g,22,78,'示例词表 · p = softmax(logits / T)','title');
    txt(g,22,110,'候选词');txt(g,160,110,'Logit');txt(g,275,110,'下一 token 概率');
    exp.forEach((v,i)=>{
      const y=131+i*45, probability=v/sum;
      txt(g,22,y+17,words[i]);txt(g,160,y+17,String(logits[i]),'mono');
      const row=phase(g,1);rect(row,275,y,340*probability,23,'blue');
      txt(row,632,y+17,(100*probability).toFixed(1)+'%','mono');
    });
    txt(g,22,284,'固定 logits，仅调整 temperature；三个词构成本例的完整分布。','muted');
  }
  function blocks(g){
    txt(g,22,75,'vLLM · 完整块命中与分叉','title');
    txt(g,22,104,'示例每块 2 个 token · 块键包含父块哈希、当前 token 和可选额外信息','muted');
    [['请求 A','甲 乙 → P7','丙 丁 → P3','戊 己 → P9'],
     ['请求 B','甲 乙 → P7','丙 庚 → P5','戊 己 → P2']].forEach(([name,...cells],i)=>{
      const row=phase(g,i),y=134+i*62;txt(row,22,y+18,name);
      cells.forEach((label,j)=>band(row,133+j*204,y,187,label,j===0?'blue':'idle'));
    });
    txt(phase(g,2),22,270,'P7 由两个请求共享。末块 token 相同，但父块不同，因此分别写入 P9 和 P2。','muted');
    const released=phase(g,3);
    txt(released,22,312,'共享块 P7 · 引用计数','title');
    ['A 持有 · 1','B 命中 · 2','A 结束 · 1','B 结束 · 0'].forEach((label,i)=>band(released,22+i*185,323,172,label,i===1?'blue':'idle'));
    txt(released,22,374,'引用归零后可供回收；缓存键仍有效时，再次命中可以复用该块。','muted');
  }
  const draw={yoco,candidates,capacity,prefix,channel,distribution,blocks};
  function decorate(svg,graph){
    const n=graph.nodes.find(node=>node.cacheScene);
    if(!n)return;
    const host=svg.querySelector('[data-node-id="'+CSS.escape(n.id)+'"]');
    const hitbox=host.querySelector(':scope > rect');
    hitbox.style.opacity='0';
    host.querySelectorAll(':scope > text,:scope > .v41-formal-glyph').forEach(child=>child.remove());
    const g=element(host,'g',{class:'flash-cache-figure','data-cache-scene':n.cacheScene.type,transform:'translate('+(-n.width/2)+' '+(-n.height/2)+')'});
    if(n.valueVariant)value(g,245,0,290,n.label,n.valueVariant);
    else {
      const op=element(g,'g',{});
      op.innerHTML=PtoOpGlyph.render({id:n.id,category:n.cacheScene.type==='candidates'?'topk':'attention',label:n.label,x:245,y:0,width:290,height:48,theme:document.documentElement.dataset.theme});
    }
    draw[n.cacheScene.type](g,n.cacheScene);
  }
  function connectHeader(graph,id){
    const n=graph.nodes.find(node=>node.id===id);
    const headerY=n.y-n.height/2+(n.valueVariant ? 17.5 : 24);
    for(const edge of graph.edges.filter(e=>e.target===id && e.targetPoint.y===n.y)){
      const side=Math.sign(edge.targetPoint.x-n.x);
      edge.waypoints.push(edge.targetPoint,{x:edge.targetPoint.x,y:headerY});
      edge.targetPoint={x:n.x+side*145,y:headerY};
    }
  }
  global.FlashCacheScenes={available,scenes,bind,decorate,connectHeader};
})(window);
