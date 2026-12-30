const estimateForm=$('peak-form')
const peakSelect=(id,items,label)=>labChoice(id,items.map(v=>[v,v]),items[0],label)
estimateForm.innerHTML=peakSelect('peak-format',Object.keys(fleetData.peaks),'计算精度')+
  labChoice('peak-cores',[36,32,28].map(v=>[v,v+' Cube']),36,'芯片档位')+
  labChoice('peak-n',[1024,4096,8192].map(n=>[n,'N = '+n]),1024,'方阵边长')
function renderPeak(){
  const format=$('peak-format').value,n=+$('peak-n').value,count=+$('peak-cores').value
  const {ops,us,total,cube,vector}=fleetData.peak(format,count,n)
  const unit=format.startsWith('INT')?'TOPS':'TFLOPS'
  const show=v=>v?v+' '+unit:'未单列'
  $('peak-result').innerHTML=opMetric('合计 · 原表',show(total))+opMetric('Cube',show(cube))+opMetric('Vector',show(vector))+
    (total?opMetric('刀片 / 柜 / 256 卡', [8,64,256].map(k=>opFmt(k*total/1000)).join(' / ')+' P'+unit.slice(1)):'')+
    (cube?opMetric('单 Cube 均值',show(opFmt(cube/count,4)))+opMetric('2N³',opFmt(ops/1e9,4)+(format.startsWith('INT')?' GOP':' GFLOP'))+
    opMetric('仅 Cube · 理论下限',us.toFixed(4)+' μs'):'')+
    (vector?opMetric('单 Vector 均值',show(opFmt(vector/(count*2),4))):'')
}
estimateForm.onchange=renderPeak
renderPeak()
$('cube-open').onclick=()=>{
  showSpecs('spec-chip')
  $('about').showModal()
  $('peak-form').scrollIntoView({block:'center'})
}
$('opt-chart').onclick=()=>{
  const {mode,rack,lane,port}=route
  const c=fleetData.catalog.find(c=>c.map===(mode==='split'?'cloud':mode))
  Object.assign(fleetState,{id:c.id,rack,lane,port,split:mode==='split',detail:false,access:false,node:1,chip:1})
  openMenu('cluster')
}
$('spec-fleet').onclick=e=>{
  const b=e.target.closest('[data-cluster]')
  if(!b)return
  $('about').close()
  Object.assign(fleetState,{id:b.dataset.cluster,rack:1,node:1,chip:1,lane:1,port:1,peer:8,split:false,detail:false})
  fleetState.access=!fleetConfig().fabric
  openMenu('cluster')
}
