import assert from 'node:assert/strict';
import {createFabric} from '../atlas-950-explorer-v2/src/data/optical.mjs';
import {configurations,a5} from '../atlas-950-explorer-v2/src/data/specifications.mjs';
import {layout,config,serial,rack,fleet,slot,steps} from './model.mjs';
import {topView,slab,plane,g,seq,rect,mark,tip,at,bounds,translate,screw,use,dot} from './drawing.mjs';

const map=createFabric(configurations),lanes=layout.lanes;
const mm=v=>Math.round(v*10000)/10;
const origin=at([rack.x,rack.y,1000*layout.switchY]);
const {contacts,modules}=layout.boards.fabric;
const height=mm(layout.l1.height),depth=mm(layout.l1.depth),width=mm(layout.l1.width);
const opening=480,slotZ=mm(slot.y-layout.switchY);
const xPositions=lanes.map(l=>-mm(l.x)); // R16 viewed from the rear
const edges=lanes.map((_,i)=>Array.from({length:layout.ports},(__,p)=>{
  const edge=map.pair(config.id,Number(rack.id.slice(1)),i+1,p+1);
  const {cabinet,device,peer}=edge;
  assert.deepEqual(map.source(config.id,cabinet,device,peer),edge);
  return edge;
}));
assert.equal(contacts.length,18);
assert.equal(new Set(edges.flat().map(e=>[e.cabinet,e.device,e.peer].join('/'))).size,128);
const front=(y,z,art)=>plane(0,y,z,art,'left');
const side=(x,y,z,art)=>plane(x,y,z,art,'right');
const mesh=(x,y,w,h)=>rect(x,y,w,h,'var(--seam)',2)+rect(x,y,w,h,'url(#mesh)',2);
const socket=p=>{const {row,col}=map.l1(p);return [(col-1.5)*36,(row-8.5)*29]};
const highlight=(x,y,w,h)=>rect(x,y,w,h,'var(--link-fill)',2);

// Only expose the mating ends of the horizontal trays, preserving the OU pitch.
function bank(){
  if(topView)return slab(0,-150,0,462,210,1)+plane(0,-150,0,mark('N05',0,-22,32)+
    xPositions.map(x=>rect(x-27,59,54,91,'var(--slot)',3)+seq(9,i=>rect(x-21+5*i,102,2,39,'var(--seam)'))).join(''));
  return layout.front.slice().reverse().map(s=>{
    const z=mm(s.y-layout.switchY),selected=s===slot;
    const contact=lanes.map(({x,id})=>{
      const cx=-mm(x);
      return tip(s.id+' ↔ '+id,slab(cx,-21,z-19,54,42,38,'iron',2)+
        front(0,z,rect(cx-24,-15,48,30,selected?'var(--fiber)':'var(--slot)',1)+
        seq(9,i=>rect(cx-21+5*i,-10,2,20,'var(--seam)'))),'data-mate="'+s.id+'-'+id+'"');
    }).join('');
    return tip(s.id+' · OU '+s.ou,
      slab(0,-150,z-22,462,210,43,'alloy',2)+
      plane(0,-150,z+21,g(rect(-209,-96,418,188,'url(#boardTracks)'),'opacity=".36"'))+
      side(231,-150,z,rect(-98,-18,196,36,selected?'var(--fiber)':'var(--case)')+
        mark(s.id,0,0,21,selected?'white':'var(--print)'))+contact,
      'data-horizontal="'+s.id+'"');
  }).join('');
}

function l1Board(){
  if(topView)return slab(0,depth/2,0,width,depth,1)+plane(0,0,0,rect(-29,0,58,27,'var(--slot)')+
    seq(15,i=>rect(-33,46+i*17,66,5,'var(--trace)'))+rect(-33,340,66,21,'var(--seam)'));
  let art=slab(-27,depth/2,-503,9,depth-10,1006,'iron',2)+
    side(-22,depth/2,0,rect(-164,-491,328,982,'url(#boardTracks)'));
  for(const s of [-1,1]){
    art+=slab(0,depth/2,s*506-3,width,depth,6,'steel',2);
    art+=slab(-10,depth/2,s*350-103,24,240,206,'steel',2)+
      seq(24,i=>slab(9,depth/2,s*350+(i-11.5)*8-1,17,224,2,'iron',.5));
  }
  for(const c of contacts){
    const z=mm(c.y);
    art+=tip(c.id+' · 正交插座',slab(0,21,z-20,54,42,40,'steel',2)+
      side(27,21,z,rect(-18,-17,36,34,c.id===slot.id?'var(--fiber)':'var(--seam)')+
        mark(c.id,0,0,10,c.id===slot.id?'white':'var(--ink)')),'data-socket="'+c.id+'"');
  }
  for(const m of modules){
    const z=mm(m.y),y=mm(layout.joinZ-m.z);
    art+=tip(m.id+' · 交换模块',slab(-8,y,z-20,27,62,40,'steel',2)+
      slab(10,y,z-17,11,51,34,'alloy',2)+side(16,y,z,mark(m.id,0,0,13)),'data-module="'+m.id+'"');
    for(const centre of [101,271]){
      art+=slab(-9,centre,z-20,24,82,40,'iron',1)+
        seq(9,i=>slab(10,centre,z+(i-4)*4.5-.8,26,79,1.6,'alloy',.4));
    }
  }
  let face='';
  for(const s of [-1,1]){
    for(const h of [293,335,470])face+=mesh(-32,s*h-16,64,32);
    face+=rect(-33,s*248,66,3,'var(--fastener)')+rect(-12,s*403-38,24,76,'var(--slot)',3)+
      rect(-7,s*403-30,14,60,'var(--seam)',3)+screw(-27,s*495,4)+screw(27,s*495,4);
  }
  art+=slab(0,depth-9,-503,width,18,1006,'alloy',2)+front(depth,0,face);
  return art;
}
function bladePort(p){
  const [x,z]=socket(p);
  if(topView)return g(plane(x,depth+265-z,0,rect(-16,-11,32,22,'var(--seam)',1)+
    highlight(-14,-9,28,18)+mark(serial(p),0,0,12,'var(--link-text)')),'data-uplink="'+p+'"');
  return g(front(depth,z,rect(x-16,-11,32,22,'var(--seam)',1)+
    highlight(x-14,-9,28,18)+mark(serial(p),x,0,12,'var(--link-text)')),
    'data-uplink="'+p+'"');
}

