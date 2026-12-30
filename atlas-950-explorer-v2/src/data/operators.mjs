// Appendix 07. Numeric probes are independent of the 128 × 128 workload.
export function createOperators(collectives){
  const names=['MatMul','GELU','SiLU','Add','RMSNorm','Softmax','Attention','MatMul + GELU']
  const X=[[1,2,0,-1],[-1,.5,1.5,2],[1,-2,-.5,.5],[.25,-1.5,2,0]]
  const W=[[1,0,-1,1],[-1,2,1,0],[2,1,0,-1],[1,-1,2,1]]
  const V=[[1,2,0,-1],[2,-1,1,0],[0,1,-1,2],[-1,0,2,1]]
  // Ascend Lab 3D @ 9fe3342, o6 / s6 / i0. Only W is shared.
  const fusedX=[[1,2,0,-1],[0,1,-1,2],[1,0,2,1],[-2,1,1,0]]
  const gamma=[1.25,1,.75,1.5]
  const sum=a=>a.reduce((s,x)=>s+x,0)
  const dot=(a,b)=>sum(a.map((x,k)=>x*b[k]))
  const softmax=a=>{
    const max=Math.max(...a),exp=a.map(x=>Math.exp(x-max)),total=sum(exp)
    return {max,exp,total,weights:exp.map(x=>x/total)}
  }
  // Integrate the normal density by its power series on the sample's [-2,2].
  function phi(x){
    let p=x,term=x
    for(let k=1;k<=24;k++){
      term*=-x*x/(2*k)
      p+=term/(2*k+1)
    }
    return .5+p/Math.sqrt(2*Math.PI)
  }
  function sample(op,i,j){
    const fused=op==='MatMul + GELU',a=(fused?fusedX:X)[i],x=a[j],w=W[i][j]
    const base={a,x,w,i,j}
    if(op==='MatMul'||fused){
      const b=W.map(row=>row[j]),y=dot(a,b)
      return {...base,b,y,value:fused ? .5*y*(1+Math.tanh(Math.sqrt(2/Math.PI)*(y+.044715*y**3))):y}
    }
    if(op==='Attention'){
      const scores=W.map(k=>dot(a,k)/Math.sqrt(a.length)),b=V.map(row=>row[j])
      const {weights}=softmax(scores)
      return {...base,b,keys:W,scores,weights,value:dot(weights,b)}
    }
    if(op==='Softmax'){
      const norm=softmax(a)
      return {...base,...norm,value:norm.weights[j]}
    }
    if(op==='RMSNorm'){
      const mean=dot(a,a)/a.length
      return {...base,mean,gamma,g:gamma[j],value:x*gamma[j]/Math.sqrt(mean+1e-5)}
    }
    if(op==='Add')return {...base,value:x+w}
    if(op==='GELU'){const p=phi(x);return {...base,p,value:x*p}}
    if(op==='SiLU')return {...base,value:x/(1+Math.exp(-x))}
    throw Error('Unknown operator')
  }
  const inputs=[[3,1,4,2],[1,3,2,5],[2,2,1,1],[4,2,5,6]]
  const lengths=[128,512,2048]
  function ffn(t,rank,tile){
    if(!lengths.includes(t)||!Number.isInteger(rank)||rank<0||rank>3||
      !Number.isInteger(tile)||tile<1||tile>64)throw RangeError('Invalid FFN slice')
    const width=4096,size=t*width*2,ring=collectives.compute({op:'AllReduce',size})
    const rounds=ring.rounds.map(({phase,cells,events})=>({
      phase,events,cells:cells.map(row=>row.map((mask,c)=>{
        const terms=inputs.flatMap((values,r)=>mask&(1<<r)?[values[c]]:[])
        return {mask,terms,value:mask?sum(terms):null}
      }))
    }))
    return {t,rank,tile,size,rows:t/4,chunk:size/4,sent:ring.sent[rank],total:ring.total,
      flops:4*t*width**2,first:rank*width,last:(rank+1)*width-1,
      k:(tile-1)*64,mac:128*64*128,inputs,rounds}
  }
  // Each step names visible endpoints on the existing AI Core floorplan.
  const read=['读取输入','GM → L2 → L1','busIF','l1Store']
  const load=['装入操作数','L1 → L0A / L0B','l0aStore','l0bStore']
  const mul=['矩阵乘加','Cube → L0C · FP32 64 KiB','cubeUnit','l0cStore']
  const cast=['转换精度','Fixpipe → UB · FP16 32 KiB','l0cStore','ubStore']
  const write=['写回结果','UB → GM · FP16 32 KiB','ubStore','busIF']
  const vector=title=>[title,'UB → Vector → UB · 16,384 项','vectorUnit','ubStore','registers']
  function path(op){
    if(op==='FFN')return [
      ['上投影','按列切分 W₁ · Cube → L0C','l0aStore','l0bStore','cubeUnit','l0cStore'],
      ['激活','Fixpipe → UB → Vector · GELU','ubStore','vectorUnit'],
      ['下投影','按行切分 W₂ · 局部乘加','cubeUnit','l0cStore'],
      ['四卡归约','局部输出 → AllReduce','busIF']]
    if(op==='Attention')return [
      ['读取 Q、K','GM → L2 → L1 · 64 KiB','busIF','l1Store'],load,
      ['计算 QKᵀ',mul[1],'cubeUnit','l0cStore'],
      ['传递分数','L0C → UB · FP32 64 KiB','l0cStore','ubStore'],
      ['缩放与归一化','Vector · ÷ √128 → Softmax','vectorUnit','ubStore'],
      ['装入 P、V','P → L0A · V → L0B','l0aStore','l0bStore'],
      ['计算 PV',mul[1],'cubeUnit','l0cStore'],cast,write]
    if(op.startsWith('MatMul'))return [
      [read[0],read[1]+' · 2 × 32 KiB',...read.slice(2)],load,mul,cast,
      ...(op==='MatMul'?[]:[vector('GELU 激活')]),write]
    const size=op==='Add'?'2 × 32 KiB':op==='RMSNorm'?'32 KiB + γ 256 B':'32 KiB'
    return [['读取输入','GM → L2 → UB · '+size,'busIF','ubStore'],vector(op),write]
  }
  return {names,lengths,sample,ffn,path}
}
