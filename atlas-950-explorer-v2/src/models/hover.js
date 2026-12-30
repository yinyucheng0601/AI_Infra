// One entry per physical component type. Numerical suffixes identify model positions.
const partTips={
  optFrame:['光口面板','选择任意光口查看连接两端。'],
  opticSource:['L1 光口','从计算柜接入灵衢互联设备。'],
  opticA:['L2 端口','接收 PIC 子口 1 和 2 的上联。'],
  opticB:['L2 端口','接收 PIC 子口 3 和 4 的上联。'],
  fiber:['上联光纤','连接当前 PIC 与对端互联设备。'],
  face:['刀片前面板','标明刀片的类型和槽位编号，方便从机柜正面定位。'],
  grip:['抽拉把手','握住两侧把手，沿导轨抽出或推入模块。'],
  led:['状态指示灯','用于显示设备状态。这里没有接入实时信号。'],
  vent:['通风格栅','让空气通过面板，帮助内部器件散热。'],
  bay:['硬盘托架','固定硬盘，便于从前面板抽取和更换。'],
  bolt:['固定螺钉','将部件锁紧在安装面上，防止松动。'],
  rail:['刀片侧轨','沿机柜导轨滑动，帮助刀片对准后部接口。'],
  tray:['刀片托盘','承托主板和散热组件，方便整片抽出维护。'],
  board:['主板','板面铜线用于传输信号和分配电源，过孔连接不同层的铜箔。'],
  resistor:['贴片电阻','两端焊在板面焊盘上，用于限流或调节信号。'],
  capacitor:['板边电容','在供电负载变化时储放电荷，帮助稳定电压。'],
  brace:['加强横梁','支撑刀片中部，减少托盘弯曲。'],
  fins:['散热鳍片','用密集的金属薄片增加散热面积，让气流带走热量。'],
  plate:['NPU # · 液冷冷板','与相邻芯片共用一块双芯冷板。'],
  npu:['NPU # · 昇腾 950DT','执行神经网络中的矩阵运算和向量运算。'],
  inlet:['NPU # · 进液接头','将供液管中的冷却液引入这颗 NPU 的冷板。'],
  outlet:['NPU # · 出液接头','将吸热后的冷却液送入回液管。'],
  joint:['液冷管接头','连接管段，保持冷却液通路密封。'],
  supply:['供液管','将低温冷却液分送到各个冷板，吸收器件产生的热量。'],
  return:['回液管','汇集流出冷板的冷却液，把热量带出设备。'],
  coupler:['浮动盲插接口','刀片推入时与机柜液冷接头对接，允许少量位置偏差。'],
  powerPlug:['刀片电源连接器','刀片推入机柜后，通过这里接入供电系统。'],
  link:['板间互联连接器','在刀片后端提供板间数据通路。'],
  cpu:['CPU # · 鲲鹏 950','运行通用计算任务，调度数据并协调加速器工作。'],
  dimm:['DIMM # · 内存条','为 CPU 暂存正在使用的指令和数据。'],
  cpuSink:['CPU # · 散热组件','将处理器产生的热量传给冷却液和周围空气。'],
  fan:['风扇','推动空气流过板上器件和散热鳍片。'],
  ssd:['SSD # · 固态硬盘','保存系统和本地数据，断电后仍可保留内容。'],
  duct:['导风罩','约束风扇送出的气流，使空气流经需要散热的器件。'],
  switch:['L1 互联板','连接计算刀片和上行端口，转发刀片之间的数据。'],
  socket:['正交对接座','与对应的水平计算刀片对接，将数据引入竖直互联板。'],
  switchModule:['互联板模块','位于刀片对接端和后部端口之间，参与板上数据传输。'],
  port:['上行光口','连接上一级互联设备，传输跨机柜数据。'],
  patch:['灵衢 I/O 转换刀片','在 UB 网卡和柜内互联之间转换数据，前插槽位为 13 和 27 OU。'],
  service:['管理接口','提供管理网口和近端串口，供维护人员接入。'],
  management:['灵衢管理刀片','汇集柜内设备的管理与监测信息。'],
  rackControl:['机柜管理模块','监测电源框与机柜运行状态。'],
  ubCard:['UB 网卡 #','通过 I/O 转换刀片接入灵衢网络。'],
  ioSwitch:['交换板','在 UB 网卡和灵衢互联刀片间转发数据。'],
  riser:['PCIe 转接模组','为 CPU 刀片提供扩展卡的安装与连接位置。'],
  dualPlate:['双芯冷板 #','一块冷板覆盖相邻两颗 950DT，进液和回液共用一条通路。'],
  dimmLoop:['内存冷却条','沿内存组导出热量，接入液冷回路。'],
  transceiver:['800G 光模块','将互联刀片的电信号转换为光信号，接入上联光纤。'],
  passThrough:['穿线口','引导光纤穿过柜体，保护线缆弯折处。'],
  clip:['理线夹','约束光纤束，留出连接器的操作空间。'],
  loom:['上联光纤束','展示部分端口的出纤路径。逐口连接关系见光口配对。'],
  io:['I/O 接口','从 I/O 转换刀片前端接入外部网络。'],
  busbar:['供电母排','从集中电源向机柜内各个刀片分配电力。'],
  psu:['PSU # · 电源模块','将输入电源转换为机柜内部设备所需的电力。'],
  power:['集中供电单元','容纳多组电源模块，通过母排向刀片供电。'],
  shell:['机柜侧板','保护机柜内部的管路和电气部件。可在视图选项中隐藏。'],
  frame:['机柜框架','固定各层设备，保持计算刀片和互联板的安装位置。'],
  nameplate:['机柜铭牌','标识设备型号，便于在机房内识别机柜。'],
  divider:['槽位隔板','分隔上下相邻的刀片，为插拔预留空间。'],
  rear:['后部安装框','支撑机柜后侧模块，留出通风和维护空间。'],
  blank:['通风面板','覆盖机柜前部开口，让空气经格栅流通。'],
  roof:['机柜顶板','覆盖机柜上方，保护顶部设备。'],
  plinth:['机柜底座','承托整个机柜，将载荷传递给支脚。'],
  foot:['支脚','支撑机柜，保持底座稳定。'],
  post:['机柜立柱','支撑柜体，为导轨和横梁提供安装位置。'],
  guide:['槽位导轨','承托对应槽位的刀片，限定插拔方向。'],
  beam:['机柜横梁','连接左右立柱，增强框架的稳定性。'],
  substrate:['封装基板','承载芯片和存储器件，将电源与信号引到封装底部。'],
  frame950:['金属外框','围绕裸片和堆叠内存，为封装提供机械支撑。'],
  interposer:['中介层','连接两颗计算裸片、两颗 I/O 裸片与四个内存模块。'],
  die:['AI Die # · 计算裸片','点击查看这片裸片上的 18 个 AI Core 和共享单元。'],
  siliconBase:['互连层','连接上方的功能单元，传递数据与控制信号。'],
  coreSite:['AI Core #','点击查看一个 Cube、两个 Vector 和核内存储的布局。'],
  linx:['Linx816 · CPU','执行通用处理任务，与 AI Core 共享片上内存。'],
  d2d:['D2D · 片间互连','传输不同裸片之间的数据。'],
  stars:['STARS · 任务调度','将任务分发给计算单元。'],
  dvpp:['DVPP · 媒体处理','处理图片和视频的编解码及预处理任务。'],
  memIF:['内存接口','向片上内存发送读写请求。'],
  l2Store:['L2 Cache · 共享缓存','缓存多个计算核可复用的数据，减少对片上内存的重复访问。'],
  busIF:['总线接口','连接核内搬运通道和核外共享存储。'],
  scalarUnit:['Scalar # · 标量单元','执行标量运算，计算地址并控制指令流程。'],
  cubeUnit:['Cube · 矩阵乘加','读取 L0A、L0B 的矩阵分块，在 L0C 累加结果。图中的 FP16 分块包含 4,096 次乘加。'],
  vectorUnit:['Vector # · 向量单元','通过寄存器读写对应的 UB，执行逐元素运算和归约。'],
  registers:['Reg # · 寄存器组','保存相应 Vector 正在使用的操作数和运算结果。'],
  ubStore:['UB# · 256 KB','Unified Buffer 暂存向量输入、输出与中间值。两个 UB 合计 512 KB。'],
  l1Store:['L1 · 512 KB','缓存矩阵分块，供 L0A 和 L0B 分次读取。'],
  l0aStore:['L0A · 64 KB','保存 Cube 执行矩阵乘法时的左矩阵分块。'],
  l0bStore:['L0B · 64 KB','保存 Cube 执行矩阵乘法时的右矩阵分块。'],
  l0cStore:['L0C · 256 KB','保存 Cube 多次矩阵乘加得到的部分和。'],
  ioDie:['I/O Die # · 接口裸片','负责计算裸片和封装外设备之间的数据传输。'],
  mem:['堆叠内存 #','HiZQ 2.0 高速片上内存，供计算裸片读写权重和中间结果。'],
  cap:['去耦电容','在电流快速变化时稳定芯片附近的供电电压。'],
  ball:['封装焊球','通过焊点将封装连接到电路板，传递电源和信号。'],
  pad:['金属焊盘','为封装表面提供金属接触点。']
}

