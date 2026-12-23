// Functions here draw materials in plane coordinates. The visible faces
// and the interactive polygons are projected by the same transform.
function materialDefinitions(){
 $('#finishes').innerHTML=`
 <linearGradient id="smoke" x1="0" y1="0" x2=".85" y2="1">
  <stop stop-color="#50515b" stop-opacity=".59"/><stop offset=".43" stop-color="#292a31" stop-opacity=".72"/>
  <stop offset="1" stop-color="#42444c" stop-opacity=".52"/>
 </linearGradient>
 <linearGradient id="glass-side" x2=".85" y2=".32">
  <stop stop-color="#31323a" stop-opacity=".75"/><stop offset=".42" stop-color="#14151c" stop-opacity=".85"/>
  <stop offset="1" stop-color="#24252b" stop-opacity=".80"/>
 </linearGradient>
 <linearGradient id="metal" x1="0" x2=".88" y1="0" y2="1">
  <stop stop-color="white" stop-opacity=".095"/><stop offset=".49" stop-color="white" stop-opacity=".015"/>
  <stop offset="1" stop-color="black" stop-opacity=".14"/>
 </linearGradient>
 <pattern id="pinholes" width="15" height="15" patternUnits="userSpaceOnUse"><ellipse cx="7.5" cy="7.5" rx="1.15" ry="1.8" fill="#fff" opacity=".38"/></pattern>
 <pattern id="circuit" width="10" height="10" patternUnits="userSpaceOnUse">
  <rect width=".8" height="10" fill="#ff9a38" opacity=".37"/><rect width="10" height="1.25" fill="#ff9a38" opacity=".33"/>
 </pattern>`
}
function materialGrid(){
 const [a,b,c,d]=planeAxes[right.view]
 const step=48
 const matrix='matrix('+[a,b,c,d,0,0].join(' ')+')'
 const svg=$('#wafer>svg')
 let grid=svg.querySelector('#drawing-grid')
 if(!grid){
  // Background outside the pan group, so a survey grid has no fit box.
  svg.insertAdjacentHTML('afterbegin','<rect id="drawing-grid" width="100%" height="100%" class="nohit" fill="url(#paper-grid)"/>')
  grid=svg.querySelector('#drawing-grid')
 }
 grid.style.display=skin==='wire'?'':'none'
 if(skin!=='wire')return
 let pattern=$('#paper-grid')
 if(!pattern){
  $('#finishes').insertAdjacentHTML('beforeend','<pattern id="paper-grid" patternUnits="userSpaceOnUse" width="'+step+'" height="'+step+'">'+
   rect(0,0,.8,step,'#ffffff12')+rect(0,0,step,1,'#ffffff12')+'</pattern>')
  pattern=$('#paper-grid')
 }
 pattern.setAttribute('patternTransform',(right.world.getAttribute('transform')||'')+' '+matrix)
}
function runWire(points,color,width=2,extra=''){
 if(skin!=='copper')return path(points,color,width,extra)
 let d='M'+pt(points[0])
 for(let i=1;i<points.length-1;i++){
  const [x,y]=points[i]
  const near=([u,v])=>{
   const k=Math.min(.45,12/(Math.hypot(u-x,v-y)||1))
   return pt([x+(u-x)*k,y+(v-y)*k])
  }
  d+='L'+near(points[i-1])+'Q'+pt([x,y])+' '+near(points[i+1])
 }
 d+='L'+pt(points.at(-1))
 return '<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+width+'" stroke-linecap="round" '+extra+'/>'
}
function guide(points,col,opacity){
 if(skin==='copper')return runWire(points,col,2.8,'class="nohit"')
 const dash={rack:'3 3',wire:'9 4',graphite:'.7 5.2'}[skin]
 return path(points,col,skin==='graphite'?1.7:1.9,'class="nohit" stroke-dasharray="'+dash+'" stroke-linecap="round" opacity="'+opacity+'"')
}
function surfaceTop(x,y,w,h,fill,r=3,textured=true){
 let s=rect(x,y,w,h,fill,r)
 if(skin!=='wire')s+=rect(x,y,w,h,'url(#metal)',r)
 if(!textured)return s
 if(skin==='rack')s+=rect(x,y,w,h,'url(#pinholes)',r,'opacity=".74"')
 if(skin==='copper')s+=rect(x,y,Math.min(35,w*.22),h,'url(#circuit)',r,'opacity=".63"')
 return s
}
// A structural edge has no selection state. Only the object on the
// surface can be active. In particular, the MTIA substrate is passive.
function fascia(p,x,y,w,h,depth){
 if(right.view===1||depth<=0)return ''
 const a=p.at(x,y),b=p.at(x+w,y),c=p.at(x+w,y+h),d=p.at(x,y+h)
 const side=right.view===2?[a,d]:[b,c]
 const wall=(u,v,fill)=>poly([u,v,off(v,0,depth),off(u,0,depth)],fill)
 const glass=skin==='rack'
 let s=wall(d,c,glass?'url(#glass-side)':finish.side)
 s+=wall(...side,glass?'#19191fc4':tint(finish.side,.68))
 if(depth>=7){
  const rim=glass?'#a0a0b054':finish.lip+'77'
  for(const [u,v] of [[d,c],side])s+=wall(off(u,0,depth-1),off(v,0,depth-1),rim)
 }
 return group(s,'class="nohit"')
}
function panel(p,x,y,w,h,fill,depth=4,hot=false){
 if(skin==='rack'&&!hot){
  const face=glassFace(x,y,w,h,fill===finish.cell?'#131419a8':'#41424b7a',1,'#c7c9d852')
  return fascia(p,x,y,w,h,depth)+p.wrap(face)
 }
 const rim=hot?fill:skin==='wire'?'#a4a4a6':tint(finish.lip,.82)
 const r=skin==='wire'?1:4
 const border=skin==='wire'?1.5:1
 const art=rect(x,y,w,h,rim,r)+surfaceTop(x+border,y+border,w-2*border,h-2*border,fill,r)
 return fascia(p,x,y,w,h,depth)+p.wrap(art)
}

// A translucent surface with a thin cut edge. The centre remains transparent
// to the material behind it, including the reflected light from a nearby tray.
function glassFace(x,y,w,h,fill,t,edge){
 const ring='M'+x+' '+y+'h'+w+'v'+h+'h-'+w+'z M'+(x+t)+' '+(y+t)+'h'+(w-2*t)+'v'+(h-2*t)+'h-'+(w-2*t)+'z'
 return rect(x,y,w,h,fill)+'<path d="'+ring+'" fill-rule="evenodd" fill="'+edge+'"/>'
}
