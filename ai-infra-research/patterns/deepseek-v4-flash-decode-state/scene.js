const cfg=D.cfg, model=decodeModel(cfg), {win,top:topK}=model
const {slowTrace}=model
const states=[140,670,1200],ops=[405,935]
const highlight={local:'#9dff38',compress:'#32baff',index:'#bd83ff',attn:'#36efc2',branch:'#ffab42',hidden:'#63e8d2'}
const hue={CSA:A,HCA:C,SWA:B},uiSelected='var(--ui-selected)'
let missWrite=false
let step=127, origin=0, ids=[2,3], folded=new Set(), graph, events
const queryLayer=new URLSearchParams(location.search).get('layer')
let detail=queryLayer!==null&&model.layers[Number(queryLayer)]?Number(queryLayer):null
if(detail!==null)ids=detail===2?[2,3]:[2,detail].sort((a,b)=>a-b)
const layerOf=id=>model.layers[id]
const keyOf=(role,id,p)=>`src:${role}:${id}:${p}`
const rgb={index:P,local:A,compress:C,attn:mint,branch:B,hidden:mint}
const spanText=(a,b)=>a===b?String(a):a+'–'+b
const inGroup=(tr,k)=>tr.groups.some(g=>g.id===k&&g.exists)
const groupText=k=>'C'+k
const phaseId=(s,role)=>s.layer.id+':'+s.p+':'+role
const wrap=(data,content)=>`<g ${data}>${content}</g>`
const focused=(key,markup,hint)=>hit(key,hint,markup,selected===key?'active-op picked pick-'+key.split(':')[1]:'')
function locator(){
  let s=hit('src:layer','查看主干与额外预测层',txt(17,25,'Decoder',17,W,'start',600)+txt(97,25,'× '+cfg.num_hidden_layers,15,G))
  for(const {id,type} of model.layers){
    const x=156+id*22.6,on=detail===null?ids.includes(id):detail===id,bg={CSA:'#314237',HCA:'#30495b',SWA:'#583f2c'}[type]
    s+=hit('layer:'+id,'L'+id+' · '+type+'，'+(on?'展开该层':'切换对照层'),
      rect(x,on?1:5,20,on?38:30,on?uiSelected:bg,4)+ct(x+10,24,id,11.5,on?K:hue[type],on?700:500))
  }
  s+=hit('src:layer','额外预测层独立于主干',rect(1136,5,67,30,'#333',6)+ct(1169,25,'MTP +'+cfg.num_nextn_predict_layers,13))
  return s+['SWA','CSA','HCA'].map((type,i)=>dot(1225+i%2*58,12+18*(i>>1),4,hue[type])+txt(1234+i%2*58,16+18*(i>>1),type,12.5,G)).join('')
}
function showLocal(s,tr,x,y,j){
  const {local,p,slot,evict,layer}=s
  const title=s.fault?'槽 0 · 应为 128，实为 0':'Local KV'
  let out=focused(keyOf('local',layer.id,p),ct(x,y-26,title,14,s.fault?'#ff886c':A,560),s.fault?'漏写 · 点击查看 Token ID':'局部窗口 '+local.length+'/'+win+' · '+(local.length?spanText(local[0].pos,p):'空')+' · 槽 '+slot)
  const visible=new Set([0,1,local.length-2,local.length-1])
  if(s.fault)visible.add(local.findIndex(a=>a.slot===s.fault.slot))
  const target=local.findIndex(a=>a.pos===origin)
  if(target>=0)visible.add(target)
  const cells=[]
  local.forEach(({pos,slot},i)=>{
    if(local.length<=8||visible.has(i))cells.push({pos,slot})
    else if(cells.at(-1)?.gap)cells.at(-1).end=pos
    else cells.push({gap:true,start:pos,end:pos})
  })
  const pitch=222/Math.max(1,cells.length)
  out+=rect(x-111,y-18,222,36,'#263425',6)
  cells.forEach((cell,i)=>{
    const {pos,slot,gap}=cell, stale=s.fault&&slot===s.fault.slot, on=pos===origin, fresh=pos===p&&j>0
    const cx=x-111+(i+.5)*pitch
    const tile=rect(cx-pitch/2+1,y-18,pitch-2,36,stale?'#ff805e':on?highlight.local:fresh?'#89ba68':gap?'#263425':'#3d5437',5)+
      ct(cx,y+5,gap?'···':pos,gap?14:Math.min(14,(pitch-4)/(.64*String(pos).length)),stale||on||fresh?K:'#daf2c6',600,true)
    out+=hit(gap?`history:${cell.start}:${cell.end}`:`pos:${pos}:${layer.id}:${j}`,
      stale?'误读位置 0 · Token ID '+s.fault.actualId:gap?'选择位置 '+spanText(cell.start,cell.end):`位置 ${pos} · 槽 ${slot} · 在 ${pos+win} 被覆盖`,tile,'slot'+(stale||on?' tracked':fresh?' fresh':''))
  })
  return out
}
function indexGlyph(s,tr,x,y,j){
  const {count,read,dropped,index,layer,p}=s
  let out=ct(x,y-25,`Index KV   ·   ${read.length}/${count}`,14,P,560)
  // Only show the valid portion of the two logical groups after a commit.
  const ix=keyOf('index',layer.id,p)
  for(let i=0;i<8;i++){
    const prev=i<4,xx=x-111+i*27+(prev?0:8)
    const n=prev?index.prev[i]:index.cur[i-4]
    let tile=rect(xx,p<1000?y-16:y+6,25,p<1000?32:9,n===origin?highlight.index:n==null?'#37323e':prev?'#675581':'#8866a9',4)
    if(n!=null&&p<1000)tile+=ct(xx+12.5,y+4,n,11.8,n===origin?K:'#fff',550,true)
    out+=n===origin?wrap('class="tracked"',tile):tile
  }
  if(p>=1000){
    const label=group=>group.length?spanText(group[0],group.at(-1)):'待累积'
    out+=ct(x-58,y,label(index.prev),13,P,550,true)+ct(x+58,y,label(index.cur),13,P,550,true)
  }
  let targets=''
  for(const [i,n] of [...range(4).map(k=>index.prev[k]),...index.cur].entries()){
    if(n!=null)targets+=hit(`pos:${n}:${layer.id}:${j}:index`,'追踪'+(i<4?'前组':'当前组')+'位置 '+n,rect(x-111+i*27+(i<4?0:8),y-16,25,32,'transparent',4))
  }
  return focused(ix,out,'前组与当前组 · 查看独立索引缓存、打分和 Top-K')+targets
}
function mainGlyph(s,tr,x,y,j){
  const {layer,count,p,rest,commit,main}=s,{r,id}=layer
  let out='',title=`压缩 KV   ·   ${count}`
  out+=focused(keyOf('compress',id,p),ct(x,y-27,title,14,C,560),'查看分组、池化与写回')
  const picks=new Set([0,count-1,...tr.groups.map(g=>g.id),...s.dropped.slice(0,1)])
  const visible=count<=5?range(count):[...picks].filter(k=>k>=0&&k<count).sort((a,b)=>a-b)
  const cells=[]
  visible.forEach((k,i)=>{if(i&&k>visible[i-1]+1)cells.push(null);cells.push(k)})
  const pitch=222/Math.max(1,cells.length)
  out+=rect(x-111,y-19,222,31,'#263747',6)
  if(!count)out+=ct(x,y+2,'—',13,'#badcfa')
  cells.forEach((k,i)=>{
    const cx=x-111+(i+.5)*pitch
    const focused=inGroup(tr,k),fresh=commit&&k===count-1,read=s.hit.has(k)
    if(k===null){out+=hit(keyOf('compress',id,p),'查看全部压缩条目',ct(cx,y+1,'…',15,'#bddfff'));return}
    const [a,b]=model.bounds(r,k)
    const ink=focused||fresh||!read?K:'#e4f3ff'
    const label=(read?'':'×')+groupText(k)
    const body=rect(cx-pitch/2+1,y-19,pitch-2,31,!read?highlight.branch:focused?highlight.compress:fresh?'#77abcf':'#385c77',5)+
      ct(cx,y+1,label,Math.min(14,(pitch-4)/(.6*label.length)),ink,600,true)
    out+=hit(`entry:${id}:${p}:${k}`,`C${k} ← 位置 ${spanText(a,b)} · ${read?'参与读取':'未选中'} · 查看组成`,body,'entry'+(focused||!read?' tracked':fresh?' fresh':''))
  })
  const progress=commit?r:rest, info=commit?(r===4&&count>1?`${spanText(s.created[0],p-r)} + ${spanText(p-r+1,p)} → C${count-1}`:`${spanText(...s.created)} → C${count-1}  ·  写回`):
    r===4?`前组 ${main.prev.length?spanText(main.prev[0],main.prev.at(-1)):'空'}   ·   累积 ${rest}/${r}`:
      `累积 ${rest} / ${r}   ·   ${count?'读取全部 '+count+' 条':'等待压缩'}`
  let bar=rect(x-111,y+16,222,4,'#394853',2)+rect(x-111,y+16,222*progress/r,4,C,2)
  if(r===4)for(let i=1;i<r;i++)bar+=rect(x-111+i*222/r,y+16,2,4,'#222',0)
  return out+focused(keyOf('compress',id,p),rect(x-111,y+12,222,14,'transparent',2)+bar,info+' · 查看池化公式')
}
function outcome(s,tr){
  if(origin>s.p)return '等待位置 '+origin
  const found=tr.groups.filter(g=>g.read).map(g=>'C'+g.id)
  if(tr.local)found.unshift(s.fault&&origin===0?'误读 0':'局部')
  return '位置 '+origin+'   ·   '+(found.length?found.join(' + '):'无可读表示')
}
function attnState(s,tr,x,y,j){
  const label=j?'Q'+s.p+'  ←  '+outcome(s,tr).split('·').at(-1).trim():'位置 '+origin+'   ·   槽 '+tr.slot
  return focused(keyOf('attn',s.layer.id,s.p),ct(x,y+5,label,14,j?mint:W,580),
    j?'追踪'+outcome(s,tr)+' · 查看全部读取槽位':'位置 '+tr.eviction+' 覆盖此槽')
}
function routingState(s,x,y){
  const {layer,p,route}=s
  if(!route)return ''
  const experts=route.scores.map(s=>'E'+s.k)
  const out=ct(x,y-19,`${layer.hash?'Hash · ID '+route.token:'评分 + Bias'}`,13,B,550)+
    ct(x,y+3,experts.slice(0,3).join('  ')+'  +  '+experts.slice(3).join('  '),12.5,W)+
    ct(x,y+24,`${cfg.num_experts_per_tok} / ${cfg.n_routed_experts}  +  ${cfg.n_shared_experts} 共享专家`,13,G)
  return focused(keyOf('branch',layer.id,p),out,'核对路由与计算来源')
}
const atlasNotes={
  input:['层输入','Embedding 扩成四路，经过前序层得到本层输入。'],
  pre:['HC Pre','保留四路原输入，同时加权合成一路并计算 post 和 B。'],
  norm:['RMSNorm 1','归一化后，分别送往 Query、KV 和本层的缓存分支。'],
  post:['HC Post','Attention 输出投影完成后，按 post 权重分回四路。'],
  add1:['Attention 残差','B 混合本层输入，与 Attention 回写逐路相加。'],
  ffnpre:['HC Pre','FFN 从刚合并的四路重新计算 pre、post 和 B。'],
  ffnnorm:['RMSNorm 2','归一化后进入路由专家和共享专家。'],
  ffnpost:['HC Post','专家输出汇总后，按 FFN 的 post 权重分回四路。'],
  add2:['FFN 残差','混合 Attention 后的四路，与 FFN 回写相加，交给下一层。'],
  head:['输出','最后一层的四路先合为一路，再归一化和投影为 logits。']
}
for(const role of Object.keys(atlasNotes)){
  highlight[role]=role.includes('norm')?'#ffaf84':'#d9f337'
  rgb[role]=highlight[role]
}
// The overview only discloses children within the selected operator's lane.
const inlineOpen=new Map()
const inlineKey=(id,j,role)=>id+':'+j+':'+role
function overviewExpand(id,role,target,keyboard){
  const key=target.dataset.key
  const matches=()=>Array.from(world.querySelectorAll('[data-key="'+key+'"]'))
  const j=matches().indexOf(target)
  if(j<0)return
  const slot=inlineKey(id,j,role),saved={...cam}
  const prior=inlineOpen.get(slot)
  if(prior)inlineOpen.delete(slot)
  else inlineOpen.set(slot,{shift:0,z:saved.z})
  draw(false,true)
  cam=saved;transform()
  if(!prior){
    const group=world.querySelector(`[data-inline="${id}:${step+j}:${role}"]`)
    const overflow=group.getBoundingClientRect().bottom-$('footer').getBoundingClientRect().top+14
    const room=matches()[j].getBoundingClientRect().top-$('header').getBoundingClientRect().bottom-20
    inlineOpen.get(slot).shift=Math.max(0,Math.min(overflow,room))/viewportScale
    cam.y-=inlineOpen.get(slot).shift
  }else if(prior.z===saved.z)cam.y+=prior.shift
  transform()
  if(keyboard)matches()[j]?.focus({preventScroll:true})
}
function childrenFor(s,j,role){
  const layer=s.layer
  if(!inlineOpen.has(inlineKey(layer.id,j,role)))return []
  switch(role){
    case 'compress':return !s.commit?[['linear','Compressor projection'],['cache','State commit']]:[['linear','Compressor projection'],['compress','Temporal pool'],['cache','State commit'],['norm','Compressed norm'],['rope','Compressed RoPE'],['cache','Compressed write']]
    case 'index':return !s.count?[['compress','Indexer Compressor']]:[['linear','Indexer Q projection'],['rope','Indexer Q RoPE'],['reshape','Indexer Q rotate'],['linear','Weight projection'],['topk','Hierarchical Top-k']]
    case 'attn':return [['matmul','QK Matmul'],['softmax','Softmax · Sink'],['matmul','PV Matmul'],['rope','Inverse RoPE'],['linear','Output projection']]
    case 'moe':return [['mix','HC Pre · 4→1'],['norm','RMSNorm 2'],['router','DeepSeekMoE'],['mix','HC Post · 1→4'],['add','残差汇合']]
  }
  return []
}
const extraHeight=(row,role)=>Math.max(...[0,1].map(j=>childrenFor(row.steps[j].after,j,role).length))*50
function scene(){
  graph=model.pair(step,detail===null?ids:[detail],origin,missWrite);events=[]
  if(detail!==null)return architectureScene(graph.rows[0])
  width=1340
  let bg='',links='',nodes=locator(),topY=96
  const layout=graph.rows.map(row=>{
    const {id,type,r}=row.layer, small=folded.has(id)
    let y=topY+107
    const rows=[]
    for(const role of small?[]:[...(r===4?['index']:[]),'local',...(r?['compress']:[]),'attn']){
      rows.push({role,y})
      y+=(role==='attn'?40:75)+extraHeight(row,role)
    }
    const box={...row,y:topY,rows,small,end:small?topY+64:y+126+extraHeight(row,'moe')}
    topY=box.end+14
    return box
  })
  H=topY-9
  for(const box of layout)bg+=rect(5,box.y,1330,box.end-box.y,'#1d1d1d',17)
  bg+=rect(543,51,254,H-56,'#ffffff09',14)
  nodes+=ct(140,78,'步前  ·  '+(step?step-1:'空'),15,G)+ct(670,78,step+' 写回  →  '+(step+1)+' 读取',16,W,600)+ct(1200,78,'步后  ·  '+(step+1),15,G)
  for(let j=0;j<2;j++){
    const x=ops[j]
    const timing=latency&&slowTrace.lookup(step+j)
    const heading=timing?`${step+j} · ${timing.total} ms${timing===slowTrace.first?' · 首次超时':''}`:`Decode ${j?'t+1':'t'}   ·   ${step+j}`
    nodes+=hit('jump:'+j,'跳转至该步的首个事件',ct(x,78,heading,18,timing===slowTrace.first?B:W,610))
    let previousEnd
    for(const box of layout){
      const {layer,rows,small,y:base,end}=box,{id,type,r}=layer
      const s=box.steps[j].after, tr=box.tracking[j+1],pid=role=>phaseId(s,role)
      const stage=(role,part,body)=>wrap(`data-layer-id="${id}" data-position-id="${s.p}" data-event="${pid(role)}" data-part="${part}"`,body)
      const wire=(role,part,d,c='#9b9b9b',dashed='')=>{links+=stage(role,part,path(d,c,1.45,true,dashed))}
      function node(role,y,category,label,more=false,atlasId=role){
        const key=keyOf(role,id,s.p)
        let g=focused(key,op(pid(role)+'-'+y,x,y,category,label,206,42),'L'+id+' · '+s.p+' · '+label+' · 查看源码')
        if(more)g+=toggle('expand:'+id+':'+role,x+83,y,inlineOpen.has(inlineKey(id,j,role)),' '+label+' 计算')
        const badge=D.badges[category]
        nodes+=stage(role,'op',wrap(`data-node-id="${atlasId}" style="--badge:${badge||'#aaa'}"`,g))
      }
      function children(role,y){
        const items=childrenFor(s,j,role)
        if(!items.length)return y
        const part=role==='moe'?'branch':role
        const source=keyOf(part,id,s.p)
        let body=''
        for(const [i,[category,label]] of items.entries()){
          const cy=y+(i+1)*50
          const glyph=category==='add'?PtoOpGlyph.renderResidual({variant:'add',cx:x,cy,diameter:34}):
            op(pid(part)+'-child-'+i,x,cy,category,label,206,34)
          body+=focused(source,wrap(`style="--badge:${D.badges[category]||'#aaa'}"`,glyph),label+' · 查看源码')
          if(role==='index'&&i===3){
            wire(part,'in',`M${x-76} ${y+21} H${x-108} V${cy} H${x-103}`)
          }else if(!(role==='compress'&&i===3)){
            const from=cy-50+(i===0&&role!=='moe'?21:17)
            wire(part,'in',`M${x} ${from} V${cy-17}`)
          }
          if(role==='index'&&i===4)wire(part,'in',`M${x+75} ${cy-83} H${x+108} V${cy} H${x+103}`)
          if(role==='compress'&&i===3)wire(part,'in',`M${x+72} ${cy-83} H${x+108} V${cy} H${x+103}`)
        }
        const last=y+items.length*50
        if(role==='moe'){
          for(const dx of [-4.5,-1.5,1.5,4.5])links+=path(`M${x-90} ${y+dx} H${x-116+dx} V${last+dx} H${x-Math.sqrt(17**2-dx**2)}`,'#aaa',1,false)
        }
        nodes+=stage(part,'op',wrap(`data-inline="${pid(role)}"`,body))
        return last
      }
      if(j===0){
        nodes+=hit('fold:'+id,'展开或收起 L'+id,txt(25,base+34,'L'+id,18,hue[type],'start',650)+txt(76,base+34,type+(r?'   ·   '+r+'× 压缩':'   ·   纯滑窗'),17,W,'start',570))
        nodes+=hit('pick:'+id,'单独替换 L'+id,rect(208,base+12,54,32,'#353535',16)+ct(235,base+33,'换层',13))
        nodes+=toggle('fold:'+id,1306,base+28,!small,' L'+id)
        if(!small)nodes+=hit('extra:'+id+':branch','查看这层的两段 mHC、残差与专家路由',rect(1092,base+12,184,32,'#353535',16)+ct(1184,base+33,'层内计算图  ·  mHC  +',13,W,550))

      }
      if(previousEnd){
        streams('hidden',previousEnd,base+10)
        if(ids[1]-ids[0]>1)nodes+=hit('src:layer','中间层保留独立缓存',rect(x-72,base-20,144,24,'#424242',12)+ct(x,base-3,`省略 L${ids[0]+1}–L${id-1}`,12))
      }
      bg+=rect(x-125,base+6,250,end-base-12,'#282828',12)
      const header=base+31
      function streams(role,a,b,part='in'){
        for(const dx of [-6,-2,2,6])links+=stage(role,part,line(x+dx,a,x+dx,b,'#aaa',1,false))
      }
      node('hidden',header,small?'attention':'linear',small?'L'+id+' · '+type:'Pre · Norm → Q/KV',false,'pre')
      previousEnd=header+21
      if(small){events.push({s,role:'hidden',j});continue}
      const att=rows.at(-1).y
      // x and qr fan out independently. Dotted paths carry indices, solid paths carry values.
      wire('attn','in',`M${x+70} ${header+21} H${x+118} V${att} H${x+103}`,'#aaa','4 4')
      nodes+=ct(x+107,header+37,'Q',11.5,G)
      for(const {role,y} of rows){
        const color=rgb[role],sample=timingFor(s)
        const spec={
          index:['topk',sample?'Indexer · '+sample.index+' ms':'Indexer · Top-K'],
          local:['cache',s.fault?.first?'首错 · 槽 0 漏写':s.evict==null?'写入槽 '+s.slot:'槽 '+s.slot+' · '+s.evict+' → '+s.p],
          compress:['compress',s.commit?'压缩 → C'+(s.count-1):'累积 · '+s.rest+'/'+r],
          attn:['attention',type+' Attn · '+s.attention.length]
        }[role]
        events.push({s,role,j})
        node(role,y,spec[0],spec[1],role!=='local',role==='attn'?'attention':role)
        if(role==='index'&&sample?.wait){
          nodes+=hit('delay','等待，点击定位异常',rect(x-17,y-50,92,24,'#ff986b',12)+ct(x+29,y-33,'等待 '+sample.wait+' ms',14,K,650))
        }
        const last=children(role,y),bottom=last+(last===y?21:17)
        if(role!=='attn'){
          const inputX=x-116+(role==='index'?11:role==='local'?7:0)
          wire(role,'in',`M${x-67} ${header+21} H${inputX} V${y-30} H${x-58} V${y-21}`,'#aaa')
          wire(role,'in',`M${states[j]+111} ${y} H${x-103}`,color)
          wire(role,'out',`M${x+103} ${last} H${x+135} V${y} H${states[j+1]-111}`,color)
          const to=role==='index'?70:role==='local'?42:0
          wire('attn','in',`M${x+to} ${bottom} H${x+to+28} V${last+27} H${x+112-to/10} V${att-29-to/9} H${x+to} V${att-21}`,color,role==='index'?'4 3':'')
        }
        const render={index:indexGlyph,local:showLocal,compress:mainGlyph,attn:attnState}[role]
        if(j===0)nodes+=wrap(`data-before="${pid(role)}"`,render(box.states[0],box.tracking[0],states[0],y,0))
        nodes+=stage(role,'result',render(s,tr,states[j+1],y,j+1))
        if(role!=='attn'){
          const before=box.steps[j].before
          const old=render(before,box.tracking[j],states[j+1],y,0)
          nodes+=wrap(`aria-hidden="true" style="display:none" data-prior="${pid(role)}"`,
            old.replaceAll('tabindex="0"','tabindex="-1"').replaceAll('data-key=','data-prior-key='))
        }
        previousEnd=bottom
      }
      {
        const y=previousEnd+28,merge=y+45
        wire('attn','out',`M${x} ${previousEnd} V${y-17}`)
        nodes+=hit(keyOf('post',id,s.p),'查看 HC Post 计算',wrap('style="--badge:'+D.badges.mix+'"',op(pid('post'),x,y,'mix','HC Post · 1→4',206,34)))
        links+=line(x,y+17,x,merge-17,'#aaa')
        for(const dx of [-4.5,-1.5,1.5,4.5]){
          links+=path(`M${x-103} ${header+dx} H${x-132+dx} V${merge+dx} H${x-Math.sqrt(17**2-dx**2)}`,'#aaa',1,false)
        }
        nodes+=hit(keyOf('add1',id,s.p),'查看 Attention 的四路残差汇合',PtoOpGlyph.renderResidual({variant:'add',cx:x,cy:merge,diameter:34}))
        streams('attn',merge+17,merge+26,'out')
        const expanded=inlineOpen.has(inlineKey(id,j,'moe'))
        nodes+=hit('expand:'+id+':moe',(expanded?'收起':'展开')+' mHC–FFN',rect(x-103,merge+26,206,30,'#353535',15)+ct(x,merge+46,'mHC–FFN   '+(expanded?'−':'+'),14,W))
        previousEnd=children('moe',merge+41)+(expanded?17:15)
        if(expanded)events.push({s,role:'branch',j})
      }
    }
  }
  return bg+cue('wires',links)+nodes
}