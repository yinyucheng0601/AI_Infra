import {boardLayout} from './boards.mjs'
import {product,reference,a5} from './specifications.mjs'

// Metres, cabinet origin at floor centre. Front is +Z. OU numbers increase from the bottom. Display IDs still run top down.
const {heightMm,widthMm,depthMm}=product.rack
const cCount=a5.nodesPerRack,nCount=reference.bladesPerRack
// Atlas 950 SuperPoD v01, table 4-6. Keep physical OU independent of logical node ID.
const half=cCount/2,slotPitch=.048,bladeHeight=.0465
const at=ou=>+(1.135+(ou-22.5)*slotPitch).toFixed(5)
const slots=[31,30,29,28,26,25,24,23,21,20,19,18,17,16,15,14].map((ou,i)=>{
  const isNpu=i>=half && i<half+nCount
  const number=i+1-(isNpu?half:i>=half?nCount:0)
  return {id:(isNpu?'N':'C')+String(number).padStart(2,'0'),kind:isNpu?'NPU':'CPU',
    index:i+1,ou,y:at(ou)}
})
const ioSlots=[27,13].map((ou,i)=>({id:'IO0'+(i+1),kind:'IO',ou,y:at(ou)}))
const front=[...slots,...ioSlots].sort((a,b)=>b.ou-a.ou)
const lanes=Array.from({length:a5.l1PerRack},(_,i)=>({id:'L1.0'+(i+1),x:(i-1.5)*.1}))
export const layout={
  height:heightMm/1000,width:widthMm/1000,depth:depthMm/1000,
  slotPitch,slots,lanes,ioSlots,front,joinZ:-.13,bladeWidth:.530,bladeHeight,
  // Nominal dimensions in metres. 3 x 2 OU at the top, six supplies per shelf.
  bladeScale:bladeHeight/.09,shelves:[43.5,41.5,39.5].map(at),
  l1:{height:1.018,width:.0793,depth:.370},ouCenters:Array.from({length:44},(_,i)=>at(i+1)),
  switchY:(slots[half].y+slots[half+nCount-1].y)/2,
  npuCount:reference.npuPerBlade,cpuCount:product.maxCpu/product.computeRacks/cCount,
  dimms:product.maxDdrSlots/product.computeRacks/cCount,ports:a5.portsPerL1,
  travel:{compute:.69,network:-.38,power:.3,patch:.47}
}
layout.boards=boardLayout(layout)
