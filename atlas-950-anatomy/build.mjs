import {writeFileSync,readFileSync} from 'node:fs';
import {k,at,bounds,g,seq} from './drawing.mjs';
import {sites,siteLift,coreAt,dieAt,coreScale,dieScale,coreLabels,lift,spread,depth} from './silicon.mjs';
import {fleet,rack,slot,layout,target,steps,stops} from './model.mjs';
import {buildFleet} from './rack.mjs';
import {buildBlade,finDefs,groups,packageScale} from './blade.mjs';
import {layers} from './package.mjs';
import {network,interconnectDefs,interconnectArt} from './lingqu.mjs';

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const {world,defs}=buildFleet(buildBlade());
const travel=layout.travel.compute*1000;
const origin=[rack.x,rack.y+travel,slot.y*1000];
const shift=(b,p,s=1)=>[p[0]+b[0]*s,p[1]+b[1]*s,b[2]*s,b[3]*s];
const packageOrigin=at([origin[0]+target.x,origin[1]+target.y,origin[2]+groups[2][3]-9]);
const dieOrigin=packageOrigin.map((v,i)=>v+at(dieAt)[i]*packageScale);
const coreOrigin=dieOrigin.map((v,i)=>v+at(coreAt)[i]*packageScale*dieScale);
const unitScale=packageScale*dieScale*coreScale;
const shots=[
  bounds(rack.x/2,rack.y/2,0,rack.x+600,rack.y+1400,2250,330),
  bounds(rack.x,rack.y,0,600,1400,2250,136),
  shift(bounds(0,259,-23,530,798,46,82),at(origin)),
  shift(bounds(0,259,-23,530,798,groups.at(-1)[3]+65,65),at(origin)),
  shift(bounds(0,0,-73,1000,1000,153,135),packageOrigin,packageScale),
  shift(bounds(0,0,layers[0][3]-75,1000,1000,layers.at(-1)[3]-layers[0][3]+155,130),packageOrigin,packageScale),
  shift(bounds(0,0,-40,1036,892,170,96),dieOrigin,packageScale*dieScale),
  shift(bounds(0,0,-40*depth,1036,690,112*depth,86),coreOrigin,unitScale),
  shift(bounds(0,0,-40*depth,1036*spread,690*spread,112*depth+lift,54),coreOrigin,unitScale)
];
const silicon={sites,siteLift,dieScale:packageScale*dieScale};
const data={network,silicon,steps,stops,dieOrigin,coreOrigin,unitScale,coreLabels,shots,groups,layers,origin:at(origin),packageOrigin,packageScale,
  vx:at([1,0,0]),vy:at([0,1,0]),vz:at([0,0,1]),travel,
  slotZ:origin[2],rackOrigin:at([rack.x,rack.y,0])};
const textures=`
<pattern id="reticle" width="17" height="17" patternUnits="userSpaceOnUse">
  <rect width="15.5" height="15.5" rx=".8" fill="var(--cell)"/>
  <rect x="1" y="1" width="3" height="13.5" fill="var(--bank)"/>
  ${seq(4,i=>`<rect x="6" y="${2+i*3}" width="8" height="1" fill="var(--bank)"/>`)}
</pattern>
<pattern id="store" width="6" height="6" patternUnits="userSpaceOnUse">
  <rect width="6" height="6" fill="var(--bank)"/><rect width="5" height="5" fill="var(--cell)"/>
</pattern>
<pattern id="matrix" width="5" height="5" patternUnits="userSpaceOnUse">
  <rect width="5" height="5" fill="var(--bank)"/><rect width="4" height="4" fill="var(--cell)"/>
</pattern>
<pattern id="lane" width="9" height="9" patternUnits="userSpaceOnUse">
  <rect width="9" height="9" fill="var(--cell)"/><rect width="1" height="9" fill="var(--bank)"/>
</pattern>
<pattern id="mesh" width="8" height="7" patternUnits="userSpaceOnUse"><circle cx="4" cy="3.5" r="2.6" fill="var(--slot)"/></pattern>
<pattern id="boardTracks" width="36" height="92" patternUnits="userSpaceOnUse">
  <path d="M0 0V32L18 50V92 M18 0V32L36 50V92 M6 0V29L24 47V92 M12 0V26L30 44V92" fill="none" stroke="var(--trace)" stroke-width="1.3"/>
</pattern>
<pattern id="lands" width="22.7" height="22.7" patternUnits="userSpaceOnUse"><rect x="6" y="6" width="9.4" height="9.4" fill="var(--trace)"/></pattern>
<pattern id="landsSmall" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="1.1" fill="var(--trace)"/></pattern>
<filter id="floor" x="-40%" y="-50%" width="180%" height="200%"><feGaussianBlur stdDeviation="34"/></filter>
<clipPath id="slot-window"><path id="aperture"/></clipPath>`;
const binding=read('../ai-infra-research/patterns/atlas-950-components/part-binding.js');
const html=`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Atlas 950 SuperPoD · Anatomy</title>
<style>${k.ISO_CSS}
${read('style.css')}</style></head>
<body class="iso" data-theme="light">
<header><h1></h1>
<div class="routes" role="group" aria-label="播放路径">
<button data-route="compute" aria-pressed="true">NPU 拆解</button><button data-route="lingqu" aria-pressed="false">灵衢互联</button>
</div><div id="facts"></div></header>
<main><svg id="world" class="iso-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="从 Atlas 950 超节点、计算柜和 NPU 刀片逐层展开到 950DT 封装、AI Die 与 AI Core">
<defs>${textures}${finDefs}${defs}${interconnectDefs}</defs>${world}
<g id="interconnect" style="display:none">${interconnectArt}</g></svg>
<svg id="annotations" aria-label="组件标注"></svg>
<button class="detail-control" id="rear" hidden aria-pressed="false">查看背面</button>
<button class="detail-control" id="separate" hidden aria-pressed="false">拆解封装</button>
<button class="detail-control" id="assemble" hidden aria-pressed="true">合拢单核</button>
<div id="route-tools" hidden>
<select id="choose-lane" aria-label="灵衢互联刀片">${layout.lanes.map(({id},i)=>`<option value="${i+1}">${id}</option>`).join('')}</select>
<select id="choose-port" aria-label="L1 上行光口">${seq(layout.ports,i=>`<option value="${i+1}">P${String(i+1).padStart(2,'0')}</option>`)}</select>
<output id="receiver"></output>
<button id="group-ports" aria-pressed="false" hidden>同组 4 路</button>
</div></main>
<div id="tip" role="tooltip" hidden></div>
<nav class="player" aria-label="动画播放控制">
<div class="player-row"><button id="play" class="icon-button" aria-label="暂停播放"></button>
<button id="reset" class="icon-button" aria-label="重置播放">↺</button>
<div class="steps">${steps.map(([name],i)=>`<button data-step="${i}" aria-label="步骤 ${i+1}：${name}"><span>0${i+1}</span>${name}</button>`).join('')}</div></div>
<input id="timeline" type="range" min="0" max="${stops.at(-1)}" step="0.01" value="0" aria-label="播放进度"></nav>
<script>${binding}
const scene=${JSON.stringify(data)};
${read('live.js')}
${read('network.js')}
start();</script></body></html>`;
writeFileSync(new URL('index.html',import.meta.url),html);
writeFileSync(new URL('index-dark.html',import.meta.url),html.replace('<body class="iso" data-theme="light">','<body class="iso" data-theme="dark">'));
console.log('Built Atlas 950 Anatomy · '+fleet.length+' cabinets · '+slot.id+' · NPU '+target.id);
