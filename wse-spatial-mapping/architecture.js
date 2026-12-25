// Same-origin bridge. The graph keeps its own renderer, camera, guide and transitions.
let architecture, signalArchitecture
const architectureReady=new Promise(resolve=>{signalArchitecture=resolve})
function mountArchitecture({canvas,viewport,guide,stages,layers,refit,zoom,stop,all,scrub,settle}){
 const doc=canvas.ownerDocument, root=doc.documentElement
 const kinds=layers.map(({layer_id:i,compress_ratio:r,kv_source_layer:k,index_source_layer:j})=>
   !r?'SWA':i===k?'Full':i===j?'Reindex':'Reuse')
 const styles=doc.createElement('link')
 styles.rel='stylesheet'
 styles.href=new URL('architecture-frame.css?v=residual10',location.href)
 styles.onload=()=>{if(viewport.clientWidth)refit()}
 doc.head.append(styles)
 const rail=doc.querySelector('.deepseek-guide-transport')
 const shadow=rail.shadowRoot, labels=shadow.querySelector('#stage-labels')
 shadow.querySelector('#play').hidden=true
 shadow.querySelector('footer').setAttribute('aria-label','计算图层级')
 labels.setAttribute('aria-label','计算图层级')
 labels.setAttribute('aria-description','上下拖动滑块，或用方向键切换层级')
 const sheet=doc.createElement('link')
 sheet.rel='stylesheet';sheet.href=new URL('architecture-rail.css',location.href)
 shadow.append(sheet)
 for(const b of labels.children){
   b.textContent=['单层架构','Block','Attention','KV 缓存','MoE','层输入','层输出'][+b.dataset.stage]
   const number=doc.createElement('span')
   number.textContent=pad2(+b.dataset.stage+1)
   number.setAttribute('aria-hidden','true')
   b.setAttribute('aria-label',b.textContent)
   b.prepend(number)
 }
 const rows=[...labels.children]
 let drag,frame=0,segment=-1,position=0,skipPointerClick=false
 function placeThumb(pos){
   labels.style.setProperty('--step-position',pos)
 }
 function moveTo(pos){
   position=pos
   placeThumb(pos)
   const lower=Math.min(rows.length-2,Math.floor(pos))
   const begin=segment!==lower
   segment=lower
   scrub(lower,pos-lower,begin)
   rows.forEach((row,i)=>{
     const amount=Math.max(0,1-Math.abs(i-pos))
     const gray=Math.round(149+106*amount)
     row.style.setProperty('--stage-tone','rgb('+gray+' '+gray+' '+gray+')')
   })
 }
 function finish(){
   cancelAnimationFrame(frame);frame=0
   labels.classList.remove('dragging')
   if(segment<0)return
   const selected=Math.round(position)
   settle(selected)
   segment=-1
   placeThumb(selected)
   rows.forEach(row=>row.style.removeProperty('--stage-tone'))
   syncLayer(current,current.layer)
 }
 function slideToNearest(){
   const from=position, to=Math.round(from),start=performance.now()
   if(Math.abs(from-to)<.01||matchMedia('(prefers-reduced-motion: reduce)').matches)return finish()
   const tick=now=>{
     const t=Math.min(1,(now-start)/135)
     if(t>=1)return finish()
     moveTo(to+(from-to)*(1-t)**3)
     frame=requestAnimationFrame(tick)
   }
   frame=requestAnimationFrame(tick)
 }
 labels.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary)return
   finish()
   skipPointerClick=false
   const first=rows[0].getBoundingClientRect(),last=rows.at(-1).getBoundingClientRect()
   const pitch=(last.top-first.top)/(rows.length-1)
   const origin=first.top+first.height/2
   const offset=e.clientY-origin-guide.state.step*pitch
   const onThumb=e.clientX-first.left<=24&&Math.abs(offset)<=Math.min(13,pitch/2)
   drag={id:e.pointerId,y:e.clientY,origin:origin+(onThumb?offset:0),pitch}
   // Keep taps on their original button, even if the pointer leaves the rail.
   e.target.closest('button')?.setPointerCapture(e.pointerId)
 }
 function positionAt(y){
   return Math.max(0,Math.min(rows.length-1,(y-drag.origin)/drag.pitch))
 }
 labels.onpointermove=e=>{
   if(drag?.id!==e.pointerId)return
   if(!drag.moving){
     if(Math.abs(e.clientY-drag.y)<3)return
     labels.classList.add('dragging')
     drag.moving=true
     skipPointerClick=true
     stop()
   }
   drag.next=positionAt(e.clientY)
   if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(drag)moveTo(drag.next)})
 }
 function release(e){
   if(drag?.id!==e.pointerId)return
   if(drag.moving){
     cancelAnimationFrame(frame);frame=0
     if(e.type==='pointerup')moveTo(positionAt(e.clientY))
     if(segment>=0)slideToNearest()
     else finish()
   }
   drag=null
 }
 doc.addEventListener('pointerup',release,true)
 doc.addEventListener('pointercancel',release,true)
 labels.onlostpointercapture=release
 labels.addEventListener('click',e=>{
   if(skipPointerClick&&e.detail){e.preventDefault();e.stopPropagation();return}
   const index=Number(e.target.closest('[data-stage]')?.dataset.stage)
   if(index===guide.state.step&&(current?.overview||current?.lens&&current.lens!=='all'||guide.state.choice!==(stages[index].initialChoice??0))){
     e.stopPropagation()
     if(current.lens&&current.lens!=='all')all()
     else guide.openChoice(index,stages[index].initialChoice??0)
   }
 },true)
 labels.onkeydown=e=>{
   if(!['ArrowUp','ArrowDown'].includes(e.key))return
   e.preventDefault()
   const next=e.key==='ArrowUp'?e.target.previousElementSibling:e.target.nextElementSibling
   if(next){next.click();next.focus()}
 }
 let stackMode=true
 const frameTitle=doc.createElement('section')
 frameTitle.className='layer-frame'
 frameTitle.innerHTML='<strong></strong><span></span><button class="stack-return" title="关闭当前层，返回 2.5D" aria-label="关闭当前层，返回 2.5D">×</button>'
 // Keep the fill behind the camera. Only the viewport clips the scene.
 const surface=doc.createElement('div')
 surface.className='layer-surface'
 viewport.prepend(surface)
 const player=doc.createElement('nav')
 player.className='layer-player'
 player.setAttribute('aria-label','Layer 播放器')
 const css=doc.createElement('link')
 css.rel='stylesheet'
 css.href=new URL('../ai-infra-research/patterns/training-graph/layer-stack-progress.css',location.href)
 doc.head.append(css)
 player.innerHTML='<button class="layer-play" aria-label="播放层"><svg viewBox="0 0 24 24"><path/></svg></button><div class="layer-list"></div>'
 rail.after(frameTitle,player)
 const play=player.firstElementChild, track=player.lastElementChild
 track.style.gridTemplateColumns='repeat('+layers.length+',minmax(0,1fr))'
 const ticks=layers.map((attrs,i)=>{
   const tick=doc.createElement('button')
   tick.className='layer-button'
   tick.dataset.layer=i
   tick.innerHTML='<span class="bar-track"></span><span class="layer-number">'+i+'</span>'
   const description='L'+i+' · '+(i<20?'Causal Encoder':'Decoder')+' · '+kinds[i]
   tick.setAttribute('aria-label',description)
   tick.onclick=e=>{if(!e.detail)seek(i)}
   track.append(tick)
   return tick
 })
 let timer
 function playing(on){
   const title=on?'暂停播放':'播放层'
   play.setAttribute('aria-label',title)
   play.title=title
   play.querySelector('path').setAttribute('d',on?'M6 5h4v14H6zm8 0h4v14h-4z':'M7 4l13 8-13 8z')
 }
 function pause(){
   clearInterval(timer);timer=null
   playing(false)
 }
 playing(false)
 function changeLayer(i){
   finish();stop()
   chooseLayer(i,false)
   if(stackMode){stack();return}
   guide.update()
   refit()
 }
 function seek(i){
   pause()
   if(i!==layer)changeLayer(i)
 }
 function dragLayer(e){
   const {left,width}=track.getBoundingClientRect()
   seek(Math.max(0,Math.min(ticks.length-1,Math.floor((e.clientX-left)*ticks.length/width))))
 }
 track.onpointerdown=e=>{
   if(e.button!==0)return
   e.preventDefault()
   track.setPointerCapture(e.pointerId)
   dragLayer(e)
 }
 track.onpointermove=e=>{if(track.hasPointerCapture(e.pointerId))dragLayer(e)}
 track.onkeydown=e=>{
   const pos={ArrowLeft:layer-1,ArrowRight:layer+1,Home:0,End:ticks.length-1}[e.key]
   if(pos===undefined)return
   e.preventDefault()
   if(ticks[pos]){seek(pos);ticks[pos].focus({preventScroll:true})}
 }
 play.onclick=()=>{
   if(timer)return pause()
   if(layer===layers.length-1)changeLayer(0)
   playing(true)
   timer=setInterval(()=>{
     if(layer>=layers.length-1)return pause()
     changeLayer(layer+1)
     if(layer===layers.length-1)pause()
   },1400)
 }
 frameTitle.querySelector('button').onclick=()=>{
   pause();finish();stop()
   stackMode=true
   guide.openChoice(0,0)
   stack();refit()
 }
 doc.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!stackMode&&!e.defaultPrevented&&!doc.querySelector('dialog[open]'))frameTitle.querySelector('button').click()
 })
 function stack(){
   const base=canvas.querySelector('svg:not(.model-stack)')
   const prior=canvas.querySelector('.model-stack')
   const visible=stackMode&&current?.step===0&&atlas
   rail.style.display=visible?'none':''
   frameTitle.hidden=surface.hidden=!!visible
   player.hidden=!atlas
   frameTitle.querySelector('strong').textContent=pad2(layer)
   frameTitle.querySelector('span').textContent=layer<20?'Causal Encoder':'Decoder'
   for(let i=0;i<ticks.length;i++){
     ticks[i].setAttribute('aria-pressed',i===layer)
     ticks[i].tabIndex=i===layer?0:-1
   }
   document.querySelector('#graph header').hidden=!visible
   root.classList.toggle('stack-open',!!visible)
   if(!base)return
   base.style.visibility=visible?'hidden':''
   if(!visible){prior?.remove();return}
   if(prior?.dataset.active===String(layer)&&prior.dataset.color===finishes[skin].signal)return
   const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg')
   svg.classList.add('model-stack')
   svg.dataset.active=layer
   svg.dataset.color=finishes[skin].signal
   svg.setAttribute('viewBox','-265 -1220 2950 1580')
   // The graph may start in a display:none pane. Follow its world size
   // instead of caching the hidden pane's zero client dimensions.
   svg.setAttribute('width','100%')
   svg.setAttribute('height','100%')
   svg.style.cssText='position:absolute;left:0;top:0;overflow:visible'
   atlas.stackStyle(svg)
   for(let i=kinds.length-1;i>=0;i--){
     const {plane:node,number}=atlas.stackLayer(i,layer),active=i===layer
     const name='L'+i+' · '+kinds[i]
     node.setAttribute('role','button')
     node.setAttribute('tabindex',0)
     node.setAttribute('aria-label',name)
     node.setAttribute('aria-pressed',active)
     const title=doc.createElementNS(svg.namespaceURI,'title')
     title.textContent=name+' · 进入 Front 模型架构'
     node.prepend(title)
     const select=()=>{
       pause();stackMode=false;changeLayer(i)
     }
     node.onclick=e=>{if(!e.defaultPrevented){e.stopPropagation();select()}}
     node.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();select()}}
     node.style.cursor='pointer'
     number.onclick=node.onclick
     svg.append(node,number)
   }
   prior?.remove()
   canvas.append(svg)
 }
 const fit=doc.getElementById('fit')
 fit.title='复位视图'
 fit.onclick=()=>{stop();refit()}
 for(const [id,factor] of [['zoom-in',2],['zoom-out',.5]]){
   doc.getElementById(id).onclick=()=>{stop();zoom(factor)}
 }
 const resize=new ResizeObserver(()=>{
   if(!viewport.clientWidth||!viewport.clientHeight)return
   refit()
 })
 resize.observe(viewport)
 let current, focused
 const attention=stages[2].choices
 const customIndex=attention.length
 function locate(i){
   stackMode=false
   finish()
   stop()
   let index=[24,0,2].indexOf(i)
   if(index<0){
     index=customIndex
     attention[index]={label:'L'+i,view:mode=>({
       layer:i,mappingLayer:true,
       note:'L'+i+' · '+kinds[i]+'。选择投影节点'+(kinds[i]==='SWA'?'':'或 QK、PV')+'，查看对应的分块与核内执行。'
     })}
   }
   if(current?.step!==2||current.layer!==i||current.overview)guide.openChoice(2,index)
   else if(current.lens!=='all')all()
   else refit()
   highlight()
 }
 function choose(e){
   const hit=e.target.closest('[data-bind]')
   if(!hit||e.defaultPrevented||hit.closest('[data-animation-exit]'))return
   if(e.type==='keydown'&&!['Enter',' '].includes(e.key))return
   e.preventDefault();e.stopPropagation();guide.stop()
   setOp(hit.dataset.bind,false)
 }
 canvas.addEventListener('click',choose,true)
 canvas.addEventListener('keydown',choose,true)
 function bind(node,key,name){
   if(!node)return
   node.dataset.bind=key
   node.setAttribute('role','button');node.setAttribute('tabindex','0')
   node.setAttribute('aria-label','映射 '+name)
 }
 function bindAttention(v){
   const find=id=>canvas.querySelector('svg > [data-node-id="v41/layer/'+v.layer+'/attn/'+id+'"]')
   for(const [id,key,label] of [['query','query','Query 投影'],['window/proj','kvproj','KV 投影'],['output','output','输出投影']])bind(find(id),key,label)
   const sparseNode=find('sparse')
   if(!sparseNode||kinds[v.layer]==='SWA'||v.lens!=='all')return
   const belowInputs=kinds[v.layer]==='Reuse'
   // These are the two matmuls of the same sparse op, in its local coordinates.
   const ns='http://www.w3.org/2000/svg'
   const box=sparseNode.getBBox()
   for(const [i,key] of ['qk','pv'].entries()){
     const g=doc.createElementNS(ns,'g'),r=doc.createElementNS(ns,'rect'),t=doc.createElementNS(ns,'text')
     g.setAttribute('transform','translate('+(box.x+(v.step===3&&!belowInputs?-248:box.width+50)+100*i)+' '+(box.y+box.height/2-21+(belowInputs?76:0))+')')
     r.setAttribute('width',90);r.setAttribute('height',42);r.setAttribute('rx',21)
     t.setAttribute('x',45);t.setAttribute('y',27);t.setAttribute('text-anchor','middle')
     t.textContent=key.toUpperCase()
     g.append(r,t);bind(g,key,t.textContent);sparseNode.append(g)
   }
 }
 function paint(i,key,note,palette){
   stack()
   root.style.setProperty('--wse-bg',palette.canvas)
   root.style.setProperty('--wse-selection',palette.signal)
   if(focused)focused.classList.remove('linked')
   focused=current?.layer===i&&canvas.querySelector('[data-bind="'+key+'"]:not([data-animation-exit] *)')
   if(focused){
     focused.classList.add('linked')
     focused.setAttribute('aria-label','L'+i+' · '+op[1]+' · '+(note||''))
   }
 }
 function syncLayer(v,atlasLayer){
   const index=v.overview?atlasLayer:v.layer
   if(document.body.dataset.ready&&!graph.hasAttribute('aria-busy')&&index!==layer&&(v.overview||(v.step>0&&v.step<5)||v.step===5&&!v.open?.includes('v41/vision')))chooseLayer(index,false)
   else highlight()
 }
 architecture={kinds,stop(){pause();finish();stop()},locate,highlight:paint}
 return {
   selectedLayer:()=>layer,
   ready(){signalArchitecture()},
   scale(k){fit.textContent=Math.round(k*100)+'%'},
   draw(v,atlasLayer){
     const stackChange=stackMode && (current?.step===0)!==(v.step===0)
     current=v;focused=null;stack()
     // The guide animates from its flat diagram, which the atlas replaces.
     // Finish that journey after apply() starts it, before the next paint.
     if(stackChange && segment<0)queueMicrotask(()=>{
       if(current!==v||segment>=0)return
       stop()
       canvas.getAnimations().forEach(animation=>animation.cancel())
       refit()
     })
     if(!v.overview&&(v.step===2||v.step===3))bindAttention(v)
     if(segment>=0){highlight();return}
     placeThumb(v.step)
     syncLayer(v,atlasLayer)
     labels.querySelector('.active')?.scrollIntoView({block:'nearest',inline:'nearest'})
   }
 }
}
