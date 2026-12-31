import canvasKit from '../wse-atlas-integration/design/canvas-kit.cjs';
import {writeFileSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {topView,k,at,bounds,g,seq} from './drawing.mjs';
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
<linearGradient id="silver-contact" x1="0" y1=".2" x2="1" y2=".8">
  <stop stop-color="#a7a7a7"/><stop offset=".34" stop-color="#dfdfdf"/>
  <stop offset=".57" stop-color="#c9c9c9"/><stop offset=".87" stop-color="#a4a4a4"/>
  <stop offset="1" stop-color="#b4b4b4"/>
</linearGradient>
<linearGradient id="silicon-silver" x1="0" y1=".2" x2="1" y2=".8">
  <stop stop-color="#909090"/><stop offset=".35" stop-color="#c5c5c5"/>
  <stop offset=".6" stop-color="#ababab"/><stop offset=".88" stop-color="#909090"/>
  <stop offset="1" stop-color="#a0a0a0"/>
</linearGradient>
<linearGradient id="silicon-graphite" x1="0" y1=".2" x2="1" y2=".8">
  <stop stop-color="#484848"/><stop offset=".36" stop-color="#737373"/>
  <stop offset=".88" stop-color="#454545"/><stop offset="1" stop-color="#555"/>
</linearGradient>
<linearGradient id="brushed-face" x1="0" y1="0" x2="0.85" y2="1">
  <stop stop-color="#6a6a6a"/><stop offset="1" stop-color="#565656"/>
</linearGradient>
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
// Compile both camera positions from the same hardware model. Only the
// active SVG is in the document, so references and hit targets stay unique.
if(topView){
  shots[1]=shift(bounds(0,0,0,600,2250,0,136),at([rack.x,rack.y,0]));
  shots[3]=shift(bounds(0,259,0,2850,960,0,80),at(origin));
  shots[5]=shift(bounds(0,0,0,4440,2380,0,90),packageOrigin,packageScale);
}
const art=`<defs>${finDefs}${defs}${interconnectDefs}</defs>${world}<g id="interconnect" style="display:none">${interconnectArt}</g>`;
if(topView){
  writeFileSync(1,JSON.stringify({data,art}));
  process.exit(0);
}
const top=JSON.parse(execFileSync(process.execPath,[process.argv[1],'--top-scene'],{maxBuffer:8e6}));
const {css:system,js:controls,dial}=canvasKit();
const binding=read('../ai-infra-research/patterns/atlas-950-components/part-binding.js');
const html=`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Atlas 950 SuperPoD · Anatomy</title>
<style>${system}
${k.ISO_CSS}
${read('style.css')}</style></head>
<body id="workspace-stage" class="iso" data-theme="light">
<header><div class="heading"><h1></h1><div id="facts"></div></div>
<div class="routes"></div><div class="tools">
<button id="theme" data-liquid-glass="icon" data-ui-action="theme" aria-label="深色模式"><svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true">
<path class="moon" d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>
<g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/></g></svg></button>
</div></header>
${dial.replace(/^[ \t]+$/gm,'')}
<main>
<svg id="world" class="iso-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="从 Atlas 950 超节点、计算柜和 NPU 刀片逐层展开到 950DT 封装、AI Die 与 AI Core">
<defs>${textures}</defs><g id="geometry">${art}</g></svg>
<template id="plan"><svg><g id="geometry" class="top-view">${top.art}</g></svg></template>
<svg id="annotations" aria-label="组件标注"></svg>
<button class="detail-control" id="rear" hidden aria-pressed="false">查看背面</button>
<button class="detail-control" id="blade-toggle" hidden aria-pressed="false">展开刀片</button>
<button class="detail-control" id="separate" hidden aria-pressed="false">拆解封装</button>
<button class="detail-control" id="assemble" hidden aria-pressed="true">合拢单核</button>
<div id="route-tools" data-liquid-glass="control" hidden>
<select class="ui-select" id="choose-lane" aria-label="灵衢互联刀片">${layout.lanes.map(({id},i)=>`<option value="${i+1}">${id}</option>`).join('')}</select>
<select class="ui-select" id="choose-port" aria-label="L1 上行光口">${seq(layout.ports,i=>`<option value="${i+1}">P${String(i+1).padStart(2,'0')}</option>`)}</select>
<output id="receiver"></output>
<button id="group-ports" aria-pressed="false" hidden>同组 4 路</button>
</div></main>
<div id="ui-tooltip" role="tooltip" hidden></div>
<nav class="player" aria-label="动画播放控制">
<div id="transport"></div>
<div class="steps training-steps">${steps.map(([name],i)=>`<button data-step="${i}" aria-label="步骤 ${i+1}：${name}">${name}</button>`).join('')}</div>
</nav>
<script>${binding}

${controls}
const scenes={iso:${JSON.stringify(data)},top:${JSON.stringify(top.data)}};
let scene=scenes.iso;
${read('live.js')}
${read('route-switch.js')}
${read('network.js')}
start();</script></body></html>`;
writeFileSync(new URL('index.html',import.meta.url),html);
writeFileSync(new URL('index-dark.html',import.meta.url),html.replace('<body id="workspace-stage" class="iso" data-theme="light">','<body id="workspace-stage" class="iso" data-theme="dark">'));
console.log('Built Atlas 950 Anatomy · '+fleet.length+' cabinets · '+slot.id+' · NPU '+target.id);
