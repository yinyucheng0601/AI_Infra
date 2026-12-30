// Four participants from the supplied research report, appendices 01, 02 and 06.
// Byte counts describe logical sends. They never incorporate link hops or receives.
export function createCollectives(){
  const ranks=[0,1,2,3]
  const sizes=[4,16,64,256,1024,2048,4096,8192,16384,65536,262144,1048576,160,2560,20480,81920].sort((a,b)=>a-b).map(n=>n*1024)
  const operators={
    AllReduce:'每卡输入',AllGather:'每卡输出',ReduceScatter:'每卡输入',AlltoAll:'每卡输入',
    Broadcast:'根卡输入',Reduce:'每卡输入',Gather:'根卡输出',Scatter:'根卡输入','Send/Recv':'消息大小'
  }
  const placements={node:'同节点',rack:'同柜跨节点',cross:'跨柜'}
  function locate(mode,blade=1,npu=1){
    const i=npu-1,col=i%4,row=Math.floor(i/4),other=col<2?3:0
    const corners=[i,4*row+other,4*(1-row)+other,4*(1-row)+col]
    return ranks.map(rank=>({rank,rack:mode==='cross'?rank+1:1,
      blade:mode==='node'?blade:1+(blade-1+rank*2)%8,
      npu:1+(mode==='node'?corners[rank]:(i+rank*3)%8)}))
  }
  function compute({op='AllReduce',mode='node',size=1048576,blade=1,npu=1,root=0,peer=1,gbps=800}={}){
    if(!Object.hasOwn(operators,op)||!Object.hasOwn(placements,mode)||!sizes.includes(size)||
      ![blade,npu].every(n=>Number.isInteger(n)&&n>=1&&n<=8)||!ranks.includes(root)||
      !ranks.includes(peer)||(op==='Send/Recv'&&root===peer)||![400,800,1600].includes(gbps))throw Error('通信配置无效')
    const sites=locate(mode,blade,npu),rounds=[],sent=[0,0,0,0],received=[0,0,0,0]
    // Bit r records the contribution of rank r. Read a snapshot so concurrent
    // events never consume data that was received during the same round.
    let cells=ranks.map(r=>ranks.map(c=>{
      if(op==='AllReduce'||op==='ReduceScatter')return 1<<r
      if(op==='Scatter')return r===root?1<<root:0
      return r===c?1<<r:0
    }))
    const message=(from,to,chunk='',bytes=size/4)=>({from,to,chunk,bytes})
    const rooted=(from,to)=>message((root+from)%4,(root+to)%4,'',size)
    function round(phase,events){
      const loads=new Map()
      let total=0,cross=0
      for(const e of events){
        sent[e.from]+=e.bytes;received[e.to]+=e.bytes;total+=e.bytes
        const a=sites[e.from],b=sites[e.to]
        if(a.rack!==b.rack)cross+=e.bytes
        // Assume one independent directed link per local pair, or one
        // ingress/egress per participating tray and rack for remote transfers.
        const path=mode==='node'?['ub'+e.from+'-'+e.to]:['tx'+e.from,'rx'+e.to]
        if(mode==='cross')path.push('up'+a.rack,'down'+b.rack)
        for(const link of path)loads.set(link,(loads.get(link)||0)+e.bytes)
      }
      if(events[0].chunk){
        const before=cells
        cells=before.map(row=>row.slice())
        for(const {from,to,chunk} of events){
          const i='ABCD'.indexOf(chunk)
          if(op==='AlltoAll')cells[to][from]=1<<from
          else{
            cells[to][i]|=before[from][i]
            if(phase==='分片求和'||op==='Scatter')cells[from][i]=0
          }
        }
      }
      rounds.push({phase,events,total,cross,cells:events[0].chunk?cells:null,us:Math.max(...loads.values())*8/(gbps*1000)})
    }
    function ring(phase,shift){
      for(let step=0;step<3;step++){
        round(phase,ranks.map(r=>message(r,(r+1)%4,'ABCD'[(r+shift-step+4)%4])))
      }
    }
    if(op==='AllReduce'||op==='ReduceScatter')ring('分片求和',0)
    if(op==='AllReduce'||op==='AllGather')ring('收集分片',op==='AllReduce'?1:0)
    if(op==='AlltoAll')for(const mask of [1,2,3])round('交换分片',ranks.map(r=>message(r,r^mask,'ABCD'[r^mask])))
    if(op==='Broadcast'){
      round('广播',[rooted(0,1)]);round('广播',[rooted(0,2),rooted(1,3)])
    }
    if(op==='Reduce'){
      round('归约',[rooted(2,0),rooted(3,1)]);round('归约',[rooted(1,0)])
    }
    if(op==='Gather'||op==='Scatter')for(const r of ranks)if(r!==root){
      round(op==='Gather'?'汇聚':'分发',[op==='Gather'?message(r,root,'ABCD'[r]):message(root,r,'ABCD'[r])])
    }
    if(op==='Send/Recv')round('点对点',[message(root,peer,'',size)])
    const sum=key=>rounds.reduce((n,r)=>n+r[key],0)
    return {sites,rounds,sent,received,total:sum('total'),cross:sum('cross'),us:sum('us')}
  }
  return {operators,placements,sizes,compute,locate}
}
