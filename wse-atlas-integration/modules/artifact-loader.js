/* WSE Atlas Upload Run Artifacts Modal & Auto-Analyzer Module (Track A D5-3 Upgraded)
 * Adds verification.json / metrics.json slot recognition, cross-artifact contract validation
 * (e.g. deploy vs hardware core-count conflict blocking), trace ambiguity warnings,
 * and safe state preservation on conflict.
 */
(function (global) {
  'use strict';

  const esc = v => String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

  function emptySlots() {
    return { ideDeployment:null, ideTrace:null, metrics:null, handoff:null, model: null, deploy: null, hardware: null, capture: null, verification: null, level3: null, comm: null };
  }

  function parseUploadedText(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) throw new Error('文件内容为空');
    if (trimmed.startsWith('<!') || trimmed.startsWith('<html')) {
      const m = trimmed.match(/<script[^>]*id=["']payload["'][^>]*>([\s\S]*?)<\/script>/i);
      if (m) return JSON.parse(m[1].trim());
      throw new Error('HTML 文件中未找到 id="payload" 的诊断 JSON 数据');
    }
    try {
      return JSON.parse(trimmed);
    } catch {
      const htmlData = trimmed.match(/<script[^>]*id=["']data["'][^>]*>([\s\S]*?)<\/script>/i);
      if (htmlData) return JSON.parse(htmlData[1]);
      const m = trimmed.match(/^(?:window\.)?[A-Za-z0-9_$]+\s*=\s*([\s\S]+?);?\s*$/);
      if (m) return JSON.parse(m[1]);
      throw new Error('仅支持标准 JSON、仿真采集 JS 或实测报告 HTML 格式');
    }
  }

  function maxCoreIndexInDeploy(deployDoc) {
    if (!deployDoc) return -1;
    let mx = -1;
    const scan = arr => {
      if (!Array.isArray(arr)) return;
      for (const c of arr) {
        const m = /^c(\d+)$/.exec(String(c));
        if (m) mx = Math.max(mx, Number(m[1]));
      }
    };
    Object.values(deployDoc.operators || {}).forEach(scan);
    Object.values(deployDoc.tensors || {}).forEach(t => scan(t?.cores));
    return mx;
  }

  function enabledCoresInHw(hwDoc, E) {
    const pkg = hwDoc?.parts?.hardware?.packages?.[0];
    if (!pkg || !E?.hwTotals) return null;
    const tot = E.hwTotals(pkg);
    return tot?.enabled ?? null;
  }

  function mount(host) {
    const {
      $,
      E,
      C,
      state,
      resetSwimlane,
      setViews,
      renderAll,
      showToast
    } = host;

    const stage = {
      open: false,
      loaded: emptySlots(),
      staged: emptySlots(),
    };

    function classifyAndStageObject(parsed, filename) {
      let matched = 0;
      if (parsed && typeof parsed === 'object' && (parsed.verification || parsed.modelDoc || parsed.deployDoc || parsed.hwDoc || parsed.capture || (parsed.deploy && parsed.hardware))) {
        if (parsed.modelDoc) matched += classifyAndStageObject(parsed.modelDoc, `${filename} (模型)`);
        if (parsed.deployDoc || parsed.deploy) matched += classifyAndStageObject(parsed.deployDoc || parsed.deploy, `${filename} (部署)`);
        if (parsed.hwDoc || parsed.hardware) matched += classifyAndStageObject(parsed.hwDoc || parsed.hardware, `${filename} (硬件)`);
        if (parsed.capture) matched += classifyAndStageObject(parsed.capture, `${filename} (泳道)`);
        if (parsed.verification) matched += classifyAndStageObject(parsed.verification, `${filename} (验收)`);
        if (matched > 0) return matched;
      }

      // wse-ide v1 complete/split deployment bundle (complete.json / dsv41.json)
      if (parsed?.format === 'wse-deployment' && parsed?.parts) {
        const cases = parsed.parts?.placement?.cases || [];
        const mems = parsed.parts?.hardware?.memory || [];
        const traces = Array.isArray(parsed.traces) ? parsed.traces : [];
        stage.staged.ideDeployment = {
          file: filename,
          doc: parsed,
          summary: `${parsed.deployment || 'wse'}@${parsed.revision || 'v1'} · ${cases.length} cases · ${mems.length} 内存域${traces.length ? ` · ${traces.length} traces` : ''}`
        };
        return 1;
      }

      // wse-ide v1 runtime trace (trace.json)
      if (parsed?.format === 'wse-trace' && Array.isArray(parsed?.events)) {
        stage.staged.ideTrace = {
          file: filename,
          doc: parsed,
          summary: `${parsed.deployment || 'trace'}@${parsed.revision || '?'} · run ${parsed.run || '—'} · ${parsed.events.length} 条事件`
        };
        return 1;
      }

      // wse-kernel-lib accepted-for-handoff.json
      if (parsed && typeof parsed === 'object' && parsed.disposition === 'accepted-for-handoff') {
        stage.staged.handoff = {
          file: filename,
          doc: parsed,
          summary: `豁免交接凭证 · sha ${String(parsed.execution_sha256 || '').slice(0, 8) || '—'}`
        };
        return 1;
      }

      // wse-kernel-lib metrics.json (array of shard/tensor metrics or { metrics/shards })
      if (
        (Array.isArray(parsed) && parsed.length && typeof parsed[0] === 'object' && (
          parsed[0].nrms !== undefined || parsed[0].shard_nrms !== undefined ||
          parsed[0].max_abs_diff !== undefined || parsed[0].error_ratio !== undefined || parsed[0].over_count !== undefined
        )) ||
        (parsed && typeof parsed === 'object' && (Array.isArray(parsed.metrics) || Array.isArray(parsed.shards)) && !parsed.parts)
      ) {
        const cnt = Array.isArray(parsed) ? parsed.length : (parsed.metrics?.length || parsed.shards?.length || 0);
        stage.staged.metrics = {
          file: filename,
          doc: parsed,
          summary: `${cnt} 条分片/张量精度指标（将自动匹配 tolerances.py 容差规则）`
        };
        return 1;
      }

      // D1-1 / D5-3: Verification / Metrics / Accepted-for-Handoff artifact
      if (parsed && typeof parsed === 'object' && (
        parsed.execution_status || parsed.protocol_status || parsed.application_status ||
        parsed.disposition === 'accepted-for-handoff' ||
        (parsed.layers && typeof parsed.layers === 'object' && !Array.isArray(parsed.layers) && (parsed.handoffs || Object.values(parsed.layers)[0]?.execution))
      )) {
        if(!parsed.layers && parsed.layerId==null && parsed.layer==null) throw Error('验收报告缺少层 ID');
        if(parsed.handoffs!=null && (!Array.isArray(parsed.handoffs)||parsed.handoffs.some(h=>!h?.fromLayerId||!h?.toLayerId)))throw Error('交接缺少来源层或目标层');
        const rows=parsed.layers?Object.values(parsed.layers):[parsed];
        if(!rows.length || rows.some(row=>!row || typeof row!=='object' || Object.values(row.tensorDeviations||{}).some(d=>!d || (d.shards!=null && (!Array.isArray(d.shards)||d.shards.some(s=>!s?.core))))))throw Error('验收报告格式不完整');
        const layerCnt = parsed.layers ? Object.keys(parsed.layers).length : 1;
        stage.staged.verification = {
          file: filename,
          doc: parsed,
          summary: parsed.layers ? `${layerCnt} 层三态验收与血缘报告` : `${parsed.layerId || 'L0'} · ${parsed.application_status || parsed.disposition || '已解析'}`
        };
        return 1;
      }

      if (parsed?.model && Array.isArray(parsed.layers) && parsed.families) {
        const compiled = E.compileModel(parsed);
        stage.staged.model = {
          file: filename,
          doc: parsed,
          graph: compiled,
          summary: `${compiled.layers.length} 层 · ${E.formatFlops(compiled.totalFlops)}`
        };
        return 1;
      }

      if (parsed?.format === 'wse-deploy-map' || (parsed?.operators && parsed?.tensors && !parsed?.parts)) {
        const opCnt = Object.keys(parsed.operators || {}).length;
        const tCnt = Object.keys(parsed.tensors || {}).length;
        const maxCore = maxCoreIndexInDeploy(parsed);
        stage.staged.deploy = {
          file: filename,
          doc: parsed,
          maxCore,
          summary: `${opCnt} 算子落点 · ${tCnt} 张量分片 · 最高核 c${Math.max(0, maxCore)}`
        };
        return 1;
      }

      if (parsed?.parts?.hardware) {
        E.validateHardware(parsed.parts.hardware);
        const pkg = parsed.parts.hardware.packages?.[0];
        const tot = pkg ? E.hwTotals(pkg) : null;
        stage.staged.hardware = {
          file: filename,
          doc: parsed,
          enabledCores: tot?.enabled ?? null,
          summary: `${parsed.displayName || '自定义硬件'}${tot ? ` · ${tot.enabled} 核` : ''}`
        };
        return 1;
      }

      if (Array.isArray(parsed?.data) && parsed?.kernels) {
        const evCount = parsed.data.reduce((s, d) => s + (d.events?.length || 0), 0);
        stage.staged.capture = {
          file: filename,
          doc: parsed,
          summary: `${parsed.data.length} 个实测层 · ${evCount.toLocaleString('en-US')} 条执行区间`
        };
        return 1;
      }
      if (parsed?.layer && Array.isArray(parsed.layer.events) && parsed?.kernels) {
        const normalized = { data: [parsed.layer], kernels: parsed.kernels };
        stage.staged.capture = {
          file: filename,
          doc: normalized,
          summary: `L${parsed.layer.layer ?? 0} · ${parsed.layer.events.length.toLocaleString('en-US')} 条执行区间`
        };
        return 1;
      }

      if (Array.isArray(parsed?.ranks) && parsed.ranks[0]?.tasks && parsed.ranks[0]?.edges) {
        const mLayer = /L(\d+)/i.exec(parsed.title || filename);
        const layerNum = mLayer ? Number(mLayer[1]) : 0;
        const r0 = parsed.ranks[0];
        stage.staged.level3 = {
          file: filename,
          layerNum,
          doc: parsed,
          summary: `L${layerNum} · ${parsed.ranks.length} 设备 · ${r0.tasks.length} Tasks · Level ${r0.level ?? 3}`
        };
        return 1;
      }

      if (Array.isArray(parsed?.ranks) && Array.isArray(parsed?.routes)) {
        const baseDs = C?.getDataset() || {};
        const merged = {
          ...baseDs,
          ...parsed,
          nodes: parsed.nodes || baseDs.nodes || {},
          rules: parsed.rules || baseDs.rules || {},
          opToKernel: parsed.opToKernel || baseDs.opToKernel || {},
          opToRoute: parsed.opToRoute || baseDs.opToRoute || {},
          layerId: parsed.layerId || baseDs.layerId || 'L25'
        };
        stage.staged.comm = {
          file: filename,
          doc: merged,
          summary: `${parsed.ranks.length} 设备 · ${parsed.routes.length} 条搬运边界 · ${parsed.summary?.blocks || 0} Blocks`
        };
        return 1;
      }

      return 0;
    }

    function evaluateContract() {
      const conflicts = [];
      const warnings = [];
      const slotIssues = {};

      const effDeploy = stage.staged.deploy?.doc || state.deployDoc;
      const effHw = stage.staged.hardware?.doc || state.hwDoc;
      const effGraph = stage.staged.model?.graph || state.graph;

      if (stage.staged.deploy || stage.staged.hardware) {
        const maxCore = maxCoreIndexInDeploy(effDeploy);
        const limits = [effHw,state.dieDoc].map(doc=>enabledCoresInHw(doc,E)).filter(Number.isFinite);
        const hwEnabled = limits.length ? Math.min(...limits) : null;
        if (hwEnabled != null && maxCore >= hwEnabled) {
          const msg = `部署映射引用至 c${maxCore}（共需 ${maxCore + 1} 核），超出芯片映射可用核数（${hwEnabled} 核）`;
          conflicts.push(msg);
          slotIssues.deploy = { kind: 'error', pill: '核数越界', note: msg };
        }
      }

      if (stage.staged.capture && effGraph) {
        const validIds = new Set((effGraph.layers || []).map(l => l.id));
        const unmatched = (stage.staged.capture.doc.data || []).filter(d => !validIds.has(`L${d.layer}`));
        if (unmatched.length) {
          const msg = `${unmatched.length} 个实测层无法匹配当前模型层 ID，将仅保留原始事件`;
          warnings.push(msg);
          slotIssues.capture = { kind: 'warn', pill: `${unmatched.length} 层未匹配`, note: msg };
        }
      }

      const doc=stage.staged.verification?.doc;
      if(doc){
        const rows=Object.entries(doc.layers||{[doc.layerId??doc.layer]:doc});
        const valid=new Set(effGraph.layers.map(l=>l.id));
        const invalid=rows.filter(([key,row])=>!valid.has(String(row.layerId??row.layer??key).replace(/^(?=\d)/,'L')));
        const missing=rows.filter(([,r])=>['execution','protocol','application'].some(k=>!r[k]&&!r[k+'_status']));
        if(invalid.length){
          const note=invalid.length+' 个验收层 ID 与模型不符';
          conflicts.push(note);slotIssues.verification={kind:'error',pill:'层 ID 冲突',note};
        } else if(missing.length) warnings.push(missing.length+' 个层缺少验收项，标记为未提供');
      }
      return { conflicts, warnings, slotIssues };
    }

    function renderModal() {
      const modal = $('artifact-modal');
      $('btn-upload-artifacts')?.setAttribute('aria-expanded', String(stage.open));
      if (modal) modal.hidden = !stage.open;
      if (!stage.open) return;

      const slotDefs = [
        ...Object.entries({ideDeployment:'部署包',ideTrace:'运行 Trace',metrics:'精度指标',handoff:'交接凭证'})
          .filter(([key])=>stage.staged[key] || stage.loaded[key])
          .map(([key,title])=>({key,title,origin:'诊断输入'})),
        { key: 'model', title: '模型与计算图', origin: '编译期产物', desc: '驱动整网结构、层内算子步骤与张量形状' },
        { key: 'deploy', title: '部署与切分映射', origin: '编译期产物', desc: '驱动芯片核落点与张量分片规则' },
        { key: 'hardware', title: '硬件拓扑规格', origin: '环境配置', desc: '驱动集群、单芯、物理核与存储层级' },
        { key: 'capture', title: '仿真执行记录', origin: '运行期产物', desc: '驱动 480-PE 执行泳道、核间同步与空白分析' },
        { key: 'verification', title: '数值验收与血缘报告', origin: '验收期产物', desc: '识别 verification.json / metrics.json，驱动三态验收与首差溯源' },
        { key: 'level3', title: 'Level 3 Core 诊断', origin: '运行期产物', desc: '驱动 Core 实测等待拆解（紫/金）与依赖归因' },
        { key: 'comm', title: '跨核搬运与任务角色', origin: '运行期产物', desc: '驱动芯片核角色与同/跨 Device 搬运热力图' }
      ];

      const { conflicts, warnings, slotIssues } = evaluateContract();
      const stagedCount = Object.values(stage.staged).filter(Boolean).length;

      let guardHtml = '';
      if (conflicts.length) {
        guardHtml = `
          <div class="artifact-contract-banner is-error">
            <div>
              <strong>契约冲突已拦截（${conflicts.length} 项）· 当前工作区保持安全</strong>
              <p>${esc(conflicts.join('；'))}</p>
            </div>
            <button type="button" class="pill-toggle" id="btn-clear-conflict">清空冲突项</button>
          </div>`;
      } else if (warnings.length) {
        guardHtml = `
          <div class="artifact-contract-banner is-warn">
            <div>
              <strong>契约降级提示（${warnings.length} 项）· 允许继续分析</strong>
              <p>${esc(warnings.join('；'))}</p>
            </div>
          </div>`;
      } else {
        guardHtml = `
          <div class="artifact-contract-bar">
            <span>校验部署核号、层 ID 与验收报告，缺失值标为未提供</span>
          </div>`;
      }

      $('artifact-slots').innerHTML = guardHtml + slotDefs.map(sd => {
        const st = stage.staged[sd.key];
        const ld = stage.loaded[sd.key];
        const issue = slotIssues[sd.key];
        let statusCls = 'is-default';
        let statusTxt = sd.key === 'verification' ? '内置样例' : '内置默认';
        let detailTxt = sd.desc;
        if (issue) {
          statusCls = issue.kind === 'error' ? 'is-conflict' : 'is-warn';
          statusTxt = issue.pill;
          detailTxt = issue.note;
        } else if (st) {
          statusCls = 'is-staged';
          statusTxt = '待导入 · 已对齐';
          detailTxt = `${st.file} · ${st.summary}`;
        } else if (ld) {
          statusCls = 'is-loaded';
          statusTxt = '已导入';
          detailTxt = `${ld.file} · ${ld.summary}`;
        }
        return `
          <div class="artifact-slot ${statusCls}">
            <div class="artifact-slot-main">
              <div class="artifact-slot-head">
                <strong>${sd.title}</strong>
                <span class="artifact-origin">${sd.origin}</span>
              </div>
              <div class="artifact-slot-desc">${esc(detailTxt)}</div>
            </div>
            <span class="artifact-status-pill ${statusCls}">${esc(statusTxt)}</span>
          </div>`;
      }).join('');

      if ($('btn-clear-conflict')) $('btn-clear-conflict').onclick = () => {
        for(const [slot,issue] of Object.entries(slotIssues)) if(issue.kind==='error') stage.staged[slot]=null;
        if(slotIssues.deploy && !stage.staged.deploy) stage.staged.hardware=null;
        renderModal();
      };

      $('btn-artifact-clear').hidden = stagedCount === 0;
      $('btn-artifact-apply').disabled = stagedCount === 0 || conflicts.length > 0;
      $('btn-artifact-apply').textContent = conflicts.length > 0
        ? '已拦截（请先解决冲突）'
        : (stagedCount > 0 ? `开始分析 (${stagedCount} 项)` : '开始分析');
    }

    function open() {
      stage.open = true;
      $('artifact-error').hidden = true;
      renderModal();
    }

    function close() {
      stage.open = false;
      $('artifact-error').hidden = true;
      renderModal();
    }

    async function handleFiles(fileList) {
      const files = [...(fileList || [])];
      if (!files.length) return;
      const previous={...stage.staged};
      const errors = [];
      for (const file of files) {
        try {
          const parsed = parseUploadedText(await file.text());
          const matched = classifyAndStageObject(parsed, file.name);
          if (!matched) errors.push(`${file.name}：未识别的产物格式`);
        } catch (err) {
          errors.push(`${file.name}：${err.message}`);
        }
      }
      const errEl = $('artifact-error');
      if(errors.length)stage.staged=previous;
      renderModal();
      if (errors.length) {
        errEl.textContent = errors.join('；');
        errEl.hidden = false;
      } else {
        errEl.hidden = true;
      }
    }

    function applyStaged() {
      const { conflicts } = evaluateContract();
      if (conflicts.length) {
        showToast?.('存在契约冲突，已拦截导入并保留原工作区', true);
        return;
      }
      const s = stage.staged;
      const applied = [];
      const keys = ['ideDeployment','ideTrace','metrics','handoff','verification'];
      const inputs = Object.fromEntries(keys.filter(k=>s[k]).map(k=>[k,s[k]]));
      if (Object.keys(inputs).length || s.model) {
        try { global.WseRuleEngine.evaluateUploadedArtifacts(inputs); }
        catch { showToast('诊断文件格式错误，已保留原工作区',true); return; }
        state.uploadedArtifacts = inputs;
        for (const k of keys) stage.loaded[k] = s[k];
        for (const k of keys.slice(0,-1)) if (s[k]) applied.push(s[k].file);
      }
      if (s.model || s.hardware || s.deploy || s.capture || s.verification) host.invalidate();

      if (s.model) {
        state.referenceDoc=null;state.graphMode='logic';
        state.modelDoc = s.model.doc;
        if(!s.verification)global.WseTrackA.setVerificationData({layers:{}},'未提供');
        state.graph = s.model.graph;
        state.layerId = null;
        state.operatorId = null;
        state.tensorId = null;
        state.tensorViewOpen = false;
        state.modelCamera = 'iso';
        stage.loaded.model = s.model;
        applied.push('模型与计算图');
      }
      if (s.deploy) {
        state.deployDoc = s.deploy.doc;
        state.hwLevel = 'chip';
        stage.loaded.deploy = s.deploy;
        applied.push('部署与切分映射');
      }
      if (s.hardware) {
        state.hwDoc = s.hardware.doc;
        state.hwPreset = 'custom';
        state.hwReticle = s.hardware.doc.parts.hardware.packages?.[0]?.reticles?.[0]?.id || 'R0';
        state.hwLevel = 'chip';
        stage.loaded.hardware = s.hardware;
        applied.push('硬件拓扑');
      }
      if (s.capture) {
        const ids=new Set(state.graph.layers.map(l=>l.id));
        const data=s.capture.doc.data.filter(d=>ids.has('L'+d.layer));
        if(data.length){
        global.DSV41_PR3778_CAPTURE = {...s.capture.doc,data};
        resetSwimlane?.();
        stage.loaded.capture = s.capture;
        applied.push('仿真执行泳道');
        const firstCapLayer = data?.[0]?.layer;
        if (firstCapLayer != null && !state.layerId) {
          state.layerId = `L${firstCapLayer}`;
        }
      }
      else {stage.loaded.capture={...s.capture,summary:'无匹配层，保留原泳道'};applied.push('仅保留原始事件');}
      }
      if (s.verification) {
        global.WseTrackA?.setVerificationData?.(s.verification.doc, s.verification.file);
        stage.loaded.verification = s.verification;
        applied.push('数值验收报告');
      }
      if (s.level3) {
        global.DSV41_LEVEL3_REPORTS = global.DSV41_LEVEL3_REPORTS || {};
        global.DSV41_LEVEL3_REPORTS[s.level3.layerNum] = s.level3.doc;
        resetSwimlane?.();
        stage.loaded.level3 = s.level3;
        applied.push('Level 3 Core 诊断');
        state.layerId = `L${s.level3.layerNum}`;
      }
      if (s.comm) {
        global.DSV41_L25_COMM_DATA = s.comm.doc;
        state.hwLevel = 'chip';
        state.hwOverlayMode = 'task';
        state.chipOverlay = 'deploy';
        state.commKernelId = s.comm.doc.routes?.[0]?.k || 221;
        state.focusCore = null;
        stage.loaded.comm = s.comm;
        applied.push('跨核搬运与核角色');
      }

      const hadCapture = Boolean(applied.includes('仿真执行泳道') || s.level3);
      const hadHwOrDeploy = Boolean(s.deploy || s.hardware || s.comm);
      stage.staged = emptySlots();
      close();

      if (hadCapture && hadHwOrDeploy) setViews(['chip', 'swimlane'], { syncHardware: false });
      else if (hadCapture) setViews(['graph', 'swimlane'], { syncHardware: false });
      else if (hadHwOrDeploy) setViews(['graph', 'chip'], { syncHardware: false });
      else renderAll(true);

      if (keys.slice(0,-1).some(k=>s[k])) host.openDiagnostics();
      showToast?.(`已载入并分析：${applied.join('、')}`);
    }

    $('btn-upload-artifacts').onclick = () => {
      if (stage.open) close();
      else open();
    };
    $('btn-close-artifact-modal').onclick = () => close();
    $('btn-artifact-cancel').onclick = () => close();
    $('btn-artifact-clear').onclick = () => {
      stage.staged = emptySlots();
      $('artifact-error').hidden = true;
      renderModal();
    };
    $('btn-artifact-apply').onclick = () => applyStaged();
    $('artifact-modal').addEventListener('click', e => {
      if (e.target === $('artifact-modal')) close();
    });

    const dropzone = $('artifact-dropzone');
    dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('is-dragover'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
    dropzone.addEventListener('drop', e => {
      e.preventDefault();
      dropzone.classList.remove('is-dragover');
      handleFiles(e.dataTransfer?.files);
    });
    $('file-input').onchange = ev => {
      handleFiles(ev.target.files);
      ev.target.value = '';
    };

    return {
      isOpen: () => stage.open,
      open,
      close
    };
  }

  global.WseArtifactLoader = { mount, parseUploadedText };
})(window);
