// Snapshot-derived InitBuffer arguments. Show these separately from physical capacity.
function allocationDetails({title,subtitle,rows,source,link,foot}){
 const dlg=document.createElement('dialog')
 dlg.id='allocationEvidence'
 dlg.innerHTML='<header><strong>'+title+'</strong><button type="button">关闭</button></header><p>'+subtitle+'</p>'+
   rows.map(([name,formula])=>'<div><span>'+name+'</span><code>'+formula+'</code></div>').join('')+
   '<p>'+foot+'</p><a target="_blank" rel="noopener" href="'+link+'">'+source+' ↗</a>'
 document.body.append(dlg)
 dlg.querySelector('button').onclick=()=>dlg.close()
 dlg.onclose=()=>dlg.remove()
 dlg.showModal()
}
function bindEvidence(el,label,data){
 const button=document.createElement('button')
 button.className='whyUB';button.textContent=label+' ›'
 button.onclick=e=>{e.stopPropagation();if(!moved)allocationDetails(data)}
 el.append(button)
}
function memory310(x,y,scale=1){
 const reduce=id===1,bytes=reduce?8400:240*1024
 const g=attach('<g transform="translate('+x+' '+y+') scale('+scale+')"><foreignObject width="344" height="227"><div id="coreMount" xmlns="http://www.w3.org/1999/xhtml"></div></foreignObject></g>')
 const mount=g.querySelector('#coreMount')
 const ui=PtoAivCorePattern.render(mount,{id:'memory-310b',title:'Ascend 310B',frame:{width:342},layout:{kind:'buffer',key:'UB',label:'UB 参考容量',capacity:'256 KiB',frame:{width:314},grid:{cols:32,rows:8,cellSize:7,gap:2}}})
 overlay=ui.overlay
 const cap=mount.querySelector('[data-buffer-key="UB"]'),head=mount.querySelector('h2')
 head.innerHTML+='<a href="https://310b.cn/book/chapter7.html" target="_blank" rel="noopener">容量参考 ↗</a>'
 PtoAivCorePattern.setBufferBlocks(mount,[{buffer:'UB',label:'申请参数合计',cellRange:[0,Math.floor(bytes/1024)-1]}])
 const cells=cap.querySelectorAll('[data-buffer-cell-index]')
 if(bytes%1024){
   const partial=cells[Math.floor(bytes/1024)]
   partial.style.background='linear-gradient(90deg,#4996ff '+(bytes%1024)/10.24+'%, #515969 0)'
   partial.title='第 9 格 · '+bytes%1024+' B'
 }
 cap.insertAdjacentHTML('beforeend','<div class="ubNote"><span>1 KiB / 格</span></div>')
 const note=cap.querySelector('.ubNote')
 const info=reduce?{
   title:'LogSumExp · 六项 UB 申请',
   subtitle:'Case 05 · KernelLogSumExp2。按 FP32 和两级队列代入 InitBuffer 参数，未计对齐或编译器预留。',
   rows:[['xQueue','2 × (7 × 16 × 8 × 4) = 7,168 B'],['yQueue','2 × 8 = 16 B'],['workBuf','7 × 16 × 4 = 448 B'],['maskBuf','8 × 32 = 256 B'],['maxBuf','8 × 32 = 256 B'],['sumBuf','8 × 32 = 256 B'],['参数合计','8,400 B']],
   foot:'yQueue 每槽长度参数是 8，完整写回 8 个 FP32 需要 32 B。实际分配与对齐要结合 CANN 版本核对。切换尾组只改变请求与计算集合。',
   source:'log_sum_exp.cpp · L770–775',link:'https://github.com/linnlh/ascendc-competition-s3/blob/04c0c97dc5623053fefc585786697a8c19b9504a/basic/log_sum_exp/log_sum_exp/op_kernel/log_sum_exp.cpp#L770-L775'
 }:{
   title:'Expand · 双缓冲队列',
   subtitle:'Kernel 固定 UB_BYTES = 240 × 1024，BUFFER_NUM = 2。两个缓冲区共用这笔预算。',
   rows:[['队列总申请','240 KiB'],['单个缓冲区','240 KiB ÷ 2 = 120 KiB'],['每槽 INT32 上限','122,880 ÷ 4 = 30,720 项']],
   foot:'按代码常量计算。请求图比较的是源张量的逻辑边界，不能用 UB 余量判断源地址是否越界。',
   source:'expand.cpp · L10–13、L77–81',link:'https://github.com/wybxw/Ascend_ops_Base_S6/blob/d5e06fa213468ad4f61f1151d37668f3fc5b9ce9/Expand/op_kernel/expand.cpp#L10-L81'
 }
 bindEvidence(note,reduce?'申请参数 8,400 B':'固定申请 240 KiB',info)
 note.prepend(note.lastChild)
 cap.title='按 310B 参考容量表示申请参数比例。实际可用量与设备分配未采集。'
 mount.insertAdjacentHTML('beforeend','<div class="ubCaption">'+(reduce?'xQueue　2 × 3,584 B　·　其余 1,232 B':'Queue　2 × 120 KiB')+'</div>')
}
function unpackEvidence(matrix,row,stride,used){
 const line=matrix?615:row?693:784
 return {
   title:matrix?'Unpack · 三项独立申请':'Unpack · 为什么申请 128 KiB？',
   subtitle:matrix?'矩阵拆分分支分别申请源、目标与偏移表。':'Kernel 把 kUnpackCopyUbBytes 固定为 128 × 1024。进入本分支时，InitBuffer 按这个常量申请整块 UB，随后再按 Shape 切分。',
   rows:matrix?[['srcBuf','3 × 30 KiB'],['dstBuf','3 × 30 KiB'],['offsetBuf','8 KiB'],['申请合计','188 KiB']]:[
     ['固定申请','128 KiB = 131,072 B'],
     ['轮转槽上限','3 × 32 KiB = 96 KiB'],
     ['当前槽跨度','3 × '+stride.toLocaleString('en-US')+' B = '+(3*stride).toLocaleString('en-US')+' B'],
     ['申请内未划入三槽',(131072-3*stride).toLocaleString('en-US')+' B'],
     ['当前任务数据跨度',used.toLocaleString('en-US')+' B']
   ],
   foot:matrix?'实际可分配空间受工具链预留影响。':'32 KiB 是每槽上限。源码未说明为何选用 128 KiB，也没有证据表明多出的 32 KiB 有指定用途。槽跨度不代表同时驻留量。',
   source:'kernel.cpp · 常量 L6–15，申请 L'+line,
   link:'https://github.com/heiheiha798/Ascend-Kernels-S8/blob/13baf5274751fcf46aa04905c53ad285d656ac74/op/Unpack/op_kernel/unpack.cpp#L'+line
 }
}
