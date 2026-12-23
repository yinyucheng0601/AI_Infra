// Fixed volumes with an isometric default. Position is a physical XYZ corner in scene units.
// Selection affects light and material only. The host owns picking and camera.
import * as T from '../atlas-950-explorer/dist/vendor/three.module.js';

const cos30=Math.sqrt(3)/2;
export const boxDefaults=Object.freeze({
 axes:Object.freeze([cos30,.5,-cos30,.5]),
 scale:100,offset:Object.freeze([0,0]),pigment:Object.freeze([.81,1,.015]),
 power:1,fade:.56
});
const unit=[1,1,1],zero=[0,0,0];
function project([x,y,z],scale,[u,v],[a,b,c,d]){
 return [u+(a*x+c*y)*scale,v+(b*x+d*y-z)*scale];
}

// Optional anchor aligns the back bottom corner with an existing SVG layout.
export function projectBox({position,size=unit,anchor},{scale=boxDefaults.scale,offset=boxDefaults.offset,axes=boxDefaults.axes}={}){
 const base=anchor??project(position,scale,offset,axes);
 const [w,d,h]=size;
 const at=(x,y,z)=>project([x,y,z],scale,base,axes);
 const outline=[at(0,0,h),at(w,0,h),at(w,0,0),at(w,d,0),at(0,d,0),at(0,d,h)];
 const front=at(w,d,h);
 return {base,outline,front,
  path:'M'+outline.join('L')+'Z',
  edges:'M'+outline[5]+'L'+front+'L'+outline[1]+'M'+front+'L'+outline[3]};
}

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
// light all reference the same origin. No light on deselection.
const emission=`
uniform vec4 planeAxes;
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
  // A source behind a glass box is visible along the nearest exposed
  // corner, without lighting the entire outward-facing wall.
  vec2 through=max(-L.xy,vec2(0.))*exp(-6.*pos.xy);
  float transmission=dot(through,vec2(.62))*(.28+.72*lobe);
  flux+=lamp(L.y-L.x)*spread*(diffuse*(.26+.85*lobe)+transmission+.015);
 }
 return power*flux*.52;
}
void main(){
 if(dot(N,vec3(1.))<0.)discard;
 // A matte backing behind the slices closes the gaps between them.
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
   // End the luminous lip before the first slice. Only the outer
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
// behind foreground boxes. No full-screen filter or UI shadow.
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
    vec2 x=baseSize.x*planeAxes.xy,y=baseSize.y*planeAxes.zw;
    vec2 v=q-.5*(x+y);
    float d=min(segment(v,-x),segment(v,-y));
    float along=clamp(v.x/max(.0001,v.x<0.?-y.x:x.x),-1.,1.);
    // Small hot core and a wider, soft falloff under the selected box.
    float halo=.60*exp(-d*19.)+.46*exp(-d*3.8)+.125*exp(-d*1.65);
    gl_FragColor=vec4(lamp(along),min(1.,halo)*power);
   }`
 });
 const plane=new T.Mesh(new T.PlaneGeometry(1,1),material);
 plane.renderOrder=2;plane.frustumCulled=false;
 return plane;
}

