// Adapted from WSE-Spatial-Mapping.html · SDK GEMV geometry and element membership
/* Reusable SVG grammar. No DOM or report runtime dependency. */
(function(root){
'use strict';
const tokens=Object.freeze({font:14,gap:24,dataWidth:160,dataHeight:64,opWidth:260,opHeight:48,cell:24,role:{activation:'#B1EF6B',weight:'#BCA0F3',aggregate:'#F2C45F',gradient:'#79D4F2',optimizer:'#B0B0B0'},parallel:{DP:'#8CE580',TP:'#B58AF7',SP:'#80B7F7',CP:'#80E5D3',PP:'#E580CF',EP:'#F7B080'}});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text=(x,y,s,size=14,color='#E8E8E8',anchor='start')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}" dominant-baseline="middle">${esc(s)}</text>`;
const rect=(x,y,w,h,rx=4,stroke='#888',fill='#202020',extra='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" stroke="${stroke}" fill="${fill}" ${extra}/>`;
function rankBoard(x,y,w,h,fill='#393939'){
const compact=h<64,inset=compact?9:16,r=compact?3:5;
let body=`<rect class="rank-outline outline" x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${fill}"/>`;
for(const px of [x+inset,x+w-inset])for(const py of [y+inset,y+h-inset])body+=`<circle class="rank-pin" cx="${px}" cy="${py}" r="${r}" fill="#2b2b2b"/>`;
return body;
}
function data(o,x,y,opts={}){
 const expanded=opts.expanded,shape=o.shape||[2,4],rows=shape.length===1?1:shape[0],cols=shape.length===1?shape[0]:shape[1],w=expanded?cols*tokens.cell:tokens.dataWidth,h=expanded?rows*tokens.cell:tokens.dataHeight,color=tokens.role[o.role]||'#B0B0B0';
 let body=expanded?'':rect(x,y,w,h,6,'none','#2d2d2d');
 if(expanded){for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){body+=rect(x+c*24+2,y+r*24+2,20,20,1,'none',color,'fill-opacity=".18" data-element="true"');if(o.values)body+=text(x+c*24+12,y+r*24+12,o.values[r*cols+c],11,color,'middle')}body+=text(x,y-14,`${o.label} · [${shape}]`,14)}
 else {
  for(let i=0;i<4;i++)body+=rect(x+8,y+8+i*12,10,10,0,'none',color,`fill-opacity="${[1,.8,.6,.4][i]}"`);
  body+=text(x+27,y+22,o.label,16,'#fff')+text(x+27,y+46,`${shape.join(' × ')}  ${o.dtype||'FP16'}`,12,'#ccc');
 }
 if(opts.parallel&&opts.parallel!=='none'){let pc=tokens.parallel[opts.parallel];body+=`<path data-decoration="distribution" d="M${x},${y+h+8}v6h${w}v-6" stroke="${pc}" fill="none"/>`+text(x+w/2,y+h+30,`${opts.parallel} · ${opts.placement||'分片'}`,12,pc,'middle')}
 return `<g data-object="${esc(o.id)}" data-kind="${o.kind||'value'}" data-role="${esc(o.role||'activation')}" data-representation="${expanded?'expanded':'collapsed'}">${body}</g>`;
}
// Memory grid is a surface texture, not an element or capacity scale.
function memory(id,label,detail,x,y,w=300,h=106,physical=false){
 let b=rect(x,y,w,h,12,'none',physical?'#087CFA':'#2d2d2d');
 const cols=17,rows=5,gap=3,pad=9,cw=(w-pad*2-gap*(cols-1))/cols,ch=(h-pad*2-gap*(rows-1))/rows;
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)b+=rect(x+pad+c*(cw+gap),y+pad+r*(ch+gap),cw,ch,1.5,physical?'#B3D7FF':'#aaa','#000','fill-opacity=".10" style="stroke-width:.65;stroke-opacity:.30"');
 b+=text(x+24,y+h*.36,label,Math.min(32,w*.09),'#fff')+text(x+24,y+h*.74,detail,Math.min(18,w*.047),'#eee');
 return `<g data-object="${esc(id)}" data-kind="${physical?'storage':'memref'}">${b}</g>`;
}
function node(kind,id,label,x,y){let w=180,h=64,b='';
 if(kind==='op'||kind==='communication'){w=tokens.opWidth;h=tokens.opHeight;b=rect(x,y,w,h,24,'#858585','#505050',kind==='communication'?'stroke-dasharray="5 4"':'')+`<g font-weight="650">${text(x+w/2,y+24,label,18,'#fff','middle')}</g>`}
 else if(kind==='add'||kind==='multiply'){w=h=48;const cx=x+24,cy=y+24;b=`<circle cx="${cx}" cy="${cy}" r="24" stroke="#ddd" fill="#111" style="stroke-width:1.5"/><path d="${kind==='add'?`M${cx-8} ${cy}H${cx+8} M${cx} ${cy-8}V${cy+8}`:`M${cx-6} ${cy-6}L${cx+6} ${cy+6} M${cx-6} ${cy+6}L${cx+6} ${cy-6}`}" stroke="#eee" fill="none" style="stroke-width:2" stroke-linecap="round"/>`}
 else if(kind==='memref'||kind==='storage'){return memory(id,label,kind==='memref'?'MemRef':'内存分配',x,y,w,h,kind==='storage')}
 else if(kind==='instruction'||kind==='task'){
 w=260;h=60;const green='#9EF04B';
 b=rect(x,y,w,h,0,'none',green)+rect(x+10,y+12,36,36,3,'none','#080b05');
 const icon=kind==='instruction'?'M9 9 L16 17 L9 25 M20 25 H29':'M9 10 H27 M9 18 H20 M9 26 H16 M23 22 L28 26 L23 30';
 b+=`<path data-icon="${kind}" transform="translate(${x+10} ${y+12})" d="${icon}" fill="none" stroke="${green}" style="stroke-width:2.6"/>`;
 b+=`<g font-weight="650">${text(x+62,y+30,label,20,'#080b05')}</g>`;
 }
 else if(kind==='rank'){b=rankBoard(x,y,w,h)+text(x+24,y+27,label,14)}
 else if(kind==='pass'){h=32;b=rect(x,y,w,h,0,'#aaa')+text(x+w/2,y+16,label,14,'#eee','middle')}
 else {const purple=['kernel','task','function','loop'].includes(kind),color=purple?'#9B91FF':'#999';b=rect(x,y,w,h,kind==='task'?8:2,color,'#202020',kind==='loop'?'stroke-dasharray="5 4"':'')+text(x+12,y+17,kind.toUpperCase(),10,color)+text(x+12,y+43,label);if(['kernel','function','rank','storage'].includes(kind))b+=`<path d="M${x},${y+28}h${w}" stroke="${color}"/>`;if(kind==='loop')b+=`<path d="M${x},${y}v${h}" stroke="${color}" stroke-width="3"/>`}
 return `<g data-object="${esc(id)}" data-kind="${kind}">${b}</g>`;
}
function edge(x1,y1,x2,y2,kind='data',label=''){let binding=kind==='binding',mapping=kind==='mapping',dash=kind==='call'?'8 5':mapping?'2 5':'';return `<path data-relation="${kind}" d="M${x1} ${y1} H${(x1+x2)/2} V${y2} H${x2}" fill="none" stroke="#aaa" ${dash?`stroke-dasharray="${dash}"`:''} marker-end="url(#${binding?'bind':mapping?'map':'arrow'})"/>`+(label?text((x1+x2)/2,(y1+y2)/2-12,label,12,'#aaa','middle'):'')}
function wrap(body,w=900,h=340){return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="对象与关系示例"><style>text{font-family:Inter,'PingFang SC',system-ui,sans-serif}path,rect,circle{stroke-width:1.5}</style><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1L9 5L1 9" stroke="#aaa" fill="none"/></marker><marker id="bind" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7"><circle cx="5" cy="5" r="3" stroke="#aaa" fill="#202020"/></marker><marker id="map" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8"><path d="M1 5L5 1L9 5L5 9Z" stroke="#aaa" fill="#202020"/></marker></defs>${body}</svg>`}
function render(id,o={}){let b='',ex=!!o.expanded;const v=(id,label,role,shape,values)=>({id,label,role,shape,values});
 if(id==='pattern-compute'){
 // Expanded dimensions: X 2x4, W 4x3, Y 2x3. Fixed cell pitch throughout.
 b=edge(ex?136:200,190,350,190)+edge(480,ex?126:94,480,166,'data','参数输入')+edge(610,190,680,190)+data(v('X','X','activation',[2,4]),40,166,{expanded:ex})+data(v('W','W','weight',[4,3]),ex?444:400,30,{expanded:ex})+node('op','matmul','MatMul',350,166)+data(v('Y','Y','activation',[2,3]),680,166,{expanded:ex})+text(40,290,'X [2,4] × W [4,3] → Y [2,3]；示例尺寸，格子不编码数值。',14);
 }else if(id==='pattern-distribution'){
 const mode=o.mode||'shard',lab={shard:'分片',replica:'复制',partial:'部分结果'}[mode];
 b=text(40,26,mode==='shard'?'按列切分 W：局部 [4,2]，全局 [4,4]':mode==='replica'?'每个 Rank 保存完整 W [4,4] 的副本':'沿 K 维切分 MatMul：Y = Y₀ + Y₁，各部分结果均为 [2,4]',16);
 for(let i=0;i<2;i++){let x=40+i*440;b+=rankBoard(x,55,390,235)+text(x+24,82,'Rank '+i,14)+data(v(mode==='replica'?'W':mode==='partial'?'Y'+i:'W'+i,mode==='replica'?'W · 副本 '+i:mode==='partial'?'Y'+i+' · 待求和':'W'+i+' · 列 '+(i===0?'[0,2)':'[2,4)'),mode==='partial'?'activation':'weight',mode==='shard'?[4,2]:mode==='partial'?[2,4]:[4,4]),x+45,110,{expanded:ex,parallel:'TP',placement:lab})}b+=text(40,320,mode==='partial'?'部分结果不是输出的互斥分片；求和归约后得到完整输出。':'角色色位于数据内部；TP 标记位于对象外侧。Rank 表示进程身份。',13);
 }else if(id==='pattern-storage'){
 b=data(v('V','V','activation',[4,4]),40,70,{expanded:ex})+data({...v('view','V 的视图','activation',[2,4]),kind:'view'},40,225,{expanded:ex})+node('memref','M0','M0 · offset 0 B',345,70)+node('memref','M1','M1 · offset 16 B',345,225)+node('storage','B0','B0 · 32 B',660,135)+edge(ex?136:200,102,345,102,'binding')+edge(ex?136:200,257,345,257,'binding')+edge(525,102,660,167,'binding')+edge(525,257,660,183,'binding')+text(660,240,'FP16 · 连续行布局',13)+text(660,265,'视图引用 [16,32) B',13)+text(40,335,'同一底层分配 B0；视图改变索引范围，不创建新的数据副本。示例偏移以字节计。',13);
 return wrap(b,900,375);
 }else if(id==='system-value') b=data(v(o.vector?'vector-0':'value-0',o.vector?'v':'X',o.role||'activation',o.vector?[6]:[2,4],o.vector?[1,2,3,4,5,6]:undefined),80,65,{...o,expanded:ex});
 else if(id.startsWith('relation-')) b=edge(60,100,330,100,id.slice(9))+text(195,155,{data:'生产者 → 消费者',call:'调用方 → 被调用函数',binding:'值 / 视图 — 存储引用',mapping:'跨阶段对应（需要证据）'}[id.slice(9)],13,'#aaa','middle');
 else b=node(id.replace('system-',''),id,'示例 '+id.replace('system-',''),85,75);
 return wrap(b,id.startsWith('pattern-')?900:420,id.startsWith('pattern-')?350:280);
}
const api={tokens,rankBoard,data,memory,node,edge,wrap,render};if(typeof module!=='undefined')module.exports=api;root.VisualSystem=api;
})(typeof globalThis!=='undefined'?globalThis:this);
/* SDK 1.1.0, benchmark-gemv-collectives. Coordinates (column,row), zero-based;
   logical input/output slices, not physical routes, samples or timed traffic. */
