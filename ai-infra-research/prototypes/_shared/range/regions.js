function expandRegion(f){
 const a=f.start,end=f.end,limit=f.sourceSize,last=Math.max(limit,end),w=Math.min(44,Math.floor(515/last))
 const x=563,label=columns[f.stage].label
 const row=(y,low,high,mode)=>strip(x,y,seg(last,j=>j<low||j>=high?['','#202122']:[j,j>=limit?'#feb96f':mode&&j>=f.logicalEnd?'#89937c':j>=a&&j<f.logicalEnd?'#b1ef6b':'#9aaa95']),w)
 const edge=x+limit*w-1.5
 const region=attach(t(427,457+w/2,label==='Workspace'?'Workspace':label+' 逻辑范围')+t(427,515+w/2,'S'+f.stage+' 搬运请求')+
   row(451,0,limit,0)+row(509,a,end,1)+
   '<path d="M'+edge+' 438V558" stroke="#feb96f" stroke-dasharray="3 3"/>'+
   t(edge+10,433,'逻辑末端 '+limit*model.bytes+' B','warn')+
   t(427,588,'超出逻辑范围 '+f.extra*model.bytes+' B','warn')+
   t(606,588,'请求 ['+a+', '+end+')   ·   需要 ['+a+', '+f.logicalEnd+')   ·   实际访问未采集','dim'))
 region.querySelectorAll('g').forEach((node,i)=>{
   const j=i%last
   if(j>=limit&&i<last||i>=last&&(j<a||j>=end))return
   const target=()=>{if(j>=limit)locateFinding(f.id);else selectElement(columns[f.stage].id,j)}
   bindSlot(node,j>=limit?'查看请求依据':'选中来源 '+j,target)
 })
}
function bindSlot(node,title,action){
 node.style.cursor='pointer';node.setAttribute('role','button');node.setAttribute('tabindex','0');node.setAttribute('aria-label',title)
 node.onclick=e=>{e.stopPropagation();if(!moved)action()}
 node.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();action()}}
}
function reductionRegion(a){
 const active=state.d-a,n=a===32?7:8
 memory310(715,792,1.08)
 const g=attach(['GM 请求 · d','UB 计算 · lane','Y 写回 · d'].map((name,r)=>
   t(1125,838+r*60,name)+strip(1270,808+r*60,seg(8,j=>{
     const valid=j<n
     return [valid||!r?(r===1?j:j+a):'–',!valid?(r?'#57595a':'#ffba70'):j===active?'#b1ef6b':'#92a783']
   }),48)+t(1682,838+r*60,(r?n:8)+' 列','dim')).join('')+
   t(1125,1011,n===7?'d = 39 仅有请求，未进入归约与写回':'8 列全部参与计算并写回',n===7?'warn':'dim')+
   t(1530,1011,'Y['+state.c+', '+state.d+']  ←  189 项'))
 g.querySelectorAll('g').forEach((node,i)=>{
   const lane=i%8
   if(lane>=n){
     if(i===7)bindSlot(node,'核查 d = 39 的额外请求',()=>{state.kind='tail';render();inspect()})
     return
   }
   bindSlot(node,'追踪 d = '+(a+lane),()=>{state.d=a+lane;state.kind='output';render()})
 })
}
