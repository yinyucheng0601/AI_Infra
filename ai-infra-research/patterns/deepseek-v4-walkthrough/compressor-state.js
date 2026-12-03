// Logical position/channel slices of one batch item, applied independently to KV and scores.
(function (root) {
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const windowSize=128;
  function decodeBoundary(ratio){
    const pos=windowSize-1;
    const group=Math.floor(pos/ratio);
    return {pos,group,cacheSlot:windowSize+group};
  }
  function describe(csa,decode,playback=false) {
    const source=csa?(decode?'cat':'overlap'):(decode?'update128':'grouped');
    const part=(label,detail,line=source)=>({label,source:line,detail});
    const parts=csa?{
      prev:part('pre_state · [4,1024]','取前一组全部 4 个位置的前 512 通道。首组缺少前驱时，相应 KV 补零，分数补负无穷。'),
      cur:part('cur_state · [4,1024]','取当前组全部 4 个位置的后 512 通道。每列是一个位置，每行是连续的 512 个通道。'),
      cat:part('Cat · position axis','KV 和分数各自沿位置轴拼接，输出的前 4 个位置来自前组，后 4 个位置来自当前组。'),
    }:{
      slots:part('C128A · [128,512]',decode?'每个 token 写入 pos % 128 对应的一个槽。图中着色的是满组时的第 127 号槽。':'每个完整的 128-token 组独立池化，尾部不足一组时保留给 Decode。'),
    };
    if(csa && decode)parts.carry=part('当前组 → 下轮前组','本轮池化完成后，复制当前组完整的 [4,1024]，保留所有通道供下一轮取用。','roll');
    const bodyHeight=csa?330:254;
    const footerHeight=playback?(decode?146:54):0;
    return {csa,decode,parts,source,width:720,height:bodyHeight+footerHeight,bodyHeight,playback,
      label:csa?'C4A · 分组切片与拼接':'C128A · 组内位置',
      detail:'位置图对 KV 和 Gate + APE 分数分别成立。所有形状按单个 batch 项标注。'};
  }
  function render(parent,node) {
    const {width,height,bodyHeight,csa,decode,parts,playback}=node.stateDiagram;
    function el(host,tag,attrs={},content){
      const child=document.createElementNS(NS,tag);
      for(const [k,v] of Object.entries(attrs))child.setAttribute(k,v);
      if(content!==undefined)child.textContent=content;
      host.append(child);return child;
    }
    const layer=el(parent,'g',{class:'state-layout',transform:'translate('+(-width/2)+' '+(-height/2)+')'});
    const text=(host,x,y,content,cls='',anchor='middle')=>el(host,'text',{x,y,class:cls,'text-anchor':anchor},content);
    const cell=(host,x,y,w,h,cls)=>el(host,'rect',{x,y,width:w,height:h,rx:3,class:cls});
    function target(key){
      const {label,detail}=parts[key];
      return el(layer,'g',{'data-inspect':node.id+'/'+key,role:'button',tabindex:0,'aria-label':label,'data-control-tip':detail});
    }
    function wire(host,path,cls,arrow){
      el(host,'path',{d:path,class:'wire '+cls});
      if(arrow)el(host,'path',{d:arrow,class:'wire '+cls});
    }
    function drawPositionAxis(ratio){
      const {pos,cacheSlot}=decodeBoundary(ratio);
      const axis=el(layer,'g',{class:'decode-axis',transform:'translate(0 '+(bodyHeight+8)+')'});
      text(axis,146,16,'token 位置','state-shape','end');
      text(axis,146,49,'滑窗写入','state-note','end');
      text(axis,146,78,'压缩组进度','state-note','end');
      text(axis,146,107,'压缩历史','state-note','end');
      const positions=[pos-1,pos,pos+1];
      positions.forEach((position,i)=>{
        const x=232+i*172;
        const g=el(axis,'g',{'data-token':position,transform:'translate('+x+' 0)'});
        cell(g,-77,0,154,22,'axis-token');
        text(g,0,16,'pos = '+position,'axis-token-label');
        text(g,0,49,position===windowSize?'槽 0 · 覆盖 pos 0':'槽 '+position%windowSize,'state-name');
        text(g,0,78,(position%ratio+1)+' / '+ratio,'state-shape');
        const event=el(g,'g',position===pos?{'data-cache-entry':''}:{});
        if(position===pos)cell(event,-62,90,124,25,'prev');
        text(event,0,107,i===0?'等待组满':i===1?'写入槽 '+cacheSlot:'保留槽 '+cacheSlot,i===1?'cell-label':'state-note');
      });
      el(axis,'path',{class:'axis-cursor',d:'M-5 24h10l-5 5z'});
      el(layer,'path',{d:'M360 '+(bodyHeight+125)+'V'+height,class:'joint'});
    }
    if(playback){
      layer.dataset.sequence=csa?'4':'128';
      layer.dataset.phase=decode?'decode':'prefill';
      if(decode)drawPositionAxis(Number(layer.dataset.sequence));
      else{
        const y=height-38;
        const status=el(layer,'g',{'data-sequence-status':''});
        text(status,98,y+4,'','state-name','start');
        const cache=el(status,'g',{'data-cache-entry':''});
        cell(cache,514,y-14,104,25,'prev');
        text(cache,566,y+3,'KV 槽 128、129','cell-label');
        el(layer,'path',{d:'M360 '+(height-54)+'V'+(y-12)+' M360 '+(y+16)+'V'+height,class:'joint'});
      }
    }
    if(!csa){
      el(layer,'path',{d:'M360 0V8 M360 234V254',class:'joint'});
      const g=target('slots');
      text(g,360,28,'当前组 · [128,512]','state-name');
      text(g,360,52,decode?'每格是一个 512 维槽位 · 图示组满时的写入':'每格是一个 512 维位置 · 按行从左到右排列','state-note');
      for(let i=0;i<128;i++){
        const col=i%16,row=Math.floor(i/16);
        const mark=cell(g,134+col*30,65+row*17,27,14,decode && i===127?'prev':'cur');
        mark.setAttribute('data-slot',i);
        if(col===0)text(g,122,77+row*17,String(i),'state-shape','end');
      }
      text(g,360,226,decode?'pos % 128 = 127　→　整组送入池化':'128 个连续位置　→　整组送入池化','state-name').dataset.slotCaption='';
      return;
    }
    function bank(key,x,usedRow,colour,prefix) {
      const g=target(key);
      const label=decode?(key==='prev'?'pre_state':'cur_state'):(key==='prev'?'前一组':'当前组');
      text(g,x+101,32,label,'state-name');text(g,x+101,55,'[4,1024]','state-shape');
      for(let r=0;r<2;r++)for(let c=0;c<4;c++){
        const used=r===usedRow;
        const tile=cell(g,x+c*52,69+r*30,49,27,used?colour:'idle');
        tile.setAttribute('data-channels',r===0?'0:512':'512:1024');
        if(used){
          tile.dataset.position=c;
          text(g,x+c*52+24,88+r*30,prefix+c,'cell-label').dataset.position=c;
        }
      }
      text(g,x+101,152,usedRow===0?'取前 512 个通道':'取后 512 个通道','state-note');
    }
    el(layer,'path',{d:'M360 0V5 M145 12V5H573V12 M360 310V330',class:'joint'});
    bank('prev',44,0,'prev','P');bank('cur',472,1,'cur','C');
    if(decode){
      const carry=target('carry');text(carry,360,85,'满组后整组前移','state-note');
      el(carry,'path',{d:'M462 100H258',class:'wire','stroke-dasharray':'5 5'});
      wire(carry,'M267 94L258 100L267 106','');
    }
    const cat=target('cat');
    const cy=199;
    wire(cat,'M44 82H25V199H290','prev-wire','M282 194L290 199L282 204');
    wire(cat,'M677 112H697V199H430','cur-wire','M438 194L430 199L438 204');
    const capsule=el(cat,'g');
    capsule.innerHTML=PtoOpGlyph.render({id:node.id+'/cat',category:'concat',label:'Cat × 2',x:290,y:cy-18,width:140,height:36,theme:document.documentElement.dataset.theme});
    wire(cat,'M360 217V245','','M355 237L360 245L365 237');
    text(cat,360,270,'各得 [8,512] · 沿位置轴拼接','state-name');
    for(let i=0;i<8;i++){
      const x=151+i*53;
      cell(cat,x,282,50,28,i<4?'prev':'cur');
      text(cat,x+25,301,(i<4?'P':'C')+(i%4),'cell-label');
    }
  }
  function decorate(svg,graph){
    for(const n of graph.nodes.filter(n=>n.stateDiagram)){
      const host=svg.querySelector('[data-node-id="'+CSS.escape(n.id)+'"]');
      host.querySelectorAll(':scope > text,:scope > .v41-formal-glyph').forEach(el=>el.remove());
      host.querySelector(':scope > rect').style.opacity='0';
      render(host,n);
    }
  }
  // The cache and concatenation retain the last completed result while the next group fills.
  function paintFrame(layer,frame){
    if(!layer)return;
    const ratio=Number(layer.dataset.sequence), decode=layer.dataset.phase==='decode';
    const rolled=frame===3 && decode, prefillTail=frame===3 && !decode;
    layer.dataset.frame=frame;
    if(decode){
      // Pooling writes the history entry while the cursor remains on token 127.
      const column=[0,1,1,2][frame];
      const columns=layer.querySelectorAll('[data-token]');
      columns.forEach((g,i)=>{
        g.classList.toggle('axis-current',i===column);
        g.classList.toggle('axis-future',i>column);
      });
      layer.querySelector('.axis-cursor').setAttribute('transform',columns[column].getAttribute('transform'));
      layer.querySelector('[data-cache-entry] text').textContent=frame<2?'等待池化':'写入槽 '+decodeBoundary(ratio).cacheSlot;
    }else{
      const captions=['输入块 · 2 个完整组 + 1 个尾部位置','完整组并行池化 · 每组输出 1 条 KV',
        '批量写入 · 2 条压缩 KV','保留尾部 1 个位置，供 Decode 续写'];
      layer.querySelector('[data-sequence-status] > text').textContent=captions[frame];
    }
    layer.querySelector('[data-cache-entry]').classList.toggle('sequence-pending',frame<2);
    if(ratio===128){
      for(const slot of layer.querySelectorAll('[data-slot]')){
        const i=Number(slot.dataset.slot);
        slot.classList.toggle('sequence-empty',(rolled || prefillTail)?i!==0:decode && frame===0 && i===127);
      }
      layer.querySelector('[data-slot-caption]').textContent=(rolled || prefillTail)?'尾部位置 · 槽 0':decode && frame===0?'下一写入位置 · 槽 127':'128 个连续位置 → 整组送入池化';
      return;
    }
    const bank=key=>layer.querySelector('[data-inspect$="/'+key+'"]');
    for(const mark of bank('cur').querySelectorAll('[data-position]')){
      const i=Number(mark.dataset.position);
      mark.classList.toggle('sequence-empty',frame===3?i!==0:decode && frame===0 && i===3);
      if(mark.tagName==='text')mark.textContent=(frame===3?'N':'C')+i;
    }
    for(const mark of bank('prev').querySelectorAll('text[data-position]')){
      mark.textContent=(frame===3?'C':'P')+mark.dataset.position;
    }
    bank('carry')?.classList.toggle('sequence-pending',!rolled);
    bank('cat').classList.toggle('sequence-pending',frame===0);
    bank('cat').querySelector('.state-name').textContent=frame===3?'上次池化输入 · 两份 [8,512]':'各得 [8,512] · 沿位置轴拼接';
  }
  root.V4CompressorState={describe,decorate,paintFrame,decodeBoundary};
})(window);
