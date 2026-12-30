export function createTrace(){
  const arr=(n,f)=>Array.from({length:n},(_,k)=>f(k))
  const sum=a=>a.reduce((s,x)=>s+x,0)
  function input(t,i){
    const scale=t===1?64:t===4?512:256
    return (37*i+13*(i*i%97)+17*t+3*t*Math.floor(i/7))%101/scale-50/scale
  }
  const project=(row,type,n,expert=0)=>arr(n,j=>sum(row.map((x,i)=>x*input(type,(expert*row.length+i)*n+j))))
  function runExpert(x,id){
    const gate=project(x,5,12,id),up=project(x,6,12,id)
    const act=gate.map((v,j)=>{
      const g=Math.min(v,10),u=Math.max(-10,Math.min(10,up[j]))
      return u*g/(1+Math.exp(-g))
    })
    return {gate,up,act,out:project(act,7,16,id)}
  }
  function run(edits={}){
    const tokens=arr(8,i=>{
      const x=arr(16,j=>j===0&&Number.isFinite(edits[i])?edits[i]:input(1,16*i+j))
      const rms=Math.sqrt(sum(x.map(v=>v*v))/16+1e-20)
      const norm=x.map((v,j)=>v*(1+input(2,j))/rms)
      const logits=project(norm,3,384)
      const scores=logits.map(z=>Math.sqrt(Math.log1p(Math.exp(z))))
      const biased=scores.map((v,j)=>v+input(4,j))
      const ids=arr(384,j=>j).sort((a,b)=>biased[b]-biased[a]||a-b).slice(0,6)
      const denom=sum(ids.map(id=>scores[id]))+1e-20
      const tasks=ids.map((id,slot)=>({id,slot,token:i,from:Math.floor(i/2),to:Math.floor(id/96),
        weight:scores[id]*1.5/denom,...runExpert(norm,id)}))
      const combined=arr(16,j=>sum(tasks.map(task=>task.out[j]*task.weight)))
      const shared=runExpert(norm,384)
      const result=combined.map((v,j)=>v+shared.out[j])
      return {x,rms,norm,logits,scores,biased,tasks,combined,shared,result}
    })
    const jobs=tokens.flatMap(t=>t.tasks)
    const counts=arr(4,()=>[0,0,0,0])
    for(const job of jobs)counts[job.from][job.to]++
    // Stable ordering retains the token and slot within each source/destination pair.
    for(let r=0;r<4;r++){
      jobs.filter(j=>j.from===r).sort((a,b)=>a.to-b.to).forEach((j,i)=>j.send=i)
      const received=jobs.filter(j=>j.to===r)
      received.forEach((j,i)=>j.receive=i)
      received.sort((a,b)=>a.id-b.id).forEach((j,i)=>j.compute=i)
    }
    return {tokens,jobs,counts,remote:jobs.filter(j=>j.from!==j.to).length}
  }
  function traffic(data,count,from,to){
    const {counts,remote}=data
    const n=from===to?0:counts[from][to],back=from===to?0:counts[to][from]
    const group=[48,remote*64,remote*4,remote*64],pair=[from===to?0:4,n*64,n*4,back*64]
    const scale=count/8,rows=remote*scale,one=rows*5120*2,size=count*5120*4
    return {group,pair,total:sum(group),direct:sum(pair),one,rows,size,scale,send:1.5*size,ring:6*size}
  }
  // A separate four-way K split for the introductory walkthrough.
  function guide(){
    const x=[2,1,3,2],w=[3,-2,1,-1],products=x.map((n,i)=>n*w[i]),y=sum(products)
    const gelu=v=>{
      const h=v/1024
      let area=0
      for(let i=0;i<1024;i++)area+=Math.exp(-(((i+.5)*h)**2)/2)*h
      return v*(.5+area/Math.sqrt(2*Math.PI))
    }
    return {x,w,products,y,after:gelu(y),before:sum(products.map(gelu))}
  }
  return {run,traffic,guide,input}
}
