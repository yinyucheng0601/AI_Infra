// Anchor wires at a cell edge, then share one gutter per row and one bus per stage.
function routeSelected(){
 if(id===1)return
 const edge=(x,y)=>[x,y-23.5]
 if(id===0){
   host.querySelectorAll('.wire,.selected-wire').forEach(el=>el.remove())
   const stage=Array.from(host.querySelectorAll('.stage-link'))
   for(let i=0;i<columns.length-1;i++){
     const a=columns[i],b=columns[i+1],source=a.points.get(a.chosen)
     const bus=(a.x+369+b.x)/2
     stage[i]?.setAttribute('transform','translate('+(bus-41)+' 117)')
     const out=b.indices.filter((n,j)=>b.values[j]===selected.src)
     if(!out.length)continue
     const [x,y]=edge(source.x,source.y)
     const outputs=out.map(n=>b.points.get(n)),groups=new Map()
     for(const p of outputs){let [u,v]=edge(p.x,p.y);if(!groups.has(v))groups.set(v,[]);groups.get(v).push(u)}
     const sel=b.points.get(b.chosen),sy=sel.y-23.5
     let top=Math.min(y,...groups.keys()),bot=Math.max(y,...groups.keys())
     let paths='M'+bus+' '+top+'V'+bot
     for(const [v,xs] of groups){
       paths+='M'+bus+' '+v+'H'+Math.max(...xs)
       for(const u of xs)paths+='M'+u+' '+v+'v4'
     }
     const focus='M'+x+' '+(y+4)+'V'+y+'H'+bus+'V'+sy+'H'+sel.x+'v4'
     const g=attach('<path class="wire" d="'+paths+'"/><path class="selected-wire" d="'+focus+'"/>')
     for(const v of groups.keys())if(top!==bot)g.insertAdjacentHTML('beforeend','<circle cx="'+bus+'" cy="'+v+'" r="3" fill="'+(v===sy?'#b1ef6b':'#9aa48f')+'"/>')
   }
   return
 }
 const p=columns[0].points.get(selected.src),q=columns[1].points.get(state.p)
 const a=host.querySelector('[data-relation=source-task]'),b=host.querySelector('[data-relation=task-output]')
 const yy=q.y-23.5
 // Align both Task ports with the row gutter.
 a.setAttribute('d','M'+p.x+' '+(p.y-20)+'V'+yy+'H518')
 b.setAttribute('d','M687 '+yy+'H'+q.x+'v3.5')
 const core=host.querySelector('[data-relation=core-task]')
 if(!core||state.syncOpen)return
 const box=host.querySelector('.core.active').transform.baseVal.getItem(0).matrix
 const x=box.e+39,y=box.f
 const taskY=yy+19.5,base=window.rangeCoreTop()
 let path='M602.5 '+taskY+'V'+(base-28)
 if(y===base)path+='H'+x+'V'+y
 else path+='H'+(x-44)+'V'+(y-6)+'H'+x+'V'+y
 core.setAttribute('d',path)
 core.setAttribute('stroke-dasharray','3 4')
 const label=Array.from(host.querySelectorAll('text.shape')).find(el=>el.textContent.startsWith('Y')&&el.textContent.includes('['))
 if(label){
   label.setAttribute('x','602.5');label.setAttribute('text-anchor','middle')
   const r=label.getBBox()
   label.insertAdjacentHTML('beforebegin','<rect x="'+(r.x-5)+'" y="'+(r.y-4)+'" width="'+(r.width+10)+'" height="'+(r.height+8)+'" fill="#111"/>')
 }
}
