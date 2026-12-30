import {createFleet} from './data/fleet.mjs'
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
  ['CPU / 内存槽','16 颗鲲鹏 950 · 192 槽 · 最高 6400 MT/s'],
  ['满配 DDR 容量','192 × 96 GB = 18,432 GB'],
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
const fleet=`<table><thead><tr><th>配置 · 点击打开</th><th>柜 × 节点 × NPU</th><th>互联柜</th></tr></thead><tbody>${
  createFleet().catalog.map(c=>`<tr><th><button data-cluster="${c.id}">${c.name} · ${c.total}</button></th><td>${c.racks} × ${c.nodes} × ${c.chips}</td><td>${c.fabric}</td></tr>`).join('')
}</tbody></table><p class="note">互联柜为 0 表示模型没有独立的互联柜。850 与 850E 的机框尺寸分别处理。规划版与双层方案仅画接入段。</p>`
const ref='https://github.com/mengchengTang/ascend-lab-3d/blob/9fe3342755128ae4c2351a6e6c3294702347fe39/index.html'
const external=(title,url)=>`<a target="_blank" rel="noreferrer" href="${url}">${title} ↗</a>`
const sourcePage=`<h3>设备与网络</h3>${links('product','cloud','silicon')}
<div class="references">${[
  ['图库','https://info.support.huawei.com/computing/tools/gallery/enterprise/ascend-computing'],
  ['2025 规划','https://www.huawei.com/cn/news/2025/9/hc-xu-keynote-speech'],
  ['950 Flex','https://www.hiascend.com/cn/hardware/cluster/950flex'],
  ['风冷方案','https://www.hiascend.com/activities/dynamic-news/20260918-2'],
  ['950PR','https://www.hiascend.com/hardware/processor?tag=950pr'],
  ['650E','https://www.hiascend.com/hardware/ai-server/'],
  ['800T A2','https://e.huawei.com/cn/products/computing/ascend/atlas-800t-a2']
].map(pair=>external(...pair)).join('')}</div>
<p class="note">产品规格、云上组网与模型位置分开使用。端口映射依据 A5 分组规则推演，曲线取自公式，线长采用场景路径。实际槽位和连线需核对安装表。</p>
<h3>算法与模型</h3><div class="references">${[
  ['HCCL Ring','https://www.hiascend.com/doc_center/source/zh/canncommercial/900/API/hcclug/hcclug_000117.html'],
  ['算法选择','https://www.hiascend.com/doc_center/source/zh/canncommercial/900/API/hcclug/hcclug_000115.html'],
  ['Megatron-LM 图 3','https://arxiv.org/pdf/1909.08053#page=4'],
  ['DeepSeek 模型配置','https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214/blob/main/inference/config.json'],
  ['Token Dispatcher','https://github.com/NVIDIA/Megatron-LM/blob/23e00ed0963c35382dfe8a5a94fb3cda4d21e133/megatron/core/transformer/moe/token_dispatcher.py#L625-L632'],
  ['PyTorch 集合通信','https://github.com/pytorch/pytorch/blob/08187d9e0fba026dc8217405802ab5381dc88d90/torch/distributed/distributed_c10d.py#L6118-L6133'],
  ['ProcessGroupHCCL','https://github.com/Ascend/pytorch/blob/2d5543030497003e4d5d44513958d538145cdf62/torch_npu/csrc/distributed/ProcessGroupHCCL.cpp']
].map(pair=>external(...pair)).join('')}</div>
<h3>Ascend Lab 3D · 9fe3342</h3><div class="references">${[
  ['分片与 FFN',12762],['设备与链路',12794],['MoE 与样例记录',12905],['Python 输入',12974],['算子算例',13274],['设备拆解',13342],['算力表',13375]
].map(([title,n])=>external(title,ref+'#L'+n)).join('')}</div>
<p class="note">MoE 使用固定生成式和浏览器双精度运算。ATen 页保留参考项目的 CPU 样例元数据。核函数、实际耗时和端口利用率需同次作业的设备记录。</p>
<h3>复查方法</h3><ol><li>全组发送量应等于接收量，逐跳流量另计。</li><li>固定算法与数据量，更改放置检查跨柜量，更改速率检查耗时。</li><li>分别核对规格、安装位置和运行记录。</li></ol>`
export function renderSpecs(credits) {
  const pages=[['rack','计算柜',rack],['chip',chip.model,silicon+'<h3>方阵估算</h3><div id="peak-form"></div><div id="peak-result"></div><p class="note">芯片合计与各单元独立取整。方阵时间仅取 Cube 峰值，未计访存与通信。</p>'],['network','组网配置',network],['fleet','机型',fleet],['sources','来源',sourcePage]]
  return `<dialog id="about" aria-labelledby="spec-title">
  <form method="dialog"><button class="close" aria-label="关闭">×</button></form>
  <span class="eyebrow">${p.name}</span><h2 id="spec-title">硬件规格</h2>
  <div class="sections" role="group" aria-label="规格类别">${pages.map(([key,label],i)=>`<button aria-pressed="${!i}" aria-controls="spec-${key}">${label}</button>`).join('')}</div>
  ${pages.map(([key,label,html],i)=>`<section id="spec-${key}" aria-label="${label}" ${i?'hidden':''}>${html}</section>`).join('')}
  <details><summary>关于模型与素材授权</summary>${credits}</details></dialog>`
}
