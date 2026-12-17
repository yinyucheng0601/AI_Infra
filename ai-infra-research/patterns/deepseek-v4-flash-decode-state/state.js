// Logical provenance for one request. No checkpoint values or measured timings.
function decodeModel(cfg) {
  const {sliding_window:win, index_topk:top, num_hidden_layers:depth}=cfg
  const layers=cfg.compress_ratios.slice(0,depth).map((r,id)=>({
    id,r,type:r===0?'SWA':r===4?'CSA':'HCA',hash:id<cfg.num_hash_layers
  }))
  const seq=(n,a=0)=>Array.from({length:n},(_,k)=>a+k)
  const bounds=(r,k)=>[Math.max(0,(k-(r===4?1:0))*r),(k+1)*r-1]
  // Stable synthetic observations, keyed by role, layer, position and entry.
  function sample(role,l,p,k){
    let x=Math.imul(role+1,0x9e3779b1)^Math.imul(l+1,0x85ebca6b)^Math.imul(p+1,0xc2b2ae35)^k
    x=Math.imul(x^(x>>>16),0x7feb352d)
    x=Math.imul(x^(x>>>15),0x846ca68b)
    return ((x^(x>>>16))>>>0)/4294967296
  }
  const tokenAt=p=>Math.floor(sample(0,0,p,0)*cfg.vocab_size)
  function route(layer,p){
    const id=layer.id, token=tokenAt(p)
    const scores=seq(cfg.n_routed_experts).map(k=>{
      const raw=Math.sqrt(Math.log1p(Math.exp(sample(1,id,p,k)*6-3)))
      const rank=layer.hash?sample(2,id,token,k):raw+sample(3,id,0,k)*.3
      return {k,raw,rank}
    }).sort((a,b)=>b.rank-a.rank).slice(0,cfg.num_experts_per_tok)
    const sum=scores.reduce((n,s)=>n+s.raw,0)
    return {token,scores:scores.map(({k,raw})=>({k,w:cfg.routed_scaling_factor*raw/sum}))}
  }
  function snapshot(layer,p,missWrite=false){
    const {r,id}=layer,n=p+1,count=r?Math.floor(n/r):0,rest=r?n%r:0
    const local=seq(Math.min(n,win),Math.max(0,n-win)).map(pos=>({pos,slot:pos%win}))
    // Skip exactly one physical write. The read addresses remain correct.
    const stale=missWrite&&id===2&&p>=win&&p<2*win
    const fault=stale?{slot:0,expected:win,actual:0,expectedId:tokenAt(win),actualId:tokenAt(0),first:p===win}:null
    if(fault)local.find(cell=>cell.slot===fault.slot).pos=fault.actual
    const overlap=r===4
    const buffer=d=>({
      dims:[(overlap?2:1)*r,(overlap?2:1)*d],
      prev:overlap&&count?seq(r,(count-1)*r):[],cur:seq(rest,count*r),
      entries:count,dim:d
    })
    const ids=seq(count)
    const scores=overlap?ids.map(k=>sample(4,id,p,k)*2-1):[]
    const order=overlap?ids.sort((a,b)=>scores[b]-scores[a]||a-b):ids
    const read=overlap?order.slice(0,top):order
    const dropped=overlap?order.slice(top):[]
    const hit=new Set(read),commit=!!r&&n>0&&rest===0
    return {layer,p,fault,local,count,rest,commit,read,hit,dropped,scores,
      slot:p<0?null:p%win,evict:p>=win?p-win:null,
      main:r?buffer(cfg.head_dim):null,index:overlap?buffer(cfg.index_head_dim):null,
      attention:[...local.map(i=>i.slot),...read.map(k=>win+k)],
      created:commit?bounds(r,count-1):null,
      route:p>=0?route(layer,p):null}
  }
  function trackPosition(s,pos){
    const {r}=s.layer,k=r?Math.floor(pos/r):null
    const groups=!r?[]:(r===4?[k,k+1]:[k]).map(i=>({
      id:i,range:bounds(r,i),exists:i<s.count,read:s.hit.has(i)
    }))
    return {pos,slot:pos%win,eviction:pos+win,local:s.local.some(i=>i.pos===pos),groups}
  }
  function pair(t,ids,pos,missWrite=false){
    const rows=ids.map(id=>{
      const layer=layers[id]
      const states=[t-1,t,t+1].map(p=>snapshot(layer,p,missWrite))
      const steps=states.slice(1).map((after,j)=>({before:states[j],after,j}))
      return {layer,states,steps,tracking:states.map(s=>trackPosition(s,pos))}
    })
    return {t,pos,rows}
  }
  // Simulated Decode steps, in position order. Only the L2 Indexer wait varies.
  const limitMs=20
  const timings=[0,0,0,24,0,0].map((wait,i)=>{
    const compute=1,rest=11
    return {p:2048+i,wait,compute,rest,index:wait+compute,total:wait+compute+rest}
  })
  const first=timings.findIndex(t=>t.total>limitMs)
  const slowTrace={layer:2,limitMs,rows:timings,first:timings[first],previous:timings[first-1],
    lookup:p=>timings.find(t=>t.p===p)}
  return {slowTrace,tokenAt,layers,pair,snapshot,trackPosition,bounds,win,top}
}
if(typeof module!=='undefined')module.exports=decodeModel

