import {boardLayout} from './boards.mjs'
import {product,reference,a5} from './specifications.mjs'

// Metres, cabinet origin at floor centre. Front is +Z. Slot 1 is at the top.
const {heightMm,widthMm,depthMm}=product.rack
const cCount=a5.nodesPerRack,nCount=reference.bladesPerRack
const slotPitch=.100,top=1.88,half=cCount/2
const slots=Array.from({length:cCount+nCount},(_,i)=>{
  const isNpu=i>=half && i<half+nCount
  const number=i+1-(isNpu?half:i>=half?nCount:0)
  return {id:(isNpu?'N':'C')+String(number).padStart(2,'0'),kind:isNpu?'NPU':'CPU',
    index:i+1,y:+(top-i*slotPitch).toFixed(4)}
})
const lanes=Array.from({length:a5.l1PerRack},(_,i)=>({id:'L1.0'+(i+1),x:(i-1.5)*.1}))
export const layout={
  height:heightMm/1000,width:widthMm/1000,depth:depthMm/1000,
  slotPitch,slots,lanes,joinZ:-.13,bladeWidth:.468,bladeHeight:.090,
  switchY:(slots[half].y+slots[half+nCount-1].y)/2,
  npuCount:reference.npuPerBlade,cpuCount:product.maxCpu/product.computeRacks/cCount,
  dimms:product.maxDdrSlots/product.computeRacks/cCount,ports:a5.portsPerL1,
  travel:{compute:.69,network:-.38,power:.3,patch:-.24}
}
layout.boards=boardLayout(layout)
