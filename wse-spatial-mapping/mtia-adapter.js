// Same-origin adapter for the unmodified MTIA 300 document.
(() => {
 const states=new Map()
 let key,notify
 const css=document.createElement('style')
 css.textContent=`
 html,body{overflow:hidden;background:#18191b;touch-action:none}
 form{--pad:24px}
 body.plane :is(header,aside,footer){display:none}
 body.plane #live{display:block;margin:0;padding:0}
 body.plane figure{width:100%;margin:0}
 body.plane #board{aspect-ratio:1060/800}
 body.plane .slot:not(.used){background:#323538}
 .slot:hover,.tile:hover,.store:hover{outline:none}
 header{justify-content:flex-start;gap:60px} .menu{gap:24px}
 .router,.slot,.mode,.store,.tile,.help,.step,nav,.playbar,.barRow,#scope{border:0!important;box-shadow:none!important}
 nav,.mode{border-radius:32px}
 html[data-finish],html[data-finish] body{background:var(--canvas)}
 html[data-finish] .slot:not(.used):not(.current){background-color:var(--cell)}
 html[data-finish] :is(.hbm,.me,.router){background-color:var(--base)}
 html[data-finish=rack] :is(.tile,.store,.slot,.router){background-image:radial-gradient(#fff4 .9px,transparent 1px);background-size:12px 12px}
 html[data-finish=wire] :is(.store,.tile,.slot){border-radius:1px;background-image:repeating-linear-gradient(0deg,transparent 0 8px,#ffffff10 8px 9px)}
 html[data-finish=copper] .route{stroke-linejoin:round;stroke-linecap:round}
 html[data-finish=copper] :is(.tile.active,.store.active){background-image:linear-gradient(115deg,#ff7800a0,transparent)}
 `
 document.head.append(css)
 const nativeRender=render
 render=(rebuild=false)=>{
   nativeRender(rebuild)
   if(!notify)return
   const t=model(mode,pos)
   const partName=all?'All routes':focus.d==='c'?t.jobs[focus.i].name+' → PE '+coord(pos[focus.i]):focus.d.toUpperCase()+sub(focus.i)
   notify({partName,mode,step:stages[step],cost:t.total,playing,
     model:t,focus:{...focus},all,stage:step})
 }
 window.mtiaBoard={
  setFinish(id,f){
   const root=document.documentElement
   if(id==='graphite'){
    delete root.dataset.finish
    for(const k of ['a','b','c','canvas','cell','base'])root.style.removeProperty('--'+k)
    return
   }
   root.dataset.finish=id
   const [a,b,c]=f.roles
   for(const [k,v] of Object.entries({a,b,c,canvas:f.canvas,cell:f.cell,base:f.base}))root.style.setProperty('--'+k,v)
  },
  current:()=>key,
  geometry:{rx,px,bus,py,coord,sub},
  select(key){ if(key.startsWith('s'))key=key.slice(1)
   if(key.startsWith('p')){
    const id=Number(key.slice(1)),z=pos.indexOf(id)
    if(z>=0)choose('c'+z)
    else moveTo(id)
   }else choose(key)
  },
  setMode,play,scope:()=>$('#scope').click(),
  show(id,callback,plane,names){
   document.body.classList.toggle('plane',plane)
   ;['a','b','c'].forEach((d,i)=>$('.tname.'+d+' em').textContent=plane?names[i]:['Activation','Weight','Output'][i])
   notify=callback
   if(id===key)return render()
   stop()
   if(key)states.set(key,{mode,pos,focus,step,all})
   const state=states.get(id)||{mode:1,pos:start.slice(),focus:{d:'c',i:1},step:2,all:false}
   key=id
   ;({mode,pos,focus,step,all}=state)
   delta=null;part=0;preview=null
   $('#t'+mode).checked=true
   render(true)
  },
  pause(){if(playing){stop();render()}}
 }
})()
