// Blade coordinates in metres. x runs left to right, +z points at the front panel.
// The report's disassembly scene has its own arbitrary scale and depth origin.
export function boardLayout(layout){
  const {lanes,slots,switchY,npuCount,cpuCount,dimms,joinZ}=layout
  const list=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
  const pitch=lanes[1].x-lanes[0].x,scale=pitch/.428
  const center=.2195,depths=[.396,1.610]
  const rows=depths.map(z=>center+(z-(depths[0]+depths[1])/2)*scale)
  const npus=list(npuCount,i=>{
    const col=i%4,row=Math.floor(i/4)
    return {id:i+1,row:row+1,col:col+1,x:(col-1.5)*.428*scale,z:rows[row]}
  })
  const edgeCaps=[-1,1].flatMap((s,k)=>list(11,i=>({
    id:k*11+i+1,x:s*.211,z:[-.042,.010,.061,.112,.163,.270,.321,.372,.423,.474,.526][i]
  })))
  const resistors=npus.flatMap(chip=>[-1,1].flatMap(side=>
    list(9,i=>({
      ref:'R'+(124+(chip.id-1)*18+(side>0?9:0)+i),chipId:chip.id,side,index:i-4,
      x:chip.x+(i-4)*.0096,z:chip.z+side*.0587
    }))))
  const cpus=list(cpuCount,i=>({id:i+1,x:(i-.5)*.207,z:.18}))
  const perBank=dimms/cpuCount/2
  const memory=cpus.flatMap(({id,x,z})=>[-1,1].flatMap((s,k)=>list(perBank,i=>({
    id:((id-1)*2+k)*perBank+i+1,cpu:id,side:s,x:x+s*(.057+i*.008),z:z+.001
  }))))
  const fans=list(6,i=>({id:i+1,x:(i-2.5)*.069,z:.363}))
  const drives=list(4,i=>({id:i+1,x:-.078+i*.061,z:.547}))
  const modules=slots.filter(s=>s.kind==='NPU').map(s=>({id:s.id,y:s.y-switchY,z:-.316}))
  return {
    tray:{width:.445,depth:.733,z:.25,top:-.031},
    links:lanes.map(({id,x})=>({id,x,z:joinZ+.025})),
    npu:{rows,npus,edgeCaps,resistors,braces:[center-.0225,center+.0225],headerOffset:.094,
      sinks:npus.slice(0,4).map(({x})=>({x,z:.566}))},
    cpu:{cpus,memory,fans,drives},
    fabric:{modules,contacts:layout.front.map(({id,y})=>({id,y:y-switchY})),
      width:layout.l1.depth-.068,depth:layout.l1.height-.018,z:joinZ-.19,top:-.023}
  }
}
