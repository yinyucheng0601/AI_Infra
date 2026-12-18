// Loaded only by the isolated Rank Pattern variant, in the Pattern's document.
import * as T from '../../../../../atlas-950-explorer/dist/vendor/three.module.js';
import {stackDefaults} from '../../../../../layer_stack/stack-3d.js';
import {installLiveSettings} from './rank-live-settings.js';


const sceneNode=document.getElementById('scene'),world=document.getElementById('world');
// This iframe owns its palette. Lines, leaders and tags share the same hue.
[parallelColors.dp,parallelColors.tp]=[parallelColors.tp,parallelColors.dp];
// Tall PP layouts can put the fitted scene center above zero. The host
// prefixes its coordinate with a literal minus, producing invalid SVG '--y'.
const writeWorldAttribute=world.setAttribute.bind(world);
world.setAttribute=(key,value)=>writeWorldAttribute(key,
 key==='transform'?value.replace(/--(?=\d)/g,''):value);
const canvas=document.createElement('canvas');
canvas.id='rank-material';
canvas.setAttribute('aria-hidden','true');
sceneNode.before(canvas);
const style=document.createElement('style');
style.textContent=`
 #rank-material{position:fixed;inset:0;width:100vw;height:100dvh;pointer-events:none}
 #scene.lit{position:relative;background:transparent}
 :root:not([data-theme=light]) body:has(#scene.lit){background:#0a0b0c}
 #scene.lit [data-rank] polygon{fill:transparent!important;stroke:none!important}
 #scene.lit [data-rank] .rank-back-edge{stroke:none}
 #scene.lit .rank-neutral{opacity:1}
 /* The capacity cage is part of the Rank, shared by all selection states. */
 #scene.lit [data-rank] :is(.rank-outline,.rank-neutral-edges){
  display:block;fill:none;stroke:#c2c5ca;stroke-opacity:calc(.84 * var(--rank-tone,1));stroke-width:1.1px;
  vector-effect:non-scaling-stroke;stroke-linejoin:round;pointer-events:none
 }
 #scene.lit [data-rank]:focus-visible{outline:none}
 #scene.lit [data-rank]:focus-visible .rank-back-faces polygon{fill:#cbf45d55!important}
 #scene.lit [data-rank] .rank-wall-label{display:block;opacity:var(--rank-tone,1)}
 :root:not([data-theme=light]) #scene.lit .rank-wall-label text{paint-order:stroke;stroke:#101113;stroke-width:4px;stroke-linejoin:round}
 #scene.lit .rank-neutral .rank-wall-label text{fill:var(--rank-ink,#aaa)}
 #scene.lit .rank-wall-label text:first-of-type{font-size:36px}
 #scene.lit .rank-wall-label text:nth-of-type(2){font-size:17px}
 #scene.lit .surface-value text{paint-order:normal;fill:#fff;font-variant-numeric:tabular-nums}
 #scene.lit .surface-value text tspan+ tspan{font-size:13px;font-weight:500}
 :root[data-theme=light] #scene.lit{--rank-ink:#454545}
 #scene #world :is([data-relation],[data-relation-leader]){
  stroke-width:2.25px;stroke-linecap:round;vector-effect:non-scaling-stroke;pointer-events:none
 }
 #scene #world path[data-axis-ink]{stroke-width:2.6px;stroke-dasharray:0 6px}
 #world [data-axis-ink]{opacity:.5}
 #world[data-active-axis=dp] [data-axis-ink=dp],
 #world[data-active-axis=tp] [data-axis-ink=tp],
 #world[data-active-axis=pp] [data-axis-ink=pp]{opacity:1}
 @media(prefers-reduced-motion:no-preference){#world [data-axis-ink]{transition:opacity .12s ease-out}}
 :root[data-theme=light] #scene #world :is([data-relation=dp],[data-relation-leader=dp]){--axis-color:#655ec5}
 :root[data-theme=light] #scene #world :is([data-relation=tp],[data-relation-leader=tp]){--axis-color:#568e27}
 #scene #world [data-parallel-group] rect{fill:var(--tag-fill);stroke:none}
 #scene #world [data-parallel-group] text{fill:#000;font-weight:700}
`;
document.head.append(style);

