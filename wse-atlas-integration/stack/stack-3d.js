// Ordered cards with SVG faces. The SVG owns the camera, selection and hit areas.
// All distances below are canvas units; depth is the screen-space step of the stack.
export const stackDefaults = Object.freeze({
  width:362, height:462, x:0, y:0, stepX:65, stepY:26, px:.69, py:-.38,
  rise:346, spread:96, taper:6, clearance:0,
  neighbors:Object.freeze([1,.235,.135,.055,.014]),
  pigment:Object.freeze([.81,1,.015])
});

export function stackBlend(dt,tau=64){return 1-Math.exp(-Math.max(0,Math.min(40,dt))/tau)}

export function stackPosition(index, state) {
  const {selection,hover,x,y,stepX,stepY,spread,taper,clearance,rise,neighbors}=state;
  // WSE has a full-model state with no layer lifted.
  if(selection===-1)return {x:x+index*stepX,y:y+index*stepY-(hover===index?30:0),lift:0};
  const distance=index-selection, rank=Math.abs(distance);
  const offset=Math.sign(distance)*Math.max(0,spread-(rank-1)*taper);
  const peek=hover===index&&rank>0?(rank===1?8:rank===2?16:30):0;
  return {x:x+index*stepX+offset+(distance>0?clearance:0),
    y:y+index*stepY+offset*stepY/stepX-rise*(neighbors[rank]??0)-peek,
    lift:+(rank===0)};
}

// Convert the next card's top edge back into this card's local coordinates.
export function exposedHeight(p,next,{width,height,px,py}) {
  if(!next||next.x-p.x>width*px+6)return height;
  return Math.max(0,Math.min(height,next.y-p.y-py*(next.x-p.x)/px-10));
}

export function createStack3D({svg,canvas,items,layout={},onFrame,onReady}) {
  const config={...stackDefaults,...layout};
  const count=items?.length;
  if(!count||!svg||!canvas)throw new TypeError('Stack3D requires an SVG camera, a canvas and at least one card');
  const {width,height}=config;
  if(!(width>=38&&height>=38))throw new RangeError('Stack3D cards must fit two 19-unit corners');
  const positions=[];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let state=null,draw=null,disposed=false,lost=false,raf=0,last=0;

  function render(){
    if(!draw||lost||!state||!positions.length||!canvas.isConnected||!svg.isConnected)return;
    // The canvas can cover more than the SVG layout box, e.g. split pane gutters.
    const rect=canvas.getBoundingClientRect(),m=svg.getScreenCTM();
    if(!m||!m.a||!m.d||!rect.width||!rect.height)return;
    const box={x:(rect.left-m.e)/m.a,y:(rect.top-m.f)/m.d,width:rect.width/m.a,height:rect.height/m.d};
    draw({...state,box,positions});
  }
  function paint(){
    const {px,py,selection}=state;
    items.forEach((node,i)=>{
      const {x,y}=positions[i];
      node.setAttribute('transform',`matrix(${px} ${py} 0 1 ${x} ${y})`);
    });
    onFrame?.(positions,selection<0?height:exposedHeight(positions[selection],positions[selection+1],state),state);
    render();
  }
  function tick(time,snap=false){
    const dt=last?Math.max(0,Math.min(40,time-last)):16.7;
    const blend=stackBlend(dt,state.tau);
    let moving=false;
    for(let i=0;i<count;i++){
      const dest=stackPosition(i,state),p=positions[i];
      if(!p||snap||reduced.matches||Math.hypot(dest.x-p.x,dest.y-p.y)<.15)positions[i]=dest;
      else{
        // A jump between distant IDs moves each object directly, without sweeping the intervening stack.
        positions[i]={x:p.x+(dest.x-p.x)*blend,y:p.y+(dest.y-p.y)*blend,lift:p.lift+(dest.lift-p.lift)*blend};
        moving=true;
      }
    }
    last=moving?time:0;
    paint();
    if(!disposed&&moving&&!state.externalClock)raf=requestAnimationFrame(frame);
  }
  function frame(time){raf=0;tick(time)}
  function stop(){cancelAnimationFrame(raf);raf=last=0}
  function update(next,{instant=false,time}={}){
    if(disposed)return;
    if(!Number.isInteger(next.selection)||next.selection< -1||next.selection>=count)throw new RangeError('Invalid stack selection');
    const params={tau:64,expanded:false,hover:null,...config,...next,width,height,externalClock:time!==undefined};
    if(!(params.px>0&&params.px<=1&&params.stepX>0&&params.tau>0))throw new RangeError('Stack3D expects 0 < px <= 1, stepX > 0 and tau > 0');
    state=params;
    if(instant||reduced.matches||!positions.length){stop();tick(0,true)}
    else if(time!==undefined){cancelAnimationFrame(raf);raf=0;tick(time)}
    else if(!raf)raf=requestAnimationFrame(frame);
  }
  function onLoss(event){event.preventDefault();lost=true;onReady?.(false)}
  function onRestore(){lost=false;render();onReady?.(true)}
  function onMotion(){if(state&&reduced.matches){stop();tick(0,true)}}
  reduced.addEventListener('change',onMotion);
  const observer=new MutationObserver(render);
  observer.observe(svg,{attributes:true,attributeFilter:['viewBox']});
  const size=new ResizeObserver(render);
  size.observe(canvas);size.observe(svg);
  // A failed WebGL initialization leaves the caller's ordinary SVG fills intact.
  const ready=import('./layer-material-3d.js').then(({createStack})=>{
    if(disposed)return false;
    draw=createStack(canvas,width,height,count);
    canvas.addEventListener('webglcontextlost',onLoss);
    canvas.addEventListener('webglcontextrestored',onRestore);
    render();onReady?.(true);return true;
  }).catch(error=>{if(disposed)return false;console.warn('Stack3D SVG fallback',error);onReady?.(false);return false});
  return {positions,update,render,ready,stop,get moving(){return !!last},
    position:(i,params)=>stackPosition(i,{...config,...params}),
    dispose(){
      disposed=true;stop();observer.disconnect();size.disconnect();
      reduced.removeEventListener('change',onMotion);
      canvas.removeEventListener('webglcontextlost',onLoss);
      canvas.removeEventListener('webglcontextrestored',onRestore);
      draw?.dispose();draw=null;
    }
  };
}
