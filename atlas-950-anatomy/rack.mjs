import {slot,layout,product,serial,fleet,rack} from './model.mjs';
import {topView,slab,rect,seq,plane,mark,dot,g,screw,tip,use,translate,shade,at} from './drawing.mjs';
const front=(y,z,art)=>topView?plane(0,H/2-z,0,art):plane(0,y,z,art,'left');
const grille=(x,y,w,h)=>rect(x,y,w,h,'var(--seam)',2)+rect(x,y,w,h,'url(#mesh)',2);
const {widthMm:W,heightMm:H,depthMm:D}=product.rack;
const face=D/2-48;
const blankRanges=[[2,5],[6,9],[10,12],[22,22],[32,33],[35,36],[37,38]];
const ou=n=>layout.ouCenters[n-1]*1000;
const label=(str,x,y,size)=>mark(str,x,y,size,'var(--print)');
export function fascia(s){
  const npu=s.kind==='NPU',io=s.kind==='IO',color=npu?'var(--slot)':'var(--trace)';
  let art=rect(-265,-23,530,46,'var(--case)',2)+rect(-236,-21,472,42,npu?'var(--seam)':'var(--anatomy-top)',2);
  art+=label(s.id,-168,-5,17)+label(io?'I/O':s.kind,-168,10,8);
  if(npu)art+=grille(-128,-16,264,32)+seq(5,i=>rect(-85+44*i,-16,3,32,'var(--fastener)'))+rect(-198,17,60,2,color);
  else if(io)art+=seq(8,i=>rect(-132+i*34,-13,30,26,'var(--trace)',2)+rect(-129+i*34,-10,24,20,'var(--slot)')+rect(-127+i*34,5,20,2,'var(--fastener)'));
  else art+=layout.boards.cpu.drives.map(({x})=>{
    const a=x*1000-29;
    return rect(a,-17,57,34,'var(--slot)',2)+grille(a+4,-14,49,17)+rect(a+5,8,47,4,'var(--case)',1);
  }).join('');
  art+=seq(2,i=>rect(146,-14+i*16,28,12,'var(--trace)',1)+rect(148,-12+i*16,24,8,'var(--slot)'))+seq(3,i=>dot(191,-10+i*10,2.25,'var(--trace)'));
  for(const x of [-221,221])art+=rect(x-14,-20,28,40,'var(--fastener)',3)+rect(x-8,-17,16,34,'var(--slot)',2)+rect(x-6,-17,12,34,color,2)+rect(x-6,-17,3,34,'var(--handle-glint,#ffffff55)',1)+screw(x*1.13,0,5);
  return front(face,0,art);
}
function panel(s){
  const name=s.kind==='IO'?'灵衢 I/O 转换刀片':s.kind+' 刀片';
  return tip(s.id+' · '+name+' · OU '+s.ou,translate(topView?[0,-s.y*1000,0]:[0,0,s.y*1000],fascia(s)),`data-slot="${s.id}" data-ou="${s.ou}"`);
}
function enclosure(){
  let art=g(shade(0,0,W,D),'class="footprint"');
  for(const x of [-247,247])for(const y of [-637,637])art+=slab(x,y,0,72,72,34,'graphite',15);
  art+=slab(0,0,34,W,D,74,'iron',4)+slab(0,-27,108,W-5,D-54,H-150,'iron',3);
  for(const x of [-282,282]){
    art+=slab(x,665,108,32,56,2100,'steel');
    art+=front(694,0,rect(x-12,-2204,24,2092,'var(--seam)')+layout.ouCenters.map(y=>rect(x-6,-1000*y-9,12,18,'var(--slot)',1)).join(''));
  }
  let side='';
  for(const y of [-474,0,474]){
    const w=y?311:620;
    side+=rect(y-w/2,-2204,w,2094,'var(--anatomy-shade-0)',3);
    for(const h of [142,2170])for(const a of [-1,1])side+=screw(y+a*(w/2-26),-h,5);
    if(y)for(const h of [315,1990])side+=grille(y-115,-h-76,230,152);
  }
  art+=plane(W/2,0,0,side+mark('ATLAS 950',0,-1050,52,'var(--print)'),'right');
  let roof='';
  for(const x of [-134,134])for(const y of [-477,477])roof+=grille(x-92,y-101,184,202);
  return art+slab(0,0,H-42,W,D,42,'steel',4)+plane(0,0,H,roof);
}
function rackFront(){
  let art=front(face,134,rect(-265,-12,530,36,'var(--case)')+label('ATLAS 950',0,8,16)+rect(-254,25,508,2,'var(--slot)'));
  for(const [a,b] of blankRanges){
    const h=(b-a+1)*layout.slotPitch*1000-3;
    art+=front(face,(ou(a)+ou(b))/2,rect(-264,-h/2,528,h,'var(--case)')+grille(-228,-h/2+7,456,h-14)+screw(-244,0,5)+screw(244,0,5));
  }
  art+=tip('管理模块 · OU 34',front(face,ou(34),rect(-264,-23,528,46,'var(--case)')+label('MGMT',-177,0,18)+seq(8,i=>rect(i*29-114,-10,25,20,'var(--trace)')+rect(i*29-111,-7,19,14,'var(--slot)'))+grille(120,-15,100,30)));
  layout.shelves.forEach((y,row)=>{
    const psu=rect(-264,-46,528,92,'var(--case)')+seq(6,i=>{
      const x=-255+74*i;
      return g(rect(x,-40,70,80,'var(--seam)',2)+grille(x+5,-33,60,42)+rect(x+6,15,58,15,'var(--slot)')+rect(x+13,18,44,4,'var(--trace)'), 'data-psu=""');
    })+label(row?'RME10':'RM310',220,-21,12)+rect(197,-5,46,20,'var(--slot)');
    art+=tip('电源框 '+serial(row+1)+' · 6 个电源模块',front(face,y*1000,psu));
  });
  return art+layout.front.filter(s=>topView||s!==slot).map(panel).join('');
}
// Align the recessed trays with R16. Close the space behind the trays
// across the whole opening, including the gaps between adjacent slots.
function overviewCabinet(net){
  const bottom=108,top=H-32,side=27,span=top-bottom;
  const plinth=slab(0,0,0,W-24,D-32,34,'steel',3)+
    slab(0,0,34,W,D,bottom-34,'iron',4)+
    front(D/2,71,rect(-246,-13,492,26,'var(--seam)',3)+
      [-261,261].map(x=>screw(x,0,6)).join(''));
  const shell=g(plinth,'class="overview-plinth"')+
    slab(0,12-D/2,bottom,W,24,span,'steel',4)+
    slab((side-W)/2,12,bottom,side,D-24,span,'steel',4);
  const trayDepth=34;
  const backing=front(face-trayDepth,top,rect(side-W/2,0,W-2*side,span,'var(--seam)'));
  const tray=(x,z,w,h)=>slab(x,face-trayDepth/2,z-h/2,w,trayDepth,h,'tray',3);
  let inside='';
  if(net){
    inside=tray(0,2096,508,174)+seq(8,i=>tray(0,268+i*230,508,195)+front(face,268+i*230,
      seq(12,j=>rect(-229+j*39,-30,27,60,'var(--trace)',2))));
  }else{
    const blades=layout.front.map(s=>tray(0,s.y*1000,510,42)+front(face,s.y*1000,
      [-222,222].map(x=>rect(x-9,-13,18,26,'var(--trace)',2)).join(''))).join('');
    const power=layout.shelves.map(y=>seq(6,i=>tray((i-2.5)*85,y*1000,79,82))).join('');
    const blanks=blankRanges.map(([a,b])=>tray(0,(ou(a)+ou(b))/2,510,(b-a+1)*48-9)).join('');
    inside=blanks+blades+tray(0,ou(34),510,42)+power;
  }
  const frame=slab((W-side)/2,12,bottom,side,D-24,span,'steel',4)+
    slab(0,0,top,W,D,H-top,'steel',4);
  // Keep stroke metrics on the paths when instantiated through SVG use.
  return (shell+g(backing+inside,'class="overview-interior"')+frame)
    .replaceAll('<path ', '<path vector-effect="non-scaling-stroke" ');
}
// The fleet uses a roof plan. The selected rack opens into a full elevation.
function planFleet(blade){
  const frame=slab(0,0,0,W,D,1,'steel',12)+plane(0,0,1,rect(-270,-666,540,1332,'var(--case)',8)+
    [-280,280].map(x=>seq(11,i=>screw(x,i*126-630,7))).join(''));
  const lid=net=>frame+plane(0,0,2,[-440,440].map(y=>seq(net?10:16,i=>
    rect(-220,y+(i-(net?4.5:7.5))*22,440,9,'var(--trace)',4))).join(''));
  const defs=g(lid(false),'id="compute"')+g(lid(true),'id="fabric"');
  // Project the cabinet elevation with the same slots and faceplates as 2.5D.
  const chassis=front(face,0,
    rect(-W/2,-H,W,H-34,'var(--anatomy-top)',5)+
    rect(-268,-2208,536,2100,'var(--slot)')+
    [-282,282].map(x=>rect(x-14,-2208,28,2100,'var(--seam)')+
      layout.ouCenters.map(y=>rect(x-6,-1000*y-9,12,18,'var(--slot)',1)).join('')+
      rect(x*.88-24,-34,48,34,'var(--seam)',4)).join('')+
    rect(-W/2,-108,W,74,'var(--anatomy-shade-3)'));
  const detail=g(chassis+g(rackFront(),'id="front-face"')+g(rearFace(),'id="rear-face"'),'class="rack-shell"')+
    g(blade,'id="drawer"');
  const world=fleet.map(c=>{
    const panel=tip(c.id+(c.net?' · 互联柜':' · 计算柜'),use(c.net?'fabric':'compute')+
      g(plane(0,0,2,mark(c.id,0,0,130,'var(--ink)')+mark(c.net?'L2':'64 NPU',0,136,69)),c.net||c===rack?'class="bundle-owner"':''));
    return g(c===rack?g(panel,'id="overview-rack"')+g(detail,'id="detail-rack"'):panel,
      `transform="translate(${at([c.x,c.y,0])})" data-cabinet="${c.id}" ${c===rack?'id="selected"':'class="neighbor"'}`);
  }).join('');
  return {defs,world};
}
export function buildFleet(blade){
  if(topView)return planFleet(blade);
  const defs=g(overviewCabinet(false),'id="compute"')+g(overviewCabinet(true),'id="fabric"');
  const detail=g(enclosure()+g(rackFront(),'id="front-face"')+g(rearFace(),'id="rear-face"'),'class="rack-shell"')+
    g(translate([0,0,slot.y*1000],blade),'id="drawer" data-slot="'+slot.id+'" data-ou="'+slot.ou+'"');
  const world=fleet.map(c=>{
    const chosen=c===rack;
    const overview=tip(c.id+(c.net?' · 互联柜':' · 计算柜 · 64 颗 NPU'),use(c.net?'fabric':'compute'));
    return g(chosen?g(overview,'id="overview-rack"')+g(detail,'id="detail-rack"'):overview,
      `transform="translate(${at([c.x,c.y,0])})" data-cabinet="${c.id}" ${chosen?'id="selected"':'class="neighbor"'}`);
  }).join('');
  return {defs,world};
}

