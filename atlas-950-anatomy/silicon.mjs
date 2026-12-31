import assert from 'node:assert/strict';
import {at,plane,slab,inset,translate,g,mark,tip,rect,seq} from './drawing.mjs';
import {serial} from './model.mjs';

// V2 src/models/silicon.js coreLayout and dieLayout(1), in 100 drawing units
// per layout unit. Keep a separate inspection scale for each magnification.
export const coreRows=[
  ['BUS INTERFACE','总线接口',0,-292,978,47,28],
  ['L1','一级缓存 · 512 KB',0,-149,315,94,49],
  ['L0A','矩阵输入 A · 64 KB',-81.6,-50.6,152,84,49],
  ['L0B','矩阵输入 B · 64 KB',81.6,-50.6,152,84,49],
  ['CUBE','矩阵计算单元',0,114.8,315,225,72],
  ['L0C','矩阵累加 · 256 KB',0,276.7,315,76,53],
  ...[0,331.5,-331.5].map((x,i)=>['SCALAR '+i,'标量单元',x,-232,315,51,40]),
  ...[1,-1].flatMap((s,i)=>[
    ['VECTOR '+i,'向量计算单元',373.5*s,15.7,231,423.5,66],
    ['UB'+i,'统一缓冲区 · 256 KB',210.5*s,59.3,73.5,511,51],
    ['REG '+i,'寄存器组',373.5*s,276.7,231,76,48]
  ])
];
const dieRows=[];
let id=18;
for(let j=0;j<5;j++)for(let i=0;i<4;i++){
  const cpu=[3,16].includes(j*4+3-i);
  dieRows.push([cpu?'CPU':serial(id++),(i-1.5)*212,(j-2)*124,201,113,51]);
}
for(const s of [-1,1])dieRows.push(['L2 CACHE',0,344.5*s,836.5,59,39],
  ['MEMORY I/F',0,404.5*s,836.5,42.5,29],['DVPP',468,303*s,78,245.5,34.5],['D2D',-468,303*s,78,245.5,34.5]);
