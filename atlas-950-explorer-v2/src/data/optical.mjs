// One-based panel numbers. The reference uses zero-based plane, slot and port
// indices internally. Only bus uplinks belong here, never I/O or NPU access.
export function createFabric(configurations){
  const byId=id=>configurations.find(c=>c.id===id)
  const modes={
    reference:{...byId('reference'),name:'256 卡 · 4+1 参考推演'},
    cloud:{...byId('cloud'),name:'1024 卡 · 16+2 同柜'},
    split:{...byId('cloud'),name:'1024 卡 · 16+2 跨柜'},
    product:{...byId('product'),name:'1024 卡 · 16+4 参考推演'}
  }
  function l1(port){
    const i=port-1
    return {row:i%16+1,col:Math.floor(i/16)+1,pic:Math.floor(i/4)+1,sub:i%4+1}
  }
  function l2(port){
    return {row:(port-1)%8+1,col:Math.floor((port-1)/8)+1}
  }
  function pair(mode,rack,lane,port){
    const config=modes[mode]
    if(!Object.hasOwn(modes,mode)||![rack,lane,port].every(Number.isInteger)||rack<1||rack>config.compute||lane<1||lane>4||port<1||port>32)throw RangeError('无效的上联光口')
    const {pic,sub,col}=l1(port)
    const plane=2*(lane-1)+col
    const half=sub<=2?0:1
    // Two successive L2 rows per plane-local PIC. In the 4+1 case four
    // compute racks occupy four columns, leaving room for three more planes.
    const row=2*((pic-1)%4)+1+(port-1)%2
    const column=mode==='reference'?rack+4*(lane-1):rack
    const peer=(column-1)*8+row
    const split=mode==='split'
    const planesPerCabinet=8/config.fabric
    const cabinet=split?half+1:1+Math.floor((plane-1)/planesPerCabinet)
    const pairsPerCabinet=config.compute/config.fabric/2
    const device=split?plane:1+half+2*((plane-1)%pairsPerCabinet)
    const number=config.npu+(rack-1)*128+(lane-1)*32+port
    return {mode,rack,lane,port,pic,sub,plane,half,cabinet,device,peer,row,column,number}
  }
  // Reverse lookup from a numbered L2 socket. Keep it derived from the
  // forward map so both ends always describe the same physical pair.
  const indices=new Map()
  function source(mode,cabinet,device,peer){
    if(!indices.has(mode)){
      const index=new Map()
      for(let r=1;r<=modes[mode].compute;r++)for(let l=1;l<=4;l++)for(let p=1;p<=32;p++){
        const edge=pair(mode,r,l,p)
        const key=[edge.cabinet,edge.device,edge.peer].join('/')
        if(index.has(key))throw Error('重复的 L2 接收口 '+key)
        index.set(key,edge)
      }
      indices.set(mode,index)
    }
    return indices.get(mode).get([cabinet,device,peer].join('/'))
  }
  return {modes,l1,l2,pair,source}
}