const partsByMesh=new WeakMap(),indexedRoots=new WeakSet()
function indexParts(root){
  if(indexedRoots.has(root))return
  indexedRoots.add(root)
  function visit(node,scope,inherited){
    const data=node.userData
    if(data.assembly)scope={name:data.assembly,parts:new Map()}
    const key=data.part||inherited
    if(node.isMesh){
      const records=[]
      for(let i=0;i<(node.isInstancedMesh?node.count:1);i++){
        const tag=data.parts?.[i]||key
        const [kind,id='']=tag.split(':')
        if(!scope.parts.has(tag)){
          const [name,description]=partTips[kind]
          const title=name.includes('#')?name.replace('#',id):name+(id&&!id.startsWith('@')?' · '+id:'')
          let context=scope.name
          if(['npu','plate','inlet','outlet'].includes(kind)){
            const {row,col}=boards.npu.npus[Number(id)-1]
            context+=' · 第'+row+'行第'+col+'列'
          }
          if(kind==='resistor'){
            const chipId=resistors[Number(id.slice(1))-124].chipId
            context+=' · NPU '+serial(chipId)
          }
          if(kind==='dimm')context+=' · CPU '+serial(boards.cpu.memory[Number(id)-1].cpu)
          scope.parts.set(tag,{kind,id,context,title,description,members:[]})
        }
        const part=scope.parts.get(tag)
        // A component can span many instances in one draw call (e.g. fan blades).
        let member=part.members.at(-1)
        if(member?.mesh!==node){
          member={mesh:node,indices:[]}
          part.members.push(member)
        }
        member.indices.push(i)
        records.push(part)
      }
      partsByMesh.set(node,records)
    }
    for(const child of node.children)visit(child,scope,key)
  }
  visit(root)
}

