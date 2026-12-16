// Keep FlashFront geometry intact. Only the outer ports belong to the Decode adapter.
const fronts=[0,1].map(()=>({
  opened:new Set(),explorer:new Set(),actions:new Map(),cameras:new Map(),
  commit(next,groups){this.opened=next;this.explorer=groups}
}))
let frontStep=0
function resetFront(){
  frontStep=0
  for(const f of fronts){f.actions.clear();f.opened.clear();f.explorer.clear();f.cameras.clear()}
}
function architectureScene(row){
  const {id,type,r}=row.layer
  const ns='http://www.w3.org/2000/svg'
  const margin=263,roots=[]
  try{
  const layouts=fronts.map(bridge=>{
    const {opened,explorer}=bridge
    const root=document.createElementNS(ns,'g')
  root.setAttribute('class','atlas')
    roots.push(root);world.append(root)
    bridge.actions.clear()
    flashFront(root,id,type,opened,explorer,bridge)
    // Constrain long shape annotations to the tensor face without altering graph geometry.
    for(const tensor of root.querySelectorAll('[data-csa-node] [data-inference-value]')){
      const face=tensor.querySelector('.cache-body,.ai-role-outline')
      if(!face)continue
      const width=+face.getAttribute('width')
      for(const label of tensor.querySelectorAll(':scope > text')){
        if(label.getComputedTextLength()<=width-10)continue
        const host=tensor.closest('[data-csa-node]')
        host.dataset.tooltip=label.textContent+' · '+(host.dataset.tooltip||'')
        label.style.clipPath=`polygon(5px 0,${width-5}px 0,${width-5}px 40px,5px 40px)`
      }
    }
    const frame=root.querySelector('.layer-architecture-frame rect').getBBox()
    const node=(name,g=root)=>g.querySelector(`[data-node-id="${name}"]`)
    const boxOf=g=>{
      const b=g.getBBox(),m=root.getScreenCTM().inverse().multiply(g.getScreenCTM())
      return {x:m.a*b.x+m.e,y:m.d*b.y+m.f,w:m.a*b.width,h:m.d*b.height}
    }
    const scope=root.querySelector('[data-hybrid-bounds]')
    const anchor=boxOf(scope||node('attention'))
    // Expanded views expose their own cache or preparation nodes. Connect state
    // only to data ports, never to the outer frame or a residual rail.
    const ports={}
    if(scope&&type==='HCA'){
      ports.local=root.querySelector('[data-node-id$="/swa_kv"]')
      ports.compress=root.querySelector('[data-node-id$="/compressed_kv"]')
    }else if(scope&&type==='CSA'){
      ports.index=root.querySelector('[data-csa-node="cache/indexer"]')||root.querySelector('[data-csa-node="cache"]')||root.querySelector('[data-csa-node="sparse/attention/cmp-sparse-indices"]')
      ports.local=root.querySelector('[data-csa-node="cache/write"]')||root.querySelector('[data-csa-node="cache"]')
      ports.compress=root.querySelector('[data-csa-node="cache/main"]')||root.querySelector('[data-csa-node="cache"]')
    }else if(type==='SWA')ports.local=node('raw')
    return {root,frame,node,boxOf,scope,anchor,ports,opened,explorer,mid:anchor.y+anchor.h/2}
  })
    // Align both attention ports with the single write/read lane.
    const cy=133+Math.max(...layouts.map(l=>l.mid))
    const positions=[margin/2,margin*1.5+layouts[0].frame.width]
    positions.push(positions[1]+margin+layouts[1].frame.width)
    width=positions[2]+margin/2
    H=Math.max(...layouts.map(l=>cy-l.mid+l.frame.y+l.frame.height+14))
    const center=width/2,locScale=Math.min(1.52,width/1340)
    let result=wrap(`transform="translate(${center-670*locScale} 0) scale(${locScale})"`,locator())
    const roles=[...(r===4?['index']:[]),'local',...(r?['compress']:[]),'attn']
    const roleMap={tokens:'input',embedding:'input',input:'input',pre:'pre',norm:'norm',attention:'attn',
      query:'hidden',kvproj:'hidden',raw:'local','attn-core':'attn',output:'attn',post:'post',add1:'add1',
      'after-attention':'add1',ffnpre:'ffnpre',ffnnorm:'ffnnorm',moe:'branch',dispatch:'branch',combine:'branch',router:'branch',shared:'branch',
      routed:'branch','expert-sum':'branch',ffnpost:'ffnpost',add2:'add2',hidden:'add2','final-norm':'head',
      'lm-head':'head','tokens-out':'head'}
    const bind=(g,key,tip)=>{
      g.dataset.key=key;g.dataset.tip=tip;g.setAttribute('aria-label',tip)
      g.setAttribute('tabindex','0');g.setAttribute('role','button')
    }
    const marker='<defs><marker id="front-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8" fill="#999"/></marker></defs>'
    result+=marker+hit('extra:'+id+':branch','返回双层对照',rect(center-98,68,196,38,'#353535',19)+ct(center,94,'← 返回双层对照',18,W))
    for(let j=0;j<2;j++){
      const s=row.states[j+1],before=row.states[j],tr=row.tracking[j+1],p=s.p
      const {root,frame,node,boxOf,scope,anchor,ports,opened,explorer,mid}=layouts[j]
      const x=positions[j]+margin/2-frame.x,dy=cy-mid,ffBox=boxOf(node('moe'))
      const g=root.cloneNode(true)
      g.setAttribute('transform',`translate(${x} ${dy})`)
      g.dataset.layerId=id;g.dataset.positionId=p
      const close=g.querySelector('#layer-frame-close')
      close.removeAttribute('id');bind(close,'extra:'+id+':branch','返回双层对照')
      const phase=role=>phaseId(s,role)
      const op=(child,role,part='op')=>{
        child.dataset.event=phase(role);child.dataset.part=part
      }
      for(const child of g.querySelectorAll('[data-node-id],[data-csa-node]')){
        const n=child.dataset.nodeId||child.dataset.csaNode
        if(n==='layer-frame')continue
        const label=child.textContent.trim()
        const role=/^cache\/(main|compressed)/.test(n)||n==='cache'?'compress':/^cache\/(idx|index|topk)/.test(n)?'index':/^cache\/(original|write)/.test(n)?'local':roleMap[n]||(/index|top.?k/i.test(n+label)?'index':/swa|recent.window/i.test(n+label)?'local':/compress/i.test(n+label)?'compress':'attn')
        if(n==='add1'||n==='add2')child.dataset.residualSource=n==='add1'?'input':'after-attention'
        if(child.dataset.control&&(n==='attention'||n==='moe'||n.endsWith('-folded')||child.dataset.csaNode)){
          bind(child,(child.dataset.csaNode?'group:':'front:')+n,child.dataset.control)
          child.setAttribute('aria-expanded',String(child.dataset.csaNode?explorer.has(n):n.endsWith('-folded')?!opened.has(n):opened.has(n)))
        }else{
          const key=keyOf(role,id,p)
          bind(child,key,`L${id} · ${atlasNotes[role]?.[0]||label} · 查看源码${child.dataset.tooltip?' · '+child.dataset.tooltip:''}`)
          if(selected===key)child.classList.add('atlas-selected')
        }
        if(!n.endsWith('-folded'))op(child,role)
      }
      // Resolve the four bypass paths from the actual endpoints, without drawing parallel replacements.
      for(const [name,role] of [['add1','add1'],['add2','add2']]){
        const add=node(name)
        if(!add)continue
        const b=boxOf(add)
        for(const line of g.querySelectorAll('path[d*="H"][d*="V"]')){
          if(line.closest('[data-node-id],[data-csa-explorer]'))continue
          const coords=line.getAttribute('d').match(/-?[0-9.]+/g)?.map(Number)
          if(coords?.length===5&&Math.abs(coords[3]-b.y-b.h/2)<6&&Math.abs(coords[4]-b.x)<2)op(line,role,'bypass')
        }
      }
      let flow='',cells=''
      const stage=(role,part,body)=>wrap(`data-event="${phase(role)}" data-part="${part}"`,body)
      const event=role=>events.push({s,role,j})
      event('input')
      if(node('pre',g)){event('pre');event('norm')}
      if(node('query',g))event('hidden')
      const activeRoles=opened.has('attention-folded')?['attn']:roles
      activeRoles.forEach((role,k)=>{
        event(role)
        const y=cy+(k-(activeRoles.length-1)/2)*98
        const render={index:indexGlyph,local:showLocal,compress:mainGlyph,attn:attnState}[role]
        if(!j)cells+=wrap(`data-before="${phase(role)}"`,render(before,row.tracking[0],positions[0],y,0))
        cells+=stage(role,'result',render(s,tr,positions[j+1],y,j+1))
        if(role==='attn')return
        const old=render(before,row.tracking[j],positions[j+1],y,0)
        cells+=wrap(`aria-hidden="true" style="display:none" data-prior="${phase(role)}"`,old.replaceAll('tabindex="0"','tabindex="-1"').replaceAll('data-key=','data-prior-key='))
        const port=ports[role]?boxOf(ports[role]):anchor
        const entry=port.x,exit=port.x+port.w
        const yy=dy+port.y+port.h/2+(k-(activeRoles.length-2)/2)*9
        for(const incoming of [true,false]){
          const edge=x+(incoming?entry:exit),cell=positions[j+(incoming?0:1)]+(incoming?111:-111)
          const elbow=edge+(incoming?-1:1)*(28+18*k)
          const d=incoming?`M${cell} ${y} H${elbow} V${yy} H${edge}`:`M${edge} ${yy} H${elbow} V${y} H${cell}`
          const pathShape=scope&&type==='HCA'&&((incoming&&role==='local')||(!incoming&&role==='compress'))
            ?(incoming?`M${cell} ${y} H${x+144} V${yy-61} H${x+425} V${yy} H${edge}`:`M${edge} ${yy} H${x+425} V${yy+61} H${x+706} V${y} H${cell}`):d
          flow+=stage(role,incoming?'in':'out',path(pathShape,rgb[role],1.7,true))
        }
      })
      if(node('post',g)){event('post');event('add1')}
      if(node('ffnpre',g)){event('ffnpre');event('ffnnorm')}
      event('branch')
      if(node('ffnpost',g)){event('ffnpost');event('add2')}
      event('head')
      cells+=stage('branch','result',routingState(s,positions[j+1],dy+ffBox.y+ffBox.h/2))
      // State links sit behind nodes but above the host's frame and region backgrounds.
      const port=document.createElementNS(ns,'g')
      port.setAttribute('transform',`translate(${-x} ${-dy})`)
      port.innerHTML=flow
      g.querySelector('.layer-architecture-frame').nextElementSibling.after(port)
      result+=hit('jump:'+j,'跳到这一步',ct(x+425,dy-39,`Decode ${j?'t+1':'t'} · ${p}`,23,W,620))+g.outerHTML+cells
    }
    return result+positions.map((x,k)=>ct(x,cy-219,['步前','写回 → 读取','步后'][k],17,G)).join('')
  }finally{roots.forEach(root=>root.remove())}
}