// Hit-test continuous segments in world space, leaving pointer events on the
// original Rank faces for selection and dragging, even in the gaps between dots.
let axisSegments=[],axisTags=[];
function lightAxis(dim){
 if(dim===world.dataset.activeAxis)return;
 if(dim)world.dataset.activeAxis=dim;
 else delete world.dataset.activeAxis;
}
sceneNode.addEventListener('pointermove',e=>{
 if(e.buttons||e.pointerType==='touch'||!axisTags.length)return lightAxis();
 const cursor=new DOMPoint(e.clientX,e.clientY);
 for(const rect of axisTags){
  if(rect.isPointInFill(cursor.matrixTransform(rect.getScreenCTM().inverse())))
   return lightAxis(rect.parentNode.dataset.parallelGroup);
 }
 const matrix=world.getScreenCTM(),p=cursor.matrixTransform(matrix.inverse());
 let closest=7/matrix.a,dim;
 for(const {a,dx,dy,length2,axis} of axisSegments){
  const x=p.x-a.x,y=p.y-a.y;
  const t=Math.max(0,Math.min(1,(x*dx+y*dy)/length2));
  const d=Math.hypot(x-t*dx,y-t*dy);
  if(d<closest){closest=d;dim=axis}
 }
 lightAxis(dim);
});
for(const event of ['pointerleave','pointercancel','pointerdown'])sceneNode.addEventListener(event,()=>lightAxis());

// SVG sits above the WebGL canvas. Cut the nearer capacity silhouettes out
// of rear frames, surface values, labels and rulers in the same world space.
// Avoid a mask per object on sparse layouts by checking projected bounds.
function occludeOverlays(transforms){
 const defs=document.createElementNS(sceneNode.namespaceURI,'defs');
 const shapes=[];
 for(const node of world.querySelectorAll(':scope > [data-rank]')){
  const id=+node.dataset.rank,t=transforms.get(id);
  node.style.setProperty('--rank-tone',t.tone);
  const points=rankSilhouette(ranks[id]);
  shapes.push({node,id,points,i:shapes.length,left:points[4][0],right:points[1][0],
   top:points[0][1],bottom:points[3][1],covers:[]});
 }
 function mask(node,key,faces,local=''){
  const path=faces.map(f=>'M'+f.points.join('L')+'Z').join('');
  const id='rank-cover-'+key;
  const {x,y,width,height}=node.getBBox();
  const area=`x="${x-20}" y="${y-20}" width="${width+40}" height="${height+40}"`;
  defs.insertAdjacentHTML('beforeend',`<mask id="${id}" maskUnits="userSpaceOnUse" ${area}>
   <rect ${area} fill="white"/>
   <path d="${path}" transform="${local}" fill="black"/></mask>`);
  node.setAttribute('mask','url(#'+id+')');
 }
 const rulers=world.querySelector('.rank-rulers');
 if(rulers)mask(rulers,'axes',shapes);
 // Each axis lies on the outer edge of its row. An intervening box must
 // be closer along both fixed coordinates, not just overlap in projection.
 if(relationRank!==null){
  const origin=ranks[relationRank];
  const inFront={
   pp:r=>r.dp>origin.dp&&r.tp>origin.tp,
   tp:r=>r.dp>origin.dp&&r.pp>origin.pp,
   dp:r=>r.tp>origin.tp&&r.pp>origin.pp
  };
  for(const line of world.querySelectorAll('path[data-relation],path[data-relation-leader]')){
   const dim=line.dataset.relation||line.dataset.relationLeader;
   if(!inFront[dim])continue;
   const {x,y,width,height}=line.getBBox();
   const covers=shapes.filter(s=>s.left<x+width&&s.right>x&&s.top<y+height&&s.bottom>y&&inFront[dim](ranks[s.id]));
   if(covers.length)mask(line,dim+'-'+(line.dataset.from??'leader'),covers);
  }
 }
 const sorted=shapes.slice().sort((a,b)=>a.left-b.left);
 for(let i=0;i<sorted.length;i++){
  const a=sorted[i];
  for(let j=i+1;j<sorted.length&&sorted[j].left<a.right+2;j++){
   const b=sorted[j], [rear,front]=a.i<b.i?[a,b]:[b,a];
   if(front.bottom>=rear.top-32&&front.top<=rear.bottom+2)rear.covers.push(front);
  }
 }
 for(const {node,id,covers} of shapes){
  if(!covers.length)continue;
  const [x,y]=rankPosition(ranks[id]);
  mask(node,id,covers,`translate(440 0) scale(${1/RANK_SCALE}) translate(${-x} ${-y})`);
 }
 world.prepend(defs);
}

