{
 pause()
 let item,opts,target
 const theme=(bg,mode)=>{document.documentElement.dataset.theme=document.body.dataset.theme=mode;document.body.style.background=bg}
 // Hide siblings only in the preview. Keep the original local transforms, definitions,
 // physical port labels and native pan / pinch / wheel handlers.
 function focus(node){
   for(let n=node;n&&n!==svg;n=n.parentElement){
     for(const sibling of n.parentElement.children)if(sibling!==n&&sibling.localName!=='defs')sibling.classList.add('away')
   }
 }
 function fitTarget(){
   const r=target.getBoundingClientRect(),v=svg.viewBox.baseVal
   if(!r.width||!r.height)throw Error('空图元 · '+item.id)
   const w=svg.clientWidth,h=svg.clientHeight,k=v.width/w
   const u=Math.max(r.width/w,r.height/h)*k*1.14
   const cx=v.x+(r.x+r.width/2)*k,cy=v.y+(r.y+r.height/2)*k
   Object.assign(camera,{x:0,y:0,zoom:1})
   setView([cx-w*u/2,cy-h*u/2,w*u,h*u])
 }
 function draw(obj,state){
   item=obj;opts=state
   all('.away').forEach(el=>el.classList.remove('away'))
   const [step,selector]=item.svg
   clearTip();pause();resetCamera()
   const top=state.top&&!item.isoOnly
   if(topView!==top)switchProjection(top?'top':'iso')
   setRoute(step>=10)
   selectCore('29')
   line=1;port=1;grouped=false
   updateLink();seek(stops[step%10])
   if(step===2&&item.explode&&state.explode)seek(11)
   if(step===3){apart=goal=Number(!!(state.explode&&item.explode));render()}
   if(step===5){folded=foldTarget=1;render()}
   theme(state.bg,state.mode)
   if(state.assembly){
     // Library-only C05 drawing. Keep the source rack and its fascia intact.
     target=document.createElementNS(svg.namespaceURI,'g')
     target.dataset.sample='true'
     target.innerHTML=state.assembly
     $('#geometry').append(target)
   }else target=svg.querySelector(selector)
   if(!target)throw Error('未找到图元 · '+selector)
   if(target.closest('defs')){
     const clone=target.cloneNode(true)
     $('#geometry').append(clone);target=clone;clone.dataset.sample='true'
   }
   focus(target)
   if(item.id==='frame950'){
     const mate=svg.querySelector('[data-ride="6"]')
     mate?.classList.remove('away')
   }
   fitTarget()
 }
 const renderItem=(item,state)=>{svg.querySelector('[data-sample]')?.remove();draw(item,state)}
 // Source resize observer re-fits its narrative camera before this observer runs.
 new ResizeObserver(()=>{if(item&&stage.clientWidth&&stage.clientHeight)renderItem(item,opts)}).observe(stage)
 for(const name of ['click','keydown'])window.addEventListener(name,e=>e.stopImmediatePropagation(),true)
 window.library={lodSource:()=>({svg,target}),draw:renderItem,theme,ready:true,metrics:()=>({nodes:target.querySelectorAll('*').length+1,world:svg.querySelectorAll('*').length}),
   getPose:()=>[camera.x,camera.y,camera.zoom],setPose:([x,y,zoom])=>{Object.assign(camera,{x,y,zoom});setView(baseView)}}
}
