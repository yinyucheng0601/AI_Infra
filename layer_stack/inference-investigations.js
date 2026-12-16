// Scenario-specific evidence. Both SVG cameras and every Rank body belong to the host.
window.createInvestigations = ({heading,qkpvTrace,selectScenario,returnToTiming,decodeWindow}) => {
  const data=window.InferenceSamples, eplb=window.EplbAtlasData;
  const records=qkpvTrace.evidence.records;
  const events=(id,name)=>records.filter(e=>e.pid===id && e.tid===name);
  const total=(id,name)=>events(id,name).reduce((s,e)=>s+e.end-e.start,0);
  const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
  const pad=n=>String(n).padStart(2,"0");
  const ms=v=>v.toFixed(2)+" ms";
  const signed=v=>(v>0?"+":"")+v.toFixed(2);
  const tail="rank-tail", group="group-slow", block="block-skew", expert="expert-skew";
  const idsByCase={[tail]:[0,4],[group]:[0,1,2,3,4,5,6,7],[block]:[0,1],[expert]:[0,1,2,3]};
  let id=null, state, focus, lastAvailable;
  const active=()=>!!id;
  const available=()=>active() && decodeWindow() && selected===36 && requestIndex===state.window;
  const hasTrace=()=>available() && id===tail;
  const sampled=rank=>available() && idsByCase[id].includes(rank);
  const branch=()=>id===expert?"moe":id===group?null:"attention";
  const key=()=>available() ? [id,state.after,state.original,state.expert,state.core,id===block?selectedRank:""].join("-") : "";
  function ready(name){
    if(name===tail)return [0,4].every(r=>["QK-PV","MTE2","Cube","Wait"].every(n=>total(r,n)>0));
    if(name===group)return data?.profile.rows.length===43 && data.profile.ranks.length===8 &&
      data.profile.ranks.every(row=>row.every(Number.isFinite));
    if(name===block)return data?.devices.length===2 && data.devices.every(d=>d.aic.length===24&&d.aiv.length===48);
    return [eplb?.beforeRanks,eplb?.afterRanks].every(rows=>rows?.length===4 && rows.every(r=>r.length===3));
  }
  function clear(){
    if(!active())return;
    id=focus=null;
    delete document.body.dataset.scenario;
    document.body.classList.remove("investigation");
    heading.hidden=true;
    heading.replaceChildren();
    delete heading.dataset.key;
    get("trace-mode").disabled=get("pass-mode").disabled=false;
    setTracePanel(false);
    FlashFront.preset(null);
    get("kv-memory").setAttribute("aria-label","Rank 内存与 KV 存储");
  }
  function enter(name,share){
    id=name;
    state={original:false,after:false,expert:0,core:null,window:requestSteps.findIndex(step=>step.layered&&step.phase==="decode")};
    document.body.dataset.scenario=id;
    document.body.classList.add("investigation");
    selectedRank=id===tail?4:id===expert?metrics().loads.indexOf(metrics().peak):0;
    lastAvailable=null;
    FlashFront.preset(36,branch());
    selectRequest(state.window,36);
    if(!rankSplit)toggleRankSplit();
    setPaneSize(verticalLayout.matches?50:share);
    if(viewIndex!==1){
      returnView=viewIndex;
      returnProjection={px:projectionX,py:projectionY,stepY:layerStepY,positions:layers.map(l=>({...displayedPositions[l]}))};
      setViewInstant(1);
    }
    renderFront(kinds[ratios[selected]]);
    fitFrontGraph();
    updateViewportReadout();
  }
  function sync(){
    const ok=available();
    if(!ok && (!get("trace-workspace").hidden||!get("pass-workspace").hidden))setTracePanel(false);
    get("trace-mode").disabled=!hasTrace();
    get("pass-mode").disabled=!hasTrace();
    if(ok!==lastAvailable){
      rankDetail=false;
      rankOverviewCamera=null;
      lastAvailable=ok;
      if(viewIndex===1)fitFrontGraph();
    }
    heading.hidden=!rankSplit;
    if(!ok){
      heading.innerHTML='<div>当前层或步骤没有对应样本</div><button>返回 L36</button>';
      heading.querySelector("button").onclick=()=>selectScenario(id);
      return;
    }
    get("identity-name").textContent=id===expert?"MoE / EPLB":"Attention / CSA";
    get("kv-memory").setAttribute("aria-label",presetsLabel());
    if(sampled(selectedRank))state.lastRank=selectedRank;
    if(!sampled(selectedRank)){
      updateNote();
      heading.innerHTML=`<div>R${selectedRank} 暂无本场景数据 · 样本覆盖 ${idsByCase[id].map(r=>"R"+r).join("、")}</div><button>返回对比</button>`;
      heading.querySelector("button").onclick=()=>{if(rankDetail)returnRankOverview();chooseRank(idsByCase[id][0]);};
      return;
    }
    if(id===tail)drawPair();
    if(id===group)drawGroup();
    if(id===block)drawBlocks();
    if(id===expert)drawPlacement();
    updateNote();
    if(rankSplit && !verticalLayout.matches){
      const memory=get("kv-memory");
      memory.style.setProperty("--case-top",Math.ceil(heading.offsetTop+heading.offsetHeight+14)+"px");
    }
  }
  new ResizeObserver(()=>{
    if(!active()||!rankSplit)return;
    get("kv-memory").style.setProperty("--case-top",Math.ceil(heading.offsetTop+heading.offsetHeight+14)+"px");
  }).observe(heading);
  function presetsLabel(){return get(id).querySelector("span").textContent+" · Rank";}
  function chooseRank(rank){
    if(rank!==selectedRank)state.core=null;
    selectedRank=rank;
    renderKVMemory();
  }
  function controls(parent,items,current,change){
    const set=document.createElement("div");
    set.className="case-choices";
    for(const [value,label] of items){
      const b=document.createElement("button");
      b.textContent=label;
      b.setAttribute("aria-pressed",String(value===current));
      b.onclick=()=>change(value);
      set.append(b);
    }
    parent.append(set);
  }

  function drawPair(){
    heading.innerHTML=`<div>Step 384 · R0 / R4 · QK-PV 耗时（ms）</div>
      <div class="case-finding">R4 相比 R0　MTE2 <b>${signed(total(4,"MTE2")-total(0,"MTE2"))} ms</b>　Wait <b>${signed(total(4,"Wait")-total(0,"Wait"))} ms</b></div>
      <button data-event="R4/Wait/0">查看 Wait ↗</button> <button>返回耗时分析</button>`;
    heading.querySelector("button").onclick=()=>{
      const event=events(4,"Wait")[0];
      setTracePanel(true,qkpvTrace);
      traceView.selectEvent(event.id);
      get("trace-status").textContent=`Step 384 · R0 / R4 · ${event.id} · ${event.start.toFixed(2)}–${ms(event.end)}`;
    };
    heading.lastElementChild.onclick=returnToTiming;
  }
  const csa=()=>data.profile.ranks.map(row=>row[1]);
  function drawGroup(){
    const values=csa(), low=Math.min(...values), high=Math.max(...values);
    heading.innerHTML=`<div>TP8 · CSA 耗时 · ${low.toFixed(2)}–${ms(high)} · 极差 ${ms(high-low)}</div>
      <div class="case-finding">R${selectedRank}　<strong>${ms(values[selectedRank])}</strong>　均值 ${ms(mean(values))}　差值 ${signed(1000*(values[selectedRank]-mean(values)))} µs</div>
      <div>缺少同配置正常基线，暂无法判断整组是否变慢。</div>`;
  }
  function profileTimes(){
    const p=data.profile;
    return [Math.max(p.target,p.rows[36][0])/1e6,p.rows[36][1]/1e6];
  }

  // Mirror withLongBlock on the QK pair only. Never mutate archived device events.
  function device(rank){
    const d=data.devices[rank], hero=d.aic.reduce((a,b)=>a[3]>b[3]?a:b);
    const extra=state.original?0:Math.round(hero[3]*80)/100;
    const aic=d.aic.map(([core,start,end,compute,setup])=>({core,start,end:end+(core===hero[0]?extra:0),
      value:compute+(core===hero[0]?extra:0),raw:compute,setup}));
    const shift=Math.max(...d.aiv.map(b=>b[2]))>hero[2]?extra:0;
    const start=Math.min(...aic.map(b=>b.start),...d.aiv.map(b=>b[1]+shift));
    const stop=Math.max(...aic.map(b=>b.end),...d.aiv.map(b=>b[2]+shift));
    const avg=mean(aic.map(b=>b.value)), peak=aic.find(b=>b.core===hero[0]);
    return {aic,avg,peak,ratio:peak.value/avg,start,span:stop-start,path:d.path};
  }
  function drawBlocks(){
    const d=device(selectedRank);
    const chosen=d.aic.find(b=>b.core===state.core)||d.peak;
    const difference=chosen.raw===chosen.value?"":chosen.raw.toFixed(2)+" → ";
    heading.innerHTML=`<div>R${selectedRank} · qk_pv_aic · ${d.aic.length} 核 · 最慢 / 平均 <b>${d.ratio.toFixed(2)}×</b></div>
      <div class="case-finding">核 ${chosen.core}　${difference}<strong>${chosen.value.toFixed(2)} µs</strong>　均值 ${d.avg.toFixed(2)} µs</div>`;
    controls(heading,[[false,"长块案例"],[true,"原始数据"]],state.original,v=>{state.original=v;renderKVMemory();});
    // Keep per-core inspection in the annotation, never allocate a second plot.
    const picker=document.createElement("select");
    picker.setAttribute("aria-label","查看 AIC 核耗时");
    picker.add(new Option("查看各核",""));
    for(const b of d.aic){
      const option=new Option(`核 ${pad(b.core)} · ${b.value.toFixed(2)} µs`,b.core);
      option.selected=false;
      picker.add(option);
    }
    picker.onchange=()=>{state.core=picker.value===""?null:Number(picker.value);renderKVMemory();};
    heading.append(picker);
  }
  const placement=()=>state.after?eplb.afterRanks:eplb.beforeRanks;
  const metrics=()=>eplb.rankMetrics(placement(),"mean");
  function drawPlacement(){
    const m=metrics(), before=eplb.rankMetrics(eplb.beforeRanks),after=eplb.rankMetrics(eplb.afterRanks);
    const peak=m.loads.indexOf(m.peak);
    const ratio=(m,chosen)=>chosen?`<strong>${m.lb.toFixed(3)}</strong>`:m.lb.toFixed(3);
    heading.innerHTML=`<div>R0–R3 · 每卡 3 槽 · 均值 ${m.mean.toFixed(1)} · 峰值 R${peak}　<strong>${m.peak.toFixed(2)}</strong></div>
      <div class="case-finding">峰均比　${ratio(before,!state.after)} → ${ratio(after,state.after)}　虚线为均值</div>`;
    controls(heading,[[false,"原始布局"],[true,"重排布局"]],state.after,v=>{state.after=v;renderKVMemory();});
    const picker=document.createElement("select");
    picker.setAttribute("aria-label","选择专家");
    m.counts.forEach((count,i)=>picker.add(new Option(`E${pad(i)} · ${count} 个副本`,i,false,i===state.expert)));
    if(state.expert>=m.counts.length)picker.add(new Option(`E${state.expert} · 无样本`,state.expert,false,true));
    picker.onchange=()=>chooseExpert(Number(picker.value));
    heading.append(picker);
  }

  function actionable(node,label,action){
    node.setAttribute("tabindex",0);
    node.setAttribute("role","button");
    node.setAttribute("aria-label",label);
    node.dataset.tooltip=label;
    node.onclick=e=>{e.stopPropagation();action();};
    node.onkeydown=e=>{if([" ","Enter"].includes(e.key)){e.preventDefault();node.onclick(e);}};
  }
  const selectedExpert=()=>available()&&id===expert?state.expert:null;
  function chooseExpert(value){
    if(!available()||id!==expert)return;
    state.expert=value;
    FlashExperts.select(value);
    renderKVMemory();
  }
  // All notes are children of the moving SVG. No fixed header mask or clipping.
  function note(svg,x,y,width,scale=1){
    const group=el("g",{"data-case-note":id,transform:`translate(${x} ${y}) scale(${scale})`,"pointer-events":"none"});
    group.append(el("path",{d:`M0 0 H${width/scale}`,stroke:"var(--muted)","stroke-width":1.5}));
    svg.append(group);
    updateNote();
  }
  function updateNote(){
    const g=frontGraph.querySelector("[data-case-note]");
    if(!g||!available())return;
    g.querySelectorAll("text").forEach(n=>n.remove());
    const label=(y,value,size=23,color="var(--muted)")=>g.append(el("text",{y,fill:color,"font-size":size},value));
    if(id===tail){
      label(-21,"QK-PV · R0 → R4",29,"var(--ink)");
      label(44,ms(total(0,"QK-PV"))+" → "+ms(total(4,"QK-PV")),27,"var(--ink)");
      label(90,signed(total(4,"QK-PV")-total(0,"QK-PV"))+" ms",32,"var(--timing-critical)");
      label(150,"Query Shape 相同");
      label(187,"Top-K 512 · 64 tiles");
      label(224,"KV Gather 96 MB");
    }else if(id===block && sampled(selectedRank)){
      const d=device(selectedRank);
      label(-21,`R${selectedRank} · 关键路径`,29,"var(--ink)");
      label(46,"QK-PV　"+ms(d.span/1000),30,"var(--ink)");
      label(90,"AIC + AIV · 独立设备窗口");
      label(126,"Task "+data.taskId);
      d.path.forEach((t,i)=>label(184+39*i,i===1?"→ qk_pv_aic + qk_pv_aiv":t,20,i===1?"var(--ink)":"var(--muted)"));
    }else if(id===expert){
      const m=metrics(),e=state.expert;
      label(-21,"E"+pad(e)+" · EPLB",30,"var(--ink)");
      if(e>=m.counts.length){label(46,"本例仅覆盖 E00–E07");return;}
      label(48,m.counts[e]+" 个物理副本",29,"var(--ink)");
      label(100,"三步均值　"+m.eLoads[e].toFixed(2));
      label(144,"每个副本　"+(m.eLoads[e]/m.counts[e]).toFixed(2));
      let y=208;
      placement().forEach((slots,r)=>slots.forEach((value,j)=>{
        if(value===e){label(y,`R${r}　槽 ${j}`,24,"var(--ink)");y+=38;}
      }));
    }
  }
  function annotateFront(svg){
    focus=null;
    if(!available())return;
    const node=name=>svg.querySelector(`[data-node-id="${name}"]`);
    if(id===expert){
      const routed=node("routed");
      if(!routed)return;
      const b=JSON.parse(routed.dataset.bounds);
      focus={x:b.x-735,y:b.y-20,width:b.width+735,height:b.height+70};
      note(svg,b.x-710,b.y+284,738,1.55);
      return;
    }
    if(id===group){
      const [a,b]=[node("attention"),node("moe")];
      if(!a||!b||a.getAttribute("aria-expanded")==="true"||b.getAttribute("aria-expanded")==="true")return;
      const top=a.getBBox().y, bottom=b.getBBox().y;
      focus={x:-138,y:-40,width:1006,height:bottom+228};
      const values=profileTimes();
      for(const [i,g] of [a,b].entries()){
        const box=g.getBBox();
        const label=el("g",{"data-module-ms":values[i],transform:`translate(555 ${box.y+17})`});
        label.append(el("rect",{x:0,y:-3,width:values[i]*26,height:6,fill:"var(--muted)"}),
          el("text",{y:-12,fill:"var(--ink)","font-size":15},ms(values[i])));
        svg.append(label);
      }
      return;
    }
    const frame=svg.querySelector('[data-csa-frame="sparse/attention/qk-pv"]');
    if(!frame)return;
    const parent=frame.parentNode.transform.baseVal.getItem(0).matrix;
    const b=Object.fromEntries(["x","y","width","height"].map(k=>[k,frame[k].baseVal.value]));
    const qk=svg.querySelector('[data-csa-node="sparse/attention/qk-pv"]');
    qk.dataset.caseFocus="";
    const left=parent.e+b.x, top=parent.f+b.y;
    focus={x:left-735,y:-50,width:b.width+801,height:top+768};
    note(svg,left-690,top+16,690,1.48);
  }
  function frontBounds(){return available()&&focus;}
  function rankValue(rank){
    if(id===tail)return {value:total(rank,"QK-PV"),max:3.5,base:total(0,"QK-PV"),unit:"ms",hot:rank===4};
    if(id===group)return {value:csa()[rank],max:4,base:mean(csa()),unit:"ms"};
    if(id===block)return {value:device(rank).ratio,max:3,base:1,unit:"×",hot:true};
    const m=metrics();
    return {value:m.loads[rank],max:eplb.rankMetrics(eplb.beforeRanks).peak,base:m.mean,unit:"",hot:m.loads[rank]===m.peak};
  }
  function annotateRanks(world,renderer){
    const pitch=(renderer.position(1)[0]-renderer.position(0)[0])/.36;
    for(const g of world.querySelectorAll("[data-rank-id]")){
      const rank=Number(g.dataset.rankId);
      if(!sampled(rank))continue;
      const v=rankValue(rank);
      const box=g.querySelector(".rank-outer-border").getBBox(),scale=pitch/100;
      const label=id===expert?"负载":id===group?"CSA":id===tail?"QK-PV":"最慢 / 平均";
      const value=v.value.toFixed(id===tail||id===expert?1:2);
      const marks=el("g",{"data-rank-timing":rank,transform:`translate(${box.x+box.width/2} ${box.y}) scale(${scale})`,
        "text-anchor":"middle",fill:"var(--ink)"});
      const h=128*v.value/v.max,ref=128*v.base/v.max;
      actionable(marks,`Rank ${pad(rank)} · ${label} ${value} ${v.unit}`,()=>chooseRank(rank));
      const metric=el("g",{"data-case-metric":label,transform:"translate(0 -28)"});
      metric.append(el("rect",{x:-36,y:-h-28,width:72,height:h+28,fill:"transparent"}));
      // Stroke widths in CSS pixels stay consistent across the host projections.
      const line=(start,end,color)=>el("path",{d:`M0 ${-start} V${-end}`,stroke:color,"stroke-width":innerWidth<760?4:6,"vector-effect":"non-scaling-stroke"});
      metric.append(line(0,h,"var(--muted)"));
      if(v.hot && h>ref)metric.append(line(ref,h,"var(--timing-critical)"));
      metric.append(el("path",{d:`M-9 ${-ref}h18`,stroke:"var(--ink)","stroke-dasharray":"2 2","vector-effect":"non-scaling-stroke"}),
        el("text",{y:-Math.max(h,ref)-12,"font-size":27,"font-weight":550},value+(id===block?"×":"")));
      const name=el("g",{class:"timing-rank-name",transform:`translate(0 ${box.height/scale+26})`});
      name.append(el("rect",{x:-36,y:-18,width:72,height:36,rx:18}),el("text",{y:8,"font-size":24},"R"+rank));
      marks.append(metric,name);
      if(id===block){
        const d=device(rank);
        const core=rank===selectedRank?state.core:null;
        marks.append(el("text",{y:box.height/scale+74,"font-size":23},"核 "+(core??d.peak.core)));
      }
      if(id===expert){
        placement()[rank].forEach((e,j)=>{
          const cell=el("g",{"data-slot":rank+"-"+j,"aria-pressed":String(e===state.expert),transform:`translate(${(j-1)*30} ${box.height/scale+68})`});
          cell.append(el("rect",{x:-12,y:-12,width:24,height:24,rx:4,fill:"var(--surface)"}),
            el("text",{y:7,"font-size":19},String(e)));
          actionable(cell,`R${rank} · 槽 ${j} · E${pad(e)}`,()=>{selectedRank=rank;chooseExpert(e);});
          marks.append(cell);
        });
      }
      g.append(marks);
    }
  }
  function restoreRank(){if(available()&&!sampled(selectedRank))selectedRank=state.lastRank??idsByCase[id][0];}
  function syncRank(svg){
    for(const g of svg.querySelectorAll("[data-rank-id]"))g.setAttribute("aria-pressed",String(+g.dataset.rankId===selectedRank));
    get("kv-memory-status").textContent=rankSplit?"":presetsLabel();
  }
  return {active,ready,enter,clear,restoreRank,selectedExpert,chooseExpert,key,hasTrace,sync,annotateFront,frontBounds,annotateRanks,syncRank};
};
