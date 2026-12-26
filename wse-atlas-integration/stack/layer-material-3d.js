// The front surface lives at z=0 in the same coordinate space as LayerStackFace.
// Four rounded corner arcs swept along a bevel profile, with smooth edge normals.
import * as T from './vendor/three.module.js';

function slab(width,height) {
  const positions=[], normals=[], indices=[], radius=19, bevel=2.3, thickness=9;
  const arcSteps=12, ringSize=4*(arcSteps+1);
  function ring(angle,centerZ) {
    const c=Math.cos(angle), s=Math.sin(angle);
    const r=radius-bevel+bevel*c;
    for(let corner=0;corner<4;corner++){
      const cx=corner===0||corner===3?width-radius:radius;
      const cy=corner<2?-radius:-height+radius;
      for(let k=0;k<=arcSteps;k++){
        const theta=(corner+k/arcSteps)*Math.PI/2;
        const nx=Math.cos(theta), ny=Math.sin(theta);
        positions.push(cx+r*nx,cy+r*ny,centerZ+bevel*s);
        normals.push(c*nx,c*ny,s);
      }
    }
  }
  for(let k=0;k<=6;k++)ring(Math.PI/2-k*Math.PI/12,-bevel);
  for(let k=0;k<=6;k++)ring(-k*Math.PI/12,-thickness+bevel);
  const back=positions.length/3-ringSize;
  for(let i=1;i<ringSize-1;i++)indices.push(0,i,i+1,back,back+i+1,back+i);
  for(let start=0;start<back;start+=ringSize){
    for(let i=0;i<ringSize;i++){
      const a=start+i,b=start+(i+1)%ringSize;
      indices.push(a,a+ringSize,b,b,a+ringSize,b+ringSize);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geo.setIndex(indices);
  return geo;
}

const vertexShader=`
varying vec3 N;
varying vec2 uvFace;
uniform vec2 size;
void main(){
  N=normal;
  uvFace=position.xy*vec2(1.,-1.)/size;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
// Light response in surface coordinates. Geometry stays with each renderer.
export const stackLight=`
float bell(float x){return exp(-x*x);}
vec3 stackFinish(vec2 uvFace, float offset, float raised, float preview, float detail, vec3 pigment){
  float x=uvFace.x, y=uvFace.y;
  float d=abs(offset);
  // Broad strip lights in the brushed dark finish. The lower spill is asymmetric
  // because the backs and faces on opposite sides see different parts of the key.
  float studio=0.025+0.055*bell((x-.76)*2.3)+.052*bell((y-.03)*3.1);
  studio+=.22*smoothstep(.12,1.,x)*bell(y*2.4);
  vec3 dark=vec3(.87,.88,.93)*studio;
  vec3 mint=vec3(.01,.98,.82);
  vec3 bounce=offset<0.?mint:pigment;
  float light=exp(-.44*max(d-1.,0.)-.045*max(d-1.,0.)*max(d-1.,0.));
  float pool=bell(1.7*(x-.32))*bell(1.85*(y-1.02));
  vec3 hue=mix(bounce,offset<0.?pigment:mint,smoothstep(1.,3.5,d)*.66);
  dark+=light*(hue*pool*1.12+pigment*.18*bell(2.9*(y-.38)));
  dark+=preview*vec3(.14,.15,.13);
  float t=smoothstep(.01,.89,y+.22*(x-.45));
  vec3 silver=vec3(.52,.52,.54)+.13*x;
  vec3 face=mix(silver,pigment,t)*(.88+.14*x);
  face+=vec3(.105,.11,.06)*bell((x-.84)*3.2)*bell((y-.62)*2.1);
  // Keep light off the diagram, with a single reflection on the lower right.
  vec3 graphite=vec3(.083,.088,.09)+.095*face;
  graphite+=pigment*(.44*pow(x,4.)*smoothstep(.18,1.,y)+.26*smoothstep(.86,1.04,y));
  // Reduce reflected light below the tensor rows without dulling the lit edges.
  float printArea=bell(2.1*(x-.52))*smoothstep(.08,.48,y)*(1.-smoothstep(.81,.98,y));
  face=mix(face*(1.-.36*printArea),graphite,detail);
  return mix(dark,face,raised);
}`;

const fragmentShader=`
varying vec3 N;
varying vec2 uvFace;
uniform float offset, raised, preview, detail, side;
uniform vec3 pigment, family;
uniform float dim, daylight;
${stackLight}
void main(){
  vec3 n=normalize(N);
  float y=uvFace.y;
  vec3 color=stackFinish(uvFace,offset,raised,preview,detail,pigment);
  // Two narrow softboxes catch the rounded top and bottom lips.
  float rim=1.-smoothstep(.72,.999,n.z);
  float glint=pow(max(0.,dot(n,normalize(vec3(-.72,.43,.55)))),18.);
  float baseGlint=pow(max(0.,dot(n,normalize(vec3(-.58,-.59,.56)))),12.);
  vec3 metal=vec3(.072,.068,.081)+.1*color;
  metal+=vec3(.41,.33,.42)*bell(y*5.)*max(-n.x,0.);
  metal+=vec3(.52,.58,.56)*bell((1.-y)*7.)*max(-n.x,0.);
  metal+=vec3(.31,.28,.33)*bell((n.z-.68)*5.)*(.3+.7*bell(y*3.));
  metal+=vec3(.85,.78,.84)*glint+vec3(.97,1.,.94)*baseGlint;
  metal+=.46*pow(max(0.,dot(n,normalize(vec3(.18,.73,.65)))),24.);
  metal+=raised*mix(vec3(.34),pigment,.65)*(.38+max(0.,-n.y));
  float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
  float idle=smoothstep(3.,6.,abs(offset));
  float foot=idle*bell((1.-y)*8.)*bell((uvFace.x-.14)*2.5);
  if(daylight>.5){
    // Silver plates reflect the same bottom lights. Tint instead of adding to white.
    float x=uvFace.x;
    vec3 silver=vec3(.87,.89,.92)+.085*bell(y*3.)+.04*x;
    silver-=.12*smoothstep(.03,.29,x)*(1.-.6*y);
    silver=mix(silver,family,.4*foot);
    float pool=exp(-.58*max(abs(offset)-1.,0.))*bell(1.8*(x-.32))*bell(2.*(y-1.));
    silver=mix(silver,offset<0.?vec3(.02,.93,.8):pigment,.88*pool);
    silver+=preview*.068;
    vec3 selected=mix(vec3(.96,.97,.99),pigment,smoothstep(.06,.96,y+.14*(x-.4)));
    color=mix(silver,selected,raised);
    metal=vec3(.47,.51,.57)+.16*color+.14*bell(y*5.)+.39*(glint+baseGlint);
    metal+=.16*bell((n.z-.68)*5.)+.12*raised*pigment;
  }
  color=mix(color,metal,rim*(1.-side*.75));
  color+=family*foot*.22*(1.-daylight);
  gl_FragColor=vec4(mix(color,vec3(mix(.06,.965,daylight)),dim)+grain*.013,1.);
}`;

export function createStack(canvas,width,height,count){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  const depthStep=width+10, cameraZ=count*depthStep;
  const camera=new T.OrthographicCamera(0,1,1,0,1,cameraZ+depthStep);
  camera.position.z=cameraZ;
  const scene=new T.Scene(), geo=slab(width,height);
  const cards=Array.from({length:count},()=>{
    const uniforms={size:{value:new T.Vector2(width,height)},pigment:{value:new T.Vector3()},family:{value:new T.Vector3()},dim:{value:0}};
    for(const name of ['offset','raised','preview','detail','side','daylight'])uniforms[name]={value:0};
    const card=new T.Mesh(geo,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader}));
    card.matrixAutoUpdate=false;
    card.frustumCulled=false;
    scene.add(card);
    return card;
  });
  let lastSize='';
  function draw({box,positions,px,py,selection,hover,expanded,pigment,families,dimmed,daylight=false}){
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(window.devicePixelRatio,2);
    if(!w||!h)return;
    const key=[w,h,dpr].join('/');
    if(key!==lastSize){
      renderer.setPixelRatio(dpr);
      renderer.setSize(w,h,false);
      lastSize=key;
    }
    const scale=Math.min(w/box.width,h/box.height);
    const cx=box.x+box.width/2,cy=box.y+box.height/2;
    camera.left=cx-w/scale/2;camera.right=cx+w/scale/2;
    camera.top=-cy+h/scale/2;camera.bottom=-cy-h/scale/2;
    camera.updateProjectionMatrix();
    const side=px<.1, sz=Math.sqrt(1-px*px);
    cards.forEach((card,i)=>{
      const {x,y,lift}=positions[i];
      // Same oblique basis as the SVG, with a third axis for the bevel and depth.
      card.matrix.set(px,0,sz,x, -py,1,side?0:-.31,-y, -sz,0,px,i*depthStep, 0,0,0,1);
      card.matrixWorldNeedsUpdate=true;
      card.visible=x+width*px>=camera.left&&x-10<=camera.right&&-y-py*width+5>=camera.bottom&&-y-height-5<=camera.top;
      const u=card.material.uniforms;
      u.offset.value=selection<0?100:i-selection;
      u.family.value.fromArray(families[i]);
      u.dim.value=dimmed[i] ? .8 : 0;
      u.raised.value=lift;
      u.preview.value=+(hover===i);
      u.detail.value=+expanded;
      u.side.value=+side;
      u.daylight.value=+daylight;
      u.pigment.value.fromArray(pigment);
    });
    renderer.render(scene,camera);
  }
  draw.dispose=()=>{
    geo.dispose();
    for(const card of cards)card.material.dispose();
    renderer.dispose();
  };
  return draw;
}
