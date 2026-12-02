(function(root){
'use strict';
const product=a=>a.reduce((x,y)=>x*y,1);
const configs=[
 {id:'matrix-tail',shape:[17,19],axis:1,bytes:2,dtype:'FP16'},
 {id:'matrix-compact',shape:[33,3],axis:1,bytes:2,dtype:'FP16'},
 {id:'row-burst',shape:[5,3,7],axis:1,bytes:2,dtype:'FP16'},
 {id:'row-boundary',shape:[1030,3,17],axis:1,bytes:2,dtype:'FP16'},
 {id:'copy-chunk',shape:[1,4,17001],axis:1,bytes:2,dtype:'FP16'},
 {id:'copy-boundary',shape:[2,3,17000],axis:1,bytes:2,dtype:'FP16'}
];
const {unpack,unpackElement}=root.UnpackMapping||(typeof require==='function'&&require('../_shared/unpack-mapping.js'));
const {bindBroadcast}=root.BroadcastMapping||(typeof require==='function'&&require('../_shared/broadcast-mapping.js'));
const expandConfigs=[{id:'broadcast-columns',shape:[2,1,3],target:[2,4,3],bytes:4,dtype:'INT32'},{id:'broadcast-two-stages',shape:[1,3,1],target:[2,3,5],bytes:4,dtype:'INT32'},{id:'broadcast-wide',shape:[2,1,9],target:[2,3,9],bytes:4,dtype:'INT32'}];
function expand(c){let out=product(c.shape),inner=1,repeat=1,stages=[];for(let i=c.shape.length-1;i>=0;i--){if(c.shape[i]===1)repeat*=c.target[i];else{if(repeat!==1){stages.push({outer:out,inner,repeat});inner*=repeat;}repeat=1;out/=c.shape[i];inner*=c.shape[i];}}if(repeat!==1)stages.push({outer:out,inner,repeat});stages=stages.map((s,i)=>({...s,id:'stage-'+i,index:i,source:i===0?'X':((stages.length&1)===((i+1)&1)?'Workspace':'Y'),destination:(stages.length&1)===((i+1)&1)?'Y':'Workspace',step:s.inner*c.bytes>=32?Math.max(1,Math.min(s.outer,Math.floor((240*1024/2/c.bytes)/s.inner))):1}));return {...c,size:product(c.target),inputSize:product(c.shape),stages,cores:1,mapOutput:bindBroadcast(c.shape,c.target,c.bytes)};}
function expandElement(m,p){const {coords,src,srcBytes,dstBytes}=m.mapOutput(p);return {id:'out-'+p,position:p,coords,src,srcBytes,dstBytes};}
// Fixed-revision source adapter. DataCopy count-argument envelopes are NOT device accesses.
function auditExpand(m){
 let values=Array.from({length:m.inputSize},(_,i)=>i),findings=[],stages=[];
 for(const s of m.stages){const inputSize=s.outer*s.inner,next=[];let candidates=[];
  for(let o=0;o<s.outer;o+=s.step){const step=Math.min(s.step,s.outer-o);if(step===1){const chunk=Math.min(122880/m.bytes,s.inner);for(let offset=0;offset<s.inner;offset+=chunk){const cur=Math.min(chunk,s.inner-offset),base=o*s.inner+offset,count=cur+32/m.bytes-1;if(base+count>inputSize)candidates.push({outer:o,offset,start:base,end:base+count,logicalEnd:base+cur,sourceSize:inputSize,extra:base+count-inputSize});}}}
  for(let o=0;o<s.outer;o++)for(let r=0;r<s.repeat;r++)next.push(...values.slice(o*s.inner,(o+1)*s.inner));values=next;
  stages.push({stage:s.index,inputSize,outputSize:next.length,branch:s.step>1?'DataCopyPad/step':'copyIn/count',candidates});
  for(const c of candidates){let p=c.outer*s.inner*s.repeat+c.offset;for(const later of m.stages.slice(s.index+1))p=Math.floor(p/later.inner)*(later.inner*later.repeat)+p%later.inner;findings.push({id:`request-s${s.index}-o${c.outer}-${c.offset}`,type:'count-envelope',status:'investigate',stage:s.index,position:p,source:s.source,...c,title:`S${s.index} · 请求参数超出逻辑输入 ${c.extra*m.bytes} B`,evidence:'copy-request',expression:'count = cur_elems + align_elems - 1',boundary:'count-argument envelope only; CANN version and device access not verified'});}
 }
 let mismatches=[];for(let p=0;p<m.size;p++)if(values[p]!==expandElement(m,p).src)mismatches.push(p);
 return {logical:{checked:m.size,mismatches:mismatches.length,first:mismatches[0]??null},stages,findings,deviceAccess:'unknown'};
}
function context(kind,m,item,evidence,question){return {kind,configuration:m,selection:item,question,evidence,units:{address:'B',time:'ms'},deviceValidation:'not-run-in-this-task'};}
const api={product,configs,expandConfigs,unpack,unpackElement,expand,expandElement,auditExpand,context};if(typeof module!=='undefined')module.exports=api;root.TrialModel=api;
})(typeof globalThis!=='undefined'?globalThis:this);
