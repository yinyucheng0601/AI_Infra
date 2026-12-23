// Functional groups of one MTIA 300 PE. Only the MatMul operand path is
// drawn. Auxiliary units don't imply a known physical placement or schedule.
// https://ai.meta.com/blog/meta-mtia-scale-ai-chips-for-billions/
function peDrawing(job,data,t,outlet){
 const {coord,sub}=board.geometry
 const {rank,block}=spatial
 const w=1110,h=248,p=projectLayer(centerX,deckY('core'),w,h)
 const label='PE '+coord(job.id)+'  /  '+job.name
 const units=[
  ['DMA',16,16,154,216,'数据搬运','DMA · 本地临时存储的读写'],
  ['A'+sub(job.i),222,16,170,98,t.blocks[0].size+' KiB',data.tensors[0].name+' · 本地输入'],
  ['B'+sub(job.j),222,134,170,98,t.blocks[1].size+' KiB',data.tensors[1].name+' · 本地输入'],
  ['DPE',455,16,211,216,'Dot Product','点积引擎 · 矩阵乘法'],
  [job.name,728,16,160,216,t.blocks[2].size+' KiB','当前 K 段的局部输出'],
  ['Vector × 2',915,16,178,65,'','RISC-V 向量核'],
  ['SFU',915,92,178,65,'','特殊函数单元'],
  ['Reduction',915,168,178,65,'','归约引擎']
 ]
 const caption=(x,y,s,size,c)=>faceLabel(p,x,y,s,size,c)
 let body=fascia(p,0,0,w,h,42)+p.wrap(surfaceTop(0,0,w,h,finish.base,0,false))
 const active=spatial.pePart??3
 for(const [i,[name,x,y,a,b,subtext,description]] of units.entries()){
  const on=active===i,c=on?'#101114':ink
  const face=fascia(p,x,y,a,b,5)+p.wrap(surfaceTop(x,y,a,b,on?finish.hot:i===1||i===2||i>4?finish.rest:finish.cell,2,!on))
  let art=face+caption(x+a/2,y+b/2+(subtext?-3:7),name,20,c)
  if(subtext)art+=caption(x+a/2,y+b/2+33,subtext,16,on?c:dim)
  const rows=[label+' · '+name,description]
  if(i>=1&&i<=4){
   const b=t.blocks[Math.min(2,i-1)]
   rows.push(b.shape.join(' × ')+' · '+b.type+' · '+b.size+' KiB')
  }
  if(i===3)rows.push(t.blocks[0].shape.join(' × ')+'  ·  '+t.blocks[1].shape.join(' × ')+'  →  '+t.blocks[2].shape.join(' × '))
  body+=clickable('pe/'+i,rows.join('\n'),art,on,'data-pe-unit="'+i+'"')
 }
 for(const y of [65,183])for(const [x,u] of [[170,222],[392,455]])
  body+=runWire([p.at(x,y),p.at(u,y)],roleInk[y===65?0:1],2.6,'class="nohit" data-leg="cube"')
 body+=runWire([p.at(666,124),p.at(728,124)],roleInk[2],2.6,'class="nohit" data-leg="result"')
 const foot=(x,s,c=ink,anchor='middle')=>faceLabel(p,x,h+27/p.m.d,s,18,c,anchor)
 const desc=label+' · '+data.tensors[2].name+'\n'+t.blocks[2].shape.join(' × ')+'  ·  '+data.acc+'\n点击 PE 或输出分块查看对应单元'
 body+=clickable('inspect/core',desc,foot(38,label,ink,'start')+
  foot(w/2,'K '+(spatial.slice+1)+' / '+data.steps+'    ·    '+t.blocks[2].shape.join(' × '),finish.signal)+
  foot(w-30,'R'+rank+' / '+blockName(block),dim,'end'))
 let links=''
 if(outlet){
  for(const x of [15,w-15])links+=guide([outlet,p.at(x,0)],finish.signal,.65)+circle(p.at(x,0),3,finish.signal)
 }
 return group(links,'class="nohit" data-expands="'+rank+'/'+block+'"')+
  group(body,'data-plane="core" data-pe="'+job.id+'" data-core="'+block+'" data-owner="'+rank+'"')
}
