(() => {
  'use strict';

  const path = '../../ai-infra-research/patterns/';
  const training = path + 'npu-memory-atlas/variants/index_training/';
  const stage = $('world');
  const workbench = TrainingWorkbench;
  const toggle = document.createElement('button');
  toggle.id = 'dispatch-toggle';
  toggle.type = 'button';
  toggle.className = 'training-scene-control';
  toggle.textContent = 'EP 负载';
  toggle.dataset.wbTip = '在当前 2.5D Rank 画布叠加 Dispatch 专家命中数';
  toggle.setAttribute('aria-pressed', 'false');
  toggle.setAttribute('aria-controls', 'dispatch-inspector');
  const flowToggle = toggle.cloneNode();
  flowToggle.id = 'dispatch-flow-toggle';
  flowToggle.textContent = 'EP 流量';
  flowToggle.dataset.wbTip = '查看当前 Dispatch 各 Rank 的跨 Rank Token 接收与来源';
  const memoryToggle = toggle.cloneNode();
  memoryToggle.id = 'memory-pressure-toggle';
  memoryToggle.textContent = '内存压力';
  memoryToggle.dataset.wbTip = '查看当前 Rank 的 HBM 余量和内存组成';
  const overlapToggle = toggle.cloneNode();
  overlapToggle.id = 'compute-comm-toggle';
  overlapToggle.textContent = '计算 / 通信';
  overlapToggle.dataset.wbTip = '查看当前 MoE 前向事件的计算与通信重叠';
  const gradientToggle = toggle.cloneNode();
  gradientToggle.id = 'gradient-anomaly-toggle';
  gradientToggle.textContent = '梯度异常';
  gradientToggle.dataset.wbTip = '查看 Layer × Step 梯度范数矩阵与异常分布';

  const panel = document.createElement('aside');
  panel.id = 'dispatch-inspector';
  panel.hidden = true;
  panel.setAttribute('aria-label', '当前 Dispatch 的 Expert 负载');
  panel.innerHTML = `
    <header class="dispatch-heading"><strong id="dispatch-title">EP Dispatch · Expert 负载</strong>
      <button type="button" data-dispatch-close aria-label="关闭 EP 调查"
        data-wb-tip="关闭调查叠层，保留原画布选择和相机">×</button></header>
    <div id="dispatch-content"></div>
    <div id="overlap-import" hidden>
      <button type="button" data-overlap-import data-wb-tip="从本机导入已与 Atlas 对齐的设备 Trace">导入 Trace</button>
      <input id="overlap-file" type="file" accept=".json,application/json" hidden>
      <span id="overlap-import-status" role="status"></span>
    </div>
    <details class="dispatch-method">
      <summary data-wb-tip="展开当前视图的计算口径">计数口径与来源</summary>
      <p id="dispatch-method-text"></p>
      <div class="dispatch-links">
        <a href="${training}full-graph-source.js" data-wb-tip="打开原计算图 Dispatch 的 moeRoute 入口">Dispatch 源码 ↗</a>
        <a href="${training}model.js" data-wb-tip="打开训练图使用的 TrainingModel.route">回放记录 ↗</a>
        <a href="${path}training-graph/observation/README.md" data-wb-tip="查看专家命中次数与逻辑交换计数的定义">计数契约 ↗</a>
      </div>
    </details>`;
  const graphButton = $('graph-mode');
  const graphEntry = graphButton.closest('.training-graph-entry');
  const sceneSelector = document.createElement('button');
  sceneSelector.id = 'training-scene-selector';
  sceneSelector.type = 'button';
  sceneSelector.className = 'training-scene-control';
  sceneSelector.dataset.wbTip = '选择训练观察场景';
  sceneSelector.setAttribute('aria-expanded', 'false');
  sceneSelector.setAttribute('aria-controls', 'training-scene-options');
  sceneSelector.innerHTML = '场景<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>';
  const sceneOptions = document.createElement('div');
  sceneOptions.id = 'training-scene-options';
  sceneOptions.setAttribute('role', 'group');
  sceneOptions.setAttribute('aria-label', '可用场景');
  graphEntry.setAttribute('aria-label', '训练观察场景');
  graphEntry.prepend(sceneSelector, sceneOptions);
  sceneOptions.append(graphButton, toggle, flowToggle, memoryToggle, overlapToggle, gradientToggle);
  document.body.append(panel);

  const compactScenes = matchMedia('(max-width: 1220px)');
  const sceneMenuOpen = () => sceneSelector.getAttribute('aria-expanded') === 'true';
  function closeScenes(restoreFocus = false) {
    sceneSelector.setAttribute('aria-expanded', 'false');
    sceneOptions.hidden = compactScenes.matches;
    if (restoreFocus) sceneSelector.focus({preventScroll:true});
  }
  sceneSelector.onclick = () => {
    if (sceneMenuOpen()) {
      closeScenes();
      return;
    }
    syncDock();
    sceneSelector.setAttribute('aria-expanded', 'true');
    sceneOptions.hidden = false;
    (sceneOptions.querySelector('[aria-pressed=true]') || graphButton).focus({preventScroll:true});
  };
  sceneOptions.addEventListener('click', event => {
    if (compactScenes.matches && event.target.closest('button')) {
      closeScenes(sceneOptions.contains(document.activeElement));
    }
  });
  document.addEventListener('pointerdown', event => {
    if (sceneMenuOpen() && !graphEntry.contains(event.target) && !sceneOptions.contains(event.target)) closeScenes();
  });
  function dismissScenes(event) {
    if (event.key !== 'Escape' || !sceneMenuOpen()) return;
    event.preventDefault();
    event.stopPropagation();
    closeScenes(true);
  }
  window.addEventListener('keydown', dismissScenes, {capture:true});
  function syncSceneMenu() {
    const focus = document.activeElement;
    if (compactScenes.matches) {
      closeScenes(sceneOptions.contains(focus));
      // Mount beside the dock so the dock's backdrop filter cannot isolate the menu from the canvas.
      document.body.append(sceneOptions);
      sceneOptions.setAttribute('data-liquid-glass', 'panel');
    } else {
      sceneOptions.removeAttribute('data-liquid-glass');
      sceneSelector.after(sceneOptions);
      closeScenes();
      if (focus === sceneSelector) graphButton.focus({preventScroll:true});
    }
  }
  compactScenes.addEventListener('change', syncSceneMenu);
  syncSceneMenu();
  graphEntry.dataset.scenesReady = 'true';

  function syncDock() {
    const bounds = graphEntry.getBoundingClientRect();
    const playbackTop = $('ep-playback').getBoundingClientRect().top;
    const anchorTop = Math.min(bounds.top, playbackTop);
    panel.style.setProperty('--dispatch-bottom', Math.max(12, innerHeight - anchorTop + 12) + 'px');
    panel.style.setProperty('--dispatch-left', bounds.left + 'px');
    sceneOptions.style.setProperty('--scene-menu-left', bounds.left + 'px');
    sceneOptions.style.setProperty('--scene-menu-bottom', innerHeight - anchorTop + 8 + 'px');
    document.documentElement.style.setProperty('--training-scene-clearance', bounds.right + 12 + 'px');
  }
  const dockObserver = new ResizeObserver(syncDock);
  dockObserver.observe(graphEntry);
  dockObserver.observe($('ep-playback'));
  window.addEventListener('resize', syncDock);

  const content = $('dispatch-content');
  const format = number => number.toLocaleString('en-US', {maximumFractionDigits:1});
  const svgNS = 'http://www.w3.org/2000/svg';
  const originalTips = new WeakMap();
  let metric = null, inspectedExpert = null, inspectedSource = null, context, loads, mean, key = '';
  let memoryChartKey = '';
  let overlapTrace = null;
  const memoryValue = gb => `${gb.toFixed(gb < .1 && gb !== 0 ? 3 : 2)} GB`;

  // This is the same config, Rank, Layer and microbatch tuple used by
  // RankComputeGraph and TrainingFullGraph.moeRoute in the host.
  function currentDispatch() {
    const process = TrainingClock.state(atlasConfig, simTime);
    const layer = TrainingComposition.layer;
    if (process.layer === null || layer < atlasConfig.dense) return null;
    const event = TrainingModel.route(atlasConfig, selectedRank, layer, process.mb);
    return {event, layer, process, rank:selectedRank, count:event.assignments[0].length};
  }

  function summarize(event) {
    const width = event.config.experts / event.ids.length;
    return new Map(event.ids.map((rank, index) => {
      const experts = Array.from({length:width}, (_, offset) => {
        const id = index * width + offset;
        return {id, total:event.expertMatrix.reduce((sum, row) => sum + row[id], 0)};
      }).sort((a,b) => b.total - a.total || a.id - b.id);
      return [rank, {experts, total:experts.reduce((sum, expert) => sum + expert.total, 0)}];
    }));
  }

  function summarizeTraffic(event) {
    const width = event.config.experts / event.ids.length;
    const totals = new Map(event.ids.map(rank => [rank, {total:0, sources:[]}]));
    event.assignments.forEach((routes, index) => {
      const source = event.ids[index];
      const byTarget = new Map();
      routes.forEach((experts, token) => {
        const hits = new Map();
        for (const expert of experts) {
          const target = event.ids[Math.floor(expert / width)];
          if (target !== source) hits.set(target, (hits.get(target) || 0) + 1);
        }
        for (const [target, count] of hits) {
          if (!byTarget.has(target)) byTarget.set(target, {source, ids:[], hits:0});
          const link = byTarget.get(target);
          link.ids.push(token);
          link.hits += count;
        }
      });
      for (const [target, link] of byTarget) {
        const entry = totals.get(target);
        entry.total += link.ids.length;
        entry.sources.push(link);
      }
    });
    for (const load of totals.values()) load.sources.sort((a,b) => b.ids.length - a.ids.length || a.source - b.source);
    return totals;
  }

  function clearMarks() {
    stage.querySelector('.dispatch-flows')?.remove();
    stage.querySelectorAll('.dispatch-mark').forEach(mark => {
      const rank = mark.parentElement;
      if (originalTips.has(rank)) rank.dataset.wbTip = originalTips.get(rank);
      mark.remove();
    });
  }

  function markRanks() {
    if (TrainingComposition.primary !== 'rank' || workbench.state.layout !== 'space' ||
        viewMode !== '2.5D' || scope !== 'all') return;
    const [x, y] = P(122.5, 77.5, HBM * 6.7 * .48);
    for (const [id, load] of loads) {
      const rank = stage.querySelector(`[data-rank="${id}"]`);
      if (!rank) continue;
      let mark = rank.querySelector('.dispatch-mark');
      if (!mark) {
        mark = document.createElementNS(svgNS, 'g');
        mark.setAttribute('class', 'dispatch-mark');
        mark.setAttribute('aria-hidden', 'true');
        rank.append(mark);
        originalTips.set(rank, rank.dataset.wbTip || '');
      }
      mark.dataset.high = String(load.total > mean);
      mark.dataset.selected = String(id === context.rank);
      mark.dataset.total = String(load.total);
      const label = format(load.total);
      const width = Math.max(330, label.length * 63);
      mark.innerHTML = `<rect x="${x-width/2}" y="${y-73}" width="${width}" height="134" rx="45"/>
        <text x="${x}" y="${y+26}" text-anchor="middle">${label}</text>`;
      rank.dataset.wbTip = metric === 'traffic'
        ? `Rank ${id} · 接收 ${label} 个跨 Rank Token。点击查看来源。`
        : `Rank ${id} · ${label} 次专家命中。点击查看本 Rank 的 Expert。`;
    }
    if (metric === 'traffic') drawFlows();
  }

  function drawFlows() {
    let layer = stage.querySelector('.dispatch-flows');
    if (layer) return;
    layer = document.createElementNS(svgNS, 'g');
    layer.setAttribute('class', 'dispatch-flows');
    const {sources} = loads.get(context.rank);
    const endpoint = id => {
      const [x,y] = rankPosition(ranks[id]);
      const [px,py] = P(245, 155, 0);
      return [x + (px - 440) * RANK_SCALE, y + py * RANK_SCALE];
    };
    const [x2,y2] = endpoint(context.rank);
    layer.innerHTML = `<defs><marker id="dispatch-flow-arrow" viewBox="0 0 10 10" refX="9" refY="5"
      markerWidth="3.3" markerHeight="3.3" orient="auto"><path d="M0 0L10 5L0 10Z"/></marker></defs>`
      + [...sources].reverse().map(({source, ids}) => {
        const [x1,y1] = endpoint(source);
        const bend = 65 + Math.hypot(x2-x1,y2-y1) * .24;
        const d = `M${x1},${y1} C${x1},${y1+bend} ${x2},${y2+bend} ${x2},${y2}`;
        const label = `R${source} → R${context.rank} · ${ids.length} 个逻辑 Token，查看记录`;
        return `<g data-relation="dispatch-traffic" data-flow-line="${source}" role="button" tabindex="0"
          aria-label="${label}" data-wb-tip="${label}" aria-pressed="${source===inspectedSource}">
          <path class="dispatch-flow-hit" d="${d}"/>
          <path class="dispatch-flow-ink" d="${d}" stroke-width="${4 + 15*ids.length/sources[0].ids.length}" marker-end="url(#dispatch-flow-arrow)"/>
        </g>`;
      }).join('');
    // Paint the flow above foreground Ranks that cross its projected path.
    stage.append(layer);
  }

  function contrast(total) {
    if (!mean) return '组内无跨 Rank 交换';
    const percent = (total / mean - 1) * 100;
    return `${percent >= 0 ? '+' : ''}${percent.toFixed(1)}% 相对组均值`;
  }

  function evidence(expert) {
    let local = 0, remote = 0;
    const rows = context.event.assignments.map((routes, index) => {
      const rank = context.event.ids[index];
      const ids = routes.flatMap((route, token) => route.includes(expert) ? [token] : []);
      const isLocal = rank === context.rank;
      if (isLocal) local += ids.length;
      else remote += ids.length;
      return `<tr><th scope="row">R${rank}${isLocal ? ' · 本地' : ''}</th><td>${ids.length}</td>
        <td>${ids.join(', ') || '—'}</td></tr>`;
    });
    return `<section class="dispatch-evidence">
      <div class="dispatch-heading"><strong>R${context.rank} / E${expert} · 分配记录</strong>
        <button type="button" data-close-evidence aria-label="收起分配记录"
          data-wb-tip="回到当前 Expert">×</button></div>
      <p>${local} 本地 + ${remote} 跨 Rank = <strong>${local + remote}</strong></p>
      <code>assignments[source][token] → E${expert}</code>
      <table><thead><tr><th scope="col">来源</th><th scope="col">命中</th><th scope="col">Token ID</th></tr></thead>
      <tbody>${rows.join('')}</tbody></table>
    </section>`;
  }

  function inspect() {
    if (!context) {
      content.innerHTML = '<p>当前步骤无 MoE Dispatch。可用原训练播放轴定位 MoE 层。</p>';
      return;
    }
    const {event, rank, layer, process, count} = context;
    const {total, experts, sources} = loads.get(rank);
    const peak = Math.max(...[...loads.values()].map(value => value.total));
    const peakRanks = event.ids.filter(id => loads.get(id).total === peak);
    const cp = RankAtlasModel.rank(rank, atlasConfig).cp;
    content.innerHTML = `
      <p class="dispatch-scope">Step ${step} · 微批 ${event.mb+1} · L${layer} · ${process.backward ? '反向查看前向分配' : '前向分配'}<br>
        PP${event.pp} · CP${cp} · TP${event.tp} · EP${event.ids.length} / 副本 ${event.edp}</p>
      <p>整次分配 · 每 Rank ${count} token × Top-${event.config.topk}<br>
        <span class="dispatch-key"></span> 高于组均值 ${format(mean)} · 峰值 ${peakRanks.map(id => 'R'+id).join(' / ')} ${format(peak)}</p>
      <div class="dispatch-rank-summary"><strong>R${rank} · ${format(total)} ${sources ? '个跨 Rank Token' : '次命中'}</strong><span>${contrast(total)}</span></div>
      ${sources ? trafficDetails(sources, rank) : `<div class="dispatch-experts" aria-label="当前 Rank 的 Expert 命中数">${experts.map(({id,total}) => `
        <button type="button" data-expert-id="${id}" aria-pressed="${id===inspectedExpert}"
          data-wb-tip="核对 E${id} 的 ${total} 次路由命中">
          <span>E${id}</span><meter min="0" max="${experts[0].total || 1}" value="${total}" aria-hidden="true"></meter>
          <strong>${format(total)}</strong></button>`).join('')}</div>
      ${inspectedExpert === null ? '' : evidence(inspectedExpert)}`}`;
  }

  function trafficDetails(sources, target) {
    if (!sources.length) return '<p>当前 Rank 无跨 Rank 接收。</p>';
    const selected = sources.find(link => link.source === inspectedSource);
    return `<div class="dispatch-experts" aria-label="按来源 Rank 的逻辑 Token 数">${sources.map(({source,ids}) => `
      <button type="button" data-flow-source="${source}" aria-pressed="${source===inspectedSource}"
        data-wb-tip="查看 R${source} 到 R${target} 的 Token ID">
        <span>R${source}</span><meter min="0" max="${sources[0].ids.length}" value="${ids.length}" aria-hidden="true"></meter>
        <strong>${ids.length}</strong></button>`).join('')}</div>
      ${selected ? `<section class="dispatch-evidence">
        <div class="dispatch-heading"><strong>R${selected.source} → R${target} · 分配记录</strong>
        <button type="button" data-close-flow aria-label="收起流量记录" data-wb-tip="回到当前来源 Rank">×</button></div>
        <p><strong data-flow-count>${selected.ids.length}</strong> 个逻辑 Token · ${selected.hits} 次专家命中</p>
        <code>assignments[source][token] → R${target}</code>
        <p>Token ID</p><p data-flow-tokens>${selected.ids.join(', ')}</p></section>` : ''}`;
  }

  function mountMemoryInspector() {
    memoryChartKey = '';
    content.innerHTML = `
      <p class="dispatch-scope" id="memory-position"></p>
      <div class="dispatch-rank-summary"><strong id="memory-remaining"></strong><span id="memory-capacity"></span></div>
      <p id="memory-scan"></p>
      <svg class="memory-history" viewBox="0 0 300 113" role="img" aria-label="Atlas 回放的 HBM 占用时间线">
        <g id="memory-history-bands"></g>
        <line x1="37" x2="297" y1="10" y2="10" class="memory-history-axis"/>
        <line x1="37" x2="297" y1="90" y2="90" class="memory-history-axis"/>
        <text x="0" y="13" id="memory-axis-capacity"></text><text x="0" y="92">0</text>
        <text x="37" y="107">步开始</text><text x="297" y="107" text-anchor="end">步结束</text>
        <line id="memory-history-cursor" y1="6" y2="92"/>
        <circle id="memory-history-point" r="2.5"/>
      </svg>
      <dl class="memory-breakdown">${stackOrder.slice(0, -1).map(index => `
        <div><dt><i style="--memory-color:${cats[index].color}"></i>${cats[index].name}</dt>
          <dd data-memory-value="${index}"></dd></div>`).join('')}</dl>`;
  }

  function syncMemory() {
    const rank = selectedRank;
    // The Atlas runtime uses this record to populate its Rank geometry and ledger.
    const st = RankAtlasModel.memory(rank, atlasConfig, simTime);
    const {values} = st;
    const active = values.slice(0, 6).reduce((sum, value) => sum + value, 0);
    const ordered = (scope === 'all' ? ranks : [ranks[rank]]).map(({id}) => [id, id === rank ? st : RankAtlasModel.memory(id, atlasConfig, simTime)])
      .sort(([a, first], [b, second]) => first.values[7] - second.values[7] || a - b);
    const tightest = ordered.slice(0, 4);
    $('memory-position').textContent = `R${rank} · Step ${step} · ${st.phase}${st.layer === null ? '' : ` · μb ${st.mb} · L${st.layer}`}`;
    $('memory-remaining').textContent = `${memoryValue(values[7])} 余量`;
    $('memory-capacity').textContent = `总容量 ${HBM} GB`;
    const tied = ordered.filter(([, memory]) => Math.abs(memory.values[7] - ordered[0][1].values[7]) < 1e-9).length;
    $('memory-scan').textContent = `活动占用 ${memoryValue(active)}${scope === 'all' ? ` · ${tied > 1 ? `${tied} 个 Rank 并列最小余量` : `最小余量 R${tightest[0][0]}`}` : ''}`;
    content.querySelectorAll('[data-memory-value]').forEach(cell => {
      cell.textContent = memoryValue(values[+cell.dataset.memoryValue]);
    });

    const chartKey = JSON.stringify([atlasConfig, rank, CYCLE_MS]);
    const x = progress => 37 + 260 * progress;
    const y = gb => 90 - 80 * Math.min(gb / HBM, 1);
    if (chartKey !== memoryChartKey) {
      memoryChartKey = chartKey;
      const categories = stackOrder.slice(0, -1);
      const samples = Array.from({length:161}, (_, index) => RankAtlasModel.memory(rank, atlasConfig, CYCLE_MS*index/160).values);
      const boundary = index => samples.map((sample, i) => {
        const gb = categories.slice(0, index).reduce((sum, category) => sum + sample[category], 0);
        return `${x(i/160).toFixed(2)},${y(gb).toFixed(2)}`;
      });
      $('memory-history-bands').innerHTML = categories.map((category, index) =>
        `<polygon fill="${cats[category].color}" points="${boundary(index + 1).concat(boundary(index).reverse()).join(' ')}"/>`).join('');
      $('memory-axis-capacity').textContent = `${HBM} GB`;
    }
    const cursor = x(Math.min(1, Math.max(0, simTime/CYCLE_MS)));
    $('memory-history-cursor').setAttribute('x1', cursor);
    $('memory-history-cursor').setAttribute('x2', cursor);
    $('memory-history-point').setAttribute('cx', cursor);
    $('memory-history-point').setAttribute('cy', y(st.total));

    if (TrainingComposition.primary !== 'rank' || workbench.state.layout !== 'space' ||
        viewMode !== '2.5D' || scope !== 'all') return;
    const [px, py] = P(122.5, 77.5, HBM * 6.7 * .48);
    const marked = new Map(tightest);
    marked.set(rank, {values});
    for (const [id, memory] of marked) {
      const node = stage.querySelector(`[data-rank="${id}"]`);
      if (!node) continue;
      const mark = document.createElementNS(svgNS, 'g');
      mark.setAttribute('class', 'dispatch-mark');
      mark.setAttribute('aria-hidden', 'true');
      mark.dataset.selected = String(id === rank);
      mark.dataset.remaining = String(memory.values[7]);
      const label = memoryValue(memory.values[7]).replace(' GB', '');
      const width = Math.max(310, label.length * 63);
      mark.innerHTML = `<rect x="${px-width/2}" y="${py-73}" width="${width}" height="134" rx="45"/>
        <text x="${px}" y="${py+26}" text-anchor="middle">${label}</text>`;
      node.append(mark);
      originalTips.set(node, node.dataset.wbTip || '');
      node.dataset.wbTip = `Rank ${id} · HBM 余量 ${label} GB。点击查看内存组成。`;
    }
  }

  function sync() {
    if (!metric) return;
    if (metric === 'memory') {
      syncMemory();
      return;
    }
    if (metric === 'overlap') {
      syncOverlap();
      return;
    }
    if (metric === 'gradient') return;
    const next = currentDispatch();
    const nextKey = next ? JSON.stringify([atlasConfig, step, next.rank, next.layer, next.process.mb, next.process.phase]) : '';
    if (nextKey !== key || (next && next.event !== context?.event)) {
      const keepTarget = context?.rank === next?.rank;
      context = next;
      key = nextKey;
      if (next) {
        loads = metric === 'traffic' ? summarizeTraffic(next.event) : summarize(next.event);
        mean = [...loads.values()].reduce((sum, load) => sum + load.total, 0) / loads.size;
      }
      if (!keepTarget || !next || !loads.get(next.rank).experts?.some(e => e.id === inspectedExpert)) inspectedExpert = null;
      if (!keepTarget || !next || !loads.get(next.rank).sources?.some(link => link.source === inspectedSource)) inspectedSource = null;
      clearMarks();
      inspect();
    }
    if (next) markRanks();
    else clearMarks();
  }

  const overlapPhases = {dispatch:'Dispatch', gemm:'Expert GEMM', combine:'Combine', wait:'依赖等待'};
  const phaseOrder = ['dispatch', 'gemm', 'combine'];
  const configKey = config => JSON.stringify(Object.keys(RankAtlasModel.baseline).sort().map(name => config?.[name]));
  const windowKey = (step, rank, layer, microbatch) => [step, rank, layer, microbatch].join('/');
  const hasText = value => typeof value === 'string' && value.trim().length > 0;

  function readOverlapTrace(input) {
    const {schema, run, atlasConfig: capturedConfig, windows} = input ?? {};
    const validConfig = Object.keys(RankAtlasModel.baseline).every(name =>
      typeof capturedConfig?.[name] === typeof RankAtlasModel.baseline[name]);
    if (schema !== 'atlas-moe-device-trace.v1' || !validConfig || !RankAtlasModel.validate(capturedConfig).ok ||
        ![run?.id, run?.pass, run?.source].every(hasText) || !Number.isSafeInteger(run.iteration) ||
        run.iteration < 0 || !Array.isArray(windows) || !windows.length) {
      throw new Error('Trace 缺少有效的采集来源、Atlas 配置或计时窗口');
    }
    const byEvent = new Map();
    for (const {step, rank, layer, microbatch, clockId, events} of windows) {
      if (![step, rank, layer, microbatch].every(Number.isSafeInteger) ||
          step < 1 || rank < 0 || rank >= RankAtlasModel.world(capturedConfig) ||
          layer < capturedConfig.dense || layer >= capturedConfig.layers ||
          microbatch < 0 || microbatch >= capturedConfig.ga || !hasText(clockId) ||
          !Array.isArray(events) || !events.length) {
        throw new Error('Trace 包含无效的前向事件定位信息');
      }
      const [lo, hi] = RankAtlasModel.bounds(rank, capturedConfig);
      const lookup = windowKey(step, rank, layer, microbatch);
      if (layer < lo || layer >= hi || byEvent.has(lookup)) throw new Error('Trace 事件重复或 Layer 不属于当前 Rank');
      const ids = new Set();
      for (const event of events) {
        if ((!phaseOrder.includes(event?.phase) && event?.phase !== 'wait') || ![event.id, event.name, event.stream].every(hasText) ||
            ids.has(event.id) || !Number.isFinite(event.startUs) || !Number.isFinite(event.endUs) ||
            event.startUs < 0 || event.endUs <= event.startUs || (event.phase === 'wait' && !hasText(event.blockedBy))) {
          throw new Error('Trace 包含无效或重复的设备事件');
        }
        ids.add(event.id);
      }
      byEvent.set(lookup, {clockId, events});
    }
    return {run, config:configKey(capturedConfig), byEvent};
  }

  function unionIntervals(events) {
    const intervals = [];
    for (const {startUs, endUs} of [...events].sort((a,b) => a.startUs - b.startUs)) {
      const last = intervals.at(-1);
      if (last && startUs <= last[1]) last[1] = Math.max(endUs, last[1]);
      else intervals.push([startUs, endUs]);
    }
    return intervals;
  }

  function overlapDuration(compute, comm) {
    let i = 0, j = 0, duration = 0;
    while (i < compute.length && j < comm.length) {
      const [a, b] = compute[i], [c, d] = comm[j];
      duration += Math.max(0, Math.min(b, d) - Math.max(a, c));
      if (b < d) i++;
      else j++;
    }
    return duration;
  }

  const timeValue = value => `${value.toLocaleString('en-US', {maximumFractionDigits:3})} μs`;
  function mockOverlap(step, rank, layer, microbatch) {
    const jitter = (rank % 16) * 2 + ((47 - layer) % 4 + 4) % 4 * 9 + (microbatch % 4) * 13;
    const arrival = 152 + jitter;
    const rows = [
      ['dispatch-a', 'dispatch', 'Dispatch · Tile A', 'comm', 0, 64],
      ['dispatch-b', 'dispatch', 'Dispatch · Tile B', 'comm', 64, arrival],
      ['gemm-a', 'gemm', 'Expert GEMM · Tile A', 'compute', 64, 136],
      ['wait-b', 'wait', '等待 Tile B 到齐', 'compute', 136, arrival, 'dispatch-b'],
      ['gemm-b', 'gemm', 'Expert GEMM · Tile B', 'compute', arrival, arrival + 98],
      ['combine-a', 'combine', 'Combine · Tile A', 'comm', arrival + 1, arrival + 56],
      ['combine-b', 'combine', 'Combine · Tile B', 'comm', arrival + 98, arrival + 146]
    ];
    return {
      clockId: 'mock-window-local-us',
      events: rows.map(([id, phase, name, stream, startUs, endUs, blockedBy]) =>
        ({id, phase, name, stream, startUs, endUs, blockedBy})),
      run: {id: 'mock-moe-forward', iteration: step, pass: 'mock-forward', source: 'Mock Trace'}
    };
  }

  function drawOverlap(window, run, isMock) {
    const {events, clockId} = window;
    const compute = events.filter(event => event.phase === 'gemm');
    const comm = events.filter(event => event.phase === 'dispatch' || event.phase === 'combine');
    const waits = events.filter(event => event.phase === 'wait');
    const start = events.reduce((first, event) => Math.min(first, event.startUs), Infinity);
    const span = events.reduce((last, event) => Math.max(last, event.endUs), start) - start;
    const complete = phaseOrder.every(phase => events.some(event => event.phase === phase));
    const commIntervals = unionIntervals(comm);
    const covered = overlapDuration(unionIntervals(compute), commIntervals);
    const total = commIntervals.reduce((sum, [a, b]) => sum + (b - a), 0);
    const chart = content.querySelector('.overlap-chart');
    chart.classList.add('overlap-timed');
    const summary = content.querySelector('.overlap-summary');
    summary.textContent = complete
      ? `${isMock ? 'Mock Trace · ' : ''}通信 ${timeValue(total)} · 重叠 ${timeValue(covered)} · 未覆盖 ${timeValue(Math.max(0, total - covered))}`
      : `缺少 ${phaseOrder.filter(phase => !events.some(event => event.phase === phase)).map(phase => overlapPhases[phase]).join(' / ')} 计时，无法计算完整重叠`;
    const axis = content.querySelector('.overlap-axis');
    axis.innerHTML = `<span>0 μs</span><span>${timeValue(span / 2)}</span><span>${timeValue(span)}</span>`;
    const evidence = content.querySelector('.overlap-evidence');
    const select = button => {
      chart.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-pressed', 'true');
    };
    for (const [lane, entries] of [['compute', [...compute, ...waits]], ['comm', comm]]) {
      const track = chart.querySelector(`[data-overlap-lane=${lane}]`);
      track.replaceChildren();
      const rows = [];
      for (const event of entries.sort((a,b) => a.startUs - b.startUs)) {
        let row = rows.find(item => item.end <= event.startUs);
        if (!row) {
          const element = document.createElement('div');
          element.className = 'overlap-track';
          track.append(element);
          row = {element};
          rows.push(row);
        }
        row.end = event.endUs;
        const button = document.createElement('button');
        const label = overlapPhases[event.phase];
        button.type = 'button';
        button.className = 'overlap-event';
        button.dataset.phase = event.phase;
        button.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-label', `${label} · ${event.name} · ${event.id}`);
        button.dataset.wbTip = `${event.name} · ${timeValue(event.endUs - event.startUs)}`;
        const startPercent = 100 * (event.startUs - start) / span;
        const widthPercent = 100 * (event.endUs - event.startUs) / span;
        button.style.setProperty('--event-start', `${startPercent}%`);
        button.style.setProperty('--event-width', `${widthPercent}%`);
        const caption = document.createElement('span');
        caption.textContent = event.phase === 'wait' ? '等待' : label;
        button.append(caption);
        button.onclick = () => {
          select(button);
          const {id, iteration, pass, source} = run;
          evidence.hidden = false;
          evidence.querySelector('strong').textContent = event.name;
          const fields = [
            `${timeValue(event.startUs)} → ${timeValue(event.endUs)}`,
            `${event.stream} / ${clockId}`,
            `${id} · Iteration ${iteration} · Pass ${pass}`,
            `${source} · ${event.id}`,
            event.blockedBy || ''
          ];
          evidence.querySelectorAll('dd').forEach((node, index) => { node.textContent = fields[index]; });
          evidence.querySelector('.overlap-dependency').hidden = event.phase !== 'wait';
        };
        row.element.append(button);
      }
      if (!entries.length) track.textContent = '无计时数据';
    }
  }

  function syncOverlap() {
    const process = TrainingClock.state(atlasConfig, simTime);
    const layer = process.layer;
    const fingerprint = configKey(atlasConfig);
    const active = mode !== 'comm' && process.phase === 'forward' && layer >= atlasConfig.dense;
    const currentStage = RankAtlasModel.rank(selectedRank, atlasConfig).pp;
    const stageSize = RankAtlasModel.world(atlasConfig) / atlasConfig.pp;
    const layerStage = Math.floor(layer / (atlasConfig.layers / atlasConfig.pp));
    const rank = active ? selectedRank + (layerStage - currentStage) * stageSize : selectedRank;
    const lookup = windowKey(step, rank, layer, process.mb);
    const nextKey = JSON.stringify([fingerprint, lookup, process.phase, mode]);
    if (nextKey === key) return;
    key = nextKey;
    const imported = active && fingerprint === overlapTrace?.config ? overlapTrace.byEvent.get(lookup) : null;
    const mock = active && !imported ? mockOverlap(step, rank, layer, process.mb) : null;
    const position = `R${rank} · Step ${step}${layer === null ? '' : ` · μb ${process.mb + 1} · L${layer}`}`;
    const group = active ? TrainingModel.epMembers(atlasConfig, rank) : [];
    const status = process.phase === 'forward' && layer < atlasConfig.dense
      ? '当前是 Dense 层，没有 Expert Dispatch / Combine'
      : '此视图覆盖 MoE 前向，请定位到前向 MoE 层。';
    content.innerHTML = `
      <p class="dispatch-scope" data-overlap-context="${lookup}">${position}${active ? ' · 前向' : ''}</p>
      <p class="overlap-summary"></p>
      <div class="overlap-chart" aria-label="计算与通信泳道">
        <span>Compute</span><div class="overlap-lane" data-overlap-lane="compute">Expert GEMM</div>
        <span>Comm</span><div class="overlap-lane" data-overlap-lane="comm">Dispatch → Combine</div>
        <div class="overlap-axis"></div>
      </div>
      <section class="overlap-evidence dispatch-evidence" hidden>
        <strong></strong><dl>
          <dt>起止</dt><dd></dd><dt>Stream / 时钟</dt><dd></dd><dt>采集</dt><dd></dd><dt>原始记录</dt><dd></dd>
          <div class="overlap-dependency" hidden><dt>依赖记录</dt><dd></dd></div>
        </dl>
      </section>`;
    content.querySelector('.overlap-summary').textContent = status;
    if (active) {
      content.querySelector('.dispatch-scope').append(` · EP 组 R${group.join(' / R')}`);
      if (rank !== selectedRank) content.querySelector('.dispatch-scope').append(` · 跟随回放至 PP ${layerStage + 1}`);
    } else {
      content.querySelector('.overlap-chart').hidden = true;
    }
    if (imported) drawOverlap(imported, overlapTrace.run, overlapTrace.run.source.startsWith('Mock'));
    if (mock) drawOverlap(mock, mock.run, true);
  }

  function setMetric(value, restoreFocus = true) {
    const previous = metric;
    metric = value;
    toggle.setAttribute('aria-pressed', String(value === 'expert'));
    flowToggle.setAttribute('aria-pressed', String(value === 'traffic'));
    memoryToggle.setAttribute('aria-pressed', String(value === 'memory'));
    overlapToggle.setAttribute('aria-pressed', String(value === 'overlap'));
    gradientToggle.setAttribute('aria-pressed', String(value === 'gradient'));
    if (window.GradientAnomalyPattern && value !== 'gradient') window.GradientAnomalyPattern.close();
    panel.hidden = !metric;
    panel.dataset.metric = value || '';
    inspectedExpert = inspectedSource = null;
    panel.scrollTop = 0;
    if (metric) {
      clearMarks();
      $('dispatch-title').textContent = value === 'overlap' ? '计算与通信重叠' : value === 'memory' ? 'HBM 内存压力' : value === 'traffic' ? 'EP Dispatch · 逻辑流量' : 'EP Dispatch · Expert 负载';
      panel.setAttribute('aria-label', $('dispatch-title').textContent);
      panel.querySelector('[data-dispatch-close]').setAttribute('aria-label', '关闭' + $('dispatch-title').textContent);
      panel.querySelector('.dispatch-method summary').textContent = value === 'overlap' ? '计时口径与来源' : value === 'memory' ? '余量口径与来源' : '计数口径与来源';
      panel.querySelector('.dispatch-links').hidden = value === 'memory' || value === 'overlap' || value === 'gradient';
      $('overlap-import').hidden = value !== 'overlap';
      if (value === 'memory') mountMemoryInspector();
      if (value === 'gradient' && window.GradientAnomalyPattern) {
        window.GradientAnomalyPattern.open(content, $('dispatch-title'), $('dispatch-method-text'), () => setMetric(null));
      }
      $('dispatch-method-text').textContent = value === 'overlap'
        ? '按 Rank、Step、Layer、微批和并行配置对齐设备记录。通信时长取 Dispatch、Combine 区间的并集。重叠时长取该并集与 Expert GEMM 时间的交集。'
        : value === 'memory'
        ? '标签单位为 GB，标出余量最小的 4 张卡和所选 Rank。同值时按 Rank ID 排序。Atlas 回放账本按活动占用与进程预留计算余量，预留中的可复用空间单独列出。'
        : value === 'traffic'
        ? '沿用训练计算图的确定性路由回放。同一来源 Rank 的同一 Token 发往同一目标 Rank 只计一次。跨 Rank 接收不计本地命中，单位为逻辑 Token。'
        : '沿用训练计算图的确定性路由回放。每命中一个 Expert 计一次，Rank 负载包含本地命中。';
      syncDock();
      key = null;
      sync();
    } else {
      clearMarks();
      if (restoreFocus) {
        const entry = previous === 'gradient' ? gradientToggle : previous === 'overlap' ? overlapToggle : previous === 'memory' ? memoryToggle : previous === 'traffic' ? flowToggle : toggle;
        (compactScenes.matches && !sceneMenuOpen() ? sceneSelector : entry).focus({preventScroll:true});
      }
    }
  }

  function selectExpert(id) {
    const previous = inspectedExpert;
    inspectedExpert = id === previous ? null : id;
    inspect();
    content.querySelector(`[data-expert-id="${id ?? previous}"]`)?.focus({preventScroll:true});
    const evidencePanel = content.querySelector('.dispatch-evidence');
    if (evidencePanel) panel.scrollTop += Math.max(0, evidencePanel.getBoundingClientRect().top - content.getBoundingClientRect().top - 76);
  }

  function selectSource(source) {
    const previous = inspectedSource;
    inspectedSource = source === previous ? null : source;
    inspect();
    stage.querySelectorAll('[data-flow-line]').forEach(node =>
      node.setAttribute('aria-pressed', String(Number(node.dataset.flowLine) === inspectedSource)));
    content.querySelector(`[data-flow-source="${source ?? previous}"]`)?.focus({preventScroll:true});
    const section = content.querySelector('.dispatch-evidence');
    if (section) section.scrollIntoView({block:'nearest'});
  }

  function toggleMetric(value) {
    if (metric !== value && workbench.state.query) $('graph-mode').click();
    setMetric(metric === value ? null : value);
  }
  toggle.onclick = () => toggleMetric('expert');
  flowToggle.onclick = () => toggleMetric('traffic');
  memoryToggle.onclick = () => toggleMetric('memory');
  overlapToggle.onclick = () => toggleMetric('overlap');
  gradientToggle.onclick = () => toggleMetric('gradient');
  panel.querySelector('[data-overlap-import]').onclick = () => $('overlap-file').click();
  $('overlap-file').onchange = async ({target}) => {
    const file = target.files[0];
    if (!file) return;
    target.value = '';
    try {
      overlapTrace = readOverlapTrace(JSON.parse(await file.text()));
      $('overlap-import-status').textContent = `${file.name} · ${overlapTrace.byEvent.size} 个事件窗口`;
      if (metric === 'overlap') {
        key = null;
        sync();
      }
    } catch (error) {
      $('overlap-import-status').textContent = error instanceof SyntaxError ? '文件不是有效的 JSON' : error.message;
    }
  };
  $('graph-mode').addEventListener('click', () => {
    if (metric) setMetric(null, false);
  });
  panel.addEventListener('click', e => {
    if (e.target.closest('[data-dispatch-close]')) setMetric(null);
    const expert = e.target.closest('[data-expert-id]');
    const source = e.target.closest('[data-flow-source]');
    if (expert) selectExpert(+expert.dataset.expertId);
    else if (e.target.closest('[data-close-evidence]')) selectExpert(null);
    else if (source) selectSource(+source.dataset.flowSource);
    else if (e.target.closest('[data-close-flow]')) selectSource(null);
  });
  stage.addEventListener('click', e => {
    const line = e.target.closest('[data-flow-line]');
    if (line && pointerTravel <= 4) selectSource(+line.dataset.flowLine);
  });
  stage.addEventListener('keydown', e => {
    const line = e.target.closest('[data-flow-line]');
    if (line && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      selectSource(+line.dataset.flowLine);
    }
  });
  // After the host redraws or seeks, resolve its current record and decorate its
  // existing Rank nodes. Native Rank picking, zoom and drag are untouched.
  const renderHost = render;
  render = function () {
    renderHost();
    sync();
  };
})();