const model = {
 source:document.querySelector('#ref').href,
 config:{M:32,N:16,meshWidth:4,meshHeight:4,dtype:'FP32'},
 sources:{partition:'run.py / layout.csl',input:'pe.csl · scatter_x, broadcast_x_down',local:'pe.csl · compute',bias:'pe.csl · if (px == 0)',reduce:'pe.csl · mpi_x.reduce_fadds(Pw - 1, ...)',gather:'pe.csl · gather_result'},
 tiles:[], outputs:[]
};
for(let r=0;r<4;r++)for(let c=0;c<4;c++){
 const n=r*4+c;
 model.tiles.push({id:'a'+n,owner:'p'+n,n,c,r,rows:[8*r,8*r+8],cols:[4*c,4*c+4],A:`A[${8*r}:${8*r+8}, ${4*c}:${4*c+4}]`,x:`x[${c*4}:${c*4+4}]`,PE:`PE(${c},${r})`,y:`y[${r*8}:${r*8+8}]`,bias:c===0});
}
for(let i=0;i<32;i++){
 const r=i>>3;
 model.outputs.push({id:'y'+i,i,r,tiles:model.tiles.filter(t=>t.r===r),biasPE:[0,r],root:[3,r],gather:[3,3],A:`A[${i}, 0:16]`,x:'x[0:16]',PE:`PE(0–3,${r})`,y:`y[${i}]`});
}
const ink='#f0f0f0',dim='#a7a7aa',gold=VisualSystem.tokens.role.aggregate, mono='num';
const fmt=n=>+n.toFixed(3);
const pt=q=>q.map(fmt).join(',');
const pts=q=>q.map(pt).join(' ');
const off=(p,x,y)=>[p[0]+x,p[1]+y];
const txt=(x,y,s,size,color=ink,anchor='start',cl='num',more='')=>`<text class="${cl}" x="${fmt(x)}" y="${fmt(y)}" text-anchor="${anchor}" fill="${color}" font-size="${fmt(size)}" ${more}>${s}</text>`;
const poly=(ps,f,more='')=>`<polygon points="${pts(ps)}" fill="${f}" ${more}/>`;
const path=(ps,col,w=1,more='')=>`<polyline points="${pts(ps)}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round" ${more}/>`;
const circle=(p,r,f,more='')=>`<circle cx="${fmt(p[0])}" cy="${fmt(p[1])}" r="${r}" fill="${f}" ${more}/>`;
const rect=(x,y,w,h,f,rx=0,more='')=>`<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" fill="${f}" rx="${rx}" ${more}/>`;
const group=(s,extra='')=>`<g ${extra}>${s}</g>`;
const selected=id=>id[0]==='y'?model.outputs[+id.slice(1)]:model.tiles[+id.slice(1)];
const sourceCells=(id,shape)=>{
 const parser=new DOMParser(),src=VisualSystem.data({id,label:id,kind:'value',role:'structural',shape},0,0,{expanded:true});
 const doc=parser.parseFromString('<svg xmlns="http://www.w3.org/2000/svg">'+src+'</svg>','image/svg+xml');
 return [...doc.querySelectorAll('rect[data-element]')].map(e=>['x','y','width','height','rx'].map(k=>+e.getAttribute(k)));
};
const tileCells=sourceCells('A.tile',[8,4]),xCells=sourceCells('x',[16]),yCells=sourceCells('y',[32]);
function defs(){
 return `<defs>
 <linearGradient id="graphite" x1="0" x2="0.18" y1="0" y2="1"><stop stop-color="#4d4e50"/><stop offset="1" stop-color="#303033"/></linearGradient>
 <linearGradient id="hot" x1="0" x2="0.18" y1="0" y2="1"><stop stop-color="#ffe392"/><stop offset="1" stop-color="#f2bd57"/></linearGradient>
 <linearGradient id="silver" x1="0" x2=".13" y1="0" y2="1"><stop stop-color="#fcfcf9"/><stop offset="1" stop-color="#d4d4d0"/></linearGradient>
 <linearGradient id="shaft" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ffda85" stop-opacity=".23"/><stop offset=".53" stop-color="#ffd475" stop-opacity=".045"/><stop offset="1" stop-color="#ffe096" stop-opacity=".18"/></linearGradient>
 <linearGradient id="trace" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#efc369" stop-opacity=".53"/><stop offset=".55" stop-color="#d2a95a" stop-opacity=".3"/><stop offset="1" stop-color="#ffde93" stop-opacity=".86"/></linearGradient>
 <filter id="shadow" x="-35%" y="-80%" width="170%" height="300%"><feGaussianBlur stdDeviation="${6*layout.Z}"/></filter>
 </defs>`;
}
function nodeAttrs(id,label,entry){
 return `data-id="${id}" role="button" aria-label="${label}" aria-pressed="${id===sel}" tabindex="${entry?0:-1}"`;
}
function buttonTip(id){
 let t=selected(id);
 if(id[0]==='y')return `${t.y} · PE 行坐标 ${t.r}，4 个 PE 共同计算`;
 return id[0]==='a'?`${t.A} → ${t.PE}`:`${t.PE} · ${t.A} × ${t.x}`;
}
function tiles(t,out){
 const {p,corners,top,U,V,Z}=layout;
 let html='';
 for(const a of model.tiles){
  const {c,r,n}=a,active=out?a.r===t.r:t.n===a.n;
  const inset=.033,scale=1-2*inset, lift=active&&!out?Z*4:0,Y=top-lift;
  const g=corners(c,r,Y,inset);
  let fill=poly(corners(c,r,top,0),'transparent');
  const origin=p(c+inset,r+inset,Y);
  const tf=`matrix(${[U[0]*scale/96,U[1]*scale/96,V[0]*scale/192,V[1]*scale/192,...origin].map(v=>+v.toFixed(6)).join(' ')})`;
  let cells='';
  tileCells.forEach(([x,y,w,h,rx],i)=>{
   const row=r*8+(i>>2),col=c*4+i%4,marked=active&&(!out||row===t.i);
   const color=marked?(sel[0]==='a'?ink:gold):active?'#7f6f51':out?'#535356':'#656569';
   cells+=rect(x,y,w,h,color,rx,`class="ink" data-row="${row}" data-col="${col}" data-mark="${+marked}"`);
  });
  if(active&&!out){
   fill+=poly([g[3],g[2],off(g[2],0,3*Z),off(g[3],0,3*Z)],'#978255');
   fill+=poly([g[2],g[1],off(g[1],0,3*Z),off(g[2],0,3*Z)],'#69562e');
  }
  fill+=group(cells,`transform="${tf}" data-object="${a.id}" data-variant="matrix"`);
  fill+=poly(g,'#fff','class="focus" fill-opacity=".25"')+circle(p(c+.5,r+.5,Y),Math.max(2,3.5*Z),active?'#151515':'white','class="point"');
  html+=group(fill,nodeAttrs(a.id,buttonTip(a.id),a.n===(out?4*t.r:t.n))+` data-active="${+active}"`);
 }
 return html;
}
function vectorX(t,out){
 const {p,U,V,Z,F,top}=layout;
 const v=phone?-.26:-.30;
 let s='';
 xCells.forEach(([x,y,w,h,rx],i)=>{
  const c=i>>2,u=c+.033+(x%96)/96*.934;
  const selected=out||t.c===c;
  const P=p(u,v),du=.934*w/96,dv=.934*h/122;
  s+=poly([P,p(u+du,v),p(u+du,v+dv),p(u,v+dv)],selected?gold:'#96969a',`data-x="${i}" data-mark="${+selected}"`);
 });
 const d=p(2,v),angle=Math.atan2(U[1],U[0])*180/Math.PI;
 let size=phone?Math.max(10,11*F):14*F;
 const topLabel=txt(d[0],d[1]-size*.8,t.x,size,gold,'middle','num',`transform="rotate(${angle} ${pt(d)})"`);
 return group(s+topLabel,'class="nohit"');
}

