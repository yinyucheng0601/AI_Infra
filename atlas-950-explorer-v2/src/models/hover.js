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
  plate:['NPU # · 液冷冷板','贴合下方的 950DT，把芯片产生的热量传给冷却液。'],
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
  patch:['I/O 配线面板','将一组外部接口集中在机柜后方，方便布线。'],
  io:['I/O 接口','在配线面板上接入外部线缆。'],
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
  die:['芯片核心区','执行计算任务，通过封装内互联访问周围的存储区。'],
  mem:['封装内存储区','靠近计算核心，缩短读取权重和中间结果的数据路径。'],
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
const hoverGeometry=new WeakMap()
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
  mask.array.fill(0)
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
function paintPart(part,on){
  for(const member of part.members){
    const {mesh,indices}=member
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
    const info=opticalTip(part)
    context.textContent=(info?.[0]??part.context)+(clickable?' ↗':'')
    title.textContent=info?.[1]??part.title
    description.textContent=info?.[2]??part.description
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