dieRows.push(['D2D',468,0,78,337,34.5],['STARS',-468,0,78,337,34.5]);
assert.equal(id,36);
export const dieAt=[118.9,0,56],dieScale=.205,coreScale=.15;
export const siteLift=26;
export const sites=dieRows.filter(([name])=>/^\d+$/.test(name)).map(([name,x,y,,,z])=>[name,x,y,z]);
const [,cx,cy,,,cz]=dieRows.find(([name])=>name==='29');
export const coreAt=[cx,cy,cz+siteLift];
// With the camera in the +x,+y quadrant, a long bank behind a
// shorter unit must be painted first even when its centre is nearer.
function paintOrder(rows){
  const pending=rows.slice(),ordered=[];
  const behind=([,x,y,w,d],[,u,v,b,l])=>
    (x+w/2<=u-b/2 && y-d/2<v+l/2)||(y+d/2<=v-l/2 && x-w/2<u+b/2);
  while(pending.length){
    const index=pending.findIndex(row=>!pending.some(other=>behind(other,row)));
    assert(index>=0,'Silicon block overlap cycle');
    ordered.push(...pending.splice(index,1));
  }
  return ordered;
}
// Flat contact arrays are printed on the carrier, with 144 along each
// long edge and 88 along each short edge, as in the V2 inspection model.
function base(d,z=1){
  const contacts=[-1,1].map(sign=>
    seq(144,i=>rect((i-71.5)*7.1-1.05,sign*(d/2-13.5)-6,2.1,12,'var(--fastener)'))+
    seq(88,i=>rect(sign*504.5-6,(i-43.5)*(d-50)/88-1.15,12,2.3,'var(--fastener)'))
  ).join('');
  return slab(0,0,-40*z,1032,d-4,14*z,'steel',9)+slab(0,0,-26*z,1034,d-2,2.6*z,'seat',9)+
    slab(0,0,-23.4*z,1036,d,23.4*z,'alloy',9)+plane(0,0,0,g(contacts,'class="pads"'));
}
function banks(x,y,w,d,n,m,type='store'){
  const dx=w/n,dy=d/m,gap=Math.min(2.4,dy*.17,dx*.17);
  const body=seq(n,col=>seq(m,row=>rect(x+dx*col,y+dy*row,dx-gap,dy-gap,'url(#'+type+')',.8)));
  return g(body,'class="banks"');
}
const captions={
  L1:'512 KB',L0A:'64 KB',L0B:'64 KB',L0C:'256 KB',UB0:'256 KB',UB1:'256 KB',
  CUBE:'16 × 16 × 16  FP16','VECTOR 0':'SIMD / SIMT','VECTOR 1':'SIMD / SIMT'
};
function layoutMark(name,w,d,site){
  const vertical=d>w*2&&name.indexOf('VECTOR')!==0;
  const a=vertical?d:w,b=vertical?w:d;
  const cube=name==='CUBE',vector=name.startsWith('VECTOR');
  const size=site?30:cube?30:vector?25:Math.min(21,b*.36);
  // The engraving sits directly on the uninterrupted array.
  const n=vector?2:cube?8:site?6:Math.max(1,Math.round(a/26));
  const m=vector?32:cube?6:site?5:Math.max(1,Math.round(b/26));
  let art=banks(6-a/2,6-b/2,a-12,b-12,n,m,vector?'lane':cube?'matrix':'store');
  const caption=captions[name];
  art+=mark(name,0,caption?-8:0,size,'var(--unit-ink)');
  if(caption)art+=mark(caption,0,16,15);
  return vertical?g(art,'transform="rotate(-90)"'):art;
}
function block(name,x,y,w,d,h,site=false,z=1){
  // Scale the full stack, including the edge contacts, about its seat.
  const n=Math.floor((w-13)/14.3)+1;
  const pads=seq(n,i=>rect(8-w/2+14.3*i,-14.5*z,4.5,8*z,'var(--fastener)'));
  return slab(x,y,0,w+2.7,d+2.7,6.4*z,'seat',4)+slab(x,y,6.4*z,w,d,(h-12.4)*z,'alloy',4)+
    plane(x,y+d/2,0,pads,'left')+
    slab(x,y,(h-6)*z,w,d,6*z,(name==='CUBE'?'subject':'alloy')+' silicon-face',4)+
    plane(x,y,h*z,layoutMark(name,w,d,site));
}
export function dieArt(){
  const sites=paintOrder(dieRows).map(([name,x,y,w,d,h])=>{
    const site=/^\d+$/.test(name);
    const face=block(name,x,y,w,d,h,site);
    return tip(site?'AI Die 1 · AI Core '+name:name,face,site?`data-core-site="${name}"`:'');
  });
  return g(base(892)+sites.join(''),'id="die-map"');
}
// Display thickness and travel are independent of the V2 floorplan.
export const depth=.42,lift=295,spread=1.30;
const travel=(x,y)=>[x*(spread-1),y*(spread-1),lift];
export const coreLabels=[
  ['标量单元 × 3','Scalar',[-426,-232,40],0,0],
  ['向量单元 × 2','Vector',[-446,0,66],0,0],
  ['统一缓冲区','UB · 2 × 256 KB',[-213,-11,51],0,0],
  ['寄存器组','Registers',[-329,289,48],0,0],
  ['一级缓存','L1 · 512 KB',[50,-178,49],0,1],
  ['矩阵输入','L0A / L0B · 64 KB each',[132,-72,49],0,1],
  ['矩阵计算单元','Cube',[116,153,72],0,1],
  ['矩阵累加','L0C · 256 KB',[121,303,53],0,1]
].map(([name,en,[x,y],,side])=>{
  const unit=coreRows.find(([,,cx,cy,w,d])=>Math.abs(x-cx)<=w/2&&Math.abs(y-cy)<=d/2);
  assert(unit,name);
  const [,,cx,cy,,,h]=unit;
  return [name,en,[x,y,h*depth],0,side,travel(cx,cy)];
});
export function coreArt(){
  const seats=coreRows.map(([,,x,y,w,d])=>
    inset(x,y,0,w-6,d-6,5)+plane(x,y,0,rect(9-w/2,9-d/2,w-18,d-18,'url(#lands)',2))
  ).join('');
  const units=paintOrder(coreRows.map(([name,info,...dims])=>[name,...dims,info])).map(([name,x,y,w,d,h,info])=>{
    const body=block(name,x,y,w,d,h,false,depth);
    const offset=at(travel(x,y));
    return tip(name+' · '+info,body,`data-unit="${name}" data-offset="${offset}"`);
  });
  return g(g(base(690,depth),'id="core-substrate"')+g(seats,'id="unit-seats"')+units.join(''),'id="core-map"');
}
export const siliconArt=()=>translate(dieAt,dieArt()+g(translate(coreAt,coreArt(),coreScale),'id="core-position"'),dieScale);