// In the Atlas, TP is the fast axis, then the DP lane (including CP),
// then PP. Drop the varying axis and number groups by their first Rank.
function groupNumber(dim,r){
 if(dim==='tp')return 1+r.pp*DP+r.dp;
 if(dim==='dp')return 1+r.pp*TP+r.tp;
 return 1+r.dp*TP+r.tp;
}

// The outer box has the same six projected corners as a single Rank.
// Use the extreme members so an axis can't end in a gap between rows.
function rackOutline(){
 const floor=TP*DP,top=worldSize-floor;
 return [top,worldSize-TP,floor-TP,floor-1,TP-1,top+TP-1]
  .map((id,i)=>rankSilhouette(ranks[id])[i]);
}
const maxTagScale=2.4;
// Clip the projected hull to the strip occupied by the tag. Measure the
// last intersection in the tag's own oblique basis.
function outerEdge(hull,x,y,ux,uy,vx,vy){
 const det=ux*vy-uy*vx;
 const half=13.5*maxTagScale;
 let edge=0;
 const points=hull.map(([a,b])=>[
   ((a-x)*vy-(b-y)*vx)/det, (ux*(b-y)-uy*(a-x))/det
 ]);
 let [s,t]=points.at(-1);
 for(const [u,v] of points){
  if(Math.abs(v)<=half)edge=Math.max(edge,u);
  for(const bound of [-half,half]){
   if((v-bound)*(t-bound)<0)edge=Math.max(edge,s+(u-s)*(bound-t)/(v-t));
  }
  s=u;t=v;
 }
 return edge;
}

function styleAxes(){
 axisSegments=[];axisTags=[];
 const tags=world.querySelectorAll('[data-parallel-group]');
 if(!tags.length)lightAxis();
 if(tags.length)world.append(tags[0].parentNode);
 const spatial=tags.length&&viewMode==='2.5D'&&rankLayout==='parallel';
 const hull=spatial?rackOutline():[];
 for(const tag of tags){
  const dim=tag.dataset.parallelGroup;
  tag.style.setProperty('--tag-fill',parallelColors[dim]);
  if(!['dp','tp','pp'].includes(dim)||relationRank===null)continue;
  const members=parallelMembers(dim,relationRank);
  const number=groupNumber(dim,ranks[relationRank]);
  const label={dp:'X · DP',tp:'Y · TP',pp:'Z · PP'}[dim]+' '+number;
  const desc=label+'，Rank '+members.join('、');
  tag.querySelector('text').textContent=label;
  tag.setAttribute('data-wb-tip',desc);
  tag.setAttribute('aria-label',desc);
  const halfWidth=41+(String(number).length-1)*4;
  const rect=tag.querySelector('rect');
  tag.dataset.axisInk=dim;
  axisTags.push(rect);
  rect.setAttribute('width',2*halfWidth);
  rect.setAttribute('x',-halfWidth);
  const leader=world.querySelector(`[data-relation-leader="${dim}"]`);
  if(!leader||!spatial)continue;
  const [a,b]=relationAnchor(members[0],dim),[x,y]=relationAnchor(members.at(-1),dim);
  const len=Math.hypot(x-a,y-b),ux=(x-a)/len,uy=(y-b)/len;
  // PP follows the vertical edge. Its short edge runs parallel to the
  // right wall of the cube, just like the Y axis seen from this camera.
  const [vx,vy]=dim==='pp'?[Math.sqrt(3)/2,-.5]:[0,1];
  const gap=outerEdge(hull,x,y,ux,uy,vx,vy)+28;
  const sign=dim==='tp'?-1:1;
  tag.setAttribute('transform',`matrix(${sign*ux} ${sign*uy} ${vx} ${vy} ${x+ux*gap} ${y+uy*gap})`);
  // Grow away from the inner edge so zooming out never pushes a tag
  // back onto the outermost Rank.
  for(const el of tag.querySelectorAll('rect,text')){
   el.setAttribute('transform',`translate(${sign*halfWidth} 0)`);
  }
  leader.setAttribute('d',`M${x} ${y} L${x+ux*(gap+4)} ${y+uy*(gap+4)}`);
 }
 for(const line of world.querySelectorAll('path[data-relation],path[data-relation-leader]')){
  const axis=line.dataset.relation||line.dataset.relationLeader;
  if(!['dp','tp','pp'].includes(axis)||!axisTags.length)continue;
  line.dataset.axisInk=axis;
  const a=line.getPointAtLength(0),b=line.getPointAtLength(line.getTotalLength());
  const dx=b.x-a.x,dy=b.y-a.y,length2=dx*dx+dy*dy;
  if(length2)axisSegments.push({a,dx,dy,length2,axis});
 }
 const marker=world.querySelector('#relation-arrow');
 if(marker){
  marker.setAttribute('viewBox','0 0 7 7');
  marker.setAttribute('markerWidth','4.5');
  marker.setAttribute('markerHeight','4.5');
 }
}