// Each step owns its disclosure state.
function frontColumn(){
  return world.querySelectorAll('.atlas')[frontStep]
}
function frontBounds(node){
  const b=node.getBBox(),m=world.getScreenCTM().inverse().multiply(node.getScreenCTM())
  return {x:m.a*b.x+m.e,y:m.d*b.y+m.f,w:m.a*b.width,h:m.d*b.height}
}
function frameFront(target,topAligned=false,bounds=null){
  if(!target)return fit()
  const b=bounds||frontBounds(target),top=$('header').getBoundingClientRect().bottom+15
  const h=$('footer').getBoundingClientRect().top-14-top,w=innerWidth-40
  const z=.96*Math.min(w/b.w,topAligned?Infinity:h/b.h)
  cam={z,x:innerWidth/2-z*(b.x+b.w/2),y:topAligned?top-z*b.y:top+h/2-z*(b.y+b.h/2)}
  transform()
}
function frontFit(){
  const column=frontColumn(),scope=column?.querySelector('[data-hybrid-bounds]')
  const experts=column?.querySelector('[data-node-id="routed"][data-bounds]')
  if(experts){
    const b=JSON.parse(experts.dataset.bounds),m=column.transform.baseVal.consolidate().matrix
    return frameFront(column,false,{x:b.x+m.e,y:b.y+m.f,w:b.width,h:b.height})
  }
  if(scope&&column.querySelector('[data-csa-explorer]')&&!fronts[frontStep].explorer.size){
    const b=frontBounds(scope),frame=frontBounds(column.querySelector('.layer-architecture-frame rect'))
    return frameFront(scope,false,{...b,x:frame.x-263,w:frame.w+526})
  }
  if(scope)return frameFront(scope,fronts[frontStep].explorer.size>0)
  frameFront(column?.querySelector('.layer-architecture-frame rect'))
}
function frontTarget(key){
  return frontColumn()?.querySelector('[data-key="'+CSS.escape(key)+'"]')
}
function replayLocation(){
  const t=player.time/period
  const e=events[Math.floor(t)]
  return e&&player.time?{id:e.s.layer.id,role:e.role,j:e.j,f:t%1}:null
}
function refreshExpansion(){
  const cursor=replayLocation()
  draw()
  if(cursor){
    const match=events.findIndex(e=>e.j===cursor.j&&e.role===cursor.role&&e.s.layer.id===cursor.id)
    if(match!==-1)player.seek((match+cursor.f)*period)
  }
}
function backFromFront(){
  detail=null;resetFront();draw(true)
}
function syncExpansionBar(){
  const button=$('#front-back')
  button.hidden=detail===null
  if(button.hidden)return
  const {opened}=fronts[frontStep]
  const moe=opened.has('moe')&&!opened.has('moe-folded')
  const open=moe||opened.has('attention')&&!opened.has('attention-folded')
  button.textContent=open?'收起 '+(moe?'MoE':layerOf(detail).type):'返回对照'
  button.dataset.tip=open?'收起展开分支并恢复层内图':'返回双层对照'
  button.setAttribute('aria-label',button.dataset.tip)
}
function toggleFront(key,target,keyboard){
  const column=target?.closest('.atlas')
  if(column)frontStep=Number(column.dataset.positionId)-step
  const {opened,actions,cameras}=fronts[frontStep]
  const action=actions.get(key)
  if(!action)return false
  const group=key.startsWith('group:'),attn=key==='front:attention'
  const saved={...cam},old=group?frontBounds(target||frontTarget(key)):null
  const branching=attn||key==='front:moe',opening=branching&&!opened.has(key.slice(6))
  if(opening)cameras.set(key,saved)
  action({type:keyboard?'keydown':'click'})
  if(group){
    const path=key.slice(6)+'/'
    const groups=fronts[frontStep].explorer
    for(const child of groups)if(child.startsWith(path))groups.delete(child)
  }
  refreshExpansion()
  const next=frontTarget(key)
  if(group&&next){
    const after=frontBounds(next)
    cam={...saved,x:saved.x+saved.z*(old.x+old.w/2-after.x-after.w/2),y:saved.y+saved.z*(old.y+old.h/2-after.y-after.h/2)}
    transform()
  }else if(branching&&!opening&&cameras.has(key)){
    cam=cameras.get(key);cameras.delete(key);transform()
  }else frontFit()
  if(keyboard)next?.focus({preventScroll:true})
  return true
}
function bindExpertGrid(){
  for(const column of world.querySelectorAll('.atlas')){
    const pool=column.querySelector('[data-node-id="routed"][data-bounds]')
    if(!pool)continue
    const grid=expertsFor(column,detail)
    const selectedIds=graph.rows[0].states[+column.dataset.positionId-step+1].route.scores.map(e=>e.k)
    for(const cell of pool.querySelectorAll('[data-expert]')){
      const id=+cell.dataset.expert
      cell.dataset.tip=cell.dataset.tooltip+(selectedIds.includes(id)?' · 本步模拟选中':' · 本步模拟未选中')
      cell.classList.toggle('routed-now',selectedIds.includes(id))
      cell.onclick=e=>{e.stopPropagation();if(!moved)grid.select(id);moved=false}
      cell.onkeydown=e=>{
        const offset={ArrowLeft:-1,ArrowRight:1,ArrowDown:8,ArrowUp:-8}[e.key]
        if(!offset&&!['Enter',' '].includes(e.key))return
        e.preventDefault();e.stopPropagation()
        if(!offset)return grid.select(id)
        const next=pool.querySelector('[data-expert="'+(id+offset)+'"]')
        if(next){cell.setAttribute('tabindex',-1);next.setAttribute('tabindex',0);next.focus({preventScroll:true})}
      }
    }
  }
}
