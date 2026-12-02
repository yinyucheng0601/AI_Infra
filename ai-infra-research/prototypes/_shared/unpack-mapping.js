(function(root){
'use strict';
const product=a=>a.reduce((x,y)=>x*y,1),ceil=(a,b)=>Math.ceil(a/b);
function unpack(c){
 const axis=(c.axis+c.shape.length)%c.shape.length,num=c.shape[axis],inner=product(c.shape.slice(axis+1)),outer=product(c.shape.slice(0,axis)),size=inner*outer,max=size>=4096?50:8;
 let cores,split=1;
 if(inner<=1){if(num<max&&size>=4096){split=Math.min(Math.floor(max/num),size);cores=num*split}else cores=Math.min(num,max)}else cores=Math.min(size*num||1,max);
 let path,tasks=[],rowsPerTask=0;
 if(inner>1){const padded=ceil(inner*c.bytes,32)*32;
  if(outer>1&&inner*c.bytes<=32768&&(padded-inner*c.bytes)/c.bytes<=255){path='Row burst';rowsPerTask=Math.min(outer,Math.max(1,Math.floor(32768/padded)));for(let o=0;o<num;o++)for(let r=0;r<outer;r+=rowsPerTask)tasks.push({o,row:r,rows:Math.min(rowsPerTask,outer-r),start:r*inner,count:Math.min(rowsPerTask,outer-r)*inner});}
  else{path='Copy chunk';const tile=32768/c.bytes;for(let o=0;o<num;o++)for(let r=0;r<outer;r++)for(let i=0;i<inner;i+=tile)tasks.push({o,row:r,rows:1,start:r*inner+i,count:Math.min(tile,inner-i)});}
 }else{path='Matrix deinterleave';rowsPerTask=49152/(16*c.bytes);if((c.bytes===2||c.bytes===4)&&num<16)rowsPerTask=Math.floor(Math.min(2048,Math.floor(30720/(num*c.bytes)))/16)*16||rowsPerTask;for(let r=0;r<size;r+=rowsPerTask)for(let o=0;o<num;o+=16)tasks.push({o,cols:Math.min(16,num-o),row:r,rows:Math.min(rowsPerTask,size-r),start:r,count:Math.min(rowsPerTask,size-r)});}
 const ranges=Array.from({length:cores},(_,core)=>({core,start:Math.floor(core*tasks.length/cores),end:Math.floor((core+1)*tasks.length/cores)}));
 tasks=tasks.map((t,id)=>({...t,id:'task-'+id,index:id,core:ranges.find(r=>id>=r.start&&id<r.end).core}));
 return {...c,axis,num,inner,outer,size,cores,path,rowsPerTask,tasks,ranges};
}
function unpackElement(m,o,p){const outer=Math.floor(p/m.inner),i=p%m.inner,src=(outer*m.num+o)*m.inner+i;const task=m.tasks.find(t=>o>=t.o&&o<t.o+(t.cols||1)&&p>=t.start&&p<t.start+t.count);return {id:`y${o}-${p}`,output:o,position:p,src,srcBytes:src*m.bytes,dstBytes:p*m.bytes,outer,inner:i,task};}
const api={unpack,unpackElement};
if(typeof module!=='undefined')module.exports=api;
root.UnpackMapping=api;
})(typeof globalThis!=='undefined'?globalThis:this);