// One transform per actual HBM block. Columns come from the Pattern's P(),
// including its depth axis and configured aspect ratio. Project in world units,
// then apply the same world-to-screen matrix as the original SVG hit targets.
// Shading uses the actual HBM volume in units of one Rank width. Only
// projection and painter order use the SVG coordinate system.
const vertexShader=`
attribute vec4 ink;
attribute vec4 state;
attribute vec3 origin,extent;
attribute float clearance;
uniform vec4 camera2d;
uniform vec2 viewport;
varying vec3 N, pos, point3;
varying vec4 band;
varying float emitting,tone;
varying float level,headroom;
void main(){
 vec4 p=instanceMatrix*vec4(position,1.);
 vec2 xy=p.xy*camera2d.xy+camera2d.zw;
 gl_Position=vec4(xy/viewport*vec2(2.,-2.)+vec2(-1.,1.),p.z,1.);
 N=normal; pos=position+.5; band=ink; emitting=state.x; tone=state.w;
 point3=origin+pos*extent;
 level=state.y+state.z*pos.z;
 headroom=clearance+(1.-pos.z)*extent.z;
}`;

// A single rectangular emitter. The outer lip, its bloom and the incident
// light all reference the same animated origin. No light on deselection.
const emission=`
uniform vec3 pigment;
uniform vec2 baseSize;
uniform float power;
vec3 lamp(float u){
 // One sweep across both faces. The seam at the front corner is cyan.
 vec3 violet=vec3(.71,.34,1.);
 vec3 blue=vec3(.26,.48,1.);
 vec3 cyan=vec3(.07,.9,1.);
 vec3 mint=vec3(.05,1.,.67);
 vec3 c=mix(violet,blue,smoothstep(-.91,-.37,u));
 c=mix(c,cyan,smoothstep(-.5,.06,u));
 c=mix(c,mint,smoothstep(-.03,.43,u));
 return mix(c,pigment,smoothstep(.31,.94,u));
}`;
const fragmentShader=`
varying vec3 N,pos,point3;
varying vec4 band;
varying float emitting,tone;
varying float level,headroom;
uniform vec3 source;
${emission}
vec3 incident(){
 vec3 flux=vec3(0.);
 // Integrate the footprint with four area samples, including angle of
 // incidence, natural falloff and a short range in the rack.
 for(int i=0;i<4;i++){
  vec2 corner=vec2((i==0||i==2)?-1.:1.,i<2?-1.:1.);
  vec3 ray=source+vec3(corner*baseSize*.32,0.)-point3;
  float r2=dot(ray,ray);
  vec3 L=ray*inversesqrt(max(r2,.0001));
  float diffuse=max(0.,dot(N,L));
  float spread=exp(-.085*r2)/(1.+.23*r2);
  // A broad diffuse response keeps the emitter local without a specular spot.
  float lateral=length(ray-N*dot(ray,N));
  float lobe=exp(-1.7*lateral*lateral);
  // A source behind a glass Rank is visible along the nearest exposed
  // corner, without lighting the entire outward-facing wall.
  vec2 through=max(-L.xy,vec2(0.))*exp(-6.*pos.xy);
  float transmission=dot(through,vec2(.62))*(.28+.72*lobe);
  flux+=lamp(L.y-L.x)*spread*(diffuse*(.26+.85*lobe)+transmission+.015);
 }
 return power*flux*.52;
}
void main(){
 if(dot(N,vec3(1.))<0.)discard;
 // A matte backing behind the memory slices closes the gaps between them.
 // It also occludes rear emitters along the narrow capacity margin.
 if(band.a < -1.5){
   gl_FragColor=vec4(vec3(.085,.09,.10)*tone,1.);
   return;
 }
 bool shell=band.a<0.;

 float z=level;
 // Broad light from the upper left. The +Y wall receives the key,
 // the +Z lid receives soft fill, and +X stays in ambient shadow.
 float key=max(0.,dot(N,normalize(vec3(-.28,.92,.41))));
 float cover=exp(-headroom*18.);
 float occlusion=1.-cover*(.21+.36*N.z);
 float diffuse=.147+.215*key+.021*z+.018*N.z*(pos.y-pos.x);
 vec3 graphite=vec3(.986,.995,1.012)*diffuse*occlusion;
 vec3 light=emitting>.5?vec3(0.):incident();
 vec3 glow=lamp(pos.x-pos.y);
 vec3 color;
 float alpha=1.;
 if(shell){
   // Only the active emitter is luminous. The capacity shell has no rim light.
   // End the luminous lip before the weight slice. Only the outer
   // footprint may carry the spectral gradient.
   float lip=emitting*power*(1.-smoothstep(0.,.016,z));
   color=graphite+light;
   alpha=(.04+.035*key)*(1.-emitting);
   color=mix(color,glow*1.12+.055,lip);
   alpha=mix(alpha,1.,lip);
 }else{
   // Use the Pattern's original sRGB palette. A scalar per face keeps
   // category saturation and hue independent from the source below.
   float chroma=max(band.r,max(band.g,band.b))-min(band.r,min(band.g,band.b));
   float vivid=smoothstep(.02,.14,chroma);
   float shade=mix(dot(N,vec3(.59,1.06,.86)),dot(N,vec3(.84,1.,.93)),vivid);
   vec3 tinted=band.rgb*shade*mix(occlusion,1.,.84*vivid);
   color=mix(graphite,tinted,band.a);
   // Fine object-space grain fades out as its footprint becomes subpixel.
   vec3 cell=point3*164.;
   vec3 seed=fract(floor(cell)*vec3(.1031,.1030,.0973));
   seed+=dot(seed,seed.yzx+33.33);
   float grain=fract((seed.x+seed.y)*seed.z)-.5;
   color+=.012*grain*(1.-smoothstep(.55,1.4,length(fwidth(cell))));
   color+=light*(1.-.56*color);
 }
 gl_FragColor=vec4(color*tone,alpha);
}`;