// Looking into the back reverses the cabinet x axis. Port numbers increase
// from the bottom, first the left column, then the right (V2 l1Socket).
function rearFace(){
  const z=layout.switchY*1000;
  let art=front(face,0,rect(-264,-2206,528,2096,'var(--case)')+label('ATLAS 950',0,-143,22));
  for(const [h,count] of [[390,4],[1734,2]]){
    art+=front(face,h,seq(count,i=>{
      const y=(i-(count-1)/2)*93;
      return grille(-220,y-39,440,78)+rect(-245,y-24,13,48,'var(--trace)',3)+rect(232,y-24,13,48,'var(--trace)',3);
    }));
  }
  for(const lane of layout.lanes){
    const x=-lane.x*1000,w=layout.l1.width*1000,h=layout.l1.height*1000;
    let board=rect(x-w/2,-h/2,w,h,'var(--case)',2)+label(lane.id,x,-263,17);
    for(const s of [-1,1]){
      board+=rect(x-34,s*248,68,3,'var(--fastener)')+rect(x-11,s*403-38,22,76,'var(--seam)',3)+rect(x-6,s*403-34,12,68,'var(--trace)',2);
      for(const y of [293,335,470])board+=grille(x-32,s*y-16,64,32);
      for(const dx of [-26,26])board+=screw(x+dx,s*495,4);
    }
    board+=seq(layout.ports,i=>{
      const u=x+(i<16?-18:18),v=(7.5-i%16)*29,id=lane.id+' / P'+serial(i+1);
      return tip(id+' · 上行光口',rect(u-16,v-11,32,22,'var(--trace)',1)+rect(u-14,v-8.5,28,17,'var(--slot)')+
        rect(u-12,v+4,24,2,'var(--fastener)'),`data-port="${id}"`);
    });
    art+=tip(lane.id+' · 灵衢互联刀片',front(face,z,board),`data-lane="${lane.id}"`);
  }
  for(const s of [-1,1]){
    art+=front(face,z,seq(11,i=>rect(s*227-26,(i-5)*90-15,52,30,'var(--slot)',2)+screw(s*240,(i-5)*90,5)));
  }
  return art+layout.shelves.map(y=>front(face,y*1000,rect(-262,-45,524,90,'var(--case)')+grille(-230,-37,460,74))).join('');
}
