import {sources,product as p,silicon as chip,a5,reference,configurations,portsPerRack,planes} from './data/specifications.mjs'

const fmt = n => n.toLocaleString('en-US')
const links = (...keys) => '<div class="references">'+keys.map(key=>{
  const {label,url,section}=sources[key]
  return `<a href="${url}" title="${section}" target="_blank" rel="noreferrer">${label} ↗</a>`
}).join('')+'</div>'
const metrics = rows => '<div class="metrics">'+rows.map(([value,label])=>
  `<div><strong>${value}</strong><span>${label}</span></div>`).join('')+'</div>'
const details = rows => '<dl>'+rows.map(([key,value])=>
  `<div><dt>${key}</dt><dd>${value}</dd></div>`).join('')+'</dl>'
const {heightMm,widthMm,depthMm,ou,cooling,input}=p.rack
const rack = metrics([
  [a5.npuPerRack,'单柜 NPU 数量'],[p.memoryGB+' GB','每颗片上内存'],[fmt(p.memoryGB*a5.npuPerRack)+' GB','单柜片上内存合计']
])+details([
  ['机柜尺寸 · 高 × 宽 × 深',`${heightMm} × ${widthMm} × ${depthMm} mm · ${ou} OU`],
  ['计算刀片 · 高 × 宽','46.5 × 530 mm · 1 OU'],
  ['计算节点',`${a5.nodesPerRack} 个 / 柜 · 每节点 ${a5.npuPerRack/a5.nodesPerRack} 颗 ${p.chip}`],
  ['单柜互联带宽',`最高 ${a5.npuPerRack} × ${p.bidirectionalTBpsPerNpu} TB/s · 双向`],
  ['供电输入',input.join(' / ')],['散热方式',cooling]
])+`<p class="note">模型中 ${reference.bladesPerRack} 片 NPU 刀片位于中段，每片 ${reference.npuPerBlade} 颗。上下各 4 片 CPU 刀片，后部 4 片 L1 垂直对接。I/O 转换刀片位于 13 和 27 OU。柜顶 3 个电源框共 18 个电源模块。</p>`+links('product','cloud')
const silicon = metrics([[chip.aiDie,'计算裸片 · AI Die'],[chip.ioDie,'接口裸片 · IO Die'],[chip.memoryModules,'片上内存模块']])+details([
  ['高速片上内存','HiZQ 2.0 · 4 个模块'],['整机选用容量',p.memoryGB+' GB / 颗'],['芯片最高容量',chip.maxMemoryGB+' GB / 颗'],
  ['单颗内存带宽','最高 '+chip.maxMemoryTBps+' TB/s'],
  ['Cube / Vector 核数组合',chip.variants.map(v=>v.cube+' / '+v.vector).join('　·　')],
  ['单核局部存储','L1 512 KB · L0A / L0B 各 64 KB · L0C 256 KB · UB 合计 512 KB']
])+'<p class="note">封装构成来自架构白皮书第 3 章。核内视图采用 36 Cube 档，每片展示 18 个 AI Core。布局与编号参考 Ascend Lab 3D，尺寸与间距不代表实测值。</p>'+links('silicon','product')
const network = `<table aria-label="按配置比较机柜和上联数量">
  <thead><tr><th>配置依据</th><th>NPU</th><th>计算柜</th><th>互联柜</th><th>上联口</th></tr></thead>
  <tbody>${configurations.map(c=>`<tr data-config="${c.id}"><th scope="row">${c.label}</th><td>${fmt(c.npu)}</td><td>${c.compute}</td><td>${c.fabric}</td><td>${c.uplinks===null?'未列出':fmt(c.uplinks)}</td></tr>`).join('')}</tbody>
  </table>`+details([
  ['A5 多柜 · 每柜 L1',`${a5.l1PerRack} 片 × ${a5.portsPerL1} 口 = ${portsPerRack} 个 ${a5.portGbps}G 口`],
  ['A5 总线面',`${planes} 个平面 · 每平面 ${a5.l2PerPlane} 台 L2 设备`],
  ['光口配对','每组 4 个子口。1、2 接第一台 L2，3、4 接第二台 L2。']
])+`<p class="note">16+2 采用华为云 A5 分组规则。同柜和跨柜指同一平面的两台 L2 所在位置。4+1 和 16+4 的逐口配线按参考模型推演，实际端口以安装线表为准。</p>`+links('cloud','product','reference')
export function renderSpecs(credits) {
  const pages=[['rack','计算柜',rack],['chip',chip.model,silicon],['network','组网配置',network]]
  return `<dialog id="about" aria-labelledby="spec-title">
  <form method="dialog"><button class="close" aria-label="关闭">×</button></form>
  <span class="eyebrow">${p.name}</span><h2 id="spec-title">硬件规格</h2>
  <div class="sections" role="group" aria-label="规格类别">${pages.map(([key,label],i)=>`<button aria-pressed="${!i}" aria-controls="spec-${key}">${label}</button>`).join('')}</div>
  ${pages.map(([key,label,html],i)=>`<section id="spec-${key}" aria-label="${label}" ${i?'hidden':''}>${html}</section>`).join('')}
  <details><summary>关于模型与素材授权</summary>${credits}</details></dialog>`
}