// Bloom is bounded to the projected base. Depth testing keeps the glow
// behind foreground ranks. No full-screen filter or UI shadow.
function createBloom(uniforms){
 const material=new T.ShaderMaterial({
  uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`
   uniform vec4 camera2d,baseProjection;
   uniform vec2 viewport,baseSize;
   varying vec2 q;
   void main(){
    q=vec2(position.x,-position.y)*(baseSize.x+baseSize.y+1.75);
    vec2 p=baseProjection.xy+q*baseProjection.z;
    vec2 xy=p*camera2d.xy+camera2d.zw;
    gl_Position=vec4(xy/viewport*vec2(2.,-2.)+vec2(-1.,1.),baseProjection.w,1.);
   }`,
  fragmentShader:`
   varying vec2 q;
   ${emission}
   float segment(vec2 p,vec2 dir){
    return length(p-dir*clamp(dot(p,dir)/dot(dir,dir),0.,1.));
   }
   void main(){
    vec2 x=baseSize.x*vec2(.8660254,.5),y=baseSize.y*vec2(-.8660254,.5);
    vec2 v=q-.5*(x+y);
    float d=min(segment(v,-x),segment(v,-y));
    float along=clamp(v.x/(v.x<0.?-y.x:x.x),-1.,1.);
    // Small hot core and a wider, soft falloff under the selected Rank.
    float halo=.60*exp(-d*19.)+.46*exp(-d*3.8)+.125*exp(-d*1.65);
    gl_FragColor=vec4(lamp(along),min(1.,halo)*power);
   }`
 });
 const plane=new T.Mesh(new T.PlaneGeometry(1,1),material);
 plane.renderOrder=2;plane.frustumCulled=false;
 return plane;
}