function mating(){
  // Move the four boards along their insertion axis as one assembly.
  const blades=lanes.slice().reverse().map(({id},i)=>{
    const lane=lanes.length-i,x=xPositions[lane-1];
    return g(translate([x,0,0],use('l1-board')+(topView?plane(0,316,0,mark(id,0,0,19,'var(--ink)')):front(depth,263,mark(id,0,0,16,'var(--ink)')))+g(seq(layout.ports,j=>bladePort(j+1)),'class="blade-grid"')),
      'data-switch="'+lane+'" data-tip="'+id+' · 32 个上行光口"');
  }).join('');
  return g(g(bank(),'id="horizontal"')+g(seq(4,i=>`<path data-join="${i+1}" class="join"/>`),'id="joins"')+
    g(blades,'id="vertical"'),'id="mating"');
}

// Enlarge the entire L1 socket grid on its original face, including both pitches.
const panelHeight=338,panelW=796,sourceX=112,sourceY=-170,portScale=1.4;
// Unfold vertical socket faces into the plan to keep their row and column pitch.
const panelAt=([x,y,z])=>topView?at([x,-z,0]):at([x,y,z]);
const panelPlane=(x,y,z,art)=>topView?plane(x,-z,0,art):plane(x,y,z,art,'left');
const point=(panel,p)=>{
  if(!panel){
    const [x,z]=socket(p);
    return [sourceX+x*portScale,sourceY,z*portScale];
  }
  const {row,col}=map.l2(p);
  return [-panelW/2+(col-8.5)*
    46+(Math.floor((col-1)/4)-1.5)*9,0,(panel===1?192:-192)-17+(4.5-row)*34];
};
function portPanel(panel){
  const source=!panel,n=source?layout.ports:a5.portsPerL2;
  const w=source?138:panelW,h=source?746:panelHeight;
  const x=source?sourceX:-w/2,y=source?sourceY:0,z=source?0:panel===1?192:-192;
  const thickness=source?18*portScale:56;
  let art=topView?slab(x,-z,0,w,h,1,'steel',4):slab(x,y-thickness/2,z-h/2,w,thickness,h,'steel',4);
  let face=rect(-w/2+6,-h/2+6,w-12,h-12,'var(--case)',3);
  for(const a of [-1,1])for(const b of [-1,1])face+=screw(a*(w/2-14),b*(h/2-15),4);
  face+=`<text class="engraved" data-panel-title="${panel}" x="0" y="${-h/2+33}" text-anchor="middle" fill="var(--ink)" font-size="${source?18:21}"></text>`;
  if(source)face+=mark('01–16   17–32',0,335,15);
  for(const sign of [-1,1])face+=seq(source?26:12,i=>rect(sign*(w/2-14)-3,(i-(source?12.5:5.5))*23,6,13,'var(--trace)'));
  art+=panelPlane(x,y,z,face);
  if(source)art=g(art,'id="uplink-shell"');
  for(let p=1;p<=n;p++){
    const xyz=point(panel,p),a=source?32*portScale:41,b=source?22*portScale:29;
    const port=rect(-a/2,-b/2,a,b,'var(--seam)',2)+highlight(2-a/2,2-b/2,a-4,b-4)+
      mark(serial(p),0,-1,source?18:15,'var(--link-text)')+
      seq(6,i=>rect(-11+i*4,b/2-5,2.5,2,'var(--fastener)'));
    art+=g(panelPlane(...xyz,port),'data-panel="'+panel+'" data-jack="'+p+'"');
  }
  return art;
}
const panels=[0,1,2].map(panel=>Array.from({length:panel?a5.portsPerL2:layout.ports},
  (_,i)=>panelAt(point(panel,i+1))));
