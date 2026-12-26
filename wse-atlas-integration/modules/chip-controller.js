window.WseChipController = {mount(host) {
  'use strict';
  const { ask, loadHardwarePreset, $, E, V, C, HW_ORDER, state, runtime, hasView, isSplit, getSramProfile, esc, showToast, linkEpGraph, computePaintSets, syncGraphToComm, syncCommToGraph, syncChipToSwimlane, soloView, closeView, setScopeLayer, paneActions, renderGraphCanvas, syncProjectionDial, renderTensorDrillPane, renderAll } = host;
  // ==================== Pane 2: Chip & 5-Level Hardware Ladder ====================

  function buildHwLevels() {
    return [
      { id: 'supernode', label: `Supernode (${state.hwScale})` },
      { id: 'server', label: `S${state.hwServer}` },
      { id: 'chip', label: `Chip #${state.hwChip}` },
      { id: 'core', label: state.hwCore || 'c0' },
      { id: 'pe', label: `PE${state.hwPe}` }
    ];
  }

  function triggerHwZoomAnim(dir) {
    const el = $('chip-svg');
    if (!el) return;
    el.classList.remove('hw-anim-in', 'hw-anim-out');
    void el.offsetWidth;
    el.classList.add(dir >= 0 ? 'hw-anim-in' : 'hw-anim-out');
  }

  function navigateHwLevel(targetLevel, patch = {}) {
    const norm = (targetLevel === 'die' || targetLevel === 'reticle') ? 'chip' : targetLevel;
    const prevIdx = HW_ORDER.indexOf(state.hwLevel);
    const nextIdx = HW_ORDER.indexOf(norm);
    state.hwLevel = norm;
    if (patch.serverIdx != null) state.hwServer = Math.max(1, Math.min(Math.floor(state.hwScale / 16), patch.serverIdx));
    if (patch.chipIdx != null) state.hwChip = Math.max(1, Math.min(16, patch.chipIdx));
    if (patch.reticleId) {
      state.hwReticle = patch.reticleId;
      if (norm === 'chip') {
        state.hwReticleFilter = patch.reticleId;
        state.focusCore = null;
      }
    }
    if (patch.coreId) {
      state.hwCore = patch.coreId;
      state.focusCore = patch.coreId;
      const m = /^c(\d+)$/.exec(patch.coreId);
      if (m) {
        state.hwReticle = 'R' + Math.min(3, Math.floor(Number(m[1]) / 30));
        state.hwReticleFilter = state.hwReticle;
      }
    } else if (norm === 'chip') {
      state.focusCore = null;
    } else if (norm === 'supernode' || norm === 'server') {
      state.focusCore = null;
      state.hwReticleFilter = null;
    }
    if (patch.pe != null) state.hwPe = patch.pe;
    if (hasView('swimlane')) syncChipToSwimlane();
    renderChipPane(true);
    if (prevIdx !== nextIdx) triggerHwZoomAnim(nextIdx - prevIdx);
  }

  function stepUpHwLevel() {
    if (state.hwLevel === 'chip' && state.hwReticleFilter) {
      state.hwReticleFilter = null;
      if (hasView('swimlane')) syncChipToSwimlane();
      renderChipPane(false);
      return;
    }
    const idx = HW_ORDER.indexOf(state.hwLevel);
    if (idx > 0) navigateHwLevel(HW_ORDER[idx - 1]);
  }

  function stepHwSibling(delta) {
    const lv = state.hwLevel;
    const maxSrv = Math.max(2, Math.floor(state.hwScale / 16));
    if (lv === 'supernode') {
      const i = E.SCALES.indexOf(state.hwScale);
      state.hwScale = E.SCALES[(i + delta + E.SCALES.length) % E.SCALES.length];
      state.hwServer = Math.min(state.hwServer, Math.floor(state.hwScale / 16));
    } else if (lv === 'server') {
      state.hwServer = ((state.hwServer - 1 + delta + maxSrv) % maxSrv) + 1;
    } else if (lv === 'chip') {
      state.hwChip = ((state.hwChip - 1 + delta + 16) % 16) + 1;
    } else if (lv === 'core') {
      const cIdx = Math.max(0, Number((state.hwCore || 'c0').replace(/^c/, '')) || 0);
      const next = (cIdx + delta + 120) % 120;
      state.hwCore = 'c' + next;
      state.focusCore = state.hwCore;
      state.hwReticle = 'R' + Math.floor(next / 30);
    } else if (lv === 'pe') {
      state.hwPe = (state.hwPe + delta + 4) % 4;
    }
    if (hasView('swimlane')) syncChipToSwimlane();
    renderChipPane(false);
  }

  function hwSiblingSwitcherHtml() {
    const lv = state.hwLevel;
    const maxSrv = Math.max(2, Math.floor(state.hwScale / 16));
    if (lv === 'pe') {
      return `<div class="hw-sibling-nav ui-switch" role="group" aria-label="同级 PE 切换">${[0, 1, 2, 3].map(p => `<button type="button" data-sib-pe="${p}" aria-pressed="${state.hwPe === p}">PE${p}</button>`).join('')}</div>`;
    }
    if (lv === 'supernode') {
      return `<div class="hw-sibling-nav ui-switch" role="group" aria-label="Supernode 规模切换">${E.SCALES.map(s => `<button type="button" data-sib-scale="${s}" aria-pressed="${state.hwScale === s}">${s}</button>`).join('')}</div>`;
    }
    if (lv === 'chip') {
      const retPills = [['全部', ''], ['D0', 'R0'], ['D1', 'R1'], ['D2', 'R2'], ['D3', 'R3']].map(([lbl, val]) => {
        const on = (state.hwReticleFilter || '') === val;
        return `<button type="button" data-sib-ret="${val}" aria-pressed="${on}">${lbl}</button>`;
      }).join('');
      return `<div class="hw-sibling-nav ui-switch" role="group" aria-label="同机芯片切换"><button type="button" data-sib-step="-1" title="上一颗芯片 ([)" data-ui-action="prev"><svg class="ui-icon" aria-hidden="true"><use href="#ui-prev"/></svg></button><span class="sib-readout">#${state.hwChip}/16</span><button type="button" data-sib-step="1" title="下一颗芯片 (])" data-ui-action="next"><svg class="ui-icon" aria-hidden="true"><use href="#ui-next"/></svg></button></div>` +
        `<div class="hw-sibling-nav ui-switch" role="group" aria-label="片内 Device 原地聚焦">${retPills}</div>`;
    }
    const label = lv === 'server' ? `S${state.hwServer}/${maxSrv}` : `${state.hwCore}/120`;
    return `<div class="hw-sibling-nav ui-switch" role="group" aria-label="同级对象切换"><button type="button" data-sib-step="-1" title="上一个同级 ([)" data-ui-action="prev"><svg class="ui-icon" aria-hidden="true"><use href="#ui-prev"/></svg></button><span class="sib-readout">${label}</span><button type="button" data-sib-step="1" title="下一个同级 (])" data-ui-action="next"><svg class="ui-icon" aria-hidden="true"><use href="#ui-next"/></svg></button></div>`;
  }

  function bindHwSiblingSwitcher(root) {
    root.querySelectorAll('[data-sib-step]').forEach(b => { b.onclick = () => stepHwSibling(Number(b.dataset.sibStep)); });
    root.querySelectorAll('[data-sib-ret]').forEach(b => {
      b.onclick = () => {
        const nextVal = b.dataset.sibRet || null;
        state.hwReticleFilter = (nextVal && state.hwReticleFilter === nextVal) ? null : nextVal;
        state.focusCore = null;
        if (state.hwReticleFilter) state.hwReticle = state.hwReticleFilter;
        if (hasView('swimlane')) syncChipToSwimlane();
        renderChipPane(false);
      };
    });
    root.querySelectorAll('[data-sib-pe]').forEach(b => {
      b.onclick = () => {
        state.hwPe = Number(b.dataset.sibPe);
        if (hasView('swimlane')) syncChipToSwimlane();
        renderChipPane(false);
      };
    });
    root.querySelectorAll('[data-sib-scale]').forEach(b => {
      b.onclick = () => {
        state.hwScale = Number(b.dataset.sibScale);
        state.hwServer = Math.min(state.hwServer, Math.floor(state.hwScale / 16));
        renderChipPane(true);
      };
    });
  }

  function renderHwInspector(paint) {
    const panel = $('hw-inspector');
    if (!hasView('chip') || !state.hwDoc || !state.hwInspectorOpen) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;

    if (state.hwLevel === 'chip' && state.chipOverlay === 'sram' && paint.sramProfile) {
      const sram = paint.sramProfile;
      if (state.focusCore && sram.byCore.has(state.focusCore)) {
        const sc = sram.byCore.get(state.focusCore);
        const baseMB=state.showDiffOverlay?window.WseTrackA.getBaseline()?.coreMB.get(sc.id):null;
        const wPct = Math.min(100, (sc.weightMB / sram.limitMB) * 100);
        const cPct = Math.min(100 - wPct, (sc.cacheMB / sram.limitMB) * 100);
        const aPct = Math.min(100 - wPct - cPct, (sc.actPeakMB / sram.limitMB) * 100);
        const badgeCls = sc.status === 'over' ? 'is-over' : (sc.status === 'warn' ? 'is-warn' : 'is-ok');
        const badgeTxt = sc.status === 'over' ? `超限 +${sc.overMB.toFixed(1)} MiB` : (sc.status === 'warn' ? '预警' : '安全');
        const contribHtml = sc.contributors.map(ct => `
          <div class="sram-contrib-row">
            <div class="sram-contrib-top">
              <span>${esc(ct.label)}</span>
              <b>${ct.mb.toFixed(1)} MiB</b>
            </div>
            <div class="sram-contrib-sub">
              <span>${ct.kind === 'parameter' ? '常驻权重' : (ct.kind === 'cache' ? '常驻缓存' : '峰值激活')} · ${ct.layerCount} 层</span>
              <span>${(ct.share * 100).toFixed(1)}%</span>
            </div>
          </div>`).join('');
        panel.innerHTML = `
          <div class="panel-head">
            <h3>${esc(sc.id)} · 40 层 SRAM 构成</h3>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="sram-pill ui-tag ${badgeCls}">${badgeTxt}</span>
              <button type="button" id="btn-close-hw-panel" title="关闭" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
            </div>
          </div>
          <div class="panel-body">
            ${baseMB!=null?`<div class="rf-insp-box"><strong>Reference → Custom · ${esc(sc.id)}</strong>
            <p>${baseMB.toFixed(2)} → ${sc.totalMB.toFixed(2)} MiB · Δ ${(sc.totalMB-baseMB).toFixed(2)} MiB</p></div>`:''}
            <div class="sram-meter">
              <div class="sram-meter-head">
                <strong>${sc.totalMB.toFixed(1)} MiB</strong>
                <span>红线 ${sram.limitMB} MiB (${(sc.ratio * 100).toFixed(0)}%)</span>
              </div>
              <div class="sram-meter-bar">
                <span class="sb-weight" style="width:${wPct.toFixed(1)}%"></span>
                <span class="sb-cache" style="width:${cPct.toFixed(1)}%"></span>
                <span class="sb-act" style="width:${aPct.toFixed(1)}%"></span>
              </div>
              <div class="sram-meter-legend">
                <span><i class="sb-weight"></i>权重 ${sc.weightMB.toFixed(1)}</span>
                <span><i class="sb-cache"></i>缓存 ${sc.cacheMB.toFixed(1)}</span>
                <span><i class="sb-act"></i>激活 ${sc.actPeakMB.toFixed(1)}</span>
              </div>
            </div>
            <dl class="kv-list">
              <dt>物理去重</dt><dd>${sc.distinctMB.toFixed(2)} MiB</dd>
              <dt>视图引用增量估算</dt><dd>${sc.viewDeltaMB.toFixed(2)} MiB</dd>
              <dt>系统保留</dt><dd>${sram.reserveKB} KiB</dd>
              <dt>物理位置</dt><dd>${esc(sc.reticle)} · row ${sc.row}, col ${sc.col}</dd>
              <dt>精度口径</dt><dd>${sram.quantMode === 'fp8' ? 'FP8 部署态' : 'BF16 Golden 态'} · EP=${sram.hwScale} (${sram.perChipExperts} 专家/芯)</dd>
              <dt>激活峰值层</dt><dd>${esc(sc.actPeakLayer)} (${sc.actPeakMB.toFixed(1)} MiB)</dd>
            </dl>
            ${addressDetails(sc.id,sram)}<div class="panel-section"><h4>主要 SRAM 占用来源 (Top ${sc.contributors.length})</h4>
              <div class="sram-contrib-list">${contribHtml}</div>
            </div>
            <button type="button" class="secondary-btn ui-action" id="btn-sram-back-all">← 返回全芯 120 核 SRAM 汇总</button>
          </div>`;
        $('btn-close-hw-panel').onclick = () => { state.hwInspectorOpen = false; renderChipPane(false); };
        $('btn-sram-back-all').onclick = () => { state.focusCore = null; renderChipPane(false); };
        return;
      }

      const retRows = sram.reticleStats.map(r => `
        <button type="button" class="item-btn ui-card" data-sram-ret="${esc(r.id)}">
          <span class="item-btn-top">
            <span>${esc(r.id)} (30 核)</span>
            <span class="sram-pill ui-tag ${r.overCount ? 'is-over' : (r.warnCount ? 'is-warn' : 'is-ok')}">${r.overCount ? `${r.overCount} 核超限` : `峰值 ${r.maxMB.toFixed(1)} MiB`}</span>
          </span>
          <span class="item-btn-sub"><span>峰值 ${esc(r.maxCore)} · ${r.maxMB.toFixed(1)} MiB</span><span>均值 ${r.avgMB.toFixed(1)} MiB</span></span>
        </button>`).join('');
      const hotCores = sram.sorted.slice(0, 6).map(c => `
        <button type="button" class="item-btn ui-card" data-sram-core="${esc(c.id)}">
          <span class="item-btn-top">
            <span>${esc(c.id)} (${esc(c.reticle)})</span>
            <span class="sram-pill ui-tag ${c.status === 'over' ? 'is-over' : (c.status === 'warn' ? 'is-warn' : 'is-ok')}">${c.totalMB.toFixed(1)} MiB</span>
          </span>
          <span class="item-btn-sub"><span>权重 ${c.weightMB.toFixed(1)} · 缓存 ${c.cacheMB.toFixed(1)}</span><span>激活 ${c.actPeakMB.toFixed(1)} MiB</span></span>
        </button>`).join('');
      panel.innerHTML = `
        <div class="panel-head">
          <h3>40 层累加 SRAM 诊断</h3>
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="sram-pill ui-tag ${sram.overCount ? 'is-over' : 'is-ok'}">${sram.overCount} 核超限</span>
            <button type="button" id="btn-close-hw-panel" title="关闭" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
          </div>
        </div>
        <div class="panel-body">
          <dl class="kv-list">
            ${Object.values(sram.pools).map(p=>`<dt title="${esc(p.detail)}">${esc(p.label)}</dt><dd>${esc(p.usedText)}</dd>`).join('')}
            <dt>当前红线</dt><dd>${sram.limitMB} MiB (${sram.quantMode === 'fp8' ? 'FP8 部署' : 'BF16 Golden'})</dd>
            <dt>超过 100 MiB</dt><dd>${sram.over100Count} / 120 核</dd>
            <dt>超过 128 MiB</dt><dd>${sram.over128Count} / 120 核</dd>
            <dt>超过 142 MiB</dt><dd>${sram.over142Count} / 120 核</dd>
            <dt>全芯峰值 / 均值</dt><dd>${sram.maxCore?.totalMB.toFixed(1)} / ${sram.avgMB.toFixed(1)} MiB</dd>
          </dl>
          <div class="panel-section"><h4>按 Reticle 汇总</h4><div class="item-list">${retRows}</div></div>
          <div class="panel-section"><h4>最满核 Top 6（点击查构成）</h4><div class="item-list">${hotCores}</div></div>
        </div>`;
      $('btn-close-hw-panel').onclick = () => { state.hwInspectorOpen = false; renderChipPane(false); };
      panel.querySelectorAll('[data-sram-ret]').forEach(b => {
        b.onclick = () => { state.hwReticleFilter = b.dataset.sramRet; renderChipPane(false); };
      });
      panel.querySelectorAll('[data-sram-core]').forEach(b => {
        b.onclick = () => { state.focusCore = b.dataset.sramCore; renderChipPane(false); };
      });
      return;
    }

    const commOv = paint.commOverlay;
    if (state.hwLevel === 'chip' && commOv && C) {
      const isTraffic = commOv.mode === 'traffic';
      const roleOv = isTraffic ? commOv.roleOverlay : commOv;
      const r = commOv.route || roleOv?.route || null;
      const allRoutes = commOv.routes || roleOv?.routes || [];
      const curK = isTraffic ? r.k : commOv.kernelId;
      const selCid = state.focusCore || null;
      const re = selCid ? roleOv?.byCore?.get(selCid) : null;

      const upHtml = (commOv.upstream || []).map(u => `<button type="button" class="comm-flow-chip ui-card" data-jump-kernel="${u.k}">外发来源：${esc(u.label)} →</button>`).join('');
      const dnHtml = (commOv.downstream || []).map(d => `<button type="button" class="comm-flow-chip ui-card" data-jump-kernel="${d.k}">接收去向：${esc(d.label)} →</button>`).join('');

      let coreSectionHtml = '';
      if (isTraffic) {
        const isSendDir = commOv.dir === 'send';
        const hit = commOv.coreRoleHit;
        const canFlip = Boolean(hit?.hasRecv && hit?.hasSend);
        coreSectionHtml = `
          <div class="panel-section">
            <h4>${isSendDir
              ? `当前外发核 · ${esc(commOv.focusCoreId)}（D${commOv.focusDev}）`
              : `当前接收核 · ${esc(commOv.focusLabel)} (${esc(commOv.focusCoreId)} · D${commOv.focusDev})`}</h4>
            <div style="font:500 11.5px/1.4 var(--font-mono);color:var(--ink);">
              ${isSendDir ? `发往 ${commOv.uniquePeerCount} 核` : `来自 ${commOv.uniquePeerCount} 核`} · ${commOv.sliceCount} 片 × ${C.fmtInt(commOv.sliceSize)} B = <b>${C.fmtBytes(commOv.sliceBytes)}</b>
            </div>
            <div class="comm-mini-stats">
              <span class="is-local">同核 ${commOv.localPeerCount} 核</span>
              <span class="is-near">同 Device ${commOv.nearPeerCount} 核</span>
              <span class="is-far">跨 Device ${commOv.farPeerCount} 核</span>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
              <button type="button" class="secondary-btn ui-action" id="btn-insp-back-roles">← 返回全核角色</button>
              ${canFlip ? `<button type="button" class="secondary-btn ui-action" id="btn-flip-traffic-dir">${isSendDir ? '切到接收' : '切到外发'}</button>` : ''}
            </div>
          </div>`;
      } else {
        const legendItems = [...roleOv.counts.entries()].map(([lbl, cnt]) => {
          const baseRole = lbl.replace(/^计算 \+ /, '');
          const col = roleOv.roleColors[baseRole] || 'var(--muted)';
          return `<span class="comm-role-pill"><i style="background:${col}"></i>${esc(lbl)} <b>${cnt}</b></span>`;
        }).join('');
        const selBlockHtml = selCid ? `
          <div class="panel-section">
            <h4>已选核 · ${esc(selCid)} (${re ? `D${re.dev} · C${re.localCore}` : '—'})</h4>
            <div style="font-size:12px;margin-bottom:5px;">角色：<b>${esc(re?.description || '未参与')}</b></div>
            <ul class="comm-block-list">${re?.items?.length ? re.items.map(it => `<li>任务 ${it.tid} · 块 ${it.block}（${re.pesPerBlock} 执行单元）</li>`).join('') : '<li style="color:var(--muted);">该核未参与当前任务</li>'}</ul>
          </div>` : '';
        coreSectionHtml = `
          <div class="panel-section">
            <h4>角色分布（${roleOv.activeCores} 核 · ${roleOv.blockCount} 块）</h4>
            <div class="comm-role-grid">${legendItems}</div>
            ${r ? '<div style="font-size:11px;color:var(--muted);margin-top:6px;">单击任意接收 / 外发 / 收发核可直接查看搬运流向</div>' : ''}
          </div>
          ${selBlockHtml}`;
      }

      let routeStatsHtml = '';
      if (r) {
        const tot = r.total || 1;
        const pct = i => ((r.split[i] / tot) * 100).toFixed(1);
        const barHtml = `
          <div class="comm-prop-bar" title="同核 ${pct(0)}% / 同 Device ${pct(1)}% / 跨 Device ${pct(2)}%">
            <i class="is-local" style="width:${pct(0)}%"></i>
            <i class="is-near" style="width:${pct(1)}%"></i>
            <i class="is-far" style="width:${pct(2)}%"></i>
          </div>`;
        const mat = r.matrix || [];
        const matHtml = mat.length ? `
          <table class="comm-mat">
            <thead><tr><th>源＼收</th>${mat.map((_, i) => `<th>D${i}</th>`).join('')}</tr></thead>
            <tbody>${mat.map((rowVals, i) => `<tr><th>D${i}</th>${rowVals.map((v, j) => `<td class="${i === j ? 'is-diag' : (v > 0 ? 'is-far' : '')}">${v ? C.fmtBytes(v) : '—'}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>` : '';
        routeStatsHtml = `
          <div class="panel-section">
            <h4>本任务搬运距离占比（合计 ${C.fmtBytes(r.total)}）</h4>
            ${barHtml}
            <dl class="kv-list" style="margin-top:6px;">
              <dt>同核读</dt><dd>${C.fmtBytes(r.split[0])} (${pct(0)}%)</dd>
              <dt>同 Device 异核</dt><dd>${C.fmtBytes(r.split[1])} (${pct(1)}%)</dd>
              <dt>跨 Device 搬运</dt><dd>${C.fmtBytes(r.split[2])} (${pct(2)}%)</dd>
            </dl>
          </div>
          ${matHtml ? `<div class="panel-section"><h4>Device 间逻辑字节矩阵 (D0–D3)</h4>${matHtml}</div>` : ''}`;
      }

      const health=r?.health;
      const trafficHtml=health ? `<section class="panel-section">
        <h4>${health.isSevereIncast?'汇聚热点':'接收分布'} · ${health.senderCount} → ${health.receiverCount} 核</h4>
        <p>跨 Device ${(health.farShare*100).toFixed(1)}% · ${C.fmtBytes(health.farBytes)}${health.isAsymmetricNM?' · 非对称搬运':''}</p>
        <p>${health.hasExplicitBufferBudget?'缓冲预算':'估算缓冲'} ${C.fmtBytes(health.scratchBudgetB)} · ${health.hasShortfall?`峰值缺口 ${C.fmtBytes(Math.max(...health.shortfallCores.map(c=>c.shortfallB)))}`:'未超限'}</p>
        <label><input type="checkbox" id="traffic-far" ${state.onlyRemote?'checked':''}> 仅显示跨区接收核</label>
        <div class="item-list">${health.receivers.filter(x=>!state.onlyRemote||x.farFanIn).slice(0,4).map(x=>
          `<button class="item-btn ui-card" data-receiver="${esc(x.coreId)}" aria-pressed="${selCid===x.coreId}"><span class="item-btn-top">${esc(x.coreId)} · ${x.fanIn} 源核 · ${x.farFanIn} 跨区 <b>${C.fmtBytes(x.bytes)}</b></span></button>`).join('')||'无跨区接收'}</div>
      </section>`:'';
      const routesRowsHtml = allRoutes.length ? `
        <div class="panel-section">
          <h4>7 个跨核搬运任务对比</h4>
          <div class="comm-route-list">
            ${allRoutes.map(rt => {
              const rtTot = rt.total || 1;
              const active = rt.k === curK;
              return `
                <button type="button" class="comm-route-row ui-card" data-jump-kernel="${rt.k}" aria-pressed="${active}">
                  <span class="comm-route-top"><b>${esc(rt.displayLabel || rt.label)}</b><span>${C.fmtBytes(rt.total)}</span></span>
                  <span class="comm-prop-bar is-thin">
                    <i class="is-local" style="width:${(rt.split[0] / rtTot * 100).toFixed(1)}%"></i>
                    <i class="is-near" style="width:${(rt.split[1] / rtTot * 100).toFixed(1)}%"></i>
                    <i class="is-far" style="width:${(rt.split[2] / rtTot * 100).toFixed(1)}%"></i>
                  </span>
                </button>`;
            }).join('')}
          </div>
        </div>` : '';

      panel.innerHTML = `
        <div class="panel-head">
          <h3>${isTraffic ? `搬运详情 · ${esc(commOv.focusCoreId)}` : '任务与搬运详情'}</h3>
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="chip-tag ui-tag">${r ? C.fmtBytes(r.total) : `${roleOv.activeCores} 核`}</span>
            <button type="button" id="btn-close-hw-panel" title="关闭" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
          </div>
        </div>
        <div class="panel-body">
          <div style="font-size:12.5px;font-weight:600;color:var(--ink);">${esc(roleOv?.displayName || r?.displayLabel || '')}</div>
          ${commOv.ioNote ? `<div style="font-size:12px;color:var(--muted);line-height:1.45;">${esc(commOv.ioNote)}</div>` : ''}
          ${(upHtml || dnHtml) ? `<div class="comm-flow-row">${upHtml}${dnHtml}</div>` : ''}
          ${trafficHtml}
          ${coreSectionHtml}
          ${routeStatsHtml}
          ${routesRowsHtml}
        </div>`;

      $('btn-close-hw-panel').onclick = () => { state.hwInspectorOpen = false; renderChipPane(false); };
      if ($('traffic-far')) $('traffic-far').onchange=e=>{state.onlyRemote=e.target.checked;renderChipPane(false);};
      panel.querySelectorAll('[data-receiver]').forEach(b=>b.onclick=()=>{
        state.focusCore=b.dataset.receiver;state.commTrafficDir='recv';renderChipPane(false);
      });
      if ($('btn-insp-back-roles')) {
        $('btn-insp-back-roles').onclick = () => { state.focusCore = null; renderChipPane(false); };
      }
      if ($('btn-flip-traffic-dir')) {
        $('btn-flip-traffic-dir').onclick = () => {
          state.commTrafficDir = commOv.dir === 'send' ? 'recv' : 'send';
          renderChipPane(false);
        };
      }
      panel.querySelectorAll('[data-jump-kernel]').forEach(btn => {
        btn.onclick = () => {
          const targetK = Number(btn.dataset.jumpKernel);
          state.commKernelId = targetK;
          state.focusCore = null;
          syncCommToGraph(C.opIdForKernel(targetK));
        };
      });
        return;
    }

    if (state.hwLevel === 'chip' && state.focusCore) {
      const tInfo = state.tensorId ? E.sliceInfo(state.modelDoc, state.deployDoc, state.tensorId) : null;
      const health=E.analyzeCoreBindingHealth(state.hwDoc,state.dieDoc,state.deployDoc,paint.layer,paint.op,state.bindingProbe);
      const violation=health.affectedByCore.get(state.focusCore);
      const coreSlice = tInfo ? tInfo.lines.find(l => l.core === state.focusCore) : null;
      const coreOps = paint.layer
        ? paint.layer.operators.filter(o => E.placementOf(state.deployDoc, paint.layer.id, o.id).includes(state.focusCore))
        : [];
      panel.innerHTML = `
        <div class="panel-head">
          <h3>Core ${esc(state.focusCore)} 详情</h3>
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="chip-tag ui-tag">${paint.run.size} 算 / ${paint.hold.size} 存</span>
            <button type="button" id="btn-close-hw-panel" title="关闭" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
          </div>
        </div>
        <div class="panel-body">
          <section class="panel-section"><h4>落核校验 · ${esc(state.focusCore)}</h4>
            ${violation ? `<span class="ui-tag is-over">${violation.kind==='disabled'?'禁用核冲突':'超出规格'}</span>
              <p>${violation.layerCount} 层 · ${violation.ops.length} 类算子 · ${violation.tensors.length} 个 Tensor</p>
              <details><summary>受影响的映射</summary><p style="overflow-wrap:anywhere">${esc(violation.ops.map(o=>o.opId).join(' · '))}</p><p style="overflow-wrap:anywhere">${esc(violation.tensors.join(' · '))}</p></details>` : '<p>当前核未发现绑定冲突</p>'}
            <button class="secondary-btn ui-action" id="binding-probe">${state.bindingProbe?'结束禁用推演':'推演禁用此核'}</button>
          </section>
          <dl class="kv-list">
            <dt>当前层</dt><dd>${paint.layer ? `${esc(paint.layer.label)} (${esc(paint.layer.family)})` : '整网'}</dd>
            <dt>计算作用域</dt><dd>${paint.op ? esc(paint.op.name) : '整层所有算子'}</dd>
            <dt>计算落点</dt><dd>${esc(E.corePhrase([...paint.run]))}</dd>
            ${tInfo ? `<dt>张量分片</dt><dd>${esc(tInfo.summary)}</dd>` : ''}
          </dl>
          <div class="panel-section">
            <h4>${esc(state.focusCore)} 本层算子 (${coreOps.length})</h4>
            <div style="font:400 11.5px/1.5 var(--font-mono);color:var(--ink);">${coreOps.length ? esc(coreOps.map(o => o.name).join(' · ')) : '当前层空闲'}</div>
            ${coreSlice ? `<div style="margin-top:6px;font:600 11.5px var(--font-mono);color:var(--data-green);">持有切片：${esc(coreSlice.range)}</div>` : ''}
          </div>
        </div>`;
      $('binding-probe').onclick=()=>{
        state.bindingProbe=state.bindingProbe ? null : new Set([state.focusCore]);
        renderAll(false);
      };
      $('btn-close-hw-panel').onclick = () => { state.hwInspectorOpen = false; renderChipPane(false); };
      return;
    }

    const hw = state.hwDoc.parts.hardware;
    const pkg = hw.packages[0];
    const tot = E.hwTotals(pkg);
    const region = E.bailuRegion(hw, pkg);
    const opt = E.bailuOption(pkg, region);
    const Vtot = state.modelDoc?.model?.dimensions?.V || 384;
    const B = state.modelDoc?.model?.dimensions?.B || 8;
    const perChip = Math.max(1, Math.ceil(Vtot / state.hwScale));

    let bodyHtml = '';
    if (state.hwLevel === 'supernode') {
      bodyHtml = `
        <dl class="kv-list">
          <dt>并行策略</dt><dd>EP=${state.hwScale} · 40 层时间复用</dd>
          <dt>每芯路由专家</dt><dd>${perChip} / ${Vtot} Experts</dd>
          <dt>本地请求</dt><dd>B=${B} tokens / chip</dd>
          <dt>芯片 / 机数</dt><dd>${state.hwScale} chips (${state.hwScale / 16} Servers)</dd>
          <dt>SU 平面</dt><dd>800 GB/s / chip</dd>
        </dl>
        <div class="panel-section"><h4>Supernode 规模</h4>
          <div class="seg" style="width:100%;justify-content:space-between;">
            ${E.SCALES.map(s => `<button type="button" data-hw-scale="${s}" aria-pressed="${state.hwScale === s}" style="flex:1">${s}</button>`).join('')}
          </div>
        </div>`;
    } else if (state.hwLevel === 'server') {
      const h = E.HOSTS[state.hwHost];
      bodyHtml = `
        <dl class="kv-list">
          <dt>单机专家数</dt><dd>${perChip * 16} Experts (${perChip}/芯)</dd>
          <dt>框内互联</dt><dd>2×8 Full Mesh · 784 GB/s</dd>
          <dt>Host</dt><dd>${esc(h.part)} · ${esc(h.h2d)}</dd>
        </dl>
        <div class="panel-section"><h4>Kunpeng 配比</h4><div class="item-list">
          ${Object.entries(E.HOSTS).map(([k, v]) => `<button type="button" class="item-btn ui-card" data-hw-host="${esc(k)}" aria-pressed="${state.hwHost === k}"><span class="item-btn-top"><span>${esc(v.name)}</span><span class="chip-tag ui-tag">${esc(v.h2d)}</span></span></button>`).join('')}
        </div></div>`;
    } else if (state.hwLevel === 'chip') {
      bodyHtml = `
        <dl class="kv-list"><dt>使能/物理核</dt><dd>${tot.enabled}/${tot.physical}</dd><dt>片上 L1</dt><dd>${esc(tot.l1)}</dd><dt>Bailu</dt><dd>${opt ? E.decimalGB(opt.capacityB) : 'Off'}</dd></dl>
        ${pkg.bailu ? `<label class="field">Bailu 容量<select id="sel-bailu"><option value="absent" ${!region ? 'selected' : ''}>Off</option>${pkg.bailu.options.map(o => `<option value="${o.capacityB}" ${region?.capacityB === o.capacityB ? 'selected' : ''}>${E.decimalGB(o.capacityB)} · ${o.bandwidthTBs} TB/s</option>`).join('')}</select></label>` : ''}
        <div class="panel-section"><h4>硬件输入预设</h4><div class="item-list">
          <button type="button" class="item-btn ui-card" data-hw-preset="package" aria-pressed="${state.hwPreset === 'package'}"><span class="item-btn-top"><span>wse-lite-package.json</span><span class="chip-tag ui-tag">144 核</span></span></button>
          <button type="button" class="item-btn ui-card" data-hw-preset="sites" aria-pressed="${state.hwPreset === 'sites'}"><span class="item-btn-top"><span>wse-lite-sites.json</span><span class="chip-tag ui-tag">Site Map</span></span></button>
          <button type="button" class="item-btn ui-card" data-hw-preset="die" aria-pressed="${state.hwPreset === 'die'}"><span class="item-btn-top"><span>dsv41-die.json</span><span class="chip-tag ui-tag">120 核</span></span></button>
        </div></div>`;
    } else if (state.hwLevel === 'core') {
      bodyHtml = `
        <dl class="kv-list"><dt>物理核</dt><dd>${esc(state.hwCore)}</dd><dt>片上 L2</dt><dd>142 MB (3D 堆叠在上)</dd><dt>Local 读</dt><dd>≈ 1.4 TB/s</dd><dt>NoC 跨核</dt><dd>≈ 245 GB/s</dd></dl>
        ${addressDetails(state.hwCore,getSramProfile())}<div class="panel-section"><h4>快速下钻 PE</h4><div class="seg" style="width:100%;justify-content:space-between;">
          ${[0, 1, 2, 3].map(i => `<button type="button" data-go-pe="${i}" style="flex:1">PE${i}</button>`).join('')}
        </div></div>`;
    } else {
      const u = E.COMPUTE_UNITS.find(x => x.id === state.hwUnit) || E.COMPUTE_UNITS[0];
      bodyHtml = `
        <div class="panel-section"><h4>切换 PE</h4><div class="seg" style="width:100%;justify-content:space-between;">
          ${[0, 1, 2, 3].map(i => `<button type="button" data-pick-pe="${i}" aria-pressed="${state.hwPe === i}" style="flex:1">PE${i}</button>`).join('')}
        </div></div>
        <div class="panel-section"><h4>${esc(u.name)}</h4><p style="margin:0 0 8px;font-size:12px;color:var(--muted);">${esc(u.desc)}</p>
          <dl class="kv-list">${u.specs.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        </div>`;
    }

    panel.innerHTML = `
      <div class="panel-head">
        <h3>硬件 · ${esc(state.hwLevel.toUpperCase())}</h3>
        <div style="display:flex;align-items:center;gap:6px;">
          <span class="chip-tag ui-tag">${tot.enabled} 核</span>
          <button type="button" id="btn-close-hw-panel" title="关闭硬件详情面板" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
        </div>
      </div>
      <div class="panel-body">${bodyHtml}</div>`;

    $('btn-close-hw-panel').onclick = () => { state.hwInspectorOpen = false; renderChipPane(false); };
    panel.querySelectorAll('[data-hw-scale]').forEach(b => b.onclick = () => { state.hwScale = Number(b.dataset.hwScale); renderChipPane(true); });
    panel.querySelectorAll('[data-hw-host]').forEach(b => b.onclick = () => { state.hwHost = b.dataset.hwHost; renderChipPane(false); });
    panel.querySelectorAll('[data-go-pe]').forEach(b => b.onclick = () => navigateHwLevel('pe', { pe: Number(b.dataset.goPe) }));
    panel.querySelectorAll('[data-pick-pe]').forEach(b => b.onclick = () => { state.hwPe = Number(b.dataset.pickPe); if (hasView('swimlane')) syncChipToSwimlane(); renderChipPane(false); });
    panel.querySelectorAll('[data-hw-preset]').forEach(b => b.onclick = () => loadHardwarePreset(b.dataset.hwPreset));
    if ($('sel-bailu')) {
      $('sel-bailu').onchange = ev => {
        const val = ev.target.value, copy = structuredClone(state.hwDoc), h = copy.parts.hardware, p0 = h.packages[0];
        const existing = (h.memory || []).find(m => m.id === p0.bailu.region);
        if (val === 'absent') h.memory = (h.memory || []).filter(m => m.id !== p0.bailu.region);
        else if (existing) existing.capacityB = val;
        else { h.memory = h.memory || []; h.memory.push({ id: p0.bailu.region, domain: 'Bailu', owner: p0.chip, accessibleBy: [p0.chip], capacityB: val }); }
        state.hwDoc = copy; showToast('已更新 Bailu 配置'); renderChipPane(false);
      };
    }
  }

  function renderSramAlertBar(paint) {
    const bar = $('sram-alert-bar');
    if (!bar) return;
    const show = hasView('chip') && state.hwLevel === 'chip' && state.chipOverlay === 'sram' && Boolean(paint?.sramProfile);
    bar.hidden = !show;
    if (!show) return;
    const s = paint.sramProfile;
    const hasOver = s.overCount > 0;
    bar.innerHTML = `
      <div class="sab-status ${hasOver ? 'is-over' : 'is-ok'}">
        <i class="sab-dot"></i>
        <span>${hasOver ? `红线告警：<b>${s.overCount}</b> 核超 ${s.limitMB} MiB` : `全芯安全：0 核超 ${s.limitMB} MiB`}</span>
        <span class="sab-sep">·</span>
        <span>&gt;100 MiB: <b>${s.over100Count}</b></span>
        <span class="sab-sep">·</span>
        <span>峰值 <b>${esc(s.maxCore?.id || 'c0')}</b> (${s.maxCore?.totalMB.toFixed(1) || 0} MiB)</span>
      </div>
      <div class="sab-controls">
        <div class="seg sab-seg ui-switch" role="group" aria-label="SRAM 红线阈值">
          ${[100, 128, 142].map(v => `<button type="button" data-sram-limit="${v}" aria-pressed="${state.sramLimitMB === v}">${v}M</button>`).join('')}
        </div>
        <div class="seg sab-seg ui-switch" role="group" aria-label="权重精度口径">
          <button type="button" data-sram-quant="fp8" aria-pressed="${state.sramQuantMode === 'fp8'}">FP8</button>
          <button type="button" data-sram-quant="bf16" aria-pressed="${state.sramQuantMode === 'bf16'}">BF16</button>
        </div>
        ${s.maxCore ? `<button type="button" class="pill-toggle sab-hot-btn" id="btn-sram-hot">定位最满核</button>` : ''}
      </div>`;
    bar.querySelectorAll('[data-sram-limit]').forEach(b => {
      b.onclick = () => { state.sramLimitMB = Number(b.dataset.sramLimit); renderChipPane(false); };
    });
    bar.querySelectorAll('[data-sram-quant]').forEach(b => {
      b.onclick = () => { state.sramQuantMode = b.dataset.sramQuant; renderChipPane(false); };
    });
    if ($('btn-sram-hot') && s.maxCore) {
      $('btn-sram-hot').onclick = () => {
        state.focusCore = s.maxCore.id;
        state.hwReticle = s.maxCore.reticle;
        state.hwReticleFilter = null;
        state.hwInspectorOpen = true;
        renderChipPane(false);
      };
    }
  }

  function addressDetails(id, profile) {
    const layout=E.analyzeCoreAddressLayout(state.modelDoc,state.deployDoc,id,{limitMB:profile.limitMB,sramProfile:profile});
    if (!layout) return '';
    const segments=layout.segments;
    const physical=window.WseRuleEngine.unionBytes(segments.map(b=>[b.start,b.end-b.start]));
    const colors=['#8492a5','#73c9ff','#b49ef9','#6dddb2','#f0c266'];
    return `<section class="panel-section"><h4>地址分布 · ${esc(layout.evidenceKind)}</h4>
      <div class="sram-meter-bar" style="position:relative">${segments.map((b,i)=>`<span title="${esc(b.label)}" style="position:absolute;inset-block:0;left:${100*b.start/layout.totalEnd}%;width:${100*(b.end-b.start)/layout.totalEnd}%;background:${b.isOver||b.overlapWith?.length?'#ff7469':colors[i%5]}"></span>`).join('')}</div>
      <p>区间并集 ${E.formatBytes(physical)} · 共享 ${layout.aliases.length} 处</p>
      ${layout.conflicts.map(c=>`<p style="color:var(--red)">${esc(c.detail)}</p>`).join('')}
      <details><summary>查看 ${segments.length} 个地址区间</summary>${segments.map(b=>`<p>${esc(b.label)}<br>${esc(b.startHex)} – ${esc(b.endHex)}</p>`).join('')}</details></section>`;
  }

  function renderChipPane(forceFit = false) {
    if (!hasView('chip') || !state.hwDoc) return;

    if(state.bindingProbe && (!state.bindingProbe.has(state.focusCore) || !state.hwInspectorOpen || state.chipOverlay!=='deploy' || state.hwLevel!=='chip')) state.bindingProbe=null;
    const bar = $('chip-bar');
    const footer = $('chip-footer');
    const levels = buildHwLevels();
    const activeIdx = levels.findIndex(l => l.id === state.hwLevel);

    const visibleLevels = levels.slice(0, activeIdx + 1);
    const crumbsHtml = visibleLevels.map((lv, i) =>
      (i ? '<span class="sep">›</span>' : '') +
      `<button type="button" data-hwlv="${lv.id}" ${i === activeIdx ? 'aria-current="location"' : ''}>${esc(lv.label)}</button>`
    ).join('');

    const sramPreview = getSramProfile();
    const over=sramPreview?.overCount || 0;
    const commBar=$('chip-comm-bar');
    if(commBar.matches(':popover-open'))commBar.hidePopover();
    const chipOverlayHtml = state.hwLevel === 'chip' ? `
      <div class="seg chip-overlay-seg" role="group" aria-label="单芯视图叠加模式">
        <button type="button" data-chip-ov="deploy" data-chip-lens="deploy" data-hw-mode="deploy" aria-pressed="${state.chipOverlay !== 'sram' && state.hwOverlayMode === 'deploy'}">落核</button>
        <button type="button" data-chip-ov="sram" data-chip-lens="sram" aria-pressed="${state.chipOverlay === 'sram'}" aria-label="SRAM${over?'，'+over+'核超限':''}" data-tooltip="${over?over+'核超限':'SRAM 占用热力图'}">
          <span>SRAM</span>
          ${over ? '<i class="sram-dot" aria-hidden="true"></i>' : ''}
        </button>
      </div>` : '';

    const modeSwitchHtml = (state.hwLevel === 'chip' && C?.getDataset()) ? `
      <div class="seg hw-mode-seg" role="group" aria-label="任务分析">
        <button type="button" data-hw-mode="task" data-chip-lens="comm" aria-pressed="${state.hwOverlayMode === 'task'}" id="comm-trigger" aria-controls="chip-comm-bar" aria-haspopup="dialog" aria-expanded="false">搬运<span class="comm-current"></span><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button>
      </div>` : '';

    const devFilterTag = (state.hwLevel === 'chip' && state.hwReticleFilter)
      ? `<button type="button" class="pill-toggle comm-dev-clear" id="btn-clear-dev-filter" title="点击取消 Device 聚焦">${esc(state.hwReticleFilter.replace(/^R/, 'Device '))} ✕</button>`
      : '';
    const siblingHtml = state.hwLevel === 'chip' ? devFilterTag : hwSiblingSwitcherHtml();

    bar.innerHTML = `
      <div class="pane-subbar-left">
        <nav class="crumbs" aria-label="硬件路径">${crumbsHtml}</nav>
      </div>
        ${chipOverlayHtml ? `<div class="chip-scenes ui-switch" role="group" aria-label="芯片视图">${chipOverlayHtml}${modeSwitchHtml}</div>` : ''}
      <div class="pane-subbar-right">
        ${siblingHtml}
        ${isSplit() ? `
        ${paneActions('chip', '芯片')}` : ''}
      </div>`;

    const sramButton=bar.querySelector('[data-chip-ov=sram]');
    if(sramButton){
      sramButton.onpointerleave=()=>{$('ui-tooltip').hidden=true};
      sramButton.onpointerdown=()=>{$('ui-tooltip').hidden=true};
    }
    function openScenes(){
      const trigger=$('comm-trigger');
      if(!trigger||commBar.hidden)return;
      const r=trigger.getBoundingClientRect(),pane=$('pane-chip').getBoundingClientRect();
      const width=Math.min(334,pane.width-24);
      commBar.style.width=width+'px';
      commBar.style.left=Math.max(pane.left+12,Math.min(r.left+(r.width-width)/2,pane.right-width-12))+'px';
      commBar.style.top=r.bottom+10+'px';
      commBar.style.maxHeight=Math.max(130,pane.bottom-r.bottom-28)+'px';
      commBar.showPopover({source:trigger});
      trigger.setAttribute('aria-expanded','true');
      const current=commBar.querySelector('[data-scene][aria-pressed=true]');
      current?.scrollIntoView({block:'nearest'});
      current?.focus({preventScroll:true});
    }
    commBar.ontoggle=()=> $('comm-trigger')?.setAttribute('aria-expanded',String(commBar.matches(':popover-open')));
    const trigger=$('comm-trigger');
    if(trigger)trigger.popoverTargetElement=commBar;
    bar.querySelectorAll('[data-hwlv]').forEach(b => b.onclick = () => navigateHwLevel(b.dataset.hwlv));
    bar.querySelectorAll('[data-chip-ov=sram]').forEach(b => {
      b.onclick = () => {
        state.chipOverlay = 'sram';
        state.hwOverlayMode = 'deploy';
        state.hwInspectorOpen = true;
        state.commTrafficDir='recv';
        renderChipPane(false);
      };
    });
    if ($('btn-clear-dev-filter')) {
      $('btn-clear-dev-filter').onclick = () => {
        state.hwReticleFilter = null;
        if (hasView('swimlane')) syncChipToSwimlane();
        renderChipPane(false);
      };
    }
    bar.querySelectorAll('[data-hw-mode]').forEach(b => {
      b.onclick = ev => {
        ev.preventDefault();
        const nextMode = b.dataset.hwMode;
        if(nextMode==='task'){
          // Prevent the native button action from toggling the menu a second time.
          if(commBar.matches(':popover-open')){commBar.hidePopover();return}
          if(state.hwOverlayMode==='task' && state.chipOverlay!=='sram'){openScenes();return}
        }
        if (nextMode === state.hwOverlayMode && state.chipOverlay !== 'sram') return;
        const fromSram = state.chipOverlay === 'sram';
        state.hwOverlayMode = nextMode;
        state.chipOverlay = 'deploy';
        if (!fromSram || nextMode === 'task') state.focusCore = null;
        if (C && nextMode === 'task') {
          const ds = C.getDataset();
          if (ds && state.operatorId) {
            syncGraphToComm(state.operatorId, state.stepIndex);
          }
          syncCommToGraph(C.opIdForKernel(state.commKernelId), { openLayerIfFull: true });
          openScenes();
          return;
        }
        renderChipPane(true);
      };
    });
    bindHwSiblingSwitcher(bar);
    if ($('btn-solo-chip')) $('btn-solo-chip').onclick = () => soloView('chip');
    if ($('btn-close-chip')) $('btn-close-chip').onclick = () => closeView('chip');

    const svg = $('chip-svg');
    if (!runtime.hwCamera) runtime.hwCamera = V.attachPanZoom(svg, z => {
      if ($('hw-scale')) $('hw-scale').textContent = Math.round(z * 100) + '%';
    });
    svg.replaceChildren();
    const world = V.svgEl('g', { 'data-atlas-world': 'hw-chip' });
    const paint = computePaintSets();
    paint.tensorColor = PtoTensorRoleGlyph.role(paint.peActivity?.tDesc?.kind).color;
    $('pane-chip').style.setProperty('--data-role',paint.tensorColor);

    // Keep kernel navigation and display options inside the transport menu.
    const commOv = paint.commOverlay;
    if (commBar) {
      if (state.hwLevel === 'chip' && commOv && C) {
        const ds = C.getDataset();
        const isExactL25 = state.layerId === (ds.layerId || 'L25');
        const noticeHtml = !isExactL25
          ? `<span class="comm-source">代表层采集 · ${esc(ds.layerId || 'L25')}</span> <button type="button" id="btn-comm-goto-l25">切到 ${esc(ds.layerId || 'L25')} →</button>`
          : `<span class="comm-source">${esc(ds.layerId || 'L25')} 实测</span>`;

        const shortTask = lbl => {
          const parts = String(lbl || '').split(' · ');
          return parts.length > 1 ? parts[parts.length - 1] : lbl;
        };

        const ups = commOv.upstream || [];
        const dns = commOv.downstream || [];
        const neighbors=(title,list)=>list.length?`<div class="comm-related"><small>${title}</small>${list.map(u=>
          `<button type="button" data-bar-jump="${u.k}">${esc(shortTask(u.label))}</button>`).join('')}</div>`:'';
        const curK = commOv.mode === 'traffic' ? commOv.route.k : commOv.kernelId;
        const kernels = C.kernelList(ds);
        const selected=kernels.find(it=>it.k===curK);
        if(selected && trigger)trigger.querySelector('.comm-current').textContent=shortTask(selected.displayName);
        const scenes=kernels.map(it=>`<button type="button" data-scene="${it.k}" aria-pressed="${it.k===curK}">
          <span>${esc(shortTask(it.displayName))}</span><small>${it.hasRoute?C.fmtBytes(it.routeTotal):'K'+it.k}</small>
        </button>`).join('');

        let rowRightHtml = '';
        if (commOv.mode === 'traffic') {
          const isSend = commOv.dir === 'send';
          const hit = commOv.coreRoleHit;
          const canFlip = Boolean(hit?.hasRecv && hit?.hasSend);
          const roleWord = canFlip ? '收发' : (isSend ? '外发' : '接收');
          rowRightHtml = `
            <button type="button" class="comm-back-btn" id="btn-comm-back-roles" title="返回全核角色分工">← 全核</button>
            <span class="comm-focus-tag">${esc(commOv.focusCoreId)} ${roleWord}</span>
            ${canFlip ? `
              <div class="seg comm-dir-seg ui-switch" role="group" aria-label="收发方向切换">
                <button type="button" data-comm-dir="recv" aria-pressed="${!isSend}" title="查看 ${esc(commOv.focusCoreId)} 接收哪些核的数据">接收</button>
                <button type="button" data-comm-dir="send" aria-pressed="${isSend}" title="查看 ${esc(commOv.focusCoreId)} 外发给哪些核">外发</button>
              </div>` : ''}`;
        } else {
          rowRightHtml = `
            <div class="seg comm-lbl-seg ui-switch" role="group" aria-label="格内编号切换">
              <button type="button" data-hw-lbl="core" aria-pressed="${state.hwLabelMode !== 'block'}">核号</button>
              <button type="button" data-hw-lbl="block" aria-pressed="${state.hwLabelMode === 'block'}">块号</button>
            </div>
`;
        }

        commBar.innerHTML=`
          <div class="comm-caption"><strong>搬运子场景</strong>${noticeHtml}</div>
          <div class="comm-scenes" role="group" aria-label="选择 Kernel">${scenes}</div>
          ${neighbors('上游',ups)}${neighbors('下游',dns)}
          <div class="comm-options">${rowRightHtml}</div>`;
        commBar.hidden=false;
        commBar.onkeydown=ev=>{
          if(!ev.target.matches('[data-scene]') || !['ArrowUp','ArrowDown','Home','End'].includes(ev.key))return;
          ev.preventDefault();
          const buttons=[...commBar.querySelectorAll('[data-scene]')];
          const i=buttons.indexOf(ev.target)+(ev.key==='ArrowDown'?1:-1);
          buttons[ev.key==='Home'?0:ev.key==='End'?buttons.length-1:(i+buttons.length)%buttons.length].focus();
        };
        if ($('btn-comm-back-roles')) {
          $('btn-comm-back-roles').onclick = () => { state.focusCore = null; renderChipPane(false); };
        }
        commBar.querySelectorAll('[data-comm-dir]').forEach(b => {
          b.onclick = () => {
            const nextDir = b.dataset.commDir === 'send' ? 'send' : 'recv';
            if (nextDir === state.commTrafficDir) return;
            state.commTrafficDir = nextDir;
            renderChipPane(false);
          };
        });
        commBar.querySelectorAll('[data-hw-lbl]').forEach(b => {
          b.onclick = () => { state.hwLabelMode = b.dataset.hwLbl; renderChipPane(false); };
        });
        commBar.querySelectorAll('[data-bar-jump],[data-scene]').forEach(b => {
          b.onclick = () => {
            const targetK = Number(b.dataset.barJump ?? b.dataset.scene);
            state.commKernelId = targetK;
            state.focusCore = null;
            syncCommToGraph(C.opIdForKernel(targetK));
            $('comm-trigger')?.focus({preventScroll:true});
          };
        });
        if ($('btn-comm-goto-l25')) {
          $('btn-comm-goto-l25').onclick = () => setScopeLayer(ds.layerId || 'L25', { openFront: hasView('graph') });
        }
      } else {
        commBar.hidden = true;
      }
    }

    const epLinked = hasView('graph') && state.modelCamera === 'front' && state.graphMode === 'logic'
      && !state.tensorViewOpen && V.isEpOperator(paint.op?.id);
    V.buildHardwareStage(world, state.hwDoc, state.dieDoc, state.deployDoc, state.modelDoc, paint, state, {
      onPickHardware: patch => {
        Object.assign(state,patch);
        if (hasView('swimlane')) syncChipToSwimlane();
        renderChipPane(false);
      },
      onSelectCore: (coreId, retId, pe) => {
        state.focusCore = coreId;
        if (retId) state.hwReticle = retId;
        if (pe != null) state.hwPe = pe;
        if (hasView('swimlane')) syncChipToSwimlane();
        if (hasView('graph')) renderGraphCanvas(false);
        renderTensorDrillPane();
        renderChipPane(false);
      },
      onFocusReticle: retId => {
        state.hwReticleFilter = retId;
        state.focusCore = null;
        if (retId) state.hwReticle = retId;
        if (hasView('swimlane')) syncChipToSwimlane();
        renderChipPane(false);
      },
      epLinked,
      onSelectEpComm: () => linkEpGraph(epLinked),
      onZoomHw: (level, patch = {}) => navigateHwLevel(level, patch),
      onSelectUnit: unitId => { state.hwUnit = unitId; renderChipPane(false); }
    });
    svg.append(world);

    window.WseChipMaterial?.paint(svg, world);
    renderSramAlertBar(paint);
    const chipTopInset = () => Math.max(112, Math.round(($('chip-top-stack')?.offsetHeight || 48) + 66));
    const topPad = chipTopInset();
    $('pane-chip')?.style.setProperty('--chip-top-inset', topPad + 'px');

    renderHwInspector(paint);
    const inspector=$('hw-inspector');
    if(!inspector.hidden && inspector.querySelector('.panel-body')){
      const button=document.createElement('button');
      button.type='button';button.id='ask-hardware';button.className='ask-object';button.textContent='问助手';
      button.onclick=()=>{
        const core=state.focusCore || (['core','pe'].includes(state.hwLevel)?state.hwCore:null);
        const profile=paint.sramProfile;
        const usage=profile?.byCore.get(core) || profile?.maxCore;
        const context=state.chipOverlay==='sram'
          ? `SRAM · ${state.sramQuantMode.toUpperCase()}，阈值 ${state.sramLimitMB} MB，超限 ${profile?.overCount??'—'} 核，${usage?.id} 占用 ${usage?.totalMB.toFixed(2)} MB`
          : commOv ? `搬运采集层 ${C.getDataset()?.layerId} · Kernel K${state.commKernelId} · ${commOv.dir==='send'?'外发':commOv.dir==='recv'?'接收':'核角色'} ${commOv.sliceBytes!=null?commOv.sliceBytes+' B':''}`
          : `芯片落核 · ${state.operatorId||'全层'}`;
        ask(`分析 ${state.layerId||'整网'} · ${context}，${core?'物理核 '+core:'全芯片'} 的资源使用和瓶颈。`);
      };
      inspector.querySelector('.panel-body').prepend(button);
    }

    const key = `${state.hwLevel}:${state.hwProjection}:${state.hwOverlayMode}`;
    if (forceFit || key !== runtime.lastChipSceneKey) {
      runtime.lastChipSceneKey = key;
      const rightPad = state.hwInspectorOpen ? 336 : 24;
      requestAnimationFrame(() => {
        const curTop = chipTopInset();
        $('pane-chip')?.style.setProperty('--chip-top-inset', curTop + 'px');
        runtime.hwCamera?.fit({ left: 14, right: rightPad, top: curTop + 4, bottom: 68, tight: true });
      });
    }

    const tInfo = state.tensorId ? E.sliceInfo(state.modelDoc, state.deployDoc, state.tensorId) : null;
    const coreSlice = (state.focusCore && tInfo) ? tInfo.lines.find(l => l.core === state.focusCore) : null;
    const scopeTxt = paint.op ? `${paint.layer.label} · ${paint.op.name}` : (paint.layer ? `${paint.layer.label} (${paint.layer.family})` : '整网 40 层');
    const Vtot = state.modelDoc?.model?.dimensions?.V || 384;
    const perChip = Math.max(1, Math.ceil(Vtot / state.hwScale));
    const isEpComm = V.isEpOperator(paint.op?.id);

    let summaryHtml;
    if (state.hwLevel === 'supernode' || state.hwLevel === 'server') {
      summaryHtml = `<span>整网部署：<b>${esc(scopeTxt)}</b> · <b style="color:var(--wse-ep)">EP=${state.hwScale}</b> (${perChip} 专家/芯 · 40 层时间复用)${isEpComm ? ' · <b style="color:var(--wse-ep)">跨芯 All-to-All 通信中</b>' : ''}</span>`;
    } else if (state.hwLevel === 'chip' && commOv?.mode === 'roles' && C) {
      const selRe = state.focusCore ? commOv.byCore.get(state.focusCore) : null;
      const roleLegend = [...commOv.counts.entries()].filter(([lbl]) => lbl !== '未参与').slice(0, 4).map(([lbl, cnt]) => {
        const baseRole = lbl.replace(/^计算 \+ /, '');
        const col = commOv.roleColors[baseRole] || '#64748b';
        return `<span class="comm-leg-item"><i style="background:${col}"></i>${esc(lbl)} <b>${cnt}</b></span>`;
      }).join('');
      const selTxt = selRe
        ? `<span class="comm-foot-sel">· <b>${esc(state.focusCore)}</b> ${esc(selRe.description)}${selRe.items.length ? ` (块 ${esc(selRe.blockLabel)})` : ''}</span>`
        : (commOv.hasRoute ? '<span class="comm-foot-sel">· 划过预览飞线，单击锁定</span>' : '');
      summaryHtml = `<div class="comm-foot-legend">${roleLegend}${selTxt}</div>`;
    } else if (state.hwLevel === 'chip' && commOv?.mode === 'traffic' && C) {
      const isSend = commOv.dir === 'send';
      const peerTot = Math.max(1, commOv.uniquePeerCount);
      const trafficLegend = `
        <span class="comm-leg-item"><i style="background:${C.TRAFFIC_COLORS.local}"></i>同核 <b>${commOv.localPeerCount}</b></span>
        <span class="comm-leg-item"><i style="background:${C.TRAFFIC_COLORS.near}"></i>同 D${commOv.focusDev} <b>${commOv.nearPeerCount}</b></span>
        <span class="comm-leg-item"><i style="background:${C.TRAFFIC_COLORS.far}"></i>跨 Device <b>${commOv.farPeerCount}</b></span>
        <span class="comm-leg-item"><i class="is-dest-box"></i>${isSend ? '外发' : '接收'} <b>${esc(commOv.focusCoreId)}</b></span>`;
      const propBar = `
        <span class="comm-prop-bar is-inline" title="同核 ${commOv.localPeerCount} / 同 Device ${commOv.nearPeerCount} / 跨 Device ${commOv.farPeerCount}">
          <i class="is-local" style="width:${(commOv.localPeerCount/peerTot*100).toFixed(1)}%"></i>
          <i class="is-near" style="width:${(commOv.nearPeerCount/peerTot*100).toFixed(1)}%"></i>
          <i class="is-far" style="width:${(commOv.farPeerCount/peerTot*100).toFixed(1)}%"></i>
        </span>`;
      const statTxt = isSend
        ? `<span class="comm-foot-sel">· 发往 <b>${commOv.uniquePeerCount}</b> 核 (${C.fmtBytes(commOv.sliceBytes)})</span>`
        : `<span class="comm-foot-sel">· 来自 <b>${commOv.uniquePeerCount}</b> 核 (${C.fmtBytes(commOv.sliceBytes)})</span>`;
      summaryHtml = `<div class="comm-foot-legend">${trafficLegend}${propBar}${statTxt}</div>`;
    } else if (state.hwLevel === 'chip') {
      if (state.chipOverlay === 'sram' && paint.sramProfile) {
        const s = paint.sramProfile;
        const sc = state.focusCore ? s.byCore.get(state.focusCore) : null;
        summaryHtml = `<span>40 层累加 SRAM (${s.quantMode.toUpperCase()})：红线 <b>${s.limitMB} MiB</b> · 超限 <b style="color:#ff6b78">${s.overCount}</b> 核 · 预警 <b style="color:#fbbf24">${s.warnCount}</b> 核${sc ? ` · 已选 <b>${esc(sc.id)}</b> (${sc.totalMB.toFixed(1)} MiB)` : ''}</span>`;
      } else {
      const rootCount = paint.peActivity?.byCore
        ? [...paint.peActivity.byCore.values()].filter(c => c.isRoot).length
        : 0;
      const hasTensor = paint.hold.size > 0;
      const deployLegend = hasTensor
        ? [
            `<span class="comm-leg-item"><i style="background:var(--data-role)"></i>张量分片 <b>${paint.hold.size}</b></span>`,
            rootCount ? `<span class="comm-leg-item"><i class="is-root-dot"></i>汇总根核 <b>${rootCount}</b></span>` : ''
          ].filter(Boolean).join('')
        : [
            `<span class="comm-leg-item"><i style="background:${world.chipScene && !paint.op && paint.run.size === 120 ? '#858589' : 'var(--token-blue)'}"></i>计算 <b>${paint.run.size}</b></span>`,
            rootCount ? `<span class="comm-leg-item"><i class="is-root-dot"></i>汇总根核 <b>${rootCount}</b></span>` : ''
          ].filter(Boolean).join('');
      const selTxt = state.focusCore
        ? `<span class="comm-foot-sel">· <b>${esc(state.focusCore)}</b>${coreSlice ? ` (${esc(coreSlice.range)})` : ''}</span>`
        : '';
      summaryHtml = `<div class="comm-foot-legend">${deployLegend}${selTxt}</div>`;
      }
    } else {
      summaryHtml = `<span>核内部署：<b>${esc(state.hwCore)}</b> · 142 MB 3D SRAM 驻留 40 层切片 + 4 PE 并行计算</span>`;
    }

    syncProjectionDial();
    footer.innerHTML = `
      <div>${summaryHtml}</div>
      <div class="hw-tools ui-zoom" role="group" aria-label="芯片缩放" data-liquid-glass="control">
        ${AtlasControls.zoom('chip',Math.round(runtime.hwCamera.getZoom()*100)+'%')}
      </div>`;

    $('hw-minus').onclick = () => runtime.hwCamera.zoomOut();
    $('hw-plus').onclick = () => runtime.hwCamera.zoomIn();
    $('btn-chip-fit').onclick = () => {
      const rightPad = state.hwInspectorOpen ? 336 : 24;
      runtime.hwCamera?.fit({ left: 14, right: rightPad, top: chipTopInset() + 4, bottom: 68, tight: true });
    };
  }

  return { triggerHwZoomAnim, stepUpHwLevel, stepHwSibling, renderChipPane };
}};
