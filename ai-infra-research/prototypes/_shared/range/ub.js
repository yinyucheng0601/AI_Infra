// Ascend910B host.cpp:111. The capacity surface represents quantities, not UB addresses.
// kernel.cpp:6–15, 615–617, 693–720, 784–804. Task numbers are local to a static plan.
function addBuffer(){
 if(state.syncOpen)return
 const task=selected.task, matrix=model.path==='Matrix deinterleave', row=model.path==='Row burst'
 const active=state.kind==='core'?state.core:task.core
 if(active!==task.core){
   host.querySelector('[data-relation=core-task]')?.remove()
   attach(t(92,512,'C'+active+' · 无任务分配，未进入缓冲区申请路径','dim'));return
 }
 const bytes=model.bytes,request=matrix?188:128,valid=row?model.inner:task.count
 const total=row?Math.ceil(valid*bytes/32)*32/bytes:valid,start=row?Math.floor(state.p/valid)*valid:task.start
 const pos=state.p-start,offset=Math.floor(pos/40)*40,n=Math.min(40,total-offset)
 const pad=total-valid,desc=row?valid*bytes+' → '+total*bytes+' B':valid*bytes+' B'
 const range=model.ranges[active],local=task.index-range.start,slot=local%3
 const stride=row?model.rowsPerTask*total*bytes:32768,used=row?task.rows*total*bytes:task.count*bytes
 const fmt=v=>v.toLocaleString('en-US')
 const ink=attach('<foreignObject x="90" y="435" width="1028" height="218"><div id="coreMount" xmlns="http://www.w3.org/1999/xhtml"></div></foreignObject>')
 const mount=ink.querySelector('#coreMount')
 const buffer=(key,label,capacity,width,cols,rows,cellSize)=>({kind:'buffer',key,label,capacity,frame:{width},grid:{rows,cols,cellSize,gap:2}})
 const children=[buffer('UB','UB 总容量','192 KiB',314,32,6,7)]
 if(!matrix)children.push(buffer('detail',row?'行 '+Math.floor(state.p/valid):'分块 '+task.index,desc,376,n,1,Math.min(16,Math.floor(354/n)-2)))
 const ui=PtoAivCorePattern.render(mount,{id:'unpack-core',title:'Core '+active+'   /   Task '+task.index,frame:{width:1026},layout:{kind:'group',className:'ubFlow',children}})
 overlay=ui.overlay
 const heading=mount.querySelector('h2')
 heading.innerHTML+='<span>Ascend 910B　·　单核静态规划</span><a href="https://asc.gitcode.com/guide/programming_guide/advanced_programming/hardware_implementation/architecture_spec/npu_arch_2201.html" target="_blank" rel="noopener" title="硬件标称容量，实际可用量受编译预留影响">容量依据 ↗</a>'
 const blocks=[{buffer:'UB',label:'InitBuffer 申请量',cellRange:[0,request-1]}]
 if(!matrix)blocks.push({buffer:'detail',label:'有效元素',cellRange:[0,valid-offset-1]},...(pad?[{buffer:'detail',label:'补位',state:'padding',cellRange:[valid-offset,total-offset-1]}]:[]),{buffer:'detail',state:'selected',label:'选中元素',cells:[pos-offset]})
 PtoAivCorePattern.setBufferBlocks(mount,blocks)
 const cap=mount.querySelector('[data-buffer-key="UB"]')
 cap.insertAdjacentHTML('beforeend','<div class="ubNote"><span>1 KiB / 格</span></div>')
 const note=cap.querySelector('.ubNote')
 bindEvidence(note,(matrix?'合计申请 ':'固定申请 ')+request+' KiB',unpackEvidence(matrix,row,stride,used))
 note.prepend(note.lastChild)
 cap.title='标称容量的比例图，灰格不代表实际可用空间。编译器预留未计入。'
 const mid=document.createElement('div');mid.className='partition'
 cap.after(mid)
 if(matrix){
   mid.innerHTML='<strong>矩阵拆分 · 3 个独立申请</strong><div class="allocSplit">'+['srcBuf · 90 KiB','dstBuf · 90 KiB','offsetBuf · 8 KiB'].map(v=>'<span>'+v+'</span>').join('')+'</div><div class="ubNote">申请量合计 188 KiB　·　实际可用量受编译预留影响</div>'
   return
 }
 mid.innerHTML='<strong>轮转缓冲区</strong><span>3 × '+fmt(stride)+' B</span><div class="allocSplit"></div><div class="ubNote"><span>本任务 '+fmt(used)+' B</span><span>槽 '+slot+'</span></div>'
 const split=mid.querySelector('.allocSplit')
 for(let j=0;j<3;j++){
   const index=range.start+Math.floor(local/3)*3+j,target=index<range.end&&model.tasks[index]
   const button=document.createElement('button')
   button.setAttribute('aria-pressed',String(j===slot));button.disabled=!target
   button.innerHTML='B'+j+'<small>'+(target?'Task '+target.index:'本轮空置')+'</small>'
   button.title='ubBuf 相对区间 ['+fmt(j*stride)+', '+fmt((j+1)*stride)+') B'
   if(target)button.onclick=()=>{if(!moved){state.o=target.o;goTo(target.start)}}
   split.appendChild(button)
 }
 const detail=mount.querySelector('[data-buffer-key="detail"]')
 detail.insertAdjacentHTML('beforeend','<div class="ubNote"><span>槽 ['+offset+', '+(offset+n)+') · '+bytes+' B / 格</span><span class="padding">'+(pad?'补位 '+pad+' 项':'无显式补位')+'</span></div>')
 detail.querySelectorAll('[data-buffer-cell-index]').forEach((el,j)=>{
   const k=offset+j
   el.title='B'+slot+' · '+(row?'行内':'块内')+'槽 '+k+' · '+(k>=valid?'补位':'Y'+state.o+'['+(k+start)+']')
   if(k<valid){el.dataset.p=k+start;bindSlot(el,el.title,()=>goTo(k+start))}
 })
}