function createRenderer(){
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
 const camera=new T.Camera(),scene=new T.Scene();
 const uniforms={camera2d:{value:new T.Vector4()},viewport:{value:new T.Vector2()},pigment:{value:new T.Vector3(...stackDefaults.pigment)},
  source:{value:new T.Vector3()},baseSize:{value:new T.Vector2()},power:{value:0},baseProjection:{value:new T.Vector4()}};
 const bloom=createBloom(uniforms);scene.add(bloom);
 function batch(shell){
  const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.DoubleSide,
   transparent:shell,depthWrite:!shell,forceSinglePass:true});
  let mesh;
  return (boxes,transforms)=>{
   if(!mesh||mesh.instanceMatrix.count<boxes.length){
    if(mesh){scene.remove(mesh);mesh.geometry.dispose();mesh.dispose()}
    const size=Math.max(boxes.length*2,16),geometry=new T.BoxGeometry(1,1,1);
    for(const [attr,n] of Object.entries({ink:4,state:4,origin:3,extent:3,clearance:1}))
     geometry.setAttribute(attr,new T.InstancedBufferAttribute(new Float32Array(size*n),n));
    mesh=new T.InstancedMesh(geometry,material,size);
    mesh.frustumCulled=false;scene.add(mesh);
   }
   const {ink,state,origin,extent,clearance}=mesh.geometry.attributes;
   const sy=rankRatio[1]/rankRatio[0]/155,sz=rankRatio[2]/rankRatio[0]/(HBM*6.7);
   mesh.count=boxes.length;
   boxes.forEach(([id,x,y,z,w,d,h,color],i)=>{
    const backing=color===null;
    const {basis,sourceRank,tint,xyz,tone,backDepth}=transforms.get(id);
    origin.setXYZ(i,xyz.x+x/245,xyz.y+y*sy,xyz.z+z*sz);
    extent.setXYZ(i,w/245,d*sy,h*sz);
    // Native memory blocks arrive bottom to top. Use the true gap to the
    // next band to shade the recessed top faces and the wall under each lip.
    const above=boxes[i+1];
    clearance.setX(i,above?.[0]===id ? Math.max(0,above[3]-z-h)*sz : 2);
    const matrix=new T.Matrix4().makeScale(w,d,h).setPosition(x+w/2,y+d/2,z+h/2);
    matrix.premultiply(basis);
    if(backing){
     const m=matrix.elements;
     m[2]=m[6]=m[10]=0;
     m[14]=backDepth;
    }
    mesh.setMatrixAt(i,matrix);
    const rgb=new T.Color().setStyle(color??'#000').convertLinearToSRGB();
    ink.setXYZW(i,rgb.r,rgb.g,rgb.b,backing?-2:shell?-1:tint);
    state.setXYZW(i,sourceRank,z/(HBM*6.7),h/(HBM*6.7),tone);
   });
   mesh.instanceMatrix.needsUpdate=ink.needsUpdate=state.needsUpdate=origin.needsUpdate=extent.needsUpdate=clearance.needsUpdate=true;
  };
 }
 const bodies=batch(false),glass=batch(true);
 function paint(){
  if(canvas.hidden||!sceneNode.classList.contains('lit'))return;
  const m=world.getScreenCTM(),w=canvas.clientWidth,h=canvas.clientHeight;
  if(!m||!w||!h)return;
  if(w!==uniforms.viewport.value.x||h!==uniforms.viewport.value.y){
   renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(w,h,false);
   uniforms.viewport.value.set(w,h);
  }
  uniforms.camera2d.value.set(m.a,m.d,m.e,m.f);
  // Keep small tags readable when the rack is fitted to the viewport.
  const labelScale=Math.min(maxTagScale,Math.max(1,11/(13*m.a)));
  for(const tag of world.querySelectorAll('[data-parallel-group]')){
   const offset=(tag.dataset.parallelGroup==='tp'?-1:1)*tag.querySelector('rect').width.baseVal.value/2;
   for(const el of tag.querySelectorAll('rect,text')){
    el.setAttribute('transform',`scale(${labelScale}) translate(${offset} 0)`);
   }
  }
  renderer.render(scene,camera);
 }
 new MutationObserver(paint).observe(world,{attributes:true,attributeFilter:['transform']});
 new ResizeObserver(paint).observe(sceneNode);
 return blocks=>{
  const shells=[],transforms=new Map();
  const order=rankPaintOrder(),height=HBM*6.7;
  const [ox,oy]=P(0,0,0),dx=P(245,0,0),dy=P(0,155,0),dz=P(0,0,height);
  const scale=RANK_SCALE,depth=1.8/order.length;
  const members=parallelFocus()?.members,shape=rackShape();
  const [gridX,gridY]=rankPosition(ranks[0]);
  let nearest=-Infinity,farthest=Infinity;
  const baseSize=uniforms.baseSize.value.set(1,rankRatio[1]/rankRatio[0]);
  bloom.visible=relationRank!==null&&!!ranks[relationRank];
  uniforms.power.value=bloom.visible?1:0;
  order.forEach((r,i)=>{
   const [x,y]=rankPosition(r);
   const basis=new T.Matrix4().set(
    (dx[0]-ox)*scale/245,(dy[0]-ox)*scale/155,0,x+(ox-440)*scale,
    (dx[1]-oy)*scale/245,(dy[1]-oy)*scale/155,(dz[1]-oy)*scale/height,y+oy*scale,
    -depth/980,-depth/620,-depth/(height*4),.9-i*depth,0,0,0,1);
   // Recover the physical coordinates from the Pattern's unchanged grid.
   const floor=r.pp*rankSpacing.z+Math.floor(r.pp/shape.pp)*180;
   const halfSum=(y-gridY)/scale+floor,halfDifference=(x-gridX)/(Math.sqrt(3)*scale);
   const xyz=new T.Vector3(halfSum+halfDifference,halfSum-halfDifference,floor).divideScalar(245);
   const sourceRank=Number(r.id===relationRank);
   if(sourceRank){
    uniforms.source.value.set(xyz.x+.5,xyz.y+baseSize.y/2,xyz.z);
    const center=new T.Vector3(122.5,77.5,0).applyMatrix4(basis);
    uniforms.baseProjection.value.set(center.x,center.y,245*scale,.9-i*depth);
   }
   // The isometric camera looks along -(1,1,1). All boxes share the
   // same dimensions, so the offset to their centers cancels. Normalise
   // across the whole rack, independent of zoom, pan and painter order.
   const towardCamera=xyz.x+xyz.y+xyz.z;
   nearest=Math.max(nearest,towardCamera);
   farthest=Math.min(farthest,towardCamera);
   transforms.set(r.id,{basis,sourceRank,xyz,towardCamera,backDepth:.9-(i-.1)*depth,
    tint:sourceRank ? 1 : members?.has(r.id) ? .11 : 0});
   shells.push([r.id,0,0,0,245,155,height,'#000']);
  });
  const span=nearest-farthest;
  for(const t of transforms.values()){
   const distance=span>0?(nearest-t.towardCamera)/span:0;
   t.tone=t.sourceRank ? 1 : 1.06-.56*distance;
  }
  occludeOverlays(transforms);
  for(const r of order)blocks.push([r.id,0,0,0,245,155,height,null]);
  bodies(blocks,transforms);glass(shells,transforms);paint();
 };
}

