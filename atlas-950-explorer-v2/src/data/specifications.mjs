// Units are decimal. Source scope and version are part of each record.
export const sources = {
  product: {label:'Atlas 950 产品规格', section:'技术规格', url:'https://www.hiascend.com/hardware/cluster'},
  cloud: {label:'华为云 A5 组网', section:'图 1–3、表 1–2', url:'https://support.huaweicloud.com/resmgmt-modelarts/resmgmt-a5_0003.html'},
  silicon: {label:'950 架构白皮书', section:'第 3 章、表 3-1', url:'https://public-download.obs.cn-east-2.myhuaweicloud.com/ascend/'+encodeURIComponent('昇腾950 NPU架构白皮书')+'.pdf#page=12'},
  reference: {label:'256 卡参考模型', section:'9fe3342 · 950-256', url:'https://github.com/mengchengTang/ascend-lab-3d/blob/9fe3342755128ae4c2351a6e6c3294702347fe39/index.html#L12794'}
}
export const product = {
  source:'product', name:'Atlas 950 SuperPoD', chip:'950DT',
  computeRacks:16, fabricRacks:4, maxNpu:1024,
  rack:{heightMm:2250,widthMm:600,depthMm:1400,ou:44,cooling:'液冷',input:['380 V AC','336 V DC','240 V DC']},
  memoryGB:96, maxMemoryTBps:4, bidirectionalTBpsPerNpu:1.68,
  maxCpu:256, cpu:'鲲鹏 950', maxDdrSlots:3072, maxDdrMTps:6400, maxDdrModuleGB:96,
  maxFp8Eflops:1, maxMxFp4Eflops:2, maxDisks:512
}
export const silicon = {
  source:'silicon', model:'950DT', aiDie:2, ioDie:2, memoryModules:4,
  maxMemoryGB:144, maxMemoryTBps:4,
  variants:[{cube:36,vector:72},{cube:32,vector:64},{cube:28,vector:56}]
}
export const a5 = {
  source:'cloud', computeRacks:16, fabricRacks:2, npuPerRack:64, nodesPerRack:8,
  l1PerRack:4, portsPerL1:32, portGbps:800, planesPerL1:2,
  l2PerPlane:2, portsPerL2:128, l2PerFabricRack:8
}
export const reference = {
  source:'reference',computeRacks:4,fabricRacks:1,
  bladesPerRack:8,npuPerBlade:8,l1PerRack:4,portsPerL1:32,l2Devices:4,portsPerL2:128
}
export const portsPerRack = a5.l1PerRack * a5.portsPerL1
export const planes = a5.l1PerRack * a5.planesPerL1
export const configurations = [
  {id:'single',label:'单柜',source:'cloud',compute:1,fabric:0,perRack:a5.npuPerRack,uplinks:0},
  {id:'reference',label:'参考推演',source:'reference',compute:reference.computeRacks,fabric:reference.fabricRacks,
   perRack:reference.bladesPerRack*reference.npuPerBlade,uplinks:reference.computeRacks*reference.l1PerRack*reference.portsPerL1},
  {id:'product',label:'产品规格',source:'product',compute:product.computeRacks,fabric:product.fabricRacks,
   perRack:product.maxNpu/product.computeRacks,uplinks:null},
  {id:'cloud',label:'华为云 A5',source:'cloud',compute:a5.computeRacks,fabric:a5.fabricRacks,
   perRack:a5.npuPerRack,uplinks:a5.computeRacks*portsPerRack}
].map(c=>({...c,npu:c.perRack*c.compute}))
