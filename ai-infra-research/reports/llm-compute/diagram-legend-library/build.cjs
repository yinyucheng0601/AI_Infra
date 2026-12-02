const fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto');
const root=path.resolve(__dirname,'../../..'), reports=path.join(root,'reports/llm-compute');
const assets=JSON.parse(fs.readFileSync(path.join(root,'catalog/assets.json'))).assets.filter(a=>a.form==='交互图解');
const sources=assets.map(a=>({id:a.id,title:a.title,file:a.sources[0].path.replace('ai-infra-research/',''),sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,a.sources[0].path.replace('ai-infra-research/','')))).digest('hex')}));
function load(file,cut){const html=fs.readFileSync(path.join(reports,file),'utf8');const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];let extra='';const ctx=vm.createContext({document:{head:{insertAdjacentHTML(_,s){extra+=s}},getElementById(){return {}}},window:{}});const stop=js.indexOf(cut);if(stop<0)throw Error(file+': cut missing');if(html.includes('diagram-legend-library/tensor-role-glyph.js'))vm.runInContext(fs.readFileSync(path.join(__dirname,'tensor-role-glyph.js'),'utf8'),ctx);vm.runInContext(js.slice(0,stop),ctx);const css=()=>[...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g),...extra.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n').replaceAll(':root','svg');return {ctx,css,run:s=>vm.runInContext(s,ctx)}}
const compiler=load('pypto-compilation-guide/index.html','function draw()');
const training=load('training-parallel-communication-v1.html','function draw()');
const inference=load('llm-inference-dense-to-clusters-v1.html','function draw(');
const dense=load('dense-ffn-to-moe-v1.html','function inspect(');
const transformer=load('transformer-layer-guide-v3.html','function render(');
const checks=load('pypto-pass-contracts-guide/index.html','let page=0');
const memory=load('pypto-memory-reuse-guide/index.html','let page=0');
// Library-specific approved variants; source reports remain unchanged.
compiler.run(`kernel=(x,y,w,h,label,target)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="18" fill="#fff" fill-opacity=".1"/><text x="'+(x+14)+'" y="'+(y+30)+'" style="fill:white;font-weight:650;font-size:18px">'+label+'</text><rect x="'+(x+w-59)+'" y="'+(y+14)+'" width="43" height="24" rx="2" fill="#000"/><text x="'+(x+w-37.5)+'" y="'+(y+31)+'" text-anchor="middle" style="fill:white;font-size:14px">'+target+'</text>'`);
const rows=[];const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function add(id,cat,title,desc,engine,expression,refs,view='0 0 320 180',note=''){
 const body=engine.run(expression);let defs='';try{defs=engine.run('typeof defs==="function"?defs():typeof defs==="string"?defs:""')}catch{}
 if(!defs){try{defs=engine.run("svg('')").match(/<defs>[\s\S]*?<\/defs>/)?.[0]||''}catch{}}
 const defined=new Set([...defs.matchAll(/id="([^"]+)"/g)].map(m=>m[1]));
 const css=engine.css().replace(/marker-end:\s*url\(#([^)]*)\)/g,(all,id)=>defined.has(id)?all:'marker-end:none');
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" role="img" aria-label="${esc(title)}"><style>${css} svg{--text:#e8e8e8;--muted:#ababab;font-family:Inter,"PingFang SC",system-ui,sans-serif} svg text{font-family:inherit} .hit{cursor:default}</style>${defs}${body}</svg>`;
 rows.push({id,cat,title,desc,note,refs,svg});
}
const C='pypto-compilation-guide',T='training-parallel-communication',I='llm-inference-dense-to-clusters',D='dense-ffn-to-moe',F='transformer-layer-guide',M='pypto-guides';
const ref=(id,anchor='')=>({id,anchor});
add('activation','数据与状态','输入与中间值','绿色网格表示输入、激活和计算中间值。形状由标签说明，底纹格数不表示实际元素数量。',compiler,"grid(65,55,'X','x','i','[T,H]',false,190,70)",[ref(C,'inherited'),ref(T,'vocab'),ref(I),ref(D),ref(F,'step-2')]);
add('weight','数据与状态','模型参数','蓝紫色网格表示权重与偏置。路由参数属于这一类，动态路由系数属于中间值。',compiler,"grid(65,55,'W','w','w','[H,F]',false,190,70)",[ref(C,'inherited'),ref(T,'vocab'),ref(I),ref(D),ref(F,'step-2')]);
add('aggregate','数据与状态','聚合结果','黄色网格表示均值、最大值、指数和等聚合数据；具体含义与归约维度需在图中标明。',compiler,"grid(65,55,'sum','x','a','归约结果',false,190,70)",[ref(C,'inherited'),ref(T,'vocab'),ref(I),ref(D),ref(F)]);
add('gradient','数据与状态','梯度','青色网格表示损失对参数或激活的导数；应标明被求导的对象。',training,"tensorNode(45,70,230,'∂L / ∂W',P,'grad')",[ref(T,'vocab'),ref(D),ref(F,'step-12')]);
add('optimizer','数据与状态','优化器状态','灰色数据块表示优化器维护的状态，例如 Adam 的一阶矩，与梯度分别保存。',training,"tensorNode(45,70,230,'m · [H,F]',O,'optimizer')",[ref(T,'vocab')]);
add('matrix','数据与状态','展开矩阵','方格按行列排列；标签解释序列长度、隐藏维度等轴的含义。未标数值的格子是结构示意。',transformer,"matrix(65,45,190,90,'x',B,4,8)",[ref(F,'step-2'),ref(D),ref(T,'vocab'),ref(I)]);
add('vector','数据与状态','数值向量','显式数值示例中，一格对应一个元素，固定格宽使长度与元素数量成比例。',training,"vector(82,77,[1,2,3,4,5,6],B,'sample','数值向量')",[ref(T,'vocab')]);
add('tile','数据与状态','Tile 值','小圆角网格块可携带形状、类型和内存空间信息；Tile 值与其引用的存储分别表示。',compiler,"grid(55,52,'C tile','tile','i','[32,64] · Vec',true,210,76)",[ref(C,'tile'),ref(M,'memory-objects')]);
add('kv','数据与状态','KV cache','绿色数据节点表示推理过程中缓存的 K、V 状态；普通 KV 与 MLA 的存储结构应结合具体报告区分。',inference,"tensor(160,50,'K cache · V cache',250,B)+tensor(160,105,'当前 token 的 K / V',250,B)",[ref(I)]);
add('token','数据与状态','Token 标识','独立标签表示离散 token 或其编号，不能把该标签直接当作隐藏特征矩阵。',transformer,"box(115,62,90,48,'token','token')",[ref(F,'step-1'),ref(D),ref(I)]);
add('model-op','计算与程序','模型计算模块','中灰胶囊表示计算操作或折叠子层，例如 Norm、Attention、FFN；名称说明层级。',training,"op(30,65,'Attention','compute',260)",[ref(T,'vocab'),ref(I),ref(D),ref(F,'step-2')]);
add('ir-op','计算与程序','IR 操作','紫色胶囊带函数标记，表示 tensor.matmul 或 tile.matmul 等 IR 操作，不等同一条设备指令。',compiler,"op(30,65,'tile.matmul','op',260)",[ref(C,'objects'),ref(M,'structure-tile')]);
add('add','计算与程序','逐元素相加','圆形加号表示对应位置相加；残差合并使用此图元。输入 shape 的匹配条件由计算语义确定。',transformer,"add(160,88)",[ref(F,'step-2'),ref(D),ref(I),ref(T,'vocab')]);
add('multiply','计算与程序','逐元素／广播乘法','圆形乘号表示逐元素相乘；标量系数乘向量时广播到各特征。矩阵乘法使用明确命名的计算节点。',inference,"circle(160,88,true)",[ref(I),ref(D),ref(T,'vocab')]);
add('expert','计算与程序','MoE 专家','专家胶囊内部以三组参数小格概括 SwiGLU 参数，边界标识专家身份。',dense,"expert('e1',90,40,140,92,true)",[ref(D),ref(I)],'0 0 320 180','保留来源报告的专家边界颜色；不同报告的色值可能不同，语义以标签为准。');
add('router','计算与程序','Router','Router 是有独立参数的计算模块。它生成专家选择与合并系数，图形仍采用计算胶囊。',inference,"op(160,65,'Router',260)",[ref(I),ref(D)]);
add('communication','计算与程序','通信操作','深灰胶囊外的白色虚线轮廓表示通信操作。AllGather、AllReduce 等名称规定数据交换语义。',training,"comm(30,65,'AllGather','gather',260)",[ref(T,'vocab'),ref(I)]);
add('callable','计算与程序','函数范围','分隔名称栏的容器表示函数的定义范围；函数内部可包含操作与控制流。',compiler,"boundary(45,30,230,120,'Function · projection')+op(65,85,'tile.matmul','op',190)",[ref(C,'outline'),ref(M,'structure-outline')]);
add('loop','计算与程序','循环','左括线与虚线边界表示重复执行范围；×4 表示示例迭代次数。',compiler,"loop(40,28,240,124,'for k · ×4')+op(62,85,'tile.matmul','op',195)",[ref(C,'objects'),ref(M,'structure-control')]);
add('kernel','计算与程序','核函数 · Kernel','10% 白色填充的函数范围与目标标签表示核函数；函数体可包含 OP 与循环。普通函数不自动等同于设备端入口。',compiler,"kernel(35,25,250,130,'projection','AIC')+op(69,84,'MatMul','op',182)",[ref(C,'objects'),ref(M,'structure-kernels')]);
add('task','计算与程序','任务 · Task','带 TASK 标签的卡片表示一次核函数调度；参数与依赖属于具体任务实例。卡片宽度不表示耗时。',compiler,"task(45,55,'T0 → projection',230).replace('#242424','#1e2a18').replace('stroke=\"#999\"','stroke=\"#B1EF6B\"')",[ref(C,'objects'),ref(M,'diagnosis-instance')]);
add('instruction','计算与程序','设备指令类别','紧凑窄条表达核函数内部执行动作。此处搬运、计算和同步是类别示意，不是实测指令序列。',compiler,"instruction(55,32,'搬运',210)+instruction(55,77,'计算',210)+instruction(55,122,'同步',210)",[ref(C,'objects')]);
add('ir','计算与程序','中间表示 · IR','中性灰范围内展示局部数据流。完整 IR 还包含函数、控制流、类型等信息。',compiler,"doc(80,67,'局部数据流')",[ref(C,'objects'),ref(M,'diagnosis-conditions')]);
add('pass','计算与程序','编译步骤 · Pass','中性灰窄矩形标注具名编译步骤；它分析或改写 IR，不表示运行时任务。',compiler,"pass(30,70,'ConvertTensorToTileOps')",[ref(C,'objects'),ref(M,'diagnosis-conditions')]);
add('rank-training','部署与并行','Rank 容器 · 训练图','容器内表示一个进程持有的数据与计算。训练报告的教学配置假设一个进程独占一张设备。',training,"frame(40,25,240,130,'Rank 0')+tensorNode(65,88,190,'W₀',G,'weight')",[ref(T,'vocab')]);
add('rank-inference','部署与并行','Rank 标识 · 推理图','带四角圆点的板卡形标识指定组内的进程编号；设备绑定另行说明，外形不编码硬件规格。',inference,"rankNode(70,30,180,120,'rank 0',true)",[ref(I)]);
add('container','部署与并行','Layer／Stage／集群边界','细框表达结构或部署范围，标签决定具体层级；边界的包含关系不自动表示执行时间。',inference,"frame(35,25,250,130,'Stage 0')+op(160,86,'Layer',180)",[ref(I),ref(T)]);
for(const [id,title,desc] of [['data','编译数据依赖','浅灰实线与双折角箭头连接计算值和消费该值的操作。'],['call','调用／引用','灰色长虚线、开口箭头表达 Task 对核函数的调用或程序中的函数调用。'],['dependency','任务依赖','实线开口箭头表达前置任务完成条件，线长不表示等待时间。'],['binding','存储绑定','以圆端点连接逻辑值与存储引用，表达存放关系。'],['mapping','跨阶段对应','点线与空心菱形表示已核对或明确标注的教学对应；本身不增加运行依赖。']])add(id,'连线与关系',title,desc,compiler,`line(45,90,275,90,'${id}')`,[ref(C,'relations'),ref(M)]);
add('forward','连线与关系','模型前向依赖','实线箭头连接产生数据与消费数据的计算节点。颜色和箭头外形保留模型报告的约定。',transformer,"arrow(45,90,275,90)",[ref(F,'step-2'),ref(D),ref(I),ref(T)]);
add('backward','连线与关系','反向求导关系','青色虚线指向上游，表示反向传播关系；简写图不能代替完整求导计算图。',transformer,"arrow(275,90,45,90,'gradient')",[ref(F,'step-12'),ref(D),ref(T)]);
add('parameter-read','连线与关系','固定参数读取','推理报告用蓝紫色虚线表示读取参数；应与青色梯度反向关系区分。',inference,"arrow(45,90,275,90,G,true)",[ref(I)]);
add('memref','内存与检查','存储引用 · MemRef','暖沙色槽形标识存储引用；多个值可共享引用，MemRef 与底层分配身份及物理硬件分别理解。',compiler,"buffer(40,62,'MemRef · B0',240)",[ref(C,'objects'),ref(M,'memory-objects')]);
add('address','内存与检查','地址区间','带刻度的区间表示某一内存空间内的字节范围，必须同时标明空间、偏移与单位。',compiler,"address(45,30,230,'Vec · 地址域',.5)",[ref(C,'memory'),ref(M,'memory-address')]);
add('lifetime','内存与检查','静态生命周期','条带沿定义／使用位置延展，用于说明哪些值需要同时保留；横轴不是设备运行时间。',memory,"lifeChart(false,130)",[ref(M,'memory-lifetime')],'30 40 740 310');
for(const [id,status,title,desc] of [['verified','ok','检查通过','勾号表示指定检查在该快照通过；仅覆盖所述性质与检查范围。'],['failed','fail','检查失败','叉号表示指定检查失败；需要结合前后快照与检查覆盖定位偏离区间。'],['invalidated','off','验证记录失效','实线圆与横线表示旧验证保证不再适用，需要重新检查。'],['unknown','unknown','缺少检查记录','虚线圆与横线表示未获得检查记录，不能解释为通过或失败。']])add(id,'内存与检查',title,desc,checks,`mark(160,88,'${status}','first',28)`,[ref(M,'diagnosis-first')]);
const runtime=load('pypto-runtime-evidence-guide/index.html','let page=0');
add('time-event','内存与检查','执行时间区间','事件条对应时间轴上的执行区间；只有标注单位与时间证据后，长度才可以用于比较耗时。',runtime,"bar(45,65,230,'任务执行','wait')",[ref(M,'diagnosis-wait')]);
add('wait-interval','内存与检查','调度到开始的间隔','dispatch 与 start 之间的区间表示待解释的时间间隔，单凭间隔不能判定依赖、排队或资源竞争。',runtime,"bar(45,65,230,'dispatch → start','wait','#555555')",[ref(M,'diagnosis-wait')]);
add('completed-block','数据与状态','已完成归约的分块','训练通信示例通过加粗边框与底色强调已完成归约的分块；颜色仍表示所承载的数据。',training,"vector(82,77,[10,20,30,40,50,60],P,'done','归约完成','complete')",[ref(T,'ring')]);
add('pending-block','数据与状态','未完成归约的分块','与完成态使用相同颜色、尺寸与元素数量；细边框与较浅底色表示尚未完成归约。示例值为本地贡献或部分和，不能等同于未参与或未选中。',training,"vector(82,77,[1,2,3,4,5,6],P,'pending','未完成归约','pending')",[ref(T)]);
add('expert-inactive','计算与程序','未选中的专家','降低轮廓与参数网格的亮度，表达当前 token 路由中未选中的专家；专家参数仍然存在。',dense,"expert('e2',90,40,140,92,false)",[ref(D)]);
const V=require('./visual-system.js');
for(const id of ['add','multiply'])rows.find(r=>r.id===id).svg=V.wrap(V.node(id,id+'-example','',136,66),320,180);
for(const [id,label] of [['instruction','DataCopy'],['task','任务 0 → projection']]){
 const row=rows.find(r=>r.id===id);
 row.svg=V.wrap(V.node(id,id+'-example',label,30,60),320,180);
 row.desc=id==='instruction'?'亮绿色实心条与终端图标表示设备执行动作。DataCopy 为搬运指令的示意名称，不代表某个 ISA 的具体操作码。':'亮绿色实心条与调度图标表示一次核函数调度，任务 0 是示例中的第 0 个任务实例，projection 是目标核函数。与设备指令共用样式，但语义层级不同。';
}
if(training.run('rankBoard.toString()')!==V.rankBoard.toString())throw Error('Rank renderer drift: sync report and visual-system.js');
const rankRow=rows.find(r=>r.id==='rank-training');
const compactRank=rows.find(r=>r.id==='rank-inference');
// Extract the report's actual Rank renderer; never replace it with another report's SVG.
rankRow.svg=(()=>{const body=training.run("frame(70,30,180,120,'Rank 0')");return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" role="img" aria-label="Rank 容器 · 训练图"><style>${training.css()}</style>${body}</svg>`;})();
const system=require("./system-catalog.cjs").filter(e=>!['system-multiply','system-communication','system-function'].includes(e.id));
Object.assign(system.find(e=>e.id==='system-add'),{title:'逐元素加／乘',legacy:['add','multiply']});
Object.assign(system.find(e=>e.id==='system-op'),{title:'计算与通信操作'});
const byId=Object.fromEntries(rows.map(r=>[r.id,r]));
function montage(entries,cols=2,dividers=false){const cw=220,ch=160,w=cw*cols,h=Math.ceil(entries.length/cols)*ch;return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${dividers?`<g data-layout="3x3" fill="none" stroke="#353535" stroke-width="1"><rect x=".5" y=".5" width="${w-1}" height="${h-1}"/>${Array.from({length:cols-1},(_,i)=>`<path d="M${(i+1)*cw} 0V${h}"/>`).join('')}${Array.from({length:Math.ceil(entries.length/cols)-1},(_,i)=>`<path d="M0 ${(i+1)*ch}H${w}"/>`).join('')}</g>`:''}${entries.map(([label,svg],i)=>`<image x="${i%cols*cw}" y="${Math.floor(i/cols)*ch+20}" width="220" height="130" href="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"/><text x="${i%cols*cw+110}" y="${Math.floor(i/cols)*ch+18}" text-anchor="middle" fill="#ababab" font-size="12" font-family="system-ui">${label}</text>`).join('')}</svg>`}
const overrides={'system-value':['matrix','vector','tile','activation','weight','aggregate','gradient','optimizer','kv','completed-block','pending-block'],'system-op':['model-op','ir-op','router','communication'],'system-rank':['rank-training','rank-inference']};
const extra=[['expert','MoE 专家',['expert','expert-inactive']],['token','Token',['token']],['ir','中间表示 · IR',['ir']],['task-dependency','任务依赖',['dependency']],['backward','反向求导关系',['backward']],['parameter-read','参数读取',['parameter-read']],['lifetime','静态生命周期',['lifetime']],['checks','检查结果',['verified','failed','invalidated','unknown']],['runtime-intervals','执行与等待区间',['time-event','wait-interval']]];
for(const [id,title,ids] of extra)system.push({id, title,cat:['task-dependency','backward','parameter-read'].includes(id)?'关系':'对象',legacy:ids,layer:'system',desc:ids.map(k=>byId[k].desc).join(' '),note:''});
for(const e of system){
 const ids=overrides[e.id]||e.legacy||[];e.legacy=ids;
 const refs=[...(e.refs||[]),...ids.flatMap(id=>byId[id].refs)];
 e.refs=refs.filter((r,i)=>refs.findIndex(x=>x.id===r.id&&x.anchor===r.anchor)===i);
 e.variants=ids.map(id=>({id,title:byId[id].title,desc:byId[id].desc}));
 if(e.id==='system-value'){e.title='数据';e.svg=montage([['折叠表示',e.svg],...ids.map(id=>[byId[id].title,byId[id].svg])],4);}
 else if(!e.id.startsWith('pattern-'))e.svg=ids.length===1?byId[ids[0]].svg:montage(ids.map(id=>[byId[id].title,byId[id].svg]));
 if(['system-task','system-instruction'].includes(e.id))e.desc=byId[ids[0]].desc;
 if(e.id==='system-storage'){e.title=byId.address.title;e.desc=byId.address.desc;}
}
for(const e of system)if(e.cat==='组合模式')e.layer='pattern';
const order=['system-value','token','system-op','system-add','expert','system-loop','system-kernel','system-task','system-instruction','system-rank','system-memref','system-storage','lifetime','ir','system-pass','relation-data','parameter-read','backward','relation-call','task-dependency','relation-binding','relation-mapping','checks','runtime-intervals','pattern-compute','pattern-distribution','pattern-storage'];
if(system.some(e=>!order.includes(e.id)))throw Error('Unplanned legend order');
system.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));

// Function scope is represented by the kernel container, not a separate card.
const kernelCard=system.find(e=>e.id==='system-kernel');
kernelCard.legacy.push('callable');
kernelCard.refs.push(...byId.callable.refs.filter(r=>!kernelCard.refs.some(x=>x.id===r.id&&x.anchor===r.anchor)));
kernelCard.desc=byId.kernel.desc;
const excluded={'container':'用户要求移除：Layer／Stage／集群边界不作为通用图例。'};
const coverage=Object.fromEntries(rows.filter(r=>!excluded[r.id]).map(r=>[r.id,system.filter(e=>e.legacy.includes(r.id)).map(e=>e.id)]));
if(Object.values(coverage).some(ids=>!ids.length))throw Error('Uncovered source legend');
// Apply only user-approved review snapshots; preserve rejected/pending originals.
const approvalPath=path.join(__dirname,'style-approval.json');
if(fs.existsSync(approvalPath)){
 const approval=JSON.parse(fs.readFileSync(approvalPath,'utf8'));
 for(const decision of approval.items){
  const item=system.find(e=>e.id===decision.id);
  if(!item)throw Error('Unknown approved legend: '+decision.id);
  item.svg=decision.decision==='approved'?decision.candidate:decision.before;
 }
}
// User-specified memory treatment supersedes the earlier review snapshot.
Object.assign(system.find(e=>e.id==='system-memref'),{
 title:'存储引用 · MemRef',
 svg:V.wrap(V.memory('buffers','qk_pv buffers','15 addressed',20,35,300,106),340,180),
 desc:'灰色圆角网格板表示存储引用集合；15 addressed 表示该示例中已有地址的引用数量。背景网格仅为纹理，不表示引用数量、张量形状或地址。'
});
Object.assign(system.find(e=>e.id==='system-storage'),{
 title:'内存空间与容量',
 svg:V.wrap(V.memory('l0a','L0A buffers','16/64KB',20,35,300,106,true),340,180),
 desc:'蓝色圆角网格板表示具名内存空间；16/64KB 为已用容量与总容量的格式示例，不声明特定芯片容量。背景网格不编码容量比例；具体分配的地址仍需记录空间、偏移和字节长度。'
});
// Approved Layer Stack extractions are self-contained snapshots with source provenance.
const layerExtract=JSON.parse(fs.readFileSync(path.join(__dirname,'layer-extract.json'),'utf8'));
const layerFile='../layer_stack/pangu-layer-stack_2.html';
sources.push({id:'layer-stack-demo',title:'Layer Stack · 正式 Demo',file:layerFile,url:'../../../../layer_stack/pangu-layer-stack_2.html',sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,layerFile))).digest('hex'),kind:'demo'});
const layerItems=layerExtract.extracts.map(e=>({id:'layer-'+e.id,title:e.title,cat:e.id.endsWith('-pattern')?'组合模式':['forward','backward','parameter'].includes(e.id)?'关系':'对象',layer:e.id.endsWith('-pattern')?'pattern':'system',desc:e.note,note:'提取位置：'+e.source,refs:[{id:'layer-stack-demo'}],legacy:[],svg:e.svg,provenance:layerExtract.sources}));
const firstPattern=system.findIndex(e=>e.layer==='pattern');
system.splice(firstPattern,0,...layerItems.filter(e=>e.layer==='system'));
system.push(...layerItems.filter(e=>e.layer==='pattern'));
// Data identity owns its role, sampling and progress representations.
const dataCard=system.find(e=>e.id==='system-value');
const samples=layerItems.filter(e=>['layer-sample','layer-sample-gray'].includes(e.id));
// The current data variants use the same standalone renderer as the demos.
const tensorFile='reports/llm-compute/diagram-legend-library/tensor-role-glyph.js';
const tensorSource=fs.readFileSync(path.join(root,tensorFile),'utf8');
const tensorContext=vm.createContext({});
vm.runInContext(tensorSource,tensorContext);
sources.push({id:'filled-tensor-renderer',title:'实色 Tensor / KV Cache renderer',file:tensorFile,
 url:'filled-tensor-preview.html',sha256:crypto.createHash('sha256').update(tensorSource).digest('hex'),kind:'renderer'});
const filledEngine={css:()=>'',run:expression=>vm.runInContext(expression,tensorContext)};
add('training-data-roles','数据与状态','Tensor · 数据节点','角色色方格与实色底板共同表达数据角色。',filledEngine,
 "[['activation','激活 X · [T,H]','#B1EF6B'],['weight','参数 W · [H,F]','#BCA0F3'],['gradient','参数梯度 G · [H,F]','#79D4F2'],['optimizer','优化器状态 m · [H,F]','#AAB0B8']].map(([id,label,color],i)=>'<g transform=\"translate(20 '+(5+i*45)+')\">'+PtoTensorRoleGlyph.render({variant:'tensor',id,label,color,width:280})+'</g>').join('')",
 [ref('filled-tensor-renderer'),ref(T,'vocab')]);
add('filled-kv-cache','数据与状态','KV Cache · 圆点','圆点表达缓存对象，几何数量独立于实际容量。',filledEngine,
 "PtoTensorRoleGlyph.render({variant:'kv-cache',id:'kv-cache',label:'KV Cache',color:'#AED3F8',width:280})",
 [ref('filled-tensor-renderer')],'0 0 280 35');
const roleSvg=rows.find(r=>r.id==='training-data-roles').svg;
const cacheSvg=rows.find(r=>r.id==='filled-kv-cache').svg;
const dataTiles=[
 ['数据角色',roleSvg],['展开矩阵',byId.matrix.svg],['数值向量',byId.vector.svg],
 ['KV cache',cacheSvg],['分块状态',montage([['归约完成',byId['completed-block'].svg],['未完成归约',byId['pending-block'].svg]])],
 ['局部异常采样',samples[0].svg],['灰度采样矩阵',samples[1].svg]
];
dataCard.tiles=dataTiles.map(([title,svg],i)=>({id:`data-${i+1}`,title,svg}));
dataCard.svg=roleSvg;
dataCard.refs.push({id:'layer-stack-demo'},{id:'filled-tensor-renderer'});
dataCard.variants.push(...samples.map(e=>({id:e.id,title:e.title,desc:e.desc})));
dataCard.note='默认采用数据角色 Tensor 网格图元；不再提供折叠值 / Tile 卡片。角色网格不编码元素数量；展开矩阵与数值向量保留各自尺度。采样示例不代表完整张量或实测数据。';
dataCard.incorporated=samples.map(e=>({id:e.id,svg:e.svg,provenance:e.provenance}));
for(const e of samples)system.splice(system.findIndex(x=>x.id===e.id),1);

// P05 observation facets: execute the source renderer, preserving its visual grammar.
const passFile=path.join(reports,'pass-observability-guide/index.html');
const passHtml=fs.readFileSync(passFile,'utf8');
const passScripts=[...passHtml.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const passContext=vm.createContext({document:{head:{insertAdjacentHTML(){}},getElementById(){return {}}},window:{}});
vm.runInContext(passScripts[0],passContext);
const passMain=passScripts.slice(1).join('\n');
const passStop=passMain.indexOf("$('start').onclick");
if(passStop<0)throw Error('Pass report renderer boundary missing');
vm.runInContext(passMain.slice(0,passStop),passContext);
let passSvg=vm.runInContext("page=5;state=0;facetsOpen=false;wrap('legend',980,650,passive(objects()))",passContext);
const passCss=[...passHtml.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n').replaceAll('.canvas svg','svg');
passSvg=passSvg.replace('><defs>','><style><![CDATA['+passCss+']]></style><defs>');
// Static composition preview; drilldown remains available in the linked source report.
passSvg=passSvg.replace(/<text[^>]*class="facet-action"[^>]*>[\s\S]*?<\/text>/g,'');
system.push({id:'pattern-pass-observation-facets',title:'编译 Pass · 12 类观测对象',cat:'组合模式',layer:'pattern',desc:'从程序结构、抽象降级、分块与布局，到存储、搬运、流水、同步、目标映射、融合、任务通信与验证，组合展示十二种观测分面。每个分面复用来源报告的对象和关系图元。',note:'直接执行来源报告 P05 的 objects() renderer；静态组合保留十二项内容，展开与动画请进入来源报告。',refs:[{id:'pass-observability-guide',anchor:'objects'}],legacy:[],svg:passSvg,provenance:{file:'reports/llm-compute/pass-observability-guide/index.html',renderer:'objects()',sha256:crypto.createHash('sha256').update(passHtml).digest('hex')}});

// Approved OP icon library: repository-local snapshot; no localhost dependency.
const opContext=vm.createContext({window:{}});
const opBytes=fs.readFileSync(path.join(__dirname,'op-icons.js'),'utf8');
vm.runInContext(opBytes,opContext);
const opIcons=opContext.window.PtoOpIcons;
const opRendererFile='reports/llm-compute/diagram-legend-library/op-glyph.js';
const opRendererBytes=fs.readFileSync(path.join(root,opRendererFile));
vm.runInContext(opRendererBytes.toString(),opContext);
const layerOp=opContext.window.PtoOpGlyph.render;
const residualRenderer={file:opRendererFile,export:'PtoOpGlyph.renderResidual',sha256:crypto.createHash('sha256').update(opRendererBytes).digest('hex')};
const residualCard=system.find(item=>item.id==='system-add');
residualCard.variants.find(variant=>variant.id==='add').renderer=residualRenderer;
residualCard.variants.push({id:'hc-merge',title:'HC 合并',desc:'使用正式 HC Mix 符号表示流间合并。',renderer:residualRenderer});
const renderResidual=opContext.window.PtoOpGlyph.renderResidual;
residualCard.svg=residualCard.svg
 .replace(/<circle cx="200"[^>]*\/><path d="M192 145[^>]*\/>/,renderResidual({variant:'add',cx:200,cy:145,diameter:48}))
 .replace('</svg>',`<text x="320" y="204" fill="#aaa" font-size="16" text-anchor="middle">HC 合并</text>${renderResidual({variant:'hc-merge',cx:320,cy:242,diameter:48})}</svg>`);
const tensorRenderer={file:tensorFile,export:'PtoTensorRoleGlyph.render',sha256:crypto.createHash('sha256').update(tensorSource).digest('hex')};
for(const id of ['tensor','kv-cache']){
 system.find(item=>item.id==='system-value').variants.push({id,title:id==='tensor'?'方格 Tensor':'圆点 KV Cache',renderer:tensorRenderer});
}
const opSource='reports/llm-compute/diagram-legend-library/op-icons.html';
sources.push({id:'op-icons-approved',title:'OP 节点图标库 · 已确认',file:opSource,url:'./op-icons.html',kind:'demo',sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,opSource))).digest('hex')});
const opGlyph=(i,x,y)=>`<path d="${i.path}" transform="translate(${x} ${y}) scale(1.25)" fill="none" stroke="#eee" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
const opNode=(i,x,y)=>i.id==='add'?`<circle cx="${x+180}" cy="${y+32}" r="30" fill="#101010" stroke="#aaa" stroke-width="2"/><path d="M${x+168} ${y+32}h24M${x+180} ${y+20}v24" stroke="#eee" stroke-width="2.5"/>`:`<rect x="${x}" y="${y}" width="360" height="64" rx="32" fill="#4f4f4f"/><circle cx="${x+32}" cy="${y+32}" r="22" fill="#101010"/>${opGlyph(i,x+17,y+17)}<text x="${x+180}" y="${y+33}" fill="#eee" font-size="20" text-anchor="middle" dominant-baseline="middle">${esc(i.name)}</text>`;
const opWrap=(body,w,h)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" style="font-family:system-ui,sans-serif">${body}</svg>`;
const opCard=system.find(e=>e.id==='system-op');
const catalogOpIcons=opIcons.filter(i=>i.id!=='add');
const findIcon=id=>opIcons.find(i=>i.id===id);
const examples=[{...findIcon('attention'),name:'Attention'}, {...findIcon('matmul'),name:'tile.matmul'}, {...findIcon('router'),name:'Router'}, {...findIcon('exchange'),name:'AllGather'}];
const headings=['模型计算模块','IR 操作','Router','通信操作'];
const exampleSvg=examples.map((i,k)=>{const x=220+(k%2)*400,y=55+Math.floor(k/2)*130;let node=opNode(i,x,y);if(k===1)node=node.replace('fill="#4f4f4f"','fill="#6955e8"');if(k===3)node=node.replace('fill="#4f4f4f"','fill="#292929" stroke="#eee" stroke-width="2" stroke-dasharray="6 5"');return `<text x="${x+180}" y="${y-16}" fill="#aaa" font-size="20" text-anchor="middle">${headings[k]}</text>`+node;}).join('');
const lightOp = layerOp({id:'light-attention',category:'attention',label:'Attention',x:20,y:55,width:180,height:48,theme:'light'});
opCard.svg=opWrap(exampleSvg+lightOp+`<text x="20" y="315" fill="#aaa" font-size="20">OP 语义图标</text>`+catalogOpIcons.map((i,k)=>layerOp({id:i.id,category:i.id,label:i.name,x:20+(k%3)*400,y:345+Math.floor(k/3)*100,width:360,height:64})).join(''),1220,1155);
opCard.variants.push({id:'layer-op',title:'层内计算 OP',desc:'实色胶囊与圆形底托无描边，类别图标保留线条。浅色主题为 #d5d5d5 填充和 #161616 字色。',renderer:{file:opRendererFile,export:'PtoOpGlyph.render',sha256:crypto.createHash('sha256').update(opRendererBytes).digest('hex')}});
opCard.icons=catalogOpIcons.map(({id,name,description,path})=>({id,name,description,path}));
opCard.refs.push({id:'op-icons-approved'});
opCard.desc+='\n\nOP 语义图标：23 个算子图标集中展示；图标 30 px、底托 44 px、节点高度 64 px。Residual Add 归入独立的加法图例。';
opCard.note='模型计算、IR 操作与通信保留各自表达；语义图标统一放在算子左侧。';
opCard.provenance={file:'reports/llm-compute/diagram-legend-library/op-icons.js',sha256:crypto.createHash('sha256').update(opBytes).digest('hex')};
system.push({id:'pattern-op-icons',title:'OP 节点 · 图标与残差汇合',cat:'组合模式',layer:'pattern',desc:'算子名称左侧使用语义图标与圆形底托。残差相加是独立的圆形加号节点，主干和旁路直接汇合，不能用胶囊内文字加号替代。',note:'复用已确认 OP 图标路径与尺寸。',refs:[{id:'op-icons-approved'}],legacy:[],svg:opWrap(`<path d="M470 84V124M470 188V246M470 308V342M470 104H170V278H438" fill="none" stroke="#aaa" stroke-width="2"/>${opNode(opIcons.find(i=>i.id==='norm'),290,20)}${opNode(opIcons.find(i=>i.id==='attention'),290,124)}${opNode(opIcons[0],290,246)}`,900,370)});

const atlasPage='patterns/npu-memory-atlas/index.html';
const atlasCover=fs.readFileSync(path.join(root,'web/media/thumbnails/npu-memory-atlas-training-cover.png.jpg'));
sources.push({id:'npu-memory-atlas',title:'NPU Memory Atlas',file:atlasPage,url:'../../../'+atlasPage,kind:'demo',sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,atlasPage))).digest('hex')});
system.push({
 id:'pattern-npu-memory-atlas',title:'NPU Memory Atlas · 硬件内存层级',cat:'组合模式',layer:'pattern',
 desc:'沿设备、Rank 与片上存储层级查看内存硬件拓扑。',note:'预览采用现有 Pattern 封面，交互见来源页面。',
 refs:[{id:'npu-memory-atlas'}],legacy:[],
 svg:opWrap('<image width="960" height="540" href="data:image/jpeg;base64,'+atlasCover.toString('base64')+'"/>',960,540)
});

require('./logic-catalog.cjs')(sources,system);
// Only list sources actually represented by collected legends.
for(let i=sources.length-1;i>=0;i--)if(!system.some(e=>e.refs.some(r=>r.id===sources[i].id)))sources.splice(i,1);
const out={sources,items:system,coverage,excluded};
fs.writeFileSync(path.join(__dirname,'coverage.json'),JSON.stringify(coverage,null,2));
fs.writeFileSync(path.join(__dirname,'inventory.json'),JSON.stringify({sources,items:out.items.map(({svg,...r})=>r)},null,2));
const template=fs.readFileSync(path.join(__dirname,'template.html'),'utf8');
fs.writeFileSync(path.join(__dirname,'index.html'),template.replace('/* VISUAL_SYSTEM */',()=>fs.readFileSync(path.join(__dirname,'visual-system.js'),'utf8')).replace('/* LEGEND_DATA */',JSON.stringify(out).replace(/</g,'\\u003c')));
console.log(`${sources.length} reports / ${system.length} cards covering ${Object.keys(coverage).length} source legends (${Object.keys(excluded).length} explicitly excluded)`);
