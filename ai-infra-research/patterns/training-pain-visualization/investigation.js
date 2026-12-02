(() => {
  'use strict';

  const path = '../';
  const training = path + 'npu-memory-atlas/variants/index_training/';
  const stage = $('world');
  const workbench = TrainingWorkbench;
  const toggle = document.createElement('button');
  toggle.id = 'dispatch-toggle';
  toggle.type = 'button';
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

  const panel = document.createElement('aside');
  panel.id = 'dispatch-inspector';
  panel.hidden = true;
  panel.setAttribute('aria-label', '当前 Dispatch 的 Expert 负载');
  panel.innerHTML = `
    <header class="dispatch-heading"><strong id="dispatch-title">EP Dispatch · Expert 负载</strong>
      <button type="button" data-dispatch-close aria-label="关闭 EP 调查"
        data-wb-tip="关闭调查叠层，保留原画布选择和相机">×</button></header>
    <div id="dispatch-content"></div>
    <details class="dispatch-method">
      <summary data-wb-tip="展开当前视图的计算口径">计数口径与来源</summary>
      <p id="dispatch-method-text"></p>
      <div class="dispatch-links">
        <a href="atlas/full-graph-source.js" data-wb-tip="打开原计算图 Dispatch 的 moeRoute 入口">Dispatch 源码 ↗</a>
        <a href="${training}model.js" data-wb-tip="打开训练图使用的 TrainingModel.route">回放记录 ↗</a>
        <a href="${path}training-graph/observation/README.md" data-wb-tip="查看专家命中次数与逻辑交换计数的定义">计数契约 ↗</a>
      </div>
    </details>`;
  const graphEntry = $('graph-mode').closest('.training-graph-entry');
  $('graph-mode').after(toggle, flowToggle, memoryToggle);
  document.body.append(panel);
  function syncDock() {
    const bounds = graphEntry.getBoundingClientRect();
    panel.style.setProperty('--dispatch-bottom', Math.max(12, innerHeight - bounds.top + 12) + 'px');
    panel.style.setProperty('--dispatch-left', bounds.left + 'px');
    document.documentElement.style.setProperty('--dispatch-dock-end', bounds.right + 12 + 'px');
  }
  new ResizeObserver(syncDock).observe(graphEntry);
  window.addEventListener('resize', syncDock);

  const content = $('dispatch-content');
  const format = number => number.toLocaleString('en-US', {maximumFractionDigits:1});
  const svgNS = 'http://www.w3.org/2000/svg';
  const originalTips = new WeakMap();
  let metric = null, inspectedExpert = null, inspectedSource = null, context, loads, mean, key = '';
  let memoryChartKey = '';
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

  function setMetric(value, restoreFocus = true) {
    const previous = metric;
    metric = value;
    toggle.setAttribute('aria-pressed', String(value === 'expert'));
    flowToggle.setAttribute('aria-pressed', String(value === 'traffic'));
    memoryToggle.setAttribute('aria-pressed', String(value === 'memory'));
    panel.hidden = !metric;
    panel.dataset.metric = value || '';
    inspectedExpert = inspectedSource = null;
    panel.scrollTop = 0;
    if (metric) {
      clearMarks();
      $('dispatch-title').textContent = value === 'memory' ? 'HBM 内存压力' : value === 'traffic' ? 'EP Dispatch · 逻辑流量' : 'EP Dispatch · Expert 负载';
      panel.setAttribute('aria-label', $('dispatch-title').textContent);
      panel.querySelector('[data-dispatch-close]').setAttribute('aria-label', '关闭' + (value === 'memory' ? '内存压力' : ' EP 调查'));
      panel.querySelector('.dispatch-method summary').textContent = value === 'memory' ? '余量口径与来源' : '计数口径与来源';
      panel.querySelector('.dispatch-links').hidden = value === 'memory';
      if (value === 'memory') mountMemoryInspector();
      $('dispatch-method-text').textContent = value === 'memory'
        ? '标签单位为 GB，标出余量最小的 4 张卡和所选 Rank。同值时按 Rank ID 排序。Atlas 回放账本按活动占用与进程预留计算余量，预留中的可复用空间单独列出。'
        : value === 'traffic'
        ? '沿用训练计算图的确定性路由回放。同一来源 Rank 的同一 Token 发往同一目标 Rank 只计一次。跨 Rank 接收不计本地命中，单位为逻辑 Token。'
        : '沿用训练计算图的确定性路由回放。每命中一个 Expert 计一次，Rank 负载包含本地命中。';
      syncDock();
      key = null;
      sync();
    } else {
      clearMarks();
      if (restoreFocus) (previous === 'memory' ? memoryToggle : previous === 'traffic' ? flowToggle : toggle).focus({preventScroll:true});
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
    if (metric !== value) {
      if (workbench.state.query) $('graph-mode').click();
      TrainingComposition.setPrimary(false, false);
    }
    setMetric(metric === value ? null : value);
  }
  toggle.onclick = () => toggleMetric('expert');
  flowToggle.onclick = () => toggleMetric('traffic');
  memoryToggle.onclick = () => toggleMetric('memory');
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
  TrainingComposition.setPrimary(true, false);
})();
