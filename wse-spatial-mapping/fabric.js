// Communication is an expansion of the same scene, independent of the camera.
// Slot placement is a symmetric layout on the shared reference board, not
// the sample's device_ids. Never infer packet paths from slot adjacency.
const fabric=(()=>{
 const slots=[1,6],ops=['ag','a2a','rs']
 const meta={
  ag:{where:'KV 投影前',name:'AllGather',src:'X',shape:'256 × 4096',result:'X full',dest:'512 × 4096',size:2,
   detail:'RMSNorm 后聚合两份 Token 行，供 KV 投影读取',window:'gather_window'},
  a2a:{where:'Attention 合并后',name:'All-to-All',src:'O',shape:'8 × 256 × 4096',result:'O group',dest:'4 × 512 × 4096',size:8,
   detail:'Merge 后按头组交换。R0 收 G0–3，R1 收 G4–7',window:'attention_window'},
  rs:{where:'输出投影后',name:'ReduceScatter',src:'Y',shape:'512 × 4096',result:'Y sum',dest:'256 × 4096',size:2,
   detail:'输出投影部分和按行归属发送，接收方以 FP32 相加后转为 BF16',window:'reduce_window'}
 }
 let open=false,stage='a2a',plane=-1,scene,frame,progress=0,slot=1
 const enabled=()=>open&&device==='wse'&&!comparison
 const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
 const clamp=x=>Math.min(1,Math.max(0,x))
 const smooth=x=>clamp(x)**2*(3-2*clamp(x))
 const fade=(n,t)=>{
  n.style.opacity=t
  n.style.display=t?'':'none'
  n.style.pointerEvents=t>.98?'':'none'
 }
 const move=(n,a,b,k)=>n.setAttribute('transform',translate(...b)+' scale('+k+') '+translate(-a[0],-a[1]))
 function resetScene(){
  cancelAnimationFrame(frame);scene=null;progress=enabled()?1:0
 }
 function onOp(id,prev){
  if(id!==prev)stage=id==='kvproj'||id==='query'?'ag':id==='output'?'rs':'a2a'
 }
 function sync(){
  const show=device==='wse'&&!comparison&&!inspection
  $('#mapping-kind').hidden=!show||usingAtlas
  if(!show)open=false
  wafer.dataset.content=open?'fabric':'compute'
  $('#exchange').hidden=!open
  const compute=!open&&device==='wse'&&inspection!=='mesh'
  for(const id of ['#wse-controls','#depth','#playback'])$(id).hidden=!compute
  const atlasOn=usingAtlas&&!open
  $('#hardware-nav').hidden=!atlasOn
  $('#depth-title').hidden=atlasOn
  $('#rank-choice').hidden=atlasOn
  $('#position-trigger').dataset.tip=atlasOn?'查看层、算子和张量分块':'查看层级、Rank 和 Block'
  if(atlasOn)$('#depth').hidden=true
  if(usingAtlas)$('#device-label').textContent=(open?'ASCEND':'WSE ATLAS')+' · DEEPSEEK V4.1 FLASH'
  const picker=compute?$('#position-panel'):$('#devices')
  if($('#model-picker').parentNode!==picker)picker.prepend($('#model-picker'))
  const host=compute?$('#position-trigger'):$('#transport')
  if($('#readout').parentNode!==host)host.append($('#readout'))
  for(const b of document.querySelectorAll('button[data-content]'))b.ariaPressed=String(b.dataset.content===wafer.dataset.content)
  for(const b of document.querySelectorAll('[data-exchange]'))b.ariaPressed=String(b.dataset.exchange===stage)
 }
 function readout(){
  const m=meta[stage]
  wafer.querySelector('svg').ariaLabel='通信映射 · '+m.name+' · 双 Rank 与灵衢参考网络'
  const info=plane<0?'NPU '+slot+' · Mesh + 8 平面':'P'+(plane+1)+' · L1 → 4 × L2'
  $('#readout').innerHTML='<b>'+m.where+' · R0 ⇄ R1 · '+m.size+' MiB / 方向</b><span>灵衢参考板　R0 → 槽 1　 R1 → 槽 6　 /　'+info+'</span>'
 }
 function describe(n,key,tip){
  n.dataset.action=key;n.dataset.tip=tip;n.setAttribute('role','button')
  n.setAttribute('aria-label',tip);n.setAttribute('tabindex',0)
 }
 function hardwareScene(){
  const board=LingquHardware.board({focusSlot:slot,mode:'tp'})
  board.setAttribute('viewBox','0 0 960 550')
  board.setAttribute('width',960);board.setAttribute('height',550)
  board.classList.add('near')
  const each=(q,fn)=>board.querySelectorAll(q).forEach(fn)
  each('.physical-rank',(n,i)=>{
   // SVG receives keyboard/pointer events through the canvas delegate.
   n.onclick=n.onkeydown=null
   const r=slots.indexOf(i)
   n.classList.toggle('focus-peer',r>=0)
   n.querySelector('.p-npu').removeAttribute('data-rank')
   describe(n,'slot/'+i,'灵衢参考板 · NPU '+i+'\n'+(r<0?'未分配 CSA Rank · 点击查看端口':'Rank '+r+' · 点击联动上方数据分片')+'\n板内 Mesh · 8 个 Clos 平面')
  })
  each('.b-fan',(n,i)=>n.dataset.fabricPlane=i%8)
  for(const q of ['.b-l12','.b-sw2'])each(q,(n,i)=>n.dataset.fabricPlane=Math.floor(i/4))
  for(const q of ['.b-l1','.b-plane','.b-out'])each(q,(n,i)=>n.dataset.fabricPlane=i)
  each('.b-l1',(n,i)=>{
   describe(n,'plane/'+i,'P'+(i+1)+' · L1 灵衢 SW\n4 口 → 本平面 4 × SW2\n点击聚焦，再次点击恢复全部平面')
  })
  each('.b-plane',(n,i)=>describe(n,'plane/'+i,'P'+(i+1)+' · L2 Clos\n4 × SW2 · 与同平面 L1 相连'))
  each('.b-sw2',n=>n.style.pointerEvents='none')
  each('.b-cpu,.b-dpu,.b-nic,.b-nsw,.b-swb,.b-peer',n=>n.dataset.tip=n.textContent.trim()+' · 灵衢参考板\n'+(n.matches('.b-swb,.b-peer')?'框内板间互联':'Host 接入 · CPU / PCIe / RoCE'))
  return board
 }
 // Shared copper overlays snapshot the centerlines. Rebuild only after
 // the fan has unfolded or the selected NPU changes.
 function copper(board,active){
  const key=active?slot+'/'+plane:''
  if((board.dataset.copperSlot||'')===key)return
  for(const path of board.querySelectorAll('.ep-copper-path')){
   for(const prop of ['stroke-opacity','marker-start','marker-end'])path.style.removeProperty(prop)
  }
  const branch=plane<0?'':',.b-l12[data-fabric-plane="'+plane+'"],.b-out[data-fabric-plane="'+plane+'"]'
  LingquHardware.applyCopper(board,active?'.b-mesh.is-hot,.b-fan.is-hot'+branch:null)
  board.dataset.copperSlot=key
 }
 function illuminate(k){
  const {board}=scene
  board.querySelectorAll('[data-fabric-plane]').forEach(n=>{
   const hit=+n.dataset.fabricPlane===k
   n.classList.toggle('plane-on',hit)
   n.classList.toggle('plane-dim',k>=0&&!hit)
   if(n.hasAttribute('data-action'))n.ariaPressed=String(+n.dataset.fabricPlane===plane)
  })
 }
 // The animation targets and the final receiving areas share this layout.
 function bankLayout(){
  const tall=tallScene()
  if(isFront())return {y:deckY('rank'),h:tall?320:192,sy:1.224,start:frontLayout().chipTop}
  return {y:tall?400:209,h:tall?250:125,sy:tall?1.19:.94,start:tall?608:310}
 }
 function build(){
  const world=right.world,get=q=>world.querySelector(q)
  const tall=tallScene(),slope=planeAxes[right.view][1]
  const {y:bankY,h,sy,start}=bankLayout()
  const board=hardwareScene()
  world.insertAdjacentHTML('beforeend','<g data-communication=""><g id="lingqu-scene"><g data-board=""></g></g><g data-shards=""></g></g>')
  const host=get('[data-board]'),root=get('[data-communication]')
  host.append(board)
  // A shared XY basis with independent vertical offsets. Convert world Z
  // into board coordinates once so links and the copper overlay share ports.
  const [,,ax,ay]=planeAxes[right.view],scale=1.224
  const matrix=new DOMMatrix([scale,scale*slope,scale*ax,scale*ay,660-502*scale,start-502*scale*slope])
  host.setAttribute('transform',matrix)
  const pos=(x,y)=>{const p=new DOMPoint(x,y).matrixTransform(matrix);return [p.x,p.y]}
  const inverse=matrix.inverse()
  const sections=board.querySelector('.physical-sections')
  sections.replaceChildren()
  const levels=isFront()?[82,218,322,408,495,582]:[50,155,267,348,428,508]
  const offsets={}
  let captions=''
  for(const [i,[name,center,height,selector]] of [
   ['Host',76,144,'.b-cpu,.b-nic,.b-dpu,.b-nsw,.b-rdma,.b-roce,.b-nsw-l,.b-cpul,.b-pcie'],
   ['Mesh',218,108,'.b-npug,.b-mesh'],
   ['L1',322,56,'.b-l1,line.b-swbl'],
   ['L2',370,50,'.b-plane,.b-sw2,.b-lbl-plane,.b-bundle-count'],
   ['POD',422,52,'.physical-expansion'],
   ['Board',487,64,'.b-swb,.b-peer,.b-swbx']
  ].entries()){
   const y=start+levels[i]*sy
   const p=new DOMPoint(660,y).matrixTransform(inverse)
   const dx=p.x-502,dy=p.y-center
   offsets[name]=(x,y)=>[+x+dx,+y+dy]
   const tx=translate(dx,dy)
   for(const n of board.querySelectorAll(selector)){
    n.setAttribute('transform',tx)
    n.dataset.deck=name
    if(n.previousElementSibling?.matches('.lkc'))n.previousElementSibling.setAttribute('transform',tx)
   }
   const width=i===0||i===5?980:896
   const left=502-width/2,top=center-height/2
   const depth=isFront()?0:9/(scale*(ay-ax*slope))
   const front=top+height
   const lip=depth?poly([[left,front],[left+width,front],[left+width-ax*depth,front+depth],[left-ax*depth,front+depth]],'#ffffff15'):''
   sections.insertAdjacentHTML('beforeend','<g data-tier="'+name+'" transform="'+tx+'">'+lip+rect(left,top,width,height,'#ffffff0d',5)+'</g>')
   captions+=txt(tall?-112:-282,y,String(i+3).padStart(2,'0')+'  '+name,20,dim)
  }
  get('#lingqu-scene').insertAdjacentHTML('beforeend',captions)
  const npu=(i,y=218)=>pos(...offsets.Mesh(152+i*100,y))
  const owner=npu(slots[spatial.rank])
  for(const [selector,a,b] of [['.b-h2d,.b-nicl','Host','Mesh'],['.b-fan','Mesh','L1'],['.b-l12','L1','L2'],['.b-out','L2','POD']]){
   for(const line of board.querySelectorAll(selector)){
    for(const [j,key] of [[1,a],[2,b]]){
     const [x,y]=offsets[key](line.getAttribute('x'+j),line.getAttribute('y'+j))
     line.setAttribute('x'+j,x);line.setAttribute('y'+j,y)
    }
    if(line.previousElementSibling?.matches('.lkc'))line.previousElementSibling.remove()
   }
  }
  // Host UB and board-to-board routes branch at L1, bypassing POD.
  for(const n of board.querySelectorAll('path.b-ub,path.b-swbl')){
   const boardLink=n.matches('.b-swbl')
   const a=boardLink?'L1':'Host',b=boardLink?'Board':'L1'
   // Keep each outer riser vertical in screen space, even in Side view.
   const points=[]
   let x,y
   for(const [,cmd,u,v] of n.getAttribute('d').matchAll(/([MHV])([-.0-9]+)(?:,([-.0-9]+))?/g)){
    if(cmd!=='V')x=+u
    if(cmd!=='H')y=+(cmd==='M'?v:u)
    const level=y>=(boardLink?440:300)?b:a
    const pt=offsets[level](x,y)
    if([20,940,80,924].includes(x)){
     const side=x<502?-1:1
     const edge=side*(boardLink?622:666)+660
     pt[0]+=(edge-pos(...pt)[0])/scale
    }
    points.push(pt.join(','))
   }
   const d='M'+points.join(' L')
   n.setAttribute('d',d)
   if(n.previousElementSibling?.matches('.lkc'))n.previousElementSibling.setAttribute('d',d)
  }
  for(const n of board.querySelectorAll('.b-txt .b-lbl:not([data-deck])')){
   if(n.textContent.includes('Unified Bus'))n.remove()
   else n.setAttribute('transform',translate(...offsets.Host(0,0)))
  }
  // Set device names on the upright face, aligned with the tier's X axis.
  if(!isFront())for(const label of board.querySelectorAll('.b-nodes text,.physical-expansion text')){
   const x=+label.getAttribute('x'),y=+label.getAttribute('y')
   const rise=.84/(ay-ax*slope)
   label.setAttribute('transform',translate(x,y+3)+' matrix(1 0 '+(-ax*rise)+' '+rise+' 0 0) '+translate(-x,-y))
  }
  // Keep each plane's identity on its original DOM node. Only its contents
  // fold away, so reverse travel never requires a second scene or camera.
  function contents(parent){
   const inner=document.createElementNS(parent.namespaceURI,'g')
   inner.append(...parent.childNodes);parent.append(inner)
   return inner
  }
  const chipHost=get('[data-plane=chip]'),chip=contents(chipHost),core=get('[data-plane=core]')
  chipHost.append(get('#lingqu-scene'))
  const tensorHost=get('[data-plane=tensor]'),tensor=contents(tensorHost)
  const ranks=[...world.querySelectorAll('[data-plane=rank] > [data-rank]')]
  const carriers=ranks.map(n=>{
   const r=+n.dataset.rank
   const inner=contents(n)
   const fronts=[...inner.querySelectorAll('[data-block-face]')]
   const first=fronts[0].points[0]
   const cols=fronts.findIndex(f=>Math.abs(f.points[0].y-first.y-(f.points[0].x-first.x)*slope)>1)
   const q=projectLayer(r?966:354,bankY+(r?306:-306)*slope,510,h)
   // Animate the existing top faces into two contiguous receive regions.
   // This visual grouping does not bind individual Block IDs to packets.
   const parts=fronts.map((f,i)=>{
    const j=i%cols,side=Number(j>=cols/2)
    const w=484/cols,d=(h-18)*cols/fronts.length
    const x=9+side*249+j%(cols/2)*w,y=9+Math.floor(i/cols)*d
    const fill=side!==r?(r===spatial.rank?finish.hot:finish.cell):finish.rest
    return {f,start:Array.from(f.points,p=>[p.x,p.y]),end:[q.at(x,y),q.at(x+w,y),q.at(x+w,y+d),q.at(x,y+d)],fill,base:f.parentElement.dataset.hue}
   })
   const fixed=[...inner.children].filter(el=>!el.hasAttribute('data-block'))
   return {host:n,n:inner,parts,fixed,labels:[...inner.querySelectorAll('[data-block] text')]}
  })
  const heads=[get('[data-captions]'),get('[data-target]'),get('[data-rank-link]')].filter(Boolean)
  const faces=[...world.querySelectorAll('[data-plane=tensor] .tensor-face')].map(n=>({n,base:n.getAttribute('transform'),index:Number(n.querySelector('[data-object]').dataset.object.split('-')[1])}))
  scene={owner,board,root,chip,core,carriers,heads,faces,tensor,tensorText:[...tensor.querySelectorAll('text')],tensorHost,physical:get('#lingqu-scene'),shards:get('[data-shards]'),npu,items:materialItems}
  refresh()
 }
 function refresh(){
  const {shards,board,npu}=scene
  const m=meta[stage],rank=spatial.rank,tall=tallScene(),slope=planeAxes[right.view][1]
  const {y,h}=bankLayout()
  const ag=stage==='ag',rs=stage==='rs'
  const p=projectLayer(660,isFront()?60:48,1160,140)
  const srcRole=rs?'aggregate':'activation'
  const which=r=>ag?'T'+(r?'256–511':'0–255'):rs?'Rows '+(r?'256–511':'0–255'):'G'+(r?'4–7':'0–3')
  let body='',lines=''
  const edges=[]
  for(const i of [0,1,2]){
   const x=411*layoutOrder.indexOf(i),out=i===2
   const title=out?m.result+' · R'+rank:m.src+' · R'+i
   const shape=out?m.dest:m.shape,role=out&&rs?'aggregate':srcRole
   const count=out?(rs?1:2):ag?1:2
   let art=faceLabel(p,x,-15,title,21,tensorPalette[role],'start')+faceLabel(p,x+338,-15,shape,17,dim,'end')
   for(let j=0;j<count;j++){
    const vertical=out&&!ag,w=vertical?338/count:338,d=vertical?140:140/count
    const u=x+(vertical?w*j:0),v=vertical?0:d*j
    const target=out?rank:ag?i:j
    const label=out?rs?'R0 + R1':'R'+j:which(target)
    const tip=title+'  ·  '+shape+'  BF16\n'+m.detail+'\n'+m.window+' · '+m.size+' MiB / 方向'
    art+=clickable('receiver/'+target,tip,p.wrap(tensorFace('shard-'+i+'-'+j,u,v,w-2,d-3,role,out||ag||j===rank))+
     faceLabel(p,u+w/2,v+d/2+7,label,19,out||ag||j===rank?'#101113':ink),target===rank)
   }
   body+=group(art,'data-fragment="'+i+'"')
  }
  for(const r of [0,1]){
   const cx=r?966:354,cy=y+(cx-660)*slope,active=r===rank
   const q=projectLayer(cx,cy,510,h),tone=active?finish.signal:dim
   edges.push(q)
   const origin=q.at(255,h),dest=npu(slots[r],200)
   const rail=off(origin,0,25)
   const port=q.at(255,0),entry=p.at(r?991:169,140)
   lines+=guide([entry,port],tone,.74)+circle(port,3,tone)
   lines+=guide([rail,dest],tone,active ? .92 : .5)+circle(rail,3,tone)
   if(active){
    const src=p.at(580,140)
    lines+=guide([src,q.at(r?10:500,0)],tensorPalette[srcRole],.8)
   }
   const label=txt(14,18,'Rank '+r,16,active?ink:dim)+txt(494,18,'NPU '+slots[r],15,tone,'end')
   const front=isFront()?q.wrap(transform(label,translate(0,h))):
    transform(rect(0,0,510,25,finish.side)+label,'matrix(1 '+slope+' 0 1 '+q.at(0,h).join(' ')+')')
   let cells=rect(0,0,510,h+(isFront()?25:0),finish.base,5)
   for(let j=0;j<2;j++)cells+=rect(9+249*j,9,242,h-18,j!==r?(active?finish.hot:finish.cell):finish.rest,3)
   const tip='Rank '+r+' · '+m.name+'\n'+m.detail+'\n发送 '+m.size+' MiB → R'+(1-r)+'　·　接收 '+m.size+' MiB\n参考板槽 '+slots[r]+' · 位置按布局指定'
   let top=q.wrap(cells)
   for(const j of [0,1]){
    const color=active&&j!==r?'#101113':ink
    top+=faceLabel(q,130+j*249,h*.43,'R'+j+' → R'+r,19,color)+faceLabel(q,130+j*249,h*.72,j===r?'Local':m.size+' MiB',16,color)
   }
   body+=clickable('receiver/'+r,tip,top+front,active,'data-bank="'+r+'"')
  }
  for(const r of [0,1]){
   const v=h*(r ? .63 : .37),sign=r?-1:1
   const a=edges[r].at(r?0:510,v),b=edges[1-r].at(r?510:0,v)
   const tint=r===rank?dim:finish.signal
   const stem=off(b,-sign*11,-sign*11*slope)
   lines+=group(path([a,b],tint,2)+circle(a,3,tint)+poly([b,off(stem,0,-5),off(stem,0,5)],tint)+
    path([a,b],tint,5,'pathLength="100" stroke-dasharray="0 110"'),'data-transfer="'+r+'"')
  }
  const tx=tall?-112:-282
  scene.tensorHost.querySelectorAll('[data-fragment]').forEach(n=>n.remove())
  for(const {host} of scene.carriers)host.querySelector('[data-bank]')?.remove()
  shards.innerHTML=group(lines,'class="nohit" data-exchange-lines=""')+body+txt(tx,tall?170:53,'01  Tensor',20)+txt(tx,y,'02  Rank',20)
  scene.fragments=[...shards.querySelectorAll('[data-fragment]')]
  scene.tensorHost.append(...scene.fragments)
  scene.banks=[...shards.querySelectorAll('[data-bank]')]
  scene.newText=[...scene.banks,...scene.fragments].flatMap(n=>[...n.querySelectorAll('text')])
  for(const {host} of scene.carriers)host.append(scene.banks[+host.dataset.rank])
  board.querySelectorAll('.physical-rank').forEach((n,i)=>{
   n.classList.toggle('is-selected',slot===i);n.classList.toggle('is-dim',slot!==i)
   n.ariaPressed=String(slot===i)
  })
  board.querySelectorAll('[data-n],[data-m]').forEach(n=>{
   const hot=(n.dataset.n??n.dataset.m).split(',').map(Number).includes(slot)
   n.classList.toggle('is-hot',hot);n.classList.toggle('is-cold',!hot)
  })
  board.querySelectorAll('.b-cpu,.b-nic').forEach(n=>{
   const hot=n.matches('.b-cpu')?+n.dataset.cpu===Math.floor(slot/4):+n.dataset.nic===Math.floor(slot/2)
   n.classList.toggle('device-active',hot);n.classList.toggle('device-inactive',!hot)
  })
  copper(board,progress===1)
  illuminate(plane)
  readout()
 }
 // One reversible progress value drives the individual glyphs. Neither the
 // camera nor the compute subtree is replaced when the switch is dragged.
 function render(t){
  const {owner,chip,core,heads,carriers,faces,physical,shards,tensor,root}=scene
  const u=smooth(t/.68),fold=smooth(t/.5),v=smooth((t-.28)/.72),swap=smooth((t-.18)/.48)
  root.style.display=t?'':'none'
  root.style.pointerEvents=t===1?'':'none'
  const tween=(a,b,p)=>a.map((x,i)=>x+(b[i]-x)*p)
  const pivot=[660,deckY('chip')]
  const pos=tween(pivot,owner,u)
  move(core,[660,deckY('core')],tween([660,deckY('core')],pos,fold),1-.94*fold)
  fade(core,1-fold)
  move(chip,pivot,pos,1-.952*u)
  fade(chip,1-smooth((t-.54)/.2))
  heads.forEach(n=>fade(n,1-smooth(t/.36)))
  const out=1-smooth((t-.12)/.20),enter=smooth((t-.51)/.20)
  for(const {n,parts,fixed,labels} of carriers){
   fade(n,1-enter)
   for(const el of fixed)fade(el,out)
   for(const el of labels)el.style.opacity=out
   for(const {f,start,end,fill,base} of parts){
    f.setAttribute('points',start.map((q,i)=>pt(tween(q,end[i],swap))).join(' '))
    f.setAttribute('fill',t===0?'transparent':'color-mix(in srgb, '+fill+' '+(swap*100)+'%, '+base+')')
    f.style.fillOpacity=1-out
   }
  }
  for(const {n,base,index} of faces){
   const dx=(index===2?0:index===0?1:-1)*swap*45
   n.setAttribute('transform',translate(dx,0)+' '+base)
  }
  for(const el of scene.tensorText)el.style.opacity=out
  fade(tensor,1-swap)
  fade(shards,swap)
  fade(shards.querySelector('[data-exchange-lines]'),smooth((v-.72)/.28))
  for(const n of scene.fragments){
   fade(n,swap)
   const i=+n.dataset.fragment
   n.setAttribute('transform',translate((i===2?0:i===0?1:-1)*45*(1-swap),0))
  }
  for(const n of scene.banks)fade(n,enter)
  for(const el of scene.newText)el.style.opacity=enter
  fade(physical,smooth(v*2.3))
  move(physical,owner,owner,.15+.85*v)
  if(t<1)copper(scene.board,false)
  for(const n of scene.board.querySelectorAll('.b-fan')){
   const x=+n.getAttribute('x1'),y=+n.getAttribute('y1')
   n.dataset.x??=n.getAttribute('x2');n.dataset.y??=n.getAttribute('y2')
   n.setAttribute('x2',x+(+n.dataset.x-x)*v)
   n.setAttribute('y2',y+(+n.dataset.y-y)*v)
  }
  if(t===1)copper(scene.board,true)
 }
 function replay(){
  if(reduced()||!scene)return
  for(const line of scene.shards.querySelectorAll('[data-transfer] polyline:last-child')){
   line.animate([{strokeDasharray:'16 94',strokeDashoffset:0,strokeWidth:4},{strokeDasharray:'16 94',strokeDashoffset:-110,strokeWidth:4}],{duration:850,iterations:2})
  }
 }
 function restore(){
  build();showMaterial([]);render(1);sync()
 }
 function activate(node,keyboard){
  const action=node.closest('[data-action]')?.dataset.action
  if(!action||!scene||progress<1)return
  const [kind,num]=action.split('/'),i=+num
  if(kind==='plane')plane=plane===i?-1:i
  else if(kind==='slot'||kind==='receiver'){
   slot=kind==='slot'?i:slots[i]
   const r=slots.indexOf(slot)
   if(r>=0&&r!==spatial.rank){
    spatial.rank=r;spatial.trace=null
    // Rebind hidden compute details to the same Rank before reversing.
    drawWSE();highlight()
   }
  }else return
  refresh()
  if(keyboard)right.world.querySelector('[data-action="'+action+'"]')?.focus({preventScroll:true})
 }
 function setStage(id){
  if(!enabled()||!scene)return
  stage=id;sync();refresh();replay()
 }
 function key(e){
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return
  e.preventDefault()
  setStage(ops[(ops.indexOf(stage)+(e.key==='ArrowRight'?1:2))%3])
 }
 function switchTo(next,play=true){
  if(!op||next===open&&progress===Number(next)&&!dragging)return
  stopSpatial();hide();cancelAnimationFrame(frame)
  if(usingAtlas){
   if(next===open){progress=Number(open);return}
   atlasStack.reset()
   open=next;slot=slots[spatial.rank];drawMesh();right.focus();highlight()
   if(next&&play)replay()
   return
  }
  if(!scene){
   slot=slots[spatial.rank]
   build()
  }
  open=next;sync()
  const state=scene
  if(next){
   slot=slots[spatial.rank];refresh()
   showMaterial([])
  }else{
   wafer.querySelector('svg').ariaLabel='Tensor、Rank、昇腾芯片及核内映射'
   spatialReadout(currentMapping())
  }
  const from=progress,to=Number(next),start=performance.now()
  const tick=now=>{
   if(state!==scene)return
   const k=reduced()?1:clamp((now-start)/(820*Math.abs(to-from)||1))
   progress=from+(to-from)*k
   render(progress)
   if(k<1)frame=requestAnimationFrame(tick)
   else if(next){if(play)replay()}
   else showMaterial(state.items)
  }
  tick(start)
 }
 let dragging=false
 function install(){
  const strip=$('#mapping-kind'),pill=strip.querySelector('span')
  let down,ignore=false
  strip.onpointerdown=e=>{
   if(e.button!==0||!op||reduced())return
   ignore=false
   down={x:e.clientX,t:progress}
  }
  strip.onpointermove=e=>{
   if(!down||!e.buttons||!usingAtlas&&!scene&&dragging)return
   if(!dragging&&Math.abs(e.clientX-down.x)<5)return
   if(usingAtlas){
    if(!dragging){
     stopSpatial();hide();strip.setPointerCapture(e.pointerId)
     dragging=true;strip.classList.add('scrubbing');pill.style.transition='none'
    }
    progress=clamp(down.t+(e.clientX-down.x)/pill.offsetWidth)
    pill.style.transform='translateX('+100*progress+'%)'
    return
   }
   if(!dragging){
    stopSpatial();hide();cancelAnimationFrame(frame)
    strip.setPointerCapture(e.pointerId)
    if(!scene){slot=slots[spatial.rank];build();spatialReadout(currentMapping())}
    showMaterial([])
    dragging=true
    pill.style.transition='none';strip.classList.add('scrubbing')
   }
   progress=clamp(down.t+(e.clientX-down.x)/pill.offsetWidth)
   pill.style.transform='translateX('+100*progress+'%)'
   render(progress)
  }
  strip.onpointercancel=strip.onpointerup=e=>{
   down=null
   if(!dragging)return
   ignore=true
   pill.style.transition='';pill.style.transform='';strip.classList.remove('scrubbing')
   if(usingAtlas||scene)switchTo(e.type==='pointercancel'?open:progress>=.5)
   dragging=false
  }
  strip.addEventListener('click',e=>{
   if(ignore&&e.detail)e.stopPropagation()
   ignore=false
  },true)
  for(const b of document.querySelectorAll('button[data-content]'))b.onclick=()=>switchTo(b.dataset.content==='fabric')
  for(const b of document.querySelectorAll('[data-exchange]'))b.onclick=()=>setStage(b.dataset.exchange)
  $('#reflow').onclick=replay
  for(const type of ['pointerover','pointerout'])right.world.addEventListener(type,e=>{
   if(!enabled()||!scene||e.buttons)return
   const node=e.target.closest('[data-action^="plane/"]')
   if(node)illuminate(type==='pointerover'?+node.dataset.fabricPlane:plane)
  })
 }
 return {enabled,resetScene,restore,install,sync,activate,key,onOp,switchTo}
})()