function install(draw){
 const native={render,block,transform};
 let capture=null,available=true;
 const active=()=>available&&scope==='all'&&mode==='explode'&&rankLayout==='parallel'&&document.body.dataset.layout==='space'&&viewMode==='2.5D';
 // Reserve space for any group at fit, independent of the selection.
 // Use the host's pan/zoom and the same SVG matrix for painting and picking.
 transform=function(){
  native.transform();
  if(!active())return;
  const camera=world.transform.baseVal,screen=sceneNode.getScreenCTM();
  if(!screen||!screen.a||camera.numberOfItems!==3)return;
  const [top,right,,bottom,left]=rackOutline();
  const w=sceneNode.clientWidth,h=sceneNode.clientHeight;
  // Leave the side legend and the upper/lower controls clear at 100%.
  const roomX=Math.max(w*.55,w-404),roomY=Math.max(h*.48,h-344);
  const fit=Math.min(camera.getItem(1).matrix.a/zoom,
   roomX/(screen.a*(right[0]-left[0])),roomY/(screen.d*(bottom[1]-top[1])));
  const cy=(h/2+14-screen.f)/screen.d;
  camera.getItem(0).setTranslate(700+pan[0],cy+pan[1]);
  camera.getItem(1).setScale(zoom*fit,zoom*fit);
  camera.getItem(2).setTranslate(-(right[0]+left[0])/2,-(top[1]+bottom[1])/2);
 };
 block=(...args)=>{
  if(capture)capture.push([renderRank,...args]);
  return native.block(...args);
 };
 // Selection changes material only. The Pattern owns the complete camera,
 // hit targets, axes, relation endpoints and Rank positions.
 render=function(...args){
  const blocks=active()?[]:null;
  capture=blocks;
  let result;
  try{result=native.render(...args)}finally{capture=null}
  const lit=!!blocks?.length;
  canvas.hidden=!lit;
  sceneNode.classList.toggle('lit',lit);
  styleAxes();
  if(lit){
   // Keep values on their own layer. Use the next column for thin adjacent
   // bands instead of drawing both values on the same baseline.
   const lanes=[Infinity,Infinity,Infinity];
   for(const text of world.querySelectorAll('.rank-focus-selected .surface-value text')){
    const name=text.parentElement.getAttribute('aria-label');
    if(cats.slice(0,4).some(c=>name?.startsWith(c.name+' ')))text.style.fill='#10111a';
    // Keep the free-capacity value clear of the darker right face.
    if(name?.startsWith(cats.at(-1).name+' ')){
     text.style.fill='#111318';
     text.setAttribute('y',-14);
    }
    const m=text.transform.baseVal.getItem(0).matrix;
    const level=m.f+m.e/Math.sqrt(3);
    let lane=lanes.findIndex(y=>Math.abs(y-level)>20);
    if(lane<0)lane=0;
    text.setAttribute('x',5+lane*73);
    lanes[lane]=level;
   }
   draw(blocks);
  }
  return result;
 };
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();available=false;render()});
 canvas.addEventListener('webglcontextrestored',()=>{available=true;render()});
}

// Pattern-owned configuration and ledger, 16 ranks below the 64 GB limit.
if(RankWorkbench.applyConfig({tp:2,pp:2,dp:4,ep:4,layers:12})){
 playing=false;simTime=0;
 relationRank=selectedRank=5;
 pan=[0,0];
 cameras.all={zoom,pan:[...pan]};
 try{install(createRenderer())}catch(error){canvas.hidden=true;console.warn('Native Rank fallback',error)}
 render();
}
installLiveSettings();
