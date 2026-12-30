export function createFleet(){
  // Appendix 09. Coordinates, branch choices and cable runs are model parameters.
  const catalog=[
    ['950-64','950 单柜',1,8,8,0,'单柜电互联'],
    ['950-128','950',2,8,8,1,'扩展组合'],
    ['950-256','950',4,8,8,1,'参考配线','reference'],
    ['950-512','950',8,8,8,2,'扩展组合'],
    ['950-1024','950 产品版',16,8,8,4,'官网柜数 · 配线推演','product'],
    ['950-1024-16+2','950 华为云',16,8,8,2,'A5 配对 · 柜位示例','cloud'],
    ['950-8192','950 规划版',128,8,8,32,'2025 规划 · 8 组仅展示接入'],
    ['flex-4','950 Flex 高密',2,4,16,1,'47U · 每柜 4 节点'],
    ['flex-2','950 Flex 灵活',4,2,16,2,'47U · 每柜 2 节点'],
    ['850e-32','850E',2,2,8,1,'单层 · 柜位示例'],
    ['850e-64','850E',2,4,8,1,'单层 · 柜位示例'],
    ['850e-96','850E',4,3,8,1,'单层 · 柜位示例'],
    ['850e-768','850E',32,3,8,8,'双层 · 仅展示接入'],
    ['850-32','850',2,2,8,1,'950PR · 参考组合'],
    ['850-64','850',2,4,8,1,'950PR · 参考组合'],
    ['650e-16','650E 双机',1,2,8,0,'两机直连 · 56 条机内边 + 64 条跨机边'],
    ['a2-256','800T A2',4,8,8,0,'RoCE 双平面 · 柜间 400GE 为模型值']
  ].map(([id,name,racks,nodes,chips,fabric,note,map])=>({
    id,name,racks,nodes,chips,fabric,note,map,type:id.split('-')[0],total:racks*nodes*chips
  }))
  const specs={
    '950':['950DT','液冷 · 44 OU','8 片 NPU / 8 片 CPU','4 张 L1 · 每张 32 个上行口'],
    flex:['950DT','上下抽屉各 8 颗 · 8 块双芯冷板','双路鲲鹏 950 · 24 槽 · 6400 MT/s','10 盘位 · 5 组风扇 · 双路 380 V AC'],
    '850e':['950DT','14U · 447 × 920 × 618.8 mm','30 风扇 N+1 · 6 × 3 kW 5+1','最大输入 15.6 kW · 模型值'],
    '850':['950PR','风冷 · 上下各 4 颗','中部 CPU · 背部风扇墙 · 顶部电源'],
    '650e':['950DT','14U · 447 × 920 × 618.8 mm','30 风扇 N+1 · 6 × 3 kW 5+1','最大输入 14.5 kW · 双机 1.68 TB/s'],
    a2:['A2','4U · 447 × 790 × 175 mm','4 颗鲲鹏 920 · 32 槽 DDR4 3200 MT/s','8 风扇 · 4 × 2.6 kW 2+2 · 8 × 200GE']
  }
  const averages={
    '950':[1024,{FP8:1000,MXFP4:2000}],flex:[128,{FP8:117,MXFP4:228}],
    '850e':[8,{FP8:7.35,MXFP4:14.27,FP16:3.88}],
    '650e':[8,{FP8:6.43,MXFP4:12.48,FP16:3.4}],a2:[8,{FP16:3,INT8:6,FP32:.79}]
  }
  const peaks={
    FP16:[[547,486,425],[486,432,378],[60,54,47]],
    MXFP4:[[2007,1784,1561],[1946,1730,1513]],
    FP8:[[1034,919,804],[973,865,756]],
    TF32:[[273,243,212],[243,216,189]],
    INT8:[[1034,919,804],[973,865,756],[60,54,47]],
    FP32:[null,null,[30,27,23]],INT32:[null,null,[15,13,11]],INT64:[null,null,[7,6,5]]
  }
  peaks.BF16=peaks.FP16
  peaks.INT16=peaks.FP32
  peaks.HiF8=peaks.MXFP8=peaks.FP8
  function peak(precision,cores,n){
    const slot=[36,32,28].indexOf(cores)
    const [total,cube,vector]=peaks[precision].map(a=>a?.[slot])
    const ops=2*n**3
    return {total,cube,vector,ops,us:cube?ops/(cube*1e6):null}
  }
  function samples(number,access,length,rate){
    const history=Array.from({length:60},(_,k)=>Math.round(10*((access?56:62)+14*Math.sin(2.4*number)+
      9*Math.sin(.27*k+number)+3*Math.sin(k+2*number)+6*Math.cos(.12*k)))/10)
    const u=history[59]
    return {history,u,length,throughput:rate*u/100,latency:.26+.022*length+.007*u+(access?0:.39)}
  }
  function direct(){
    const pairs=[]
    for(let i=0;i<16;i++)for(let j=i+1;j<16;j++)pairs.push([i,j])
    return pairs
  }
  return {catalog,specs,averages,peaks,peak,samples,direct:direct()}
}
