// Scene presets belong to the V4 Flash host. The standalone CSA page retains its own camera.
window.createInferenceScenes = ({duration, spikeLayer, rankTimes, qkpvTrace, sizeRankTags, openTiming, close}) => {
  const target = get("kv-memory-graphic");
  const layerId = "L" + spikeLayer;
  const sample = {layer:spikeLayer, step:384, rows:rankTimes, reference:0};
  const metrics = ["CSA 总耗时", "其中 QK-PV"];
  const slowest = Math.max(...rankTimes.map(row => row[0]));
  const outlier = rankTimes.findIndex(row => row[0] === slowest);
  // Both columns use the same seven peers, excluding the slowest CSA sample.
  const medians = metrics.map((_, col) => {
    const peers = rankTimes.filter((_, id) => id !== outlier).map(row => row[col]).sort((a,b) => a-b);
    return peers[Math.floor(peers.length / 2)];
  });
  const timingActive = () => document.body.dataset.scenario === "timing";
  let returnState = null;
  let lastLayerWithTiming = null;
  const heading = document.createElement("div");
  heading.className = "rank-timing-heading";
  heading.hidden = true;
  target.before(heading);
  const decodeWindow = () => phase === "decode" && isLayerStep(requestIndex);

  const cases = createInvestigations({heading, qkpvTrace, selectScenario, returnToTiming, decodeWindow});
  get("model-select").addEventListener("change",()=>{cases.clear();returnState=null;},true);
  function resetLayout() {
    FlashFront.preset(null);
    cancelAnimationFrame(rankFocusMotion);
    pausePlayback();
    if (servingAtlas369?.active()) servingAtlas369.back();
    if (eplbAtlasOverlay?.active()) eplbAtlasOverlay.back();
    if (rankPrimary) setRankPrimary(false,false);
    splitFromRank = false;
    rankDetail = false;
    rankOverviewCamera = null;
    setTracePanel(false);
    setLingquPanel(false);
    if (!get("token-workspace").hidden) get("token-mode").click();
    document.body.classList.remove("request-inspecting");
    hovered = null;
  }
  function enterTiming() {
    resetLayout();
    document.body.dataset.scenario = "timing";
    selectedRank = outlier;
    // The first Decode invocation supplies the architecture state only. The comparison has its own step.
    selectRequest(requestSteps.findIndex(step => step.layered && step.phase === "decode"), spikeLayer);
    if (!rankSplit) toggleRankSplit();
    setPaneSize(50);
    setViewInstant(2);
    updateViewportReadout();
  }
  function leaveTiming() {
    delete document.body.dataset.scenario;
    document.body.classList.remove("outside-decode");
    heading.hidden = true;

    lastLayerWithTiming = null;
    if (rankSplit) {
      splitFromRank = false;
      toggleRankSplit();
    }
    get("kv-memory").setAttribute("aria-label","Rank 内存与 KV 存储");
    get("trace-mode").disabled = false;
  }
  function investigation(id) {
    return {
      available:()=>presets.timing.available() && cases.ready(id),
      enter(){
        const share=rankSplit ? Number(divider.getAttribute("aria-valuenow")) : 50;
        close();
        resetLayout();
        cases.enter(id,share);
      }
    };
  }
  const presets = {
    issues: {
      button: get("issue-tags"),
      available: () => !isQwen() && !atlasV41Page,
      enter() {
        resetLayout();
        close();
        if (rankSplit) toggleRankSplit();
        setViewInstant(0);
        render();
      }
    },
    timing: {
      button: get("layer-timing"), note: layerId+" 峰值",
      available: () => modelId === "deepseek" && !atlasV41Page && layers.length === 43 &&
        requestSteps.some(s => s.layered && s.phase === "decode") &&
        sample.rows.length === 8 && sample.rows.every(r => r.length === metrics.length && r.every(Number.isFinite)),
      enter: openTiming
    },
    "rank-tail": {label:"单卡拖尾", icon:"M4 6h9M4 12h16M4 18h9M15 4v16", ...investigation("rank-tail")},
    "group-slow": {label:"多卡共性慢", icon:"M5 18V7m5 11V6m5 12V7m5 11V6M3 12h19", ...investigation("group-slow")},
    "block-skew": {label:"块负载不均", icon:"M4 5h6v5H4zM14 5h6v5h-6zM4 14h16v5H4z", ...investigation("block-skew")},
    "comm-wait": {label:"通信阻塞", icon:"M3 7h15l-3-3M21 17H6l3 3m1-10v4m4-4v4", note:"缺数据", reason:"缺少跨卡通信实例与完成事件"},
    "expert-skew": {label:"专家负载不均", icon:"M9 3h6v5H9zM12 8v4M5 15v-3h14v3M3 15h4v5H3zM16 15h6v5h-6z", ...investigation("expert-skew")}
  };
  // Register every planned entry in the existing dock. Incomplete presets must
  // never fall through to another case's data or change the current selection.
  for (const [id,preset] of Object.entries(presets)) {
    const button = preset.button || document.createElement("button");
    button.dataset.scenarioId = id;
    if (!preset.button) {
      button.id = id;
      button.type = "button";
      button.disabled = !!preset.reason;
      button.setAttribute("aria-pressed","false");
      if(preset.reason){
        button.setAttribute("aria-description",preset.reason);
        button.dataset.tooltip = preset.reason;
        button.title = preset.reason;
      }
      button.append(el("svg",{viewBox:"0 0 24 24","aria-hidden":"true"}), document.createElement("span"));
      button.firstChild.append(el("path",{d:preset.icon}));
      button.lastChild.textContent = preset.label;
      get("scene-options").append(button);
    }
    if(!preset.reason) button.onclick = () => selectScenario(id);
    if (preset.note || preset.reason) {
      const note = document.createElement("small");
      note.textContent = preset.note || "待接入";
      button.append(note);
    }
  }
  function selectScenario(id, fromChart=false) {
    const preset = presets[id];
    if (!preset?.available?.()) {
      get("request-status").textContent = preset?.reason || "场景数据不完整，请重新选择。";
      return false;
    }
    if(!fromChart)returnState=null;
    cases.clear();
    preset.enter();
    for(const button of get("scene-options").querySelectorAll("[data-scenario-id]"))
      button.setAttribute("aria-pressed",String(button.dataset.scenarioId===id));
    return true;
  }

  // All layer marks share the Side projection and follow the host's pan and zoom.
  function appendSideMark(mark, layer, ms) {
    const peak = layer === spikeLayer;
    const height = ms * 100;
    const g = el("g",{class:"timing-side"});
    mark.dataset.timingLayer = layer;
    mark.setAttribute("aria-label", "L"+layer+" · "+ms.toFixed(2)+" ms");
    mark.dataset.tooltip = mark.getAttribute("aria-label");
    if (peak) mark.setAttribute("aria-label",mark.dataset.tooltip+" · 查看计算图");
    g.append(el("rect",{x:-12,y:-110-height,width:24,height,rx:1,fill:peak?"var(--timing-critical)":"var(--muted)"}),
      el("rect",{x:-28,y:-110-height,width:56,height:height+110,fill:"transparent"}),
      el("rect",{class:"layer-cursor",x:-27,y:-89,width:54,height:52,rx:11,fill:"var(--ink)"}),
      el("text",{class:"timing-number",x:0,y:-51,"font-size":34,"text-anchor":"middle",fill:"var(--muted)"},layer));
    if (Math.abs(layer-spikeLayer) <= 1) {
      const label = el("g",{"text-anchor":"middle",fill:"var(--ink)",class:"timing-reading"});
      label.append(el("path",{fill:"none",stroke:"var(--muted)","stroke-opacity":.65}),
        el("text",{fill:"var(--muted)",class:peak?"timing-peak-name":""},"L"+layer),
        el("text",{"font-weight":peak?650:500},ms.toFixed(2)+" ms"));
      g.append(label);
    }
    mark.append(g);
  }

  // Keep annotations legible at split widths, without rescaling the columns themselves.
  function layoutReadings() {
    if (!timingActive() || viewIndex !== 2 || rankPrimary) return;
    const scale = get("scene").getScreenCTM()?.a;
    if (!(scale > 0)) return;
    const compact = scale < .235;
    for (const mark of document.querySelectorAll("[data-timing-layer]")) {
      const layer = Number(mark.dataset.timingLayer);
      const number = mark.querySelector(".timing-number");
      const stagger = compact && layer % 2;
      number.setAttribute("font-size", Math.max(34, 9/scale));
      number.setAttribute("y", stagger ? 10 : -51);
      const cursor = mark.querySelector(".layer-cursor");
      cursor.setAttribute("transform", stagger ? "translate(0 61)" : "");
      cursor.setAttribute("height", compact ? 62 : 52);
      cursor.setAttribute("width", compact ? 100 : 54);
      cursor.setAttribute("x", compact ? -50 : -27);
      const label = mark.querySelector(".timing-reading");
      if (!label) continue;
      const peak = layer === spikeLayer;
      const dx = (layer-spikeLayer)*Math.max(225, 35/scale-58);
      const top = peak ? -715 : -495;
      const [leader,name,time] = label.children;
      leader.setAttribute("stroke-width",1/scale);
      leader.setAttribute("d",`M0 ${-duration(layer)*100-124} V${top+115} L${dx} ${top+36}`);
      for (const text of [name,time]) text.setAttribute("x",dx);
      time.setAttribute("y",top);
      time.setAttribute("font-size", Math.max(peak?62:46, (peak?13:10)/scale));
      name.setAttribute("y",top-Math.max(70,(peak?16:13)/scale));
      name.setAttribute("font-size",Math.max(43,10/scale));
      const entry = mark.querySelector("[data-side-entry]");
      if (entry) {
        const width = Math.ceil(entry.querySelector("text:last-child").getComputedTextLength()) + 32;
        entry.querySelector("rect").setAttribute("width",width);
        const y = Number(name.getAttribute("y")) - Math.max(43,10/scale) - 30/scale;
        entry.setAttribute("transform",`translate(0 ${y}) scale(${1/scale}) translate(${-width/2} 0)`);
      }
    }
  }
  const scene = get("scene");
  // The two SVG cameras have independent scales. Size the visible bars in CSS
  // pixels, leaving their data heights, origins and hit areas in scene units.
  function syncBarWidths() {
    if (!timingActive()) return;
    const layerBar = viewIndex === 2 ? ".timing-side > rect:first-child" : ".timing-strip > rect:nth-child(2)";
    const layerScale = !rankPrimary && viewIndex !== 1 && scene.querySelector(layerBar)?.getScreenCTM()?.a;
    const rankScale = rankSample() && target.querySelector("[data-rank-timing]")?.getScreenCTM()?.a;
    const px = Math.min(7, Math.max(3,innerWidth*.005),
      layerScale > 0 ? layerScale*26 : Infinity, rankScale > 0 ? rankScale*14 : Infinity);
    function size(root,selector,scale) {
      if (!(scale > 0)) return;
      const width = px/scale;
      for (const rect of root.querySelectorAll(selector)) {
        if (Math.abs(rect.width.baseVal.value-width) < .001) continue;
        rect.setAttribute("width",width);
        rect.setAttribute("x",-width/2);
      }
    }
    size(scene,layerBar,layerScale);
    layoutReadings();
    size(target,"[data-metric] > rect",rankScale);
    if (rankScale > 0) {
      for (const tick of target.querySelectorAll("[data-metric] > path"))
        tick.setAttribute("transform",`scale(${(px+4)/(26*rankScale)} 1)`);
    }
  }
  const camera = new MutationObserver(syncBarWidths);
  camera.observe(scene,{attributes:true,attributeFilter:["viewBox","data-view"]});
  camera.observe(target,{subtree:true,childList:true,attributes:true,attributeFilter:["viewBox"]});
  const resize = new ResizeObserver(syncBarWidths);
  resize.observe(scene);
  resize.observe(target);
  window.addEventListener("resize", () => {
    if (timingActive() && rankSplit && viewIndex === 2 && sceneZoom === 1) resetSceneView();
  });

  function rankSample() {

    return timingActive() && decodeWindow() && selected === sample.layer && (rankSplit || rankPrimary) ? sample.rows : null;
  }

  function syncSelection() {
    const name = document.querySelector(".timing-peak-name");
    if (name) name.textContent = layerId + (rankSplit && rankSample()?.[selectedRank] ? " · 对比 R" + selectedRank : "");
  }

  function compareOutlier() {
    returnState = {rank:selectedRank,share:Number(divider.getAttribute("aria-valuenow")),view:viewIndex,
      camera:get("parallel-rank-scene").getAttribute("viewBox"),zoom:rankSceneZoom,
      stack:scene.getAttribute("viewBox"),stackZoom:sceneZoom,
      front:frontGraph.getAttribute("viewBox"),frontZoom};
    selectScenario("rank-tail",true);
  }
  function returnToTiming(){
    const saved=returnState;
    selectScenario("timing");
    if(!saved)return;
    setPaneSize(saved.share);
    selectedRank=saved.rank;
    setViewInstant(saved.view);
    sceneZoom=saved.stackZoom;
    scene.setAttribute("viewBox",saved.stack);
    if(saved.view===1 && saved.front){
      frontZoom=saved.frontZoom;
      frontGraph.setAttribute("viewBox",saved.front);
    }
    rankSceneZoom=saved.zoom;
    get("parallel-rank-scene").setAttribute("viewBox",saved.camera);
    updateViewportReadout();
  }
  function beforeRankReturn() {
    cases.restoreRank();
    if(!get("trace-workspace").hidden)setTracePanel(false);
  }

  // Use the host's projected card, origin and pitch. Annotations live inside the
  // corresponding Rank transform, so pan, zoom and detail use one camera.
  function annotateRanks(world, renderer) {

    const pitch = (renderer.position(1)[0] - renderer.position(0)[0]) / .36;
    for (const group of world.querySelectorAll("[data-rank-id]")) {
      const id = Number(group.dataset.rankId);
      const times = sample.rows[id];
      if(!times)continue;
      const hot = id === outlier;
      const box = group.querySelector(".rank-outer-border").getBBox();
      const center = box.x + box.width/2;
      const scale = rankDetail ? box.width/90 : pitch/100;
      const bottom = box.height/scale;
      const marks = el("g",{"data-rank-timing":id,transform:`translate(${center} ${box.y}) scale(${scale})`,
        "text-anchor":"middle",fill:"var(--ink)"});
      group.append(marks);
      marks.dataset.tooltip = `Rank ${String(id).padStart(2,"0")} · CSA ${times[0].toFixed(1)} ms · QK-PV ${times[1].toFixed(1)} ms`;
      marks.setAttribute("aria-label",marks.dataset.tooltip);
      const name = el("g",{class:"timing-rank-name",transform:`translate(0 ${bottom+24})`});
      name.append(el("rect",{x:-36,y:-18,width:72,height:36,rx:18}),
        el("text",{y:8,"font-size":24,"font-weight":600},"R"+id));
      marks.append(name);
      // One vertical scale per projection. Only the outlier's excess is red.
      const unit = 17;
      times.forEach((value,col) => {
        const delta = hot ? value - medians[col] : 0;
        // Leave room for the lower QK-PV label beside the taller CSA bar.
        const x = col ? 15 : -15;
        const bar = el("g",{"data-metric":col?"qkpv":"csa",transform:`translate(${x} -28)`});
        const h = value * unit;
        bar.append(el("rect",{x:-9,y:-h,width:18,height:h,class:col?"timing-qkpv":"timing-csa"}));
        if (delta > 0) {
          const extra = el("rect",{x:-9,y:-h,width:18,height:delta*unit,fill:"var(--timing-critical)"});
          if (col && !rankDetail) {
            extra.classList.add("timing-drill");
            extra.dataset.tooltip = "对比 R0 / R4";
            extra.onclick = e => {e.stopPropagation(); compareOutlier();};
          }
          bar.append(extra);
        }
        bar.dataset.tooltip = metrics[col]+" · "+value.toFixed(1)+" ms · 其余 7 卡中位数 "+medians[col].toFixed(1)+" ms";
        const y = -medians[col]*unit;
        bar.append(el("path",{d:`M-13 ${y}h26`,stroke:"var(--ink)","vector-effect":"non-scaling-stroke","stroke-dasharray":"2 2","pointer-events":"none"}),
          el("text",{y:-h-9,"font-size":22,"font-weight":hot?700:500, class:"timing-value"}, value.toFixed(1)));
        marks.append(bar);
      });
      if (!rankDetail) {
        // A metric selects its owner without moving the camera. The card keeps
        // its original focusRank handler and drill-down transition.
        marks.onclick = event => {
          event.stopPropagation();
          selectedRank = id;
          syncRankOverlay(get("parallel-rank-scene"));
        };
      }
      if (hot && !rankDetail) {
        const diagonal = rankViews[rankViewIndex] === "2.5D";
        const x = diagonal ? 106 : 0;
        const y = bottom + 84;
        const note = el("g",{"data-rank-callout":id,transform:`translate(${x} ${y})`});
        note.append(el("path",{d:`M${-x} -32 V-12 H0 V0`,fill:"none",stroke:"var(--timing-critical)","stroke-width":1.3}),
          el("text",{y:23,"font-size":23,fill:"var(--muted)"},"R"+id+" 相比其余 7 卡中位数"));
        times.forEach((ms,i) => {
          const cx = i ? 75 : -75;
          note.append(el("text",{x:cx,y:58,"font-size":23},i?"QK-PV":"CSA"),
            el("text",{x:cx,y:88,"font-size":26,"font-weight":650,class:"timing-delta"},"+"+(ms-medians[i]).toFixed(1)+" ms"));
        });
        marks.append(note);
      }
    }
  }

  function syncRankMarks(svg,renderer) {
    const timing=rankSample();
    const key=timing?"timing":cases.key();
    if(svg.dataset.marks!==key){
      svg.querySelectorAll("[data-rank-timing]").forEach(node=>node.remove());
      svg.dataset.marks=key;
      const world=svg.querySelector("[data-rank-links]").parentNode;
      if(timing)annotateRanks(world,renderer);
      else if(key)cases.annotateRanks(world,renderer);
      svg.firstElementChild.style.display=key?"none":"";
    }
    if(key)syncRankOverlay(svg);
  }

  function syncRankOverlay(svg) {
    if(cases.active())return cases.syncRank(svg);
    syncSelection();
    for (const group of svg.querySelectorAll("[data-rank-id]")) {
      group.setAttribute("aria-pressed",String(Number(group.dataset.rankId) === selectedRank));
    }
    get("kv-memory-status").textContent = rankSplit ? "" : `${layerId} CSA · Step ${sample.step} · TP8 独立样本 · R0–R7`;

  }

  function syncTiming() {
    if(cases.active())return cases.sync();
    if (!timingActive()) return;
    const decode = decodeWindow();
    document.body.classList.toggle("outside-decode", !decode);
    const available = decode && selected === sample.layer;
    if (!available && !get("trace-workspace").hidden) setTracePanel(false);
    if (lastLayerWithTiming !== available) {
      rankDetail = false;
      rankOverviewCamera = null;

      lastLayerWithTiming = available;
      if (available) selectedRank = outlier;
    }
    get("trace-mode").disabled = !available;
    for (const node of document.querySelectorAll("[data-timing-layer]"))
      node.setAttribute("aria-pressed",String(Number(node.dataset.timingLayer) === selected));
    syncSelection();
    get("kv-memory").setAttribute("aria-label",rankSample() ? "逐卡耗时" : "Rank 内存与 KV 存储");
    heading.hidden = !rankSplit;
    if (heading.hidden) return;
    const key = [decode,available,rankDetail,rankDetail?selectedRank:""].join("/");
    if (heading.dataset.key === key) return;
    heading.dataset.key = key;
    if (!available) {
      heading.innerHTML = `<div>${decode ? "该层暂无逐卡耗时" : "当前阶段暂无逐卡耗时"}</div><button>返回 ${decode ? "" : "Decode "}${layerId}</button>`;
      heading.querySelector("button").onclick = () => {
        pausePlayback();
        if (decode) choose(sample.layer);
        else selectRequest(requestSteps.findIndex(step => step.layered && step.phase === "decode"), sample.layer);
      };
      return;
    }
    if(rankDetail&&!sample.rows[selectedRank]){
      heading.innerHTML=`<div>R${selectedRank} 暂无逐卡耗时 · 样本覆盖 R0–R7</div>`;
      return;
    }
    heading.innerHTML = `<div>Step ${sample.step} · TP8 独立样本 · R0–R7</div>
      <div class="timing-legend"><span>CSA</span><span>QK-PV</span><span>中位数</span><span>R${outlier} 超出部分</span>ms</div>`;
    if (!rankDetail || selectedRank === outlier || selectedRank === sample.reference) {
      const compare = document.createElement("button");
      compare.className = "timing-compare";
      compare.textContent = `对比 R${sample.reference} / R${outlier} ↗`;
      compare.onclick = compareOutlier;
      heading.append(compare);
    }
  }
  return window.inferenceScenes = {cases, selectScenario, timingActive, decodeWindow, enterTiming, leaveTiming, rankSample,
    appendSideMark, syncBarWidths, syncTiming, syncRankMarks, beforeRankReturn};
};