const hint=$('hover-label'),hoverPaint=new WeakMap()
let hoveredPart=null
// Only coolant lines change hue. Fittings and all other parts keep their finish.
const supplyHover=pipeGray.clone(),returnHover=pipeGray.clone()
supplyHover.color.setHex(0x1978ac)
returnHover.color.setHex(0xcf5422)
// Match CSS brightness(110%) in output sRGB, after lighting, tone mapping and fog.
// The mask belongs to this batch, never to the unit geometry shared by other blades.
const hoverGeometry=new WeakMap(),selectionMask=new WeakMap()
function maskedGeometry(mesh,indices){
  if(!hoverGeometry.has(mesh)){
    const source=mesh.geometry,geometry=new THREE.BufferGeometry()
    geometry.index=source.index
    geometry.attributes={...source.attributes}
    geometry.groups=source.groups
    geometry.setAttribute('partHover',new THREE.InstancedBufferAttribute(new Float32Array(mesh.count),1))
    hoverGeometry.set(mesh,geometry)
  }
  const geometry=hoverGeometry.get(mesh),mask=geometry.attributes.partHover
  const selected=selectionMask.get(mesh)
  if(selected)mask.array.set(selected)
  else mask.array.fill(0)
  for(const i of indices)mask.setX(i,1)
  mask.needsUpdate=true
  return geometry
}
function brightened(material){
  if(!hoverPaint.has(material)){
    const paint=material.clone()
    paint.customProgramCacheKey=()=>material.customProgramCacheKey()+'-part-hover'
    paint.onBeforeCompile=(shader,renderer)=>{
      material.onBeforeCompile(shader,renderer)
      shader.vertexShader=`varying float hoverGain;
        #ifdef USE_INSTANCING
          attribute float partHover;
        #endif
      `+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          hoverGain = 1.0 + 0.10 * partHover;
        #else
          hoverGain = 1.10;
        #endif
      `)
      shader.fragmentShader='varying float hoverGain;\n'+shader.fragmentShader.replace(
        '#include <fog_fragment>', '#include <fog_fragment>\n gl_FragColor.rgb *= hoverGain;')
    }
    hoverPaint.set(material,paint)
  }
  return hoverPaint.get(material)
}
// Selection and hover share a single output gain. Rebuild the mask from
// the selected instances on pointer exit, including when both states overlap.
function highlightParts(root,keys){
  root.traverse(mesh=>{
    if(!mesh.isMesh)return
    if(mesh.isInstancedMesh){
      const selected=Float32Array.from(mesh.userData.parts,tag=>keys.has(tag)?1:0)
      if(!selected.includes(1))return
      selectionMask.set(mesh,selected)
      mesh.geometry=maskedGeometry(mesh,[])
    }else{
      if(!keys.has(mesh.userData.part))return
      selectionMask.set(mesh,true)
    }
    mesh.material=brightened(mesh.material)
  })
}
function paintPart(part,on){
  for(const member of part.members){
    const {mesh,indices}=member
    if(selectionMask.has(mesh)){
      if(mesh.isInstancedMesh)maskedGeometry(mesh,on?indices:[])
      continue
    }
    if(on){
      member.original=mesh.material
      member.geometry=mesh.geometry
      if(mesh.isInstancedMesh)mesh.geometry=maskedGeometry(mesh,indices)
      const side=mesh.userData.coolantSide
      mesh.material=side?(side<0?supplyHover:returnHover):brightened(mesh.material)
    }else{
      mesh.material=member.original
      mesh.geometry=member.geometry
    }
  }
}
function showPart(part,clickable=false){
  if(hoveredPart===part)return
  if(hoveredPart)paintPart(hoveredPart,false)
  hoveredPart=part
  hint.hidden=!part
  if(part){
    paintPart(part,true)
    const [context,title,description]=hint.children
    const info=selectedView==='ai-core'?['AI Die '+dieIndex()+' · AI Core '+serial(coreIndex)]:
      selectedView==='npu-package'?[activeBlade.code+' · NPU '+serial(selectedNpu)+' · 950DT 封装']:opticalTip(part)
    context.textContent=(info?.[0]??part.context)+(clickable?' ↗':'')
    title.textContent=info?.[1]??part.title
    description.textContent=packageShortcut(part)?part.description+' 双击查看 950DT 封装。':info?.[2]??part.description
  }
  requestRender()
}
function placeHint(event){
  const rect=stage.getBoundingClientRect()
  const x=event.clientX-rect.left,y=event.clientY-rect.top
  const w=hint.offsetWidth,h=hint.offsetHeight
  const left=x+w+26>rect.width?x-w-16:x+16
  const top=y+h+26>rect.height?y-h-16:y+16
  hint.style.left=Math.max(10,Math.min(left,rect.width-w-10))+'px'
  hint.style.top=Math.max(10,Math.min(top,rect.height-h-10))+'px'
}
