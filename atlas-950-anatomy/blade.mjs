import {layout,slot,chips,pairs,target,serial} from './model.mjs';
import {siliconArt} from './silicon.mjs';
import {topView,g,seq,tip,inset,slab,plane,mark,rect,dot,screw,translate,use} from './drawing.mjs';
import {fascia} from './rack.mjs';
import {packageArt} from './package.mjs';

const {boards}=layout;
function pcb(){
  let art='';
  for(const {x,y,id} of chips){
    art+=rect(x-44,y-49,88,98,'url(#landsSmall)');
    for(const sign of [-1,1])art+=seq(9,i=>{
      const u=x+(i-4)*6.3,v=y+sign*48,m=u+(i-4)*2.8;
      return `<path d="M${u} ${v} v${sign*3} L${m} ${y+sign*58}" fill="none" stroke="var(--trace)" stroke-width=".8"/>`+
        dot(m,y+sign*58,1.4,'var(--trace)');
    });
    art+=mark('U'+serial(id),x,y+53,5,'var(--print)');
  }
  for(const {x,z} of boards.npu.resistors)art+=rect(x*1000-2.5,z*1000-1.3,5,2.6,'var(--trace)')+rect(x*1000-1.6,z*1000-1.3,3.2,2.6,'var(--slot)');
  let out=slab(0,250,-19,445,733,3,'pcb')+plane(0,250,-16,g(rect(-222,-366,444,732,'url(#boardTracks)'),'opacity=".18"'))+plane(0,0,-16,art);
  for(const {x,z} of boards.npu.edgeCaps)out+=slab(x*1000,z*1000,-16,9,13,6,'iron')+plane(x*1000,z*1000,-10,rect(-3,-5,6,2,'var(--trace)')+rect(-3,3,6,2,'var(--trace)'));
  return tip('NPU 主板 · 2 × 4 模组位',out);
}
function tray(){
  let out=slab(0,252,-22,462,746,3,'steel')+slab(-229,250,-19,10,752,26,'steel')+pcb();
  for(const {x,z,id} of boards.links){
    const X=x*1000,Y=z*1000;
    out+=tip(id+' · 正交连接器',slab(X,Y,-16,52,50,22,'graphite')+slab(X,Y,6,50,43,2,'steel')+
      plane(X,Y,8,seq(10,i=>rect(-19+i*4,-21,2,9,'var(--fastener)'))+mark(id,0,3,8)), 'data-link="'+id+'"');
  }
  for(const s of [-1,1]){
    out+=tip('电源连接器',slab(s*202,-115,-16,36,28,8,'iron')+
      plane(s*202,-115,-8,seq(4,i=>rect(i*8-14,-14,5,8,'var(--fastener)'))));
  }
  out+=slab(229,250,-19,10,752,26,'steel');
  for(const s of [-1,1])out+=plane(s*229,250,7,seq(6,i=>screw(0,i*130-330)));
  out+=plane(234,0,0,seq(6,i=>rect(-578+i*112,4,59,6,'var(--slot)',1)+screw(-510+i*112,7)),'right');

  return out;
}
function fins(){
  let out='';
  for(const row of boards.npu.rows)for(const s of [-1,1]){
    for(const {x} of chips.slice(0,4))out+=translate([x,row*1000+s*79,-16],use('fins'));
  }
  for(const y of boards.npu.braces){
    out+=tip('板面支撑横梁',slab(0,y*1000,-16,404,26,9,'iron')+slab(0,y*1000,-7,409,24,4,'steel')+
      plane(0,y*1000,-3,[-192,-100,0,100,192].map(x=>screw(x,0)).join('')));
  }
  for(const {x,z} of boards.npu.sinks)out+=translate([x*1000,z*1000,-16],use('front-fins'));
  return tip('散热鳍片与支撑梁',out);
}
export const finDefs=g(slab(0,0,0,87,25,11,'graphite')+seq(14,i=>slab((i-6.5)*6,0,11,2,24,6,'iron',.35)),'id="fins"')+
  g(slab(0,0,0,90,95,23,'graphite')+seq(12,i=>slab((i-5.5)*7,0,23,2,89,9,'iron',.4)),'id="front-fins"');
function base({id,x,y}){
  const body=slab(x,y,-16,92,102,3,'graphite')+slab(x,y,-13,86,96,1,'copper')+slab(x,y,-12,83,93,3,'iron')+
    plane(x,y,-9,rect(-38,-41,76,82,'url(#landsSmall)'));
  return tip('950DT · 模组基座 '+serial(id),body,`data-base="${id}"`);
}
function lid({id,x,y}){
  return tip('950DT · NPU '+serial(id),slab(x,y,-9,76,82,1,'steel')+slab(x,y,-8,68,74,1,'alloy')+
    plane(x,y,-7,mark('950DT',0,-3,12)+mark(serial(id),0,16,9)),`data-lid="${id}"`);
}
function plate([a,b]){
  const x=(a.x+b.x)/2,y=a.y;
  let body=slab(x,y,-7,190,115,2,'copper')+slab(x,y,-5,189,112,6,'iron')+slab(x,y,1,180,102,1,'steel');
  for(const dx of [-85,0,85])for(const dy of [-45,45])body+=plane(x+dx,y+dy,2,screw(0,0,3.6));
  for(const c of [a,b])body+=tip('冷板接触面 · NPU '+serial(c.id),slab(c.x,y,2,73,90,1,'alloy')+
    inset(c.x,y,3,65,82)+plane(c.x,y,3,mark('NPU '+serial(c.id),0,0,8)));
  return g(body,`data-plate="${a.id}-${b.id}"`);
}
export const groups=[
  ['主板与托盘','PCB & Tray',[-213,485,-16],0,0],
  ['散热与支撑','Fins & Braces',[166,564,16],495,1],
  ['模组基座','Module Bases',[-180,target.y,-9],863,0],
  ['NPU 顶盖','NPU Lids',[177,chips[3].y,-7],1161,1],
  ['双芯冷板','Cold Plates',[-180,target.y,3],1482,0],
];
export const packageScale=.088;
export function buildBlade(){
  const art=[tray(),fins(),chips.map(base).join('')+
    g(translate([target.x,target.y,-9],g(packageArt(),'id="package-parts"')+siliconArt(),packageScale),'id="package"'),chips.map(lid).join(''),pairs.map(plate).join('')];
  const nose=slab(0,638,-23,530,22,46,'iron')+(topView?'':tip(slot.id+' · NPU 刀片前面板',fascia(slot)));
  return g(art.map((body,i)=>g(body,`data-group="${i}"`)).join('')+g(nose,'id="nose"'),'id="node-root"');
}
