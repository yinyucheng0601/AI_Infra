import {P,k,at,plane,tip,inset,mark,g,rect,seq,dot,slab} from './drawing.mjs';
import {serial} from './model.mjs';

// V2 package.js uses a 10-unit inspection window. Use 100 drawing units per
// source unit to keep the contact and reticle details crisp in SVG.
const polygon=(pts,z)=>k.pathOf(pts.map(([x,y])=>at([x,y,z])),true);
const outer=[[-497,-497],[497,-497],[497,497],[-459,497],[-497,459]];
const shoulder=[[-468,-481],[468,-481],[468,481],[-468,481]];
function carrier(){
  const [vx,vy]=k.towardViewer(P);
  const sides=outer.map(([x,y],i)=>{
    const [u,v]=outer[(i+1)%outer.length];
    if((v-y)*vx-(u-x)*vy<=0)return '';
    const d=k.pathOf([[x,y,-10.5],[u,v,-10.5],[u,v,8],[x,y,8]].map(at),true);
    return `<path class="rim-wall" d="${d}" fill="var(--anatomy-shade-${x===u?0:3})"/>`;
  }).join('');
  return slab(0,0,-52,996,996,36,'steel',10)+slab(0,0,-16,996,996,5.5,'seat',10)+sides+
    `<path class="rim-top" d="${polygon(outer,8)}${polygon(shoulder,8)}" fill="var(--anatomy-top)" fill-rule="evenodd"/>`;
}
const opening=[[-237,-468],[237,-468],[434,-270],[434,270],[237,468],[-237,468],[-434,270],[-434,-270]];
function rim(inner=false){
  const [vx,vy]=k.towardViewer(P);
  const walls=(p,inside)=>p.map(([x,y],i)=>{
    const [u,v]=p[(i+1)%p.length];
    if(((v-y)*vx-(u-x)*vy>0)===inside)return '';
    const d=k.pathOf([[x,y,8],[u,v,8],[u,v,80],[x,y,80]].map(at),true);
    return `<path d="${d}" class="rim-wall" fill="var(--anatomy-shade-${(x===u)!==inside?0:3})"/>`;
  }).join('');
  if(inner)return walls(opening,true);
  return walls(outer,false)+
    `<path d="${polygon(outer,80)}${polygon(opening,80)}" class="rim-top" fill="var(--anatomy-top)" fill-rule="evenodd"/>`+
    [-1,1].map(a=>[-1,1].map(b=>{
      const [x,y]=at([a*429,b*429,80]);
      return dot(x,y,11,'var(--fastener)');
    }).join('')).join('');
}
function bga(){
  let balls='';
  for(let j=0;j<26;j++)for(let i=0;i<30;i++){
    const a=Math.min(i,29-i),b=Math.min(j,25-j);
    if(a+b<2||(a>=11&&b>=9)||(a===6&&b>3)||(b===6&&a>3))continue;
    const [x,y]=at([(i-14.5)*32.2,(j-12.5)*37,-62.5]);
    balls+=dot(x,y,10.8,'var(--fastener)');
  }
  return balls;
}
function bridge(){
  let surface='',lands='';
  for(const u of [-1,1])for(const v of [-1,1]){
    const paths=seq(36,i=>{
      const y=12+i*12.5,x=224+i*2.8;
      return `M${u*466} ${v*y} H${u*(x+50)} L${u*x} ${v*(y*.76)} H${u*22}`;
    });
    surface+=`<path d="${paths}" class="routing"/>`;
  }
  for(const sx of [-1,1])for(const sy of [-1,1]){
    const passive=(x,y)=>rect(x-5,y-9,10,18,'var(--fastener)',1)+rect(x-5,y-5,10,10,'var(--slot)');
    surface+=seq(8,i=>passive(sx*410,sy*(27+i*20.1+Math.floor(i/4)*16.1)))+
      seq(6,i=>passive(sx*(254+19.5*(i%3)),sy*(258+23*Math.floor(i/3))))+
      seq(8,i=>dot(sx*(247+i*16),sy*197,3,'var(--trace)'));
  }
  for(const x of [-119,119,-312,312]){
    const io=Math.abs(x)>200,w=io?108:229,d=io?236:344;
    lands+=rect(x-w/2,-d/2,w,d,'url(#lands)');
  }
  for(const x of [-113.5,113.5])for(const y of [-316.6,316.6])lands+=rect(x-103.5,y-117,207,234,'url(#lands)');
  return slab(0,0,-10.5,936,962,18.5,'pcb',2)+plane(0,0,8,surface)+g(plane(0,0,8,lands),'id="contacts"');
}
function die(s,io){
  const id=io?(s<0?'01':'02'):(s<0?'0':'1');
  const x=s*(io?311.9:118.9),w=io?108:228.8,d=io?236:344;
  const title=(io?'I/O DIE ':'AI DIE ')+id;
  const a=io?d:w,b=io?w:d;
  const field=rect(-a/2+10,-b/2+10,a-20,b-20,'url(#reticle)',3);
  const label=mark(title,0,0,io?18:22,'var(--unit-ink)');
  const top=g(field+label,io?'transform="rotate(-90)"':'');
  const count=Math.floor((d-10)/14.7);
  const contacts=seq(count,i=>rect((i-(count-1)/2)*14.7-2.75,-26.7,5.5,6,'var(--fastener)'));
  const art=slab(x,0,8,w,d,11,'seat',5)+slab(x,0,19,w-4.5,d-4.5,32,'alloy',5)+
    plane(x+w/2-2.25,0,0,contacts,'right')+
    slab(x,0,51,w-6,d-6,5,io?'alloy':'subject',5)+plane(x,0,56,top);
  return tip((io?'I/O 裸片 ':'AI 计算裸片 ')+id,art,`data-die="${title}"`);
}
function memory(i){
  const x=i%2?113.5:-113.5,y=i<2?-316.6:316.6;
  const bands=seq(5,j=>slab(x,y,16+j*7.2,204,231.9,7.2,'stack',4));
  const art=slab(x,y,8,207,234.5,8,'seat',5)+bands+slab(x,y,52,203.8,231.9,4,'alloy',4)+
    inset(x,y,56,189,217,4)+plane(x,y,56,mark('HiZQ 2.0',0,-9,22,'var(--unit-ink)')+mark('MEMORY '+serial(i+1),0,15,13));
  return tip('HiZQ 2.0 · 封装内存 '+serial(i+1),art,`data-memory="${i+1}"`);
}
export const layers=[
  ['焊球阵列','BGA',[455,264,-62],-1360,1],
  ['封装基板','Substrate',[-454,426,-10],-795,0],
  ['中介层','Interposer',[424,-280,8],-225,1],
  ['封装内存','HiZQ 2.0',[-182,301,56],342,0],
  ['I/O 裸片','I/O Die',[312,0,56],801,1],
  ['计算裸片','AI Die',[-176,-75,56],1112,0],
  ['加固框','Stiffener',[433,-390,80],1710,1]
];
export function packageArt(){
  const art=[bga(),carrier(),bridge(),memory(0)+memory(1),
    die(-1,true),die(-1,false)+die(1,false),rim()];
  // Split the near half of the same assembly so adjacent chips occlude
  // their neighbours in the assembled pose. The two halves move together.
  return art.map((body,i)=>{
    const near=i===5?g(die(1,true),'data-ride="4"')+g(memory(2)+memory(3),'data-ride="3"'):'';
    const back=i===2?g(rim(true),'data-ride="6"'):'';
    return g(body,`data-layer="${i}" ${[0,1,2,6].includes(i)?'data-tip="'+layers[i][0]+'"':''}`)+back+near;
  }).join('');
}
