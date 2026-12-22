(()=>{
 const id=/*DEMO_ID*/0,bar=document.createElement('div')
 bar.id='rangeBar';document.body.append(bar)
 let open=true,overlay,callbacks=[]
 const item=(label,on,fn)=>'<button aria-pressed="'+on+'" data-choice="'+(callbacks.push(fn)-1)+'">'+label+'</button>'
 bar.onclick=e=>{const b=e.target.closest('button');if(b)callbacks[b.dataset.choice]?.()}
 const host=document.getElementById('world'),svgNS='http://www.w3.org/2000/svg'
 const attach=(markup)=>{
   let g=document.createElementNS(svgNS,'g');g.setAttribute('class','attachment');g.innerHTML=markup;host.appendChild(g);return g
 }
 const t=(x,y,s,c='')=>'<text x="'+x+'" y="'+y+'" class="'+c+'">'+s+'</text>'
 const strip=(x,y,arr,size=28)=>arr.map(([l,c],j)=>'<g transform="translate('+(x+j*size)+' '+y+')"><rect width="'+(size-3)+'" height="'+(size-3)+'" rx="3" fill="'+c+'"/><text x="'+(size-3)/2+'" y="'+(size/2+3)+'" text-anchor="middle" style="fill:#111;font-size:12px">'+l+'</text></g>').join('')
 const seg=(n,f)=>Array.from({length:n},(_,j)=>f(j))
 const goTo=p=>{state.p=p;state.page=Math.floor(p/32);state.kind='element';state.core=null;render()}
 const configChange=i=>document.getElementById('config').onchange({target:{value:i}})
 let ks=id===2?[16383,16384,16385]:[31,32,33]
 if(id===2||id===3){
   window.rangeCoreTop=()=>open?670:530
   ks.forEach(k=>{if(id===3&&k===33)return;configs.push({...configs[0],id:'range-'+k,shape:id===2?[2,3,k]:[31,17,k]})})
 }
  function draw(){
   overlay?.destroy();overlay=null;callbacks=[];routeSelected()
   let html=item(['请求范围','尾组对照','任务与 UB','行对齐'][id],open,()=>{open=!open;render();if(id>=2)fit()})
   if(open&&id>=2){
     html+=ks.map(k=>item('K = '+k,model.id==='range-'+k||(id===3&&model.id==='case3'&&k===33),()=>{
       let orig=state.o
       configChange(configs.findIndex(c=>c.id==='range-'+k||(id===3&&k===33&&c.id==='case3')))
       state.o=Math.min(orig,model.num-1);goTo(k-1)
     })).join('')
     html+='<span>'+model.tasks.length+' Task · '+model.cores+' Core</span>'
     addBuffer()
   }else if(open&&id===0){
     memory310(90,408,.91)
     let fs=audit.findings,f=fs.find(v=>v.id===state.finding&&state.kind==='finding')||fs.find(v=>v.position===state.p)||fs.find(v=>v.stage===0&&v.start<=selected.src&&selected.src<v.logicalEnd)
     html+=fs.map((v,i)=>item('S'+v.stage+' · 请求 '+(i+1),f===v,()=>{state.finding=v.id;state.kind='finding';state.p=v.position;state.page=Math.floor(state.p/32);render()})).join('')
     if(f){
       expandRegion(f)
     }else html+='<span>当前分支未命中范围核查</span>'
   }else if(open){
     const a=Math.floor(state.d/8)*8
     html+=[24,32].map(x=>item(x===24?'完整组 24–31':'尾组 32–39',a===x,()=>{state.d=x+Math.min(6,state.d%8);state.kind='output';render()})).join('')
     reductionRegion(a)
   }
   bar.innerHTML=html
 }
 /*RANGE_MODULES*/
 const original=render
 render=function(...args){original(...args);draw();refreshChecks()}
 if(id===2)configChange(2)
 else if(id===1){state.d=37;render();fit()}
 else if(id===3){goTo(32);fit()}
 else goTo(12)
})()