function mesh(t,out){
 const {p,corners,bottom,U,V,Z,F}=layout;
 let base='',all='';
 const thick=10*Z;
 for(const {c,r} of model.tiles){
  const a=p(c+.5,r+.5,bottom+thick*.4);
  for(let i=0;i<2;i++)if((i?r:c)<3){
    const b=p(c+(i ? .5 : 1.5),r+(i ? 1.5 : .5),bottom+thick*.4);
    base+=path([a,b],'#555558',Math.max(2,6*Z))+path([a,b],'#19191a',Math.max(.7,2*Z));
  }
 }
 for(const a of model.tiles){
  const {c,r,n}=a,on=out?r===t.r:n===t.n,root=out&&on&&c===3,primary=on&&(sel[0]==='p'||root);
  const y=bottom-(on?4:0)*Z;
  const g=corners(c,r,y,.064),center=p(c+.5,r+.5,y);
  const [a0,b,k,d]=g;
  const part=on?(primary?'url(#silver)':'url(#hot)'):'url(#graphite)';
  let s=poly(corners(c,r,bottom,0),'transparent');
  const lower=q=>off(q,0,thick);
  s+=poly([d,k,lower(k),lower(d)],on?(primary?'#a8a8a5':'#b17e2b'):'#29292c');
  s+=poly([b,k,lower(k),lower(b)],on?(primary?'#808082':'#865d20'):'#202023');
  s+=poly(g,part);
  const ports=on?(primary?'#737375':'#98681d'):'#9d9da0';
  for(let j=0;j<4;j++){
   const mid=[(g[j][0]+g[(j+1)%4][0])*.5,(g[j][1]+g[(j+1)%4][1])*.5];
   if(j===0?r>0:j===1?c<3:j===2?r<3:c>0){
    let vec=j%2?V:U;
    s+=path([off(mid,-.044*vec[0],-.044*vec[1]),off(mid,.044*vec[0],.044*vec[1])],ports,Math.max(1,2*Z));
   }
  }
  const font=phone?Math.min(15,Math.max(10,22*Z)):Math.max(10.2,Math.min(18*F,21*Z));
  s+=poly(g,'#fff','class="focus" fill-opacity=".26"');
  s+=txt(center[0],center[1]+font*.33,`${c},${r}`,font,on?'#181817':'#d6d6d7','middle','num');
  s+=circle(off(center,0,-font*.78),Math.max(1.8,2.4*Z),on?'#191919':'white','class="point"');
  if(root){
   const o=p(c+.71,r+.29,y);
   if(!phone&&Z>.57) s+=txt(o[0],o[1]+5*Z,'Σ',17*Z,'#49432a','middle','');
  }
  all+=group(s,nodeAttrs(a.owner,buttonTip(a.owner),n===(out?t.r*4+3:t.n))+` data-active="${+on}" data-root="${+root}"`);
 }
 return group(base,'class="nohit"')+all;
}
function beams(t,out){
 const {Z,p,top,bottom,corners,F,h,pad,width}=layout;let s='';
 let mask=rect(0,0,W,H,'white');
 for(const d of model.tiles){
  const v=p(d.c+.5,d.r+.5,bottom);
  if(!(out?d.r===t.r:d.n===t.n)){
    mask+=poly(corners(d.c,d.r,bottom,.062),out?'#909090':'#414141');
    const font=phone?Math.min(15,Math.max(10,22*Z)):Math.max(10.2,Math.min(18*F,21*Z));
    mask+=rect(v[0]-font*1.12,v[1]-font*.73,2.24*font,font*1.46,'black',5);
  }
  if(!(out?d.r===t.r:d.n===t.n)){
    mask+=poly(corners(d.c,d.r,top,.031),out?'#aaaaaa':'#686868');
  }
 }
 const clip='<defs><mask maskUnits="userSpaceOnUse" width="'+W+'" height="'+H+'" id="legible">'+mask+'</mask></defs>';
 if(!out){
  let {c,r}=t;
  const a=corners(c,r,top-Z,.064),b=corners(c,r,bottom-4*Z,.064);
  for(const j of [1,2]){
   s+=poly([a[j],a[j+1],b[j+1],b[j]],'url(#shaft)');
  }
  for(const j of [1,2,3]){
   s+=path([a[j],b[j]],'#fbd278',Math.max(.88,Z*.97),j===2?'opacity=".5"':'stroke-dasharray="3 4" opacity=".70"');
  }
 }else{
  const r=t.r;
  for(let c=0;c<4;c++){
    const x=c+.5, y=r+.033+.934*((t.i%8+.5)/8);
    const a=p(x,y,top), end=p(x,r+.5,bottom-4*Z);
    const b=off(end,0,-21*Z);
    s+=path([a,b],'#f7ca67',Math.max(1.1,1.4*Z),'opacity=".92" stroke-dasharray="4 4"');
    s+=circle(b,Math.max(1.6,2.7*Z),c===3?'#9c7021':'#8c6011');
  }
 }
 return clip+group(s,'mask="url(#legible)" class="nohit"');
}
function sumMarks(t) {
 const {p,Z,F,bottom,width,output:{cross,center}}=layout;
 let s='';
 for(let c=1;c<=3;c++){
  let q=p(c,t.r+.5,bottom-4*Z);
  const radius=Math.max(5,9.8*Z);
  s+=circle(q,radius,'#191919');
  for(let i=0;i<2;i++){
    const d=radius*.52;
    s+=path([off(q,i?d:0,i?0:d),off(q,i?-d:0,i?0:-d)],'#f9d68c',Math.max(1.15,1.6*Z));
  }
 }
 if(!phone){
  const pt0=p(3.936,t.r+.064,bottom-4*Z),x=pt0[0],y=pt0[1],ey=center(t.i);
  const end=cross-F*((t.i>9?72:65)+10*(op[4].length-1));
  const corner=Math.min(end-7*F,layout.right+width*.043);
  const bend=Math.max(0,Math.min(11*F,(end-corner)*.48,(corner-x)*.48,Math.abs(ey-y)*.48));
  const dy=Math.sign(ey-y);
  let d='M '+x+' '+y+' H '+(corner-bend)+' Q '+corner+' '+y+' '+corner+' '+(y+bend*dy)+' V '+(ey-bend*dy)+' Q '+corner+' '+ey+' '+(corner+bend)+' '+ey+' H '+end;
  s+='<path d="'+d+'" fill="none" stroke="#d8d8d6" opacity=".73" stroke-width="1.1"/>';
  s+=circle([x,y],2.4*F,ink);
  s+=path([[end-4*F,ey-3.1*F],[end,ey],[end-4*F,ey+3.1*F]],ink,1.15);
 }
 return group(s,'class="nohit"');
}
function outputs(t,out){
 const {F,Z,pad,top,bottom,h}=layout;
 const length=H*.72,gap=length*.016,step=(length-3*gap)/32;
 const size=phone?Math.min(28,H*.032):Math.min(44*F,W*.035);
 const start=phone?pad:(H-length)/2+.023*H;
 const cross=phone?H*.861:W*.94-size/2;
 const middle=cross+size/2;
 let s='',features='';
 const center=i=>start+i*step+(i>>3)*gap+step*.5;
 layout.output={step,center,cross,size,start,length};
 const base=phone?Math.min(W*.035,16):F*13.5;
 if(!phone){
  s+=txt(middle,start-(H<560?37:49)*F,'Output y',18*F,ink,'middle','name');
  s+=txt(middle,start-(H<560?16:25)*F,'32',base,dim,'middle');
 }else{
  s+=txt(pad,cross-base,'Output y',base+2,ink,'start','name');
  s+=txt(W-pad,cross-base,t.y,base,gold,'end');
 }
 for(const q of model.outputs){
  const {i,id,r}=q,z=center(i),on=out?i===t.i:r===t.r;
  const span=step*yCells[i][2]/24,fill=on?(out?ink:gold):'#616165';
  const incr=on&&out?size*.18:0;
  const title=buttonTip(id),before=(i%8===0&&i!==0)?gap/2:0,after=(i%8===7&&i!==31)?gap/2:0;
  let hit=phone?rect(z-step/2-before,cross-6,step+before+after,size+24,'transparent'):rect(cross-size*.45,z-step/2-before,size*2.45,step+before+after,'transparent');
  let cell=phone?rect(z-span/2,cross-incr,span,size+incr,fill,.7,'class="ink"'):rect(cross-incr,z-span/2,size+incr,span,fill,.7,'class="ink"');
  let glow=phone?rect(z-span/2,cross-4,span,size+4,'#fff',1,'class="focus" fill-opacity=".7"'):rect(cross-6,z-span/2,size+6,span,'#fff',1,'class="focus" fill-opacity=".75"');
  let marker=phone?circle([z,cross-4],2,ink,'class="point"'):circle([cross-8,z],2,ink,'class="point"');
  if((i%8===0||i%8===7)&&(phone?!(i%8===7&&i!==31):true)){
    features+=phone?txt(z,cross+size+base*1.38,String(i),base*.86,on?gold:dim,'middle'):txt(cross+size+13*F,z+base*.34,i,base*.93,on?gold:dim);
  }
  s+=group(hit+cell+glow+marker,nodeAttrs(id,title,out?i===t.i:i===t.r*8+5)+` class="yhit" data-active="${+on}"`);
 }
 if(!phone){
  const a=center(t.r*8)-step*.35,b=center(t.r*8+7)+step*.35,my=out?center(t.i):(a+b)*.5;
  if(!out)features+=path([[cross-F*6,a],[cross-F*11,a],[cross-F*11,b],[cross-F*6,b]],gold,1.1);
  features+=txt(cross-22*F,my+base*.34,t.y,base,gold,'end');
 }
 return group(s+'<g class="nohit">'+features+'</g>','data-variant="vector"');
}
