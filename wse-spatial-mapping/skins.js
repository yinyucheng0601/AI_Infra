// The material is presentation state only. Never reconstruct the camera,
// task queue, playback timer or the native MTIA board to change a finish.
const neutralRoles=roleInk.slice()
const azure='#779bff'
const finishes={
 graphite:{name:'默认 · 石墨',canvas:'#101011',signal:'#ededed',roles:neutralRoles,base:'#242425',side:'#151516',lip:'#717174',cell:'#424244',rest:'#29292b',hot:'#ededed',active:'#c9c9cb',text:'#ededee'},
 copper:{name:'橙色光路',canvas:'#171615',signal:'#ff902a',roles:['#ff932d','#ffbc68','#ffead0'],base:'#231f1d',side:'#191716',lip:'#766355',cell:'#39322e',rest:'#282523',hot:'#ff8a15',active:'#ac581e',text:'#fff4e8'},
 rack:{name:'蓝色机架',canvas:'#0d0e12',signal:azure,roles:[azure,azure,azure],base:'#1b1c21',side:'#111216',lip:'#74747b',cell:'#32333a',rest:'#24252c',hot:azure,active:azure,text:'#eef3ff'},
 wire:{name:'建筑线框',canvas:'#111112',signal:'#ff5945',roles:['#ff5a42','#ff947a','#fff0ec'],base:'#111113',side:'#0d0d0f',lip:'#979799',cell:'#29292c',rest:'#161618',hot:'#ff503c',active:'#67271f',text:'#f9f4f3'}
}
const skinStorage='wse-spatial-mapping.skin.v1'
let skin='graphite',finish=finishes[skin]
function sample(id,f){
 const block=(x,y,w,d,h,c,side)=>poly([[x,y],[x+w,y+w*.36],[x+w-d,y+(w+d)*.36],[x-d,y+d*.36]],c)+
  poly([[x-d,y+d*.36],[x+w-d,y+(w+d)*.36],[x+w-d,y+(w+d)*.36+h],[x-d,y+d*.36+h]],side)+
  poly([[x+w,y+w*.36],[x+w-d,y+(w+d)*.36],[x+w-d,y+(w+d)*.36+h],[x+w,y+w*.36+h]],tint(side,.62))
 let art=rect(0,0,64,44,f.canvas)
 if(id==='copper'){
  for(let i=0;i<3;i++)art+=path([[6,20+i*5],[15+i*3,20+i*5],[28,15+i*5]],f.hot,1.2)
  art+=block(38,13,18,17,4,f.hot,'#e96007')+block(38,6,18,17,3,'#54463a','#332b26')
 }else if(id==='wire'){
  for(const [x,y,h,on] of [[19,20,12,false],[44,6,22,true]])for(let i=h;i>=0;i-=3)
   art+=block(x,y+i,12,10,2,i?f.side:on?'#51261f':f.cell,on?f.hot:'#9d9da2')
 }else if(id==='rack'){
  for(const [x,y,on] of [[31,20,false],[23,14,true],[31,5,false]]){
   art+=block(x,y,22,15,5,on?f.active:'#404350',on?f.signal:'#272933')
   for(let i=0;i<4;i++)art+=rect(x-13+i*5,y+7+i*1.8,3,1.8,on?'#b3c6ff':'#777989')
  }
 }else for(let i=3;i>=0;i--)art+=block(32,5+i*7,18,18,3,i===2?'#e8e8ea':i===1?'#555558':'#39393a',i===2?'#aeaeaf':'#212123')
 return '<svg class="sample" viewBox="0 0 64 44" aria-hidden="true">'+art+'</svg>'
}
function installSkins(){
 const button=$('#skin-trigger'),menu=$('#skin-menu')
 menu.innerHTML=Object.entries(finishes).map(([id,f])=>'<button role="menuitemradio" data-finish="'+id+'">'+
  sample(id,f)+'<span>'+f.name+'</span><svg class="check" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8l4 4 8-9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>').join('')
 const options=[...menu.querySelectorAll('button')]
 function use(id,redraw){
  skin=id;finish=finishes[id]
  const root=document.body
  root.dataset.skin=id
  root.style.setProperty('--signal',finish.signal)
  root.style.setProperty('--canvas',finish.canvas)
  roleInk.splice(0,3,...finish.roles)
  button.dataset.tip='切换皮肤 · '+finish.name
  for(const o of options){
   const sel=o.dataset.finish===id
   o.setAttribute('aria-checked',sel)
   o.tabIndex=sel?0:-1
  }
  board?.setFinish(id,finish)
  materialGrid()
  if(!redraw)return
  try{localStorage.setItem(skinStorage,id)}catch{}
  if(device==='wse')drawWSE()
  else if(right.view===2)drawSide(binding,mtiaNames())
  highlight()
 }
 menu.addEventListener('beforetoggle',e=>{
  button.ariaExpanded=String(e.newState==='open')
  hide()
 })
 menu.addEventListener('toggle',e=>{
  if(e.newState==='open')options.find(o=>o.tabIndex===0)?.focus({preventScroll:true})
 })
 for(const o of options)o.onclick=()=>{
  use(o.dataset.finish,true)
  menu.hidePopover()
  document.querySelector('#devices').hidePopover()
  document.querySelector('#device-trigger').focus({preventScroll:true})
  hide()
 }
 menu.onkeydown=e=>{
  const i=options.indexOf(document.activeElement)
  const next={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:options.length-1}[e.key]
  if(next===undefined)return
  e.preventDefault()
  options[(next+options.length)%options.length].focus()
 }
 button.onkeydown=e=>{
  if(e.key==='ArrowDown'&&!menu.matches(':popover-open')){e.preventDefault();menu.showPopover()}
 }
 let saved
 try{saved=localStorage.getItem(skinStorage)}catch{}
 use(Object.hasOwn(finishes,saved)?saved:'graphite',false)
}
