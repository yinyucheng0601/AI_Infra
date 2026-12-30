import assert from 'node:assert/strict';
import {layout} from '../atlas-950-explorer-v2/src/data/layout.mjs';
import {product,silicon,configurations} from '../atlas-950-explorer-v2/src/data/specifications.mjs';
export {layout,product,silicon};
export const config=configurations.find(c=>c.id==='product');
export const serial=i=>String(i).padStart(2,'0');
export const slot=layout.slots.find(s=>s.id==='N05');
export const chips=layout.boards.npu.npus.map(({id,x,z})=>({id,x:1000*x,y:1000*z}));
export const target=chips.find(c=>c.id===5);
export const pairs=chips.filter(c=>c.id%2).map(c=>[c,chips[c.id]]);
const perRow=config.compute/2, switches=config.fabric/2;
let r=0,u=0;
export const fleet=Array.from({length:config.compute+config.fabric},(_,i)=>{
  const col=i%(perRow+switches), net=col>=perRow/2&&col<perRow/2+switches;
  return {net,id:net?'U'+serial(++u):'R'+serial(++r),x:col*800,y:Math.floor(i/(perRow+switches))*2050};
});
export const rack=fleet.find(c=>c.id==='R16');
const n=kind=>layout.front.filter(s=>s.kind===kind).length;
assert.equal(n('NPU')*chips.length*config.compute,product.maxNpu);
assert.deepEqual([r,u,n('CPU'),n('IO'),pairs.length],[16,4,8,2,4]);
assert(pairs.every(([a,b])=>a.y===b.y&&Math.abs(b.x-a.x-100)<1e-6));
export const stops=[0,3.5,7,11,15,18.5,23];
export const steps=[
  ['机柜群','Atlas 950 SuperPoD',config.compute+' 个计算柜 · '+config.fabric+' 个互联柜 · '+config.npu.toLocaleString('en-US')+' 颗 NPU'],
  ['计算机柜',rack.id+' · '+product.rack.ou+' OU 计算柜',n('CPU')+' 片 CPU · '+n('NPU')+' 片 NPU · '+n('IO')+' 片 I/O · '+config.perRack+' 颗 NPU'],
  ['拉出刀片',slot.id+' · NPU 刀片','槽位 OU '+slot.ou+' · '+chips.length+' 颗 950DT · '+pairs.length+' 块双芯冷板'],
  ['组件展开',slot.id+' · 刀片拆解','从双芯冷板到主板与托盘 · 5 组组件'],
  ['950DT 封装','950DT · NPU '+serial(target.id),silicon.aiDie+' 颗 AI 裸片 · '+silicon.ioDie+' 颗 I/O 裸片 · '+silicon.memoryModules+' 组 HiZQ 2.0'],
  ['AI Die','AI Die 1 · 计算裸片','18 个 AI Core · 2 个 CPU 位 · L2 缓存'],
  ['AI Core 拆解','AI Die 1 · AI Core 29','1 个 Cube · 2 个 Vector · 3 个 Scalar'],
];
