/* WSE Atlas Global Diagnostics Center Module (Track A Upgraded)
 * Unified diagnostic schema:
 *   { id, domain, severity, evidenceKind, category, badge, title, desc, source, cta, action, agentPrompt }
 * Supports severity + domain filtering, evidence provenance badges, one-click deep linking,
 * and contextual AI assistant handoff.
 */
(function (global) {
  'use strict';

  const esc = v => String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

  const DOMAIN_LABELS = {
    all: '全部',
    accuracy: '精度',
    contract: '契约',
    dag: '编排',
    memory: '内存',
    comm:'搬运', timeline: '泳道',
    diff: '对比'
  };

  const EVIDENCE_LABELS = {sample:'内置样例',
    measured: '实测',
    static: '静态',
    estimated: '估算'
  };

  function mount(host) {
    const {
      $,
      state,
      currentLayer,
      getSramProfile,
      hasView,
      setViews,
      enterTensorView,
      renderAll,
      stopAnimations,
      getAgentApi
    } = host;

    let open = false;
    let sevFilter = 'all';
    let domFilter = 'all';

    let bindingCache;
    function collectDiagnostics() {
      const items = [];
      const TA = global.WseTrackA;
      const curLayer = currentLayer();
      const curDag = global.WseTaskDag?.analyzeCapture?.(curLayer?.id || 'L0', curLayer?.family || 'SWA') || null;

      // 1. D1-2: Numerical Verification First-Divergence (Accuracy)
      if(state.deployDoc) {
        const key=[state.hwDoc,state.dieDoc,state.deployDoc,curLayer,state.bindingProbe];
        if(!bindingCache || key.some((v,i)=>v!==bindingCache.key[i])){
          bindingCache={key,health:global.WseAtlasEngine.analyzeCoreBindingHealth(...key.slice(0,4),null,state.bindingProbe)};
        }
        const health=bindingCache.health;
        for(const v of health.violations) {
          const invalid=v.kind==='out-of-spec';
          items.push({id:'binding-'+v.coreId,domain:'contract',severity:'error',evidenceKind:state.bindingProbe?.has(v.coreId)?'estimated':'static',
            category:'落核校验',badge:invalid?'规格外':'禁用',title:v.coreId+' · '+(invalid?'超出硬件规格':'禁用核存在绑定'),
            desc:v.layerCount+' 层 · '+v.ops.length+' 类算子 · '+v.tensors.length+' 个 Tensor',source:'部署映射',cta:invalid?'检查部署文件':'查看受影响算子',
            action(){setOpen(false);if(invalid)return $('btn-upload-artifacts').click();
              Object.assign(state,{hwLevel:'chip',chipOverlay:'deploy',hwOverlayMode:'deploy',focusCore:v.coreId,hwInspectorOpen:true});
              if(!hasView('chip'))setViews(['chip'],{syncHardware:false});else renderAll(false);
            }});
        }
      }
      const comm=global.WseAtlasComm;
      const routes=comm?.routeList(comm.getDataset()) || [];
      for(const r of routes.filter(r=>r.health.isSevereIncast || r.health.hasShortfall || r.health.isHeavyCrossReticle)) {
        const h=r.health, peak=h.shortfallCores[0] || h.peakReceiver;
        if(!peak) continue;
        items.push({id:'traffic-'+r.k,domain:'comm',severity:h.isSevereIncast?'error':'warn',evidenceKind:'static',
          category:h.isSevereIncast?'汇聚热点':'跨区搬运',badge:peak.fanIn+' 个源核',title:r.displayLabel+' · '+peak.coreId,
          desc:'跨区流量 '+comm.fmtBytes(h.farBytes)+' · '+(h.farShare*100).toFixed(1)+'%'+(peak.shortfallB?' · 缓冲缺口估算 '+comm.fmtBytes(peak.shortfallB):''),
          source:'K'+r.k,cta:'查看接收核',action(){
            setOpen(false); Object.assign(state,{hwLevel:'chip',chipOverlay:'deploy',hwOverlayMode:'task',commKernelId:r.k,
              focusCore:peak.coreId,commTrafficDir:'recv',hwInspectorOpen:true});
            if(!hasView('chip'))setViews(['chip'],{syncHardware:false});else renderAll(false);
          }});
      }
      const inputs = state.uploadedArtifacts;
      if (inputs) {
        const go = (view, patch={}) => {
          setOpen(false);
          stopAnimations();
          Object.assign(state, patch);
          if (!hasView(view)) setViews([view],{syncHardware:false});
          else renderAll(true);
        };
        const chip = core => go('chip',{hwLevel:'chip',hwOverlayMode:'deploy',chipOverlay:'sram',
          focusCore:core || null,hwInspectorOpen:true});
        const layer = (id,core) => {
          id=String(id).replace(/^(?=\d)/,'L');
          if (!state.graph.layers.some(l=>l.id===id)) return upload();
          go('graph',{layerId:id,graphMode:'logic',modelCamera:'front',tensorViewOpen:false,operatorId:null,focusCore:core || null});
        };
        const upload = () => {setOpen(false); $('btn-upload-artifacts').click();};
        items.push(...global.WseRuleEngine.evaluateUploadedArtifacts(inputs,{
          openChipCore:chip,openChipSram:()=>chip(null),openLayerIso:layer,openLayerFront:layer,
          openUploadModal:upload,openSwimlane:()=>go('swimlane')
        }));
      }
      if (TA && !inputs?.metrics && !inputs?.verification?.doc?.execution_status) {
        const vData = TA.getVerificationData();
        for(const [id,verdict] of Object.entries(vData.layers)){
          const dev=TA.getFirstDeviationForLayer(id);
          if(verdict.application!=='FAIL'||verdict.acceptedForHandoff||!dev)continue;
          const desc=`${dev.overCount??'—'}/${dev.totalElements??'—'} 元素超差 · 峰值核 ${dev.worstCore??'未提供'}`;
          items.push({id:'verify-'+id,domain:'accuracy',severity:'error',category:'数值验收超差',
            evidenceKind:vData.sourceFile.startsWith('内置')?'sample':'measured',
            badge:'NRMS '+(dev.nrms??'—'),title:`${id} · ${dev.tensorId} 输出超差`,desc,
            source:vData.sourceFile,cta:'定位首差与偏差 →',
            agentPrompt:`分析 ${dev.tensorId}，NRMS ${dev.nrms}，${desc}`,action(){
              stopAnimations();state.layerId=id;state.graphMode='logic';state.operatorId=dev.opId;
              state.focusCore=dev.worstCore||null;state.stepIndex=null;state.openOps.clear();
              setOpen(false);enterTensorView(dev.tensorId,{tab:'deviation',autoPlay:false});
            }});
        }

        // 2. D5-1: Cross-layer Handoff SHA Lineage Break (Contract)
        const brokenList = TA.getBrokenHandoffs();
        if (brokenList.length) {
          const b0 = brokenList[brokenList.length - 1];
          items.push({
            id: `handoff-break-${b0.id}`,
            domain: 'contract',
            severity: 'error',
            evidenceKind:vData.sourceFile.startsWith('内置')?'sample':'measured',
            category: '跨层交接断链',
            badge: `${brokenList.length} 处 SHA 断链`,
            title: `${b0.toLayerId} 复用 ${b0.fromLayerId} 产物血缘不一致`,
            desc: b0.reason,
            source: `${vData.sourceFile} · ${b0.fromLayerId}(${b0.producerSha}) ≠ ${b0.consumerExpectedSha}`,
            cta: `整网图高亮 ${b0.toLayerId} 断链 →`,
            agentPrompt: `分析 ${b0.fromLayerId} → ${b0.toLayerId} 跨层交接 execution_sha256 不一致（${b0.producerSha} vs ${b0.consumerExpectedSha}）的影响，并给出重跑修复命令。`,
            action: () => {
              stopAnimations?.();
              state.tensorViewOpen = false;
              state.graphMode = 'logic';
              state.layerId = b0.toLayerId;
              state.operatorId = null;
              state.modelCamera = 'iso';
              state.showDeps = true;
              state.showHandoffCard = true;
              setOpen(false);
              if (!hasView('graph')) setViews(['graph'], { syncHardware: false });
              else renderAll(true);
            }
          });
        }
      }

      // 3. Existing: SRAM Redline Exceedance (Memory)
      const sram = getSramProfile();
      const totalLayers = state.graph?.layers?.length || 40;
      if (sram && sram.overCount > 0) {
        const peakCore = sram.ranked?.[0] || sram.maxCore;
        const peakId = peakCore?.coreId || peakCore?.id || 'c0';
        const peakMB = peakCore?.totalMB ?? 0;
        items.push({
          id: 'sram-over',
          domain: 'memory',
          severity: 'error',
          evidenceKind: 'static',
          category: '片上内存红线',
          badge: `${sram.overCount} 核超限`,
          title: `整网 ${totalLayers} 层累加 SRAM 超出 ${state.sramLimitMB} MB 红线`,
          desc: `峰值 ${peakId} 达 ${peakMB.toFixed(1)} MB（${state.sramQuantMode.toUpperCase()}），建议切入芯片 SRAM 热力镜头排查。`,
          source: `dsv41-deploy.json · ${state.sramQuantMode.toUpperCase()} · limit ${state.sramLimitMB}M`,
          cta: '定位芯片 SRAM →',
          agentPrompt: `针对整网累加 SRAM 超限告警（${sram.overCount} 核超 ${state.sramLimitMB} MB，峰值 ${peakId} 达 ${peakMB.toFixed(1)} MB），给出切分或量化优化方案。`,
          action: () => {
            state.hwLevel = 'chip';
            state.chipOverlay = 'sram';
            state.hwOverlayMode = 'deploy';
            state.hwInspectorOpen = true;
            state.focusCore = peakId;
            setOpen(false);
            if (!hasView('chip')) setViews(hasView('graph') ? ['graph', 'chip'] : ['chip'], { syncHardware: false });
            else renderAll(true);
          }
        });
      }

      // 4. Existing: Orchestrator Task Redundant Dependency Edges (DAG)
      if (curDag && curDag.redundantEdges.length > 0) {
        const pct = curDag.edges.length ? ((curDag.redundantEdges.length / curDag.edges.length) * 100).toFixed(1) : '0.0';
        const firstEdge = curDag.redundantEdges[0];
        items.push({
          id: `dag-red-${curDag.layerId}`,
          domain: 'dag',
          severity: 'warn',
          evidenceKind: 'static',
          category: '编排依赖冗余',
          badge: `${curDag.redundantEdges.length} 条可裁剪`,
          title: `${curDag.layerId} (${curDag.label}) 存在 ${curDag.redundantEdges.length} 条传递冗余边（${pct}%）`,
          desc: `其中 ${curDag.coreTailEdges.length} 条为 core_tail 核复用冗余边，可由已有路径传递覆盖。`,
          source: `pr3778-capture.js · ${curDag.layerId} DAG`,
          cta: `在 ${curDag.layerId} 计算图高亮 →`,
          agentPrompt: `分析 ${curDag.layerId} 的 ${curDag.redundantEdges.length} 条传递冗余边（含 ${curDag.coreTailEdges.length} 条 core_tail 边），评估裁剪安全性与调度收益。`,
          action: () => {
            stopAnimations?.();
            state.tensorViewOpen = false;
            state.layerId = curLayer?.id || curDag.layerId;
            state.modelCamera = 'front';
            state.graphMode = 'tasks'; state.taskInline=true; state.pendingTaskFocus=true;
            state.taskEdgeFilter = 'redundant';
            state.selectedTaskEdgeId = firstEdge?.id || null;
            state.selectedTaskId = null;
            state.activeTaskCores = null;
            state.opInspectorOpen = true;
            setOpen(false);
            if (!hasView('graph')) setViews(['graph', state.views[0] || 'chip'], { syncHardware: false });
            else renderAll(true);
          }
        });
      }

      // 5. D5-2: Dead / Unreferenced Tasks in Orchestrator DAG
      if (curDag && Array.isArray(curDag.deadTasks) && curDag.deadTasks.length > 0) {
        const firstDead = curDag.deadTasks[0];
        const fmtDur = global.WseTaskDag?.fmtDur || (ns => `${Math.round(ns || 0)} ns`);
        items.push({
          id: `dag-dead-${curDag.layerId}`,
          domain: 'dag',
          severity: 'info',
          evidenceKind: 'static',
          category: '孤立未用任务',
          badge: `${curDag.deadTasks.length} 个未消费`,
          title: `${curDag.layerId} 编排图识别到 ${curDag.deadTasks.length} 个未消费/遗留 Task`,
          desc: `${firstDead.label} (${firstDead.name})：${firstDead.reason}（跨度 ${fmtDur(firstDead.spanNs)}）。`,
          source: `pr3778-capture.js · ${curDag.layerId} ${firstDead.label}`,
          cta: `筛选孤立任务 →`,
          agentPrompt: `检查 ${curDag.layerId} 编排图中的未消费任务 ${firstDead.label} (${firstDead.name})，判断是否为整层串联遗留并确认清理风险。`,
          action: () => {
            stopAnimations?.();
            state.tensorViewOpen = false;
            state.layerId = curLayer?.id || curDag.layerId;
            state.modelCamera = 'front';
            state.graphMode = 'tasks'; state.taskInline=true; state.pendingTaskFocus=true;
            state.taskEdgeFilter = 'dead';
            state.selectedTaskId = firstDead.id;
            state.selectedTaskEdgeId = null;
            state.activeTaskCores = firstDead.coreList || null;
            if (firstDead.opId) state.openOps.add(firstDead.opId);
            state.opInspectorOpen = true;
            setOpen(false);
            if (!hasView('graph')) setViews(['graph', state.views[0] || 'chip'], { syncHardware: false });
            else renderAll(true);
          }
        });
      }

      // 6. Existing: Slow-Core Straggler Skew (Timeline)
      if (curDag && curDag.tasks.length) {
        const worst = [...curDag.tasks].filter(t => t.skewNs > 0).sort((a, b) => b.skewNs - a.skewNs)[0];
        if (worst && worst.skewNs > 5000) {
          const fmtDur = global.WseTaskDag?.fmtDur || (ns => `${Math.round(ns)} ns`);
          items.push({
            id: `skew-${curDag.layerId}-${worst.id}`,
            domain: 'timeline',
            severity: 'warn',
            evidenceKind: 'measured',
            category: '执行慢核拖尾',
            badge: fmtDur(worst.skewNs),
            title: `${curDag.layerId} · ${worst.label} ${worst.name} 存在慢核拖尾`,
            desc: `最慢核 ${worst.stragglerCore || '—'} 较均值滞后 ${fmtDur(worst.skewNs)}（跨度 ${fmtDur(worst.spanNs)}），建议在泳道对照核负载。`,
            source: `pr3778-capture.js · ${curDag.layerId} ${worst.label}`,
            cta: '打开泳道定位 →',
            agentPrompt: `分析 ${curDag.layerId} ${worst.label} (${worst.name}) 在 ${worst.stragglerCore || '最慢核'} 出现 ${fmtDur(worst.skewNs)} 拖尾的原因并给出均衡优化建议。`,
            action: () => {
              state.layerId = curLayer?.id || curDag.layerId;
              state.operatorId = worst.opId || null;
              if (worst.stragglerCore) state.focusCore = worst.stragglerCore;
              setOpen(false);
              if (!hasView('swimlane')) setViews([hasView('graph') ? 'graph' : 'chip', 'swimlane'], { syncHardware: false });
              else renderAll(false);
            }
          });
        }
      }

      // 7. D6-1: Baseline vs Custom Regression Alert (Diff)
      const diff = TA?.computeDiffSummary?.(state, getSramProfile);
      if (diff && diff.isChanged && (diff.estLatencyDeltaPct > 1 || diff.sramOverDelta > 0)) {
        const parts = [];
        if (diff.estLatencyDeltaPct > 1) parts.push(`估算耗时 +${diff.estLatencyDeltaPct.toFixed(1)}%`);
        if (diff.sramOverDelta > 0) parts.push(`新增 ${diff.sramOverDelta} 核超限`);
        items.push({
          id: 'diff-regression',
          domain: 'diff',
          severity: 'warn',
          evidenceKind: 'estimated',
          category: '版本回归预警',
          badge: parts[0] || '配置变更',
          title: `Custom 方案较 Reference 基线存在性能/内存退化`,
          desc: `${parts.join('，')}${diff.worstOp ? `；最大退化算子为 ${diff.worstOp.layerId} · ${diff.worstOp.opName}` : ''}。`,
          source: `${diff.coreChanges.length} 核占用变化 · Trace 保持原值 · ${state.sramQuantMode.toUpperCase()}`,
          cta: '查看计算图、芯片与泳道对比 →',
          agentPrompt: `对比当前 Custom 配置与 Reference 基线的退化项（${parts.join('，')}），分析原因并给出调整建议。`,
          action: () => {
            state.showDiffOverlay = true;
            state.diffPopoverOpen = true;state.tensorViewOpen=false;state.openOps.clear();state.stepIndex=null;
            if (diff.worstOp) {
              state.layerId = diff.worstOp.layerId;
              state.operatorId = diff.worstOp.opId;
              state.modelCamera = 'front';
              state.graphMode = 'logic';
            }
            setOpen(false);
            if (!hasView('graph')) setViews(['graph'], { syncHardware: false });
            else renderAll(true);
          }
        });
      }

      return items;
    }

    function render() {
      const items = collectDiagnostics();
      const badge = $('diag-badge');
      if (badge) {
        badge.textContent = String(items.length);
        badge.hidden = items.length === 0;
        badge.classList.toggle('is-error', items.some(x => x.severity === 'error'));
      }
      const panel = $('diag-panel');
      if (!panel) return;
      panel.hidden = !open;
      $('btn-diag')?.setAttribute('aria-expanded', String(open));
      if (!open) return;

      const errCnt = items.filter(x => x.severity === 'error').length;
      const warnCnt = items.filter(x => x.severity === 'warn').length;
      const infoCnt = items.filter(x => x.severity === 'info').length;
      const activeDomains = ['all', ...new Set(items.map(x => x.domain).filter(Boolean))];
      if (!activeDomains.includes(domFilter)) domFilter = 'all';

      const filtered = items.filter(it =>
        (sevFilter === 'all' || it.severity === sevFilter) &&
        (domFilter === 'all' || it.domain === domFilter)
      );

      panel.innerHTML = `
        <div class="diag-head">
          <div>
            <h3>全局诊断中心</h3>
            <p>汇总 ${items.length} 项异常（${errCnt} Error · ${warnCnt} Warn · ${infoCnt} Info）</p>
          </div>
          <button type="button" class="pane-icon-btn" id="btn-close-diag" aria-label="关闭诊断中心" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
        </div>
        <div class="diag-filters">
          <div class="diag-filter-row" role="group" aria-label="按严重度筛选">
            <button type="button" class="diag-chip ${sevFilter === 'all' ? 'is-active' : ''}" data-diag-sev="all">全部 (${items.length})</button>
            <button type="button" class="diag-chip ${sevFilter === 'error' ? 'is-active' : ''}" data-diag-sev="error">Error (${errCnt})</button>
            <button type="button" class="diag-chip ${sevFilter === 'warn' ? 'is-active' : ''}" data-diag-sev="warn">Warn (${warnCnt})</button>
            <button type="button" class="diag-chip ${sevFilter === 'info' ? 'is-active' : ''}" data-diag-sev="info">Info (${infoCnt})</button>
          </div>
          <div class="diag-filter-row" role="group" aria-label="按分析维度筛选">
            ${activeDomains.map(d => `<button type="button" class="diag-chip ${domFilter === d ? 'is-active' : ''}" data-diag-dom="${esc(d)}">${esc(DOMAIN_LABELS[d] || d)}</button>`).join('')}
          </div>
        </div>
        <div class="diag-body">
          ${filtered.length ? filtered.map((it, idx) => `
            <article data-issue="${esc(it.id)}" class="diag-card is-${it.severity}">
              <div class="diag-card-top">
                <div class="diag-cat-wrap">
                  <span class="diag-cat">${esc(it.category)}</span>
                  <span class="ui-tag diag-ev-tag is-${esc(it.evidenceKind || 'static')}">${esc(EVIDENCE_LABELS[it.evidenceKind] || '静态')}</span>
                </div>
                <span class="ui-tag diag-metric ${it.severity === 'error' ? 'is-over' : (it.severity === 'warn' ? 'is-warn' : 'is-info')}">${esc(it.badge)}</span>
              </div>
              <h4>${esc(it.title)}</h4>
              <p>${esc(it.desc)}</p>
              ${it.source ? `<div class="diag-source">${esc(it.source)}</div>` : ''}
              <div class="diag-card-foot">
                <button type="button" class="diag-cta" data-diag-idx="${idx}">${esc(it.cta)}</button>
                <button type="button" class="diag-ai-btn" data-diag-ai="${idx}">问助手</button>
              </div>
            </article>`).join('') : '<div class="diag-empty">当前筛选条件下无匹配诊断项。</div>'}
        </div>`;

      $('btn-close-diag').onclick = () => setOpen(false);
      panel.querySelectorAll('[data-diag-sev]').forEach(btn => {
        btn.onclick = () => { sevFilter = btn.dataset.diagSev; render(); };
      });
      panel.querySelectorAll('[data-diag-dom]').forEach(btn => {
        btn.onclick = () => { domFilter = btn.dataset.diagDom; render(); };
      });
      panel.querySelectorAll('[data-diag-idx]').forEach(btn => {
        btn.onclick = () => {
          const it = filtered[Number(btn.dataset.diagIdx)];
          if (it?.action) it.action();
        };
      });
      panel.querySelectorAll('[data-diag-ai]').forEach(btn => {
        btn.onclick = () => {
          const it = filtered[Number(btn.dataset.diagAi)];
          if (!it) return;
          setOpen(false);
          getAgentApi?.()?.ask?.(it.agentPrompt || `针对告警「${it.title}」（${it.desc}），请调用工具查明根因并给出具体的优化方案。`);
        };
      });
    }

    function setOpen(next) {
      open = Boolean(next);
      render();
    }

    const triggerBtn = $('btn-diag');
    if (triggerBtn) triggerBtn.onclick = () => setOpen(!open);

    return {
      isOpen: () => open,
      setOpen,
      toggle: () => setOpen(!open),
      render,
      collect: collectDiagnostics
    };
  }

  global.WseDiagnostics = { mount };
})(window);