export function createBox3D({canvas,world,scale=boxDefaults.scale,offset=boxDefaults.offset,axes=boxDefaults.axes,onCamera,onAvailability}){
 if(!canvas||!world?.getScreenCTM||!Number.isFinite(scale)||scale<=0)
  throw new TypeError('Box3D requires a canvas, an SVG camera and a positive scale');
 if(axes?.length!==4||!axes.every(Number.isFinite)||axes[0]<=0||axes[1]<=0||axes[2]>=0||axes[3]<=0)
  throw new RangeError('Box3D axes must point down-right and down-left');
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
 const camera=new T.Camera(),scene=new T.Scene();
 const uniforms={planeAxes:{value:new T.Vector4(...axes)},camera2d:{value:new T.Vector4()},viewport:{value:new T.Vector2()},pigment:{value:new T.Vector3(...boxDefaults.pigment)},
  source:{value:new T.Vector3()},baseSize:{value:new T.Vector2()},power:{value:0},baseProjection:{value:new T.Vector4()}};
 const bloom=createBloom(uniforms);scene.add(bloom);
 function batch(shell){
  const material=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.DoubleSide,
   transparent:shell,depthWrite:!shell,forceSinglePass:true});
  let mesh;
  function write(boxes,transforms){
   if(!mesh||mesh.instanceMatrix.count<boxes.length){
    if(mesh){scene.remove(mesh);mesh.geometry.dispose();mesh.dispose()}
    const size=Math.max(boxes.length*2,16),geometry=new T.BoxGeometry(1,1,1);
    for(const [attr,n] of Object.entries({ink:4,state:4,origin:3,extent:3,clearance:1}))
     geometry.setAttribute(attr,new T.InstancedBufferAttribute(new Float32Array(size*n),n));
    mesh=new T.InstancedMesh(geometry,material,size);
    mesh.frustumCulled=false;scene.add(mesh);
   }
   const {ink,state,origin,extent,clearance}=mesh.geometry.attributes;
   mesh.count=boxes.length;
   boxes.forEach(({item,part,backing},i)=>{
    const {position,size=unit}=item;
    const {basis,emitting,tint,tone,backDepth}=transforms.get(item.id);
    const [x,y,z]=part?.offset??zero,[w,d,h]=part?.size??unit;
    origin.setXYZ(i,position[0]+x*size[0],position[1]+y*size[1],position[2]+z*size[2]);
    extent.setXYZ(i,w*size[0],d*size[1],h*size[2]);
    const above=boxes[i+1];
    // Adjacent cells with the same base do not cover each other's lids.
    const base=above?.item===item?above.part?.offset?.[2]:undefined;
    const gap=base>z?base-z-h:null;
    clearance.setX(i,gap===null?2:Math.max(0,gap)*size[2]);
    const matrix=new T.Matrix4().makeScale(w,d,h).setPosition(x+w/2,y+d/2,z+h/2);
    matrix.premultiply(basis);
    if(backing){
     const m=matrix.elements;
     m[2]=m[6]=m[10]=0;
     m[14]=backDepth;
    }
    mesh.setMatrixAt(i,matrix);
    const rgb=new T.Color().setStyle(part?.color??'#888888').convertLinearToSRGB();
    ink.setXYZW(i,rgb.r,rgb.g,rgb.b,backing?-2:shell?-1:tint);
    state.setXYZW(i,emitting,z,h,tone);
   });
   mesh.instanceMatrix.needsUpdate=ink.needsUpdate=state.needsUpdate=origin.needsUpdate=extent.needsUpdate=clearance.needsUpdate=true;
  }
  return {write,dispose(){
   mesh?.geometry.dispose();mesh?.dispose();material.dispose();
  }};
 }
 const bodies=batch(false),glass=batch(true);
 let disposed=false,lost=false;
 function render(){
  if(disposed||lost||canvas.hidden)return;
  const m=world.getScreenCTM(),w=canvas.clientWidth,h=canvas.clientHeight;
  if(!m||!w||!h)return;
  const ratio=Math.min(devicePixelRatio,2);
  if(w!==uniforms.viewport.value.x||h!==uniforms.viewport.value.y||renderer.getPixelRatio()!==ratio){
   renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);
   uniforms.viewport.value.set(w,h);
  }
  const rect=canvas.getBoundingClientRect();
  uniforms.camera2d.value.set(m.a,m.d,m.e-rect.left,m.f-rect.top);
  onCamera?.(m);
  renderer.render(scene,camera);
 }

 // The host supplies painter order (far to near), independent of light falloff.
 function update({items,selection=null,power=boxDefaults.power,fade=boxDefaults.fade,pigment=boxDefaults.pigment}){
  if(disposed)return;
  if(!Array.isArray(items)||!Number.isFinite(power)||power<0||!(fade>=0&&fade<=1))
   throw new RangeError('Expected items, non-negative light power and fade in [0,1]');
  const transforms=new Map(),blocks=[],shells=[];
  const depth=1.8/Math.max(1,items.length);
  let nearest=-Infinity,farthest=Infinity;
  uniforms.pigment.value.set(...pigment);
  bloom.visible=false;
  uniforms.power.value=0;
  items.forEach((item,i)=>{
   const {id,position,size=unit,anchor,parts=[{color:item.color}]}=item;
   if(id==null||transforms.has(id))throw new TypeError('Box IDs must be unique and non-null');
   if(position?.length!==3||!position.every(Number.isFinite)||size.length!==3||!size.every(x=>Number.isFinite(x)&&x>0))
    throw new RangeError('Box position and positive size must be XYZ triples');
   const [x,y]=anchor??project(position,scale,offset,axes);
   const [w,d,h]=size;
   const layer=.9-i*depth;
   const basis=new T.Matrix4().set(
    axes[0]*w*scale,axes[2]*d*scale,0,x,
    axes[1]*w*scale,axes[3]*d*scale,-h*scale,y,
    -depth/4,-depth/4,-depth/4,layer,0,0,0,1);
   const emitting=Number(id===selection);
   if(emitting){
    const [u,v,z]=position;
    bloom.visible=power>0;
    uniforms.power.value=power;
    uniforms.source.value.set(u+w/2,v+d/2,z);
    uniforms.baseSize.value.set(w,d);
    const center=new T.Vector3(.5,.5,0).applyMatrix4(basis);
    uniforms.baseProjection.value.set(center.x,center.y,scale,layer);
   }
   const towardCamera=position[0]+position[1]+position[2]+(w+d+h)/2;
   nearest=Math.max(nearest,towardCamera);
   farthest=Math.min(farthest,towardCamera);
   transforms.set(id,{basis,emitting,towardCamera,backDepth:Math.min(.99,layer+.1*depth),
    tint:emitting?1:(item.tint??0)});
   for(const part of parts)blocks.push({item,part});
   shells.push({item});
  });
  const span=nearest-farthest;
  const tones=new Map();
  for(const [id,t] of transforms){
   const distance=span>0?(nearest-t.towardCamera)/span:0;
   t.tone=t.emitting?1:1.06-fade*distance;
   tones.set(id,t.tone);
  }
  for(const item of items)blocks.push({item,backing:true});
  bodies.write(blocks,transforms);glass.write(shells,transforms);
  render();
  return tones;
 }

 const cameraObserver=new MutationObserver(render),resize=new ResizeObserver(render);
 cameraObserver.observe(world,{attributes:true,attributeFilter:['transform','viewBox']});
 if(world.ownerSVGElement)cameraObserver.observe(world.ownerSVGElement,{attributes:true,attributeFilter:['viewBox']});
 resize.observe(canvas);
 function onLoss(event){event.preventDefault();lost=true;onAvailability?.(false)}
 function onRestore(){lost=false;onAvailability?.(true);render()}
 canvas.addEventListener('webglcontextlost',onLoss);
 canvas.addEventListener('webglcontextrestored',onRestore);
 return {update,render,dispose(){
  if(disposed)return;
  disposed=true;cameraObserver.disconnect();resize.disconnect();
  canvas.removeEventListener('webglcontextlost',onLoss);
  canvas.removeEventListener('webglcontextrestored',onRestore);
  bodies.dispose();glass.dispose();bloom.geometry.dispose();bloom.material.dispose();
  scene.clear();renderer.dispose();
 }};
}
