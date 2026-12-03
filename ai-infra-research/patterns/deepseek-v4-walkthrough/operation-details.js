// In-node figures show structural dimensions, symbolic weights and causal positions.
// Each figure is mounted on the canonical, source-linked operator in graph.js.
(function (root) {
  'use strict';
  const width=280;
  const text=(x,y,label,cls='state-note',anchor='middle')=>
    '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" class="'+cls+'">'+label+'</text>';
  const box=(x,y,w,h,cls)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="2" class="'+cls+'"/>';
  const path=d=>'<path class="joint" d="'+d+'"/>';
  const arrow=(x,y,to)=>path('M'+x+' '+y+'V'+to+' m-3 -4 3 4 3 -4');
  function strip(x,y,total,h,items) {
    const unit=total/items.reduce((sum,item)=>sum+item[0],0);
    let result='';
    for(const [size,cls,label] of items){
      const w=unit*size;
      result+=box(x,y,w-2,h,cls);
      if(label)result+=text(x+w/2,y+h/2+4,label,'cell-label');
      x+=w;
    }
    return result;
  }
  const segments=(count,cls)=>Array.from({length:count},()=>[1,cls]);
  function family({first,last}){
    const n=last-first+1,cols=Math.min(n,29), cell=Math.min(12,250/cols);
    let g=text(140,17,'L'+first+'–'+last+' · '+n+' 层','state-name');
    for(let l=first;l<=last;l++){
      const i=l-first, csa=l>=2 && l%2===0;
      g+=box(140-cols*cell/2+i%cols*cell,26+Math.floor(i/cols)*12,cell-1,10,csa?'prev':'cur');
    }
    return g+box(49,60,10,10,'prev')+text(64,69,'CSA · 4×','state-note','start')+box(149,60,10,10,'cur')+text(164,69,'HCA · 128×','state-note','start');
  }
  function mixes(){
    let g='';
    for(let i=0;i<4;i++){
      g+=box(23+i*13,24,11,11,'prev')+box(104+i*13,24,11,11,'cur');
      for(let j=0;j<4;j++)g+=box(197+i*10,13+j*10,8,8,'idle');
    }
    return g+text(48,65,'pre [4]')+text(130,65,'post [4]')+text(216,65,'comb [4,4]')+
      text(48,86,'加权读入')+text(130,86,'分配输出')+text(216,86,'混合残差');
  }
  function projection({ratio,gate}){
    const depth=ratio===4?1024:512;
    const out=ratio===4?[[1,'prev','512'],[1,'cur','512']]:[[1,'prev','512']];
    return text(140,17,'每个位置 · x [7168]','state-name')+
      arrow(140,23,36)+text(140,51,(gate?'Wgate':'Wkv')+' ['+depth+',7168]','state-shape')+
      arrow(140,56,69)+strip(34,72,212,20,out)+text(140,110,gate?'Gate 分数 · '+depth+' 通道':'KV 通道 · '+depth);
  }
  function bias({ratio,decode}){
    const size=ratio===4?1024:512;
    return text(140,17,'组内位置 p · 查 APE 的第 p 行','state-name')+
      strip(20,27,240,19,ratio===4?[[1,'idle','0'],[1,'idle','1'],[1,'idle','2'],[1,'cur','3']]:
        [[1,'idle','0'],[1,'idle','1'],[1,'idle','…'],[1,'cur','127']])+
      text(140,64,'组末位置示例 · p = '+(ratio-1)+'，取 '+size+' 个偏置')+
      text(140,84,decode?'本 token 的分数 + APE[pos mod '+ratio+']':'各组按位置广播 APE['+ratio+','+size+']');
  }
  function pool({ratio}){
    const n=ratio===4?8:128;
    const items=ratio===4?[...segments(4,'prev'),...segments(4,'cur')]:segments(16,'prev');
    return text(140,17,'固定一个通道 d，沿 '+n+' 个位置求和','state-name')+
      text(39,43,'KV','state-shape','end')+strip(48,30,214,15,items)+
      text(39,66,'α','state-shape','end')+strip(48,53,214,15,items)+
      text(140,87,'α[:,d] = softmax(score[:,d])')+
      arrow(140,92,105)+text(140,121,'y[d] = Σᵢ αᵢ · KV[i,d]','state-shape')+
      text(140,141,ratio===4?'512 个通道各得一个值':'每格代表 8 个位置 · 共 128 个位置');
  }
  function channels(){
    return text(140,18,'归一化后 · 512 个通道','state-name')+
      strip(16,29,248,24,[[7,'prev','0 … 447'],[1,'cur']])+
      path('M123 55V63 M248 55V63')+text(121,78,'Quant · 7 × 64')+text(250,78,'RoPE')+
      text(140,99,'前 448 维分块量化，后 64 维旋转');
  }
  function write({ratio,decode}){
    if(decode){
      const {pos,group,cacheSlot}=V4CompressorState.decodeBoundary(ratio);
      return text(140,18,'pos = '+pos+' · 压缩组 '+group+' 刚满','state-name')+
        text(140,40,'g = ⌊'+pos+' / '+ratio+'⌋ = '+group,'state-shape')+
        strip(15,51,250,23,[[1,'idle','槽 0 … 127'],[1,'prev','槽 '+cacheSlot]])+
        text(78,93,'滑窗区')+text(204,93,'本次写入位置')+
        text(140,114,'压缩区槽号 = 128 + '+group+' = '+cacheSlot);
    }
    const tokens=2*ratio+1;
    return text(140,18,'示例 · T = '+tokens+'，2 个完整组','state-name')+
      text(140,40,'N = ⌊'+tokens+' / '+ratio+'⌋ = 2','state-shape')+
      strip(15,51,250,23,[[2,'idle','0 … 127'],[1,'prev','128'],[1,'prev','129']])+
      text(76,93,'滑窗槽位')+text(202,93,'压缩组 0、1')+
      text(140,114,'批量写入槽 128、129，余 1 个位置');
  }
  function query(){
    return text(140,18,'7168 → 1536 → 128 × 512','state-shape')+
      strip(19,28,242,20,[[1,'prev','Q₀'],[1,'prev','Q₁'],[1,'idle','…'],[1,'prev','Q₁₂₇']])+
      text(140,70,'各头独立归一化 · 末 64 维做 RoPE');
  }
  function attention({ratio}){
    return strip(10,12,260,23,[[1,'prev','滑窗位置'],[1,'cur','压缩位置']])+
      text(140,56,ratio===4?'窗口 ≤ 128　+　Indexer 选取 ≤ 1024':'窗口 ≤ 128　+　所有因果可见组')+
      arrow(140,62,76)+text(140,94,'128 个 Q 头读取同一个 KV 头','state-name')+
      text(140,114,'attention sink 参与归一化');
  }
  function indexScore(){
    return text(140,18,'每个历史组 g · 64 个头独立打分','state-name')+
      strip(16,29,248,20,[[1,'prev','h₀'],[1,'prev','h₁'],[1,'idle','…'],[1,'prev','h₆₃']])+
      text(140,70,'sₕ = ReLU(qₕ · kɡ)　·　每头 128 维')+
      arrow(140,76,88)+text(140,107,'score[g] = Σₕ wₕ · sₕ','state-shape');
  }
  function selection({ratio}){
    const csa=ratio===4;
    return text(140,18,csa?'在因果可见组中选取得分最高的位置':'每 128 个位置形成一个历史组','state-name')+
      strip(12,28,256,22,csa?[[1,'prev','gᵢ'],[1,'prev','gⱼ'],[1,'idle','…']]:[[1,'prev','0'],[1,'prev','1'],[1,'idle','…'],[1,'prev','G−1']])+
      text(140,72,csa?'最多 1024 个组号 → 读取主 KV':'G = ⌊(pos + 1) / 128⌋','state-shape')+
      text(140,91,csa?'索引键 128 维 · 主 KV 512 维':'从已完成的 G 个组读取 512 维主 KV');
  }
  function expert({routed=false}){
    return text(140,17,'x [7168]','state-shape')+path('M140 21V26H68V35 M140 26H211V35')+
      strip(14,37,252,24,[[1,'prev','Gate · 3072'],[1,'cur','Up · 3072']])+
      path('M68 63V70H140V77 M211 63V70H140')+
      text(140,94,'SiLU(Gate) × Up','state-name')+
      arrow(140,100,113)+text(140,131,routed?'× 路由权重 → Down → 7168':'Down → 7168 · 合入路由专家和');
  }
  function readout(){
    return strip(20,12,240,20,[[1,'prev','X₀'],[1,'prev','X₁'],[1,'prev','X₂'],[1,'prev','X₃']])+
      text(140,55,'四路分别乘以读出权重，再相加')+arrow(140,62,76)+text(140,93,'[B,T,4,7168] → [B,T,7168]','state-shape');
  }
  function vocab(){
    return text(140,16,'归一化隐藏态 · 取最后一个位置','state-name')+
      strip(32,26,216,21,[[1,'idle','0'],[1,'idle','…'],[1,'cur','T−1']])+
      arrow(140,54,68)+text(140,85,'[B,7168] × Wᵀ → [B,129280]','state-shape');
  }
  function fusion(){
    return text(140,17,'同一 token 嵌入投影广播到四路','state-name')+
      strip(18,28,244,19,[[1,'cur','E'],[1,'cur','E'],[1,'cur','E'],[1,'cur','E']])+
      text(140,62,'＋')+strip(18,70,244,19,[[1,'prev','H₀'],[1,'prev','H₁'],[1,'prev','H₂'],[1,'prev','H₃']])+
      text(140,110,'逐路相加 → MTP 滑窗 Block');
  }
  const figures={family:[80,family],mixes:[96,mixes],projection:[120,projection],bias:[96,bias],pool:[151,pool],
    channels:[110,channels],write:[125,write],query:[80,query],attention:[125,attention],
    indexScore:[118,indexScore],selection:[102,selection],expert:[142,expert],readout:[104,readout],
    vocab:[96,vocab],fusion:[121,fusion]};
  function bind(node,kind,options,rows){
    const [height]=figures[kind];
    node.operationDetail={kind,options};
    node.width=width;node.height=height+40;
    const row=rows[node.row];
    if(row.kind!=='moe')row.diagramHeight=Math.max(row.diagramHeight||0,node.height);
  }
  function body(kind,options) {return figures[kind][1](options);}
  function decorate(svg,graph){
    V4CompressorState.decorate(svg,graph);
    for(const n of graph.nodes.filter(n=>n.operationDetail)){
      const host=svg.querySelector('[data-node-id="'+CSS.escape(n.id)+'"]');
      host.querySelector(':scope > rect').style.opacity='0';
      host.querySelectorAll(':scope > text,:scope > .v41-formal-glyph').forEach(el=>el.remove());
      const {kind,options}=n.operationDetail;
      const capsule=n.residualVariant?
        PtoOpGlyph.renderResidual({cx:140,cy:18,diameter:36,variant:n.residualVariant}):PtoOpGlyph.render({id:n.id,category:n.presentation.opCategory,label:n.label,
        x:12,y:0,width:256,height:36,theme:document.documentElement.dataset.theme});
      host.insertAdjacentHTML('beforeend','<g class="state-layout operation-detail" data-figure="'+kind+'" transform="translate(-140 '+(-n.height/2)+')">'+capsule+'<g transform="translate(0 40)">'+body(kind,options)+'</g></g>');
    }
  }
  function inspector(kind,options){
    const height=figures[kind][0];
    return '<svg class="state-layout inspect-operation" viewBox="0 0 '+width+' '+height+'" aria-hidden="true">'+body(kind,options)+'</svg>';
  }
  root.V4OperationDetails={bind,decorate,inspector};
})(window);