function fibers(){
  return seq(4,i=>`<g data-strand="${i}"><path class="sleeve" pathLength="1"/><path class="fiber" pathLength="1"/><circle r="5"/><circle r="5"/></g>`);
}
// Both scales use these same link endpoints. Each overview curve represents
// the bundle from a single L1, while a strand denotes one selected port pair.
const bundles=edges.map(([edge],i)=>{
  const id='U'+serial(edge.cabinet),dest=fleet.find(c=>c.id===id);
  const pivot=(c,z)=>at([c.x,c.y,z]);
  // The near row crosses the U01 roof in projection. Keep the label clear of its pin.
  if(topView)return {id,points:[pivot(rack,0),at([rack.x-800,rack.y-830-i*430,0]),
    at([dest.x+540,dest.y-950+i*200,0]),pivot(dest,0)]};
  const rise=i>=2?570:440;
  return {id,points:[pivot(rack,2250),pivot(rack,4300+i*240+rise),pivot(dest,3650+i*220+rise),pivot(dest,2250)]};
});
const edgePath=lane=>{
  const {id,points:[a,c,d,b]}=bundles[lane];
  const path='M'+a+' C'+c+' '+d+' '+b;
  return g(`<path d="${path}" class="sleeve" pathLength="1"/><path class="fiber" d="${path}" pathLength="1"/>`+
    dot(...b,52,'currentColor'),'data-cable="'+(lane+1)+'" data-tip="L1.'+serial(lane+1)+' → '+id+'"');
};
// Keep both cabinet silhouettes next to their panels before the camera pulls back.
const context=seq(2,i=>g(
  `<path class="locator"/><g class="owner">${use(i?'fabric':'compute')}</g>`+
  `<g class="owner-label" text-anchor="middle"><text y="0"/><text y="20"/></g>`,
  `data-owner="${i}" pointer-events="none"`));
const badgeArt=[...fleet.filter(c=>c.net),rack].map((c,i)=>{
  const a=at([c.x,c.y,2250]);
  return g(g(rect(-18,-9,36,18,'var(--ink)',5)+mark(c.id,0,0,11,'var(--paper)'),'data-badge="'+(i+1)+'"'),
    'transform="translate('+a+')"');
}).join('');
const local=[bankBounds(),...xPositions.map(x=>topView?bounds(x,opening+450,0,width,910,1,65):bounds(x,opening+depth/2,-height/2,width,depth,height,105))];
function bankBounds(){return bounds(0,(opening+depth-255)/2,-height/2,530,opening+depth+255,height,115)}
const pathArt=lanes.map((_,i)=>edgePath(i)).join('');
export const network={
  stops:[0,3.5,7.5,11.5,15.5,22],
  steps:[steps[0],['机柜背面','R16 · 灵衢互联','4 片 L1 · 每片 32 个上行光口'],
    ['正交对接','R16 · 正交对接','18 片横向刀片 × 4 片 L1 · 72 处对接'],
    ['L1 刀片','','18 个正交插座 · 8 个交换模块 · 32 个光口'],
    ['光口配对','',''],['跨柜互联','','']],
  portScale,bladeCenter:at([0,depth+(topView?265:0),0]),panelCenter:panelAt([sourceX,sourceY,0]),
  edges,bundles,panels,xPositions,opening,slotZ,origin,local,portRate:a5.portGbps,
  sockets:panels[0].map((_,i)=>{const [x,z]=socket(i+1);return [x,depth,z]}),
  panelShot:topView?[-1120,-550,1490,1100]:[-845,-803,1370,1320],
  labels:[['横向刀片 × 18','8 CPU · 8 NPU · 2 I/O',[231,-158,302],0,1],
    ['N05 正交接口','N05 × 4',[150,0,slotZ],0,1],
    ['纵向互联刀片 × 4','L1.04 – L1.01',[-150,opening+depth,248],0,0],
    ['上行光口','4 × 32',[-150,opening+depth,-102],0,0]],
  bladeLabels:[['上行光口 × 32','2 × 16',[-16,depth,70],0,0],
    ['拉手','Handle',[0,depth,-403],0,0],
    ['正交插座 × 18','CPU · NPU · I/O',[27,22,256],0,1],
    ['交换模块 × 8','N01 – N08',[16,186,48],0,1],
    ['散热鳍片','Fins',[14,185,-350],0,1]]
};
export const interconnectDefs=g(l1Board().replaceAll('<path ', '<path vector-effect="non-scaling-stroke" '),'id="l1-board"');
export const interconnectArt=g(mating()+g(context+g(g(portPanel(1),'data-device="1"')+g(portPanel(2),'data-device="2"'),'id="receivers"')+g(portPanel(0),'id="uplinks"')+g(fibers(),'id="strands"')+'<circle id="packet" r="6" fill="var(--fiber)" pointer-events="none"/>','id="panels"'),
  'transform="translate('+origin+')"')+g(g(pathArt,'id="routes-art"')+dot(...at([rack.x,rack.y,2250]),50,'var(--fiber)')+badgeArt,'id="cables"')+
  g(rect(-47,-11,94,22,'var(--fiber)',11)+mark('',0,0,11,'var(--paper)'),'id="bundle-label" pointer-events="none"');
