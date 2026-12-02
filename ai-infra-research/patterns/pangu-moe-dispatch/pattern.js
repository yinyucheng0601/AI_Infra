(() => {
  const {rules, evidence, revision, sha256} = window.PanguDispatchData;
  const labels = {
    ascend950: 'on_ascend950',
    allreduce: 'TP > 1 ∧ allreduce',
    all2allv: 'all2allv',
    dispatch_combine: 'dispatch_combine',
    allgather_reducescatter: 'allgather_reducescatter',
    fallback: 'else',
    decoder: 'Decoder Layer · Dense / MoE',
    dispatch: '_forward_single',
    entry: 'MoE · forward',
  };
  const $ = id => document.getElementById(id);
  const world = $('world');
  const viewport = $('viewport');
  const conditions = {on950: false, tp: 2, strategy: 'allreduce'};
  const camera = {x: 0, y: 0, zoom: 1};
  const x = {condition: 14, conditionEnd: 317, target: 430};
  const width = {condition: 303, target: 350};
  const row = index => 98 + index * 60;
  const escape = value => String(value).replace(/[&<>"]/g, char =>
    ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[char]);
  const flag = rule => rule.useAllreduce === null ? '' : 'use_allreduce=' + (rule.useAllreduce ? 'True' : 'False');
  let selection = null;
  let focusedFrom = null;
  let current;

  function node(id, label, tip, content) {
    return `<g class="node" data-object="${id}" data-tip="${escape(tip)}" role="button"
      tabindex="0" aria-label="${escape(label)}" aria-pressed="false">${content}</g>`;
  }

  function tile(left, y, w, label, detail) {
    return `<rect class="tile" x="${left}" y="${y}" width="${w}" height="42" rx="8"/>
      <text class="diagram-text" x="${left + 13}" y="${y + 26}">${escape(label)}</text>
      <text class="diagram-text diagram-sub" text-anchor="end" x="${left + w - 13}" y="${y + 26}">${escape(detail)}</text>`;
  }

  function edge(id, path) {
    return `<path id="${id}" class="edge" d="${path}" marker-end="url(#arrow)"/>`;
  }

  world.innerHTML = `
    <defs>
      <marker id="arrow" markerWidth="7" markerHeight="8" refX="7" refY="4" orient="auto"><path class="marker" d="M0 0L7 4L0 8Z"/></marker>
      <marker id="arrow-active" markerWidth="7" markerHeight="8" refX="7" refY="4" orient="auto"><path class="marker active" d="M0 0L7 4L0 8Z"/></marker>
    </defs>
    ${node('entry', labels.entry, '查看 MoE.forward 的拆分条件', PtoOpGlyph.render({
      id: 'moe-entry', category: 'router', label: 'MoE', x: 14, y: 7, width: 128, height: 32,
    }))}
    <text class="diagram-text diagram-sub" x="156" y="27">每段输入进入 _forward_single</text>
    <text class="diagram-label" x="280" y="78" text-anchor="end">源码优先级 ↓</text>
    <text class="diagram-label" x="${x.target}" y="78">调用目标</text>
    ${edge('entry-edge', 'M79 39V98')}
    ${rules.map((rule, index) => {
      const y = row(index);
      const targetId = 'call-' + rule.id;
      const nextEdge = index + 1 < rules.length ? edge('next-' + index, `M79 ${y + 42}V${row(index + 1)}`) : '';
      return edge('call-edge-' + index, `M${x.conditionEnd} ${y + 21}H${x.target}`) + nextEdge +
        node(rule.id, labels[rule.id], '查看此分支的条件与返回语句', tile(x.condition, y, width.condition, labels[rule.id], '')) +
        node(targetId, rule.target + ' ' + flag(rule), '查看调用目标的定义入口', tile(x.target, y, width.target, rule.target, flag(rule)));
    }).join('')}`;

  // Stop at the first applicable rule, in the order extracted from Python.
  function applies(rule) {
    switch (rule.kind) {
      case 'ascend950': return conditions.on950;
      case 'tp_strategy': return conditions.tp > 1 && conditions.strategy === rule.strategy;
      case 'strategy': return conditions.strategy === rule.strategy;
      case 'fallback': return true;
      default: throw new Error('Unsupported condition: ' + rule.kind);
    }
  }

  function markEdge(id, active) {
    $(id).classList.toggle('active', active);
    $(id).setAttribute('marker-end', active ? 'url(#arrow-active)' : 'url(#arrow)');
  }

  function getObject(id) {
    const rule = rules.find(item => 'call-' + item.id === id);
    return rule ? {key: rule.target, label: rule.target} : {key: id, label: labels[id]};
  }

  function updateSelection() {
    document.querySelectorAll('[data-object][data-tip]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.object === selection)));
  }

  function renderConditions() {
    const index = rules.findIndex(applies);
    current = rules[index];
    markEdge('entry-edge', true);
    rules.forEach((rule, i) => {
      const state = i < index ? 'pass' : i === index ? 'hit' : 'skip';
      const condition = world.querySelector(`[data-object="${rule.id}"]`);
      const label = {pass: '未命中', hit: '命中', skip: '跳过'}[state];
      condition.dataset.state = state;
      condition.querySelector('.diagram-sub').textContent = label;
      condition.setAttribute('aria-label', labels[rule.id] + ' · ' + label);
      world.querySelector(`[data-object="call-${rule.id}"]`).dataset.state = state;
      markEdge('call-edge-' + i, i === index);
      if (i + 1 < rules.length) markEdge('next-' + i, i < index);
    });
    $('hardware').setAttribute('aria-pressed', String(conditions.on950));
    $('tp').setAttribute('aria-pressed', String(conditions.tp > 1));
    $('tp').textContent = conditions.tp > 1 ? 'TP > 1' : 'TP = 1';
    $('result').textContent = current.target;
    $('argument').textContent = flag(current);
    $('argument').hidden = !flag(current);
    $('reason').textContent = current.id === 'ascend950' ? 'Ascend 950 优先，后续策略条件跳过。'
      : current.id === 'fallback' ? '前置条件均未命中，进入 fallback。'
      : '首个命中条件为 ' + labels[current.id] + '。';
    $('source-ref').textContent = '判定 L' + evidence[current.id].start + '–' + evidence[current.id].end;
  }

  function closePanels(restore = true) {
    const wasOpen = !$('inspector').hidden || !$('legend').hidden;
    $('inspector').hidden = $('legend').hidden = true;
    $('info').setAttribute('aria-expanded', 'false');
    $('source').setAttribute('aria-expanded', 'false');
    if (restore && wasOpen) focusedFrom?.focus({preventScroll: true});
  }

  function inspect(id, trigger) {
    closePanels(false);
    focusedFrom = trigger;
    selection = id;
    updateSelection();
    const {key, label} = getObject(id);
    const snippet = evidence[key];
    $('inspector-title').textContent = label;
    $('location').textContent = 'pangu_v2_moe.py · L' + snippet.start + '–' + snippet.end;
    $('code').innerHTML = snippet.lines.map((line, i) =>
      `<span><b aria-hidden="true">${snippet.start + i}</b><code>${escape(line)}</code></span>`).join('');
    $('inspector').hidden = false;
    $('source').setAttribute('aria-expanded', 'true');
    $('code').scrollTo(0, 0);
    $('close-source').focus({preventScroll: true});
  }

  document.querySelectorAll('[data-object][data-tip]').forEach(el => {
    el.addEventListener('click', () => inspect(el.dataset.object, el));
    if (el.namespaceURI === 'http://www.w3.org/2000/svg') {
      el.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          inspect(el.dataset.object, el);
        }
      });
    }
  });
  function changeCondition() {
    const sourceOpen = !$('inspector').hidden;
    renderConditions();
    if (!selection || !rules.some(rule => [rule.id, 'call-' + rule.id].includes(selection))) return;
    if (sourceOpen) closePanels(false);
    selection = null;
    updateSelection();
  }
  $('hardware').onclick = () => { conditions.on950 = !conditions.on950; changeCondition(); };
  $('tp').onclick = () => { conditions.tp = conditions.tp > 1 ? 1 : 2; changeCondition(); };
  $('strategy').onchange = () => { conditions.strategy = $('strategy').value; changeCondition(); };
  $('source').onclick = () => inspect(current.id, $('source'));
  $('close-source').onclick = $('close-info').onclick = () => closePanels();
  $('info').onclick = () => {
    const open = $('legend').hidden;
    closePanels(false);
    if (!open) return;
    focusedFrom = $('info');
    $('legend').hidden = false;
    $('info').setAttribute('aria-expanded', 'true');
    $('close-info').focus({preventScroll: true});
  };
  $('revision').textContent = 'Git ' + revision.slice(0, 12) + ' · SHA-256 ' + sha256.slice(0, 12);
  $('theme').onclick = () => {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  };

  function transform() {
    world.style.transform = `translate(${camera.x}px,${camera.y}px) scale(${camera.zoom})`;
    $('zoom').textContent = Math.round(camera.zoom * 100) + '%';
  }

  function fit() {
    const narrow = innerWidth <= 900;
    const w = innerWidth - (narrow ? 30 : 358);
    const top = narrow ? 155 : 121;
    const height = innerHeight - top - (narrow ? 157 : 83);
    camera.zoom = Math.max(.27, Math.min(1.15, w / 794, height / 448));
    camera.x = 15 + (w - 794 * camera.zoom) / 2;
    camera.y = top + Math.max(0, (height - 448 * camera.zoom) / 2);
    transform();
  }

  function zoomAt(factor, x, y) {
    const zoom = Math.max(.24, Math.min(2.5, camera.zoom * factor));
    const ratio = zoom / camera.zoom;
    camera.x = x - (x - camera.x) * ratio;
    camera.y = y - (y - camera.y) * ratio;
    camera.zoom = zoom;
    transform();
  }

  const zoomCenter = factor => zoomAt(factor, (innerWidth - (innerWidth <= 900 ? 0 : 340)) / 2, innerHeight / 2);
  $('fit').onclick = fit;
  $('zoom-in').onclick = () => zoomCenter(1.18);
  $('zoom-out').onclick = () => zoomCenter(1 / 1.18);
  viewport.addEventListener('wheel', event => {
    event.preventDefault();
    zoomAt(Math.exp(-event.deltaY * .0015), event.clientX, event.clientY);
  }, {passive: false});
  let drag;
  viewport.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target.closest('.node')) return;
    drag = {clientX: event.clientX, clientY: event.clientY, x: camera.x, y: camera.y};
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add('dragging');
  });
  viewport.addEventListener('pointermove', event => {
    if (!drag) return;
    camera.x = drag.x + event.clientX - drag.clientX;
    camera.y = drag.y + event.clientY - drag.clientY;
    transform();
  });
  viewport.addEventListener('lostpointercapture', () => {
    drag = null;
    viewport.classList.remove('dragging');
  });
  window.addEventListener('resize', fit);

  const tooltip = $('tooltip');
  let hovered;
  let focused;
  function showTip() {
    const target = focused?.matches(':focus-visible') ? focused : hovered || focused;
    tooltip.hidden = !target;
    if (!target) return;
    tooltip.textContent = target.dataset.tip;
    const box = target.getBoundingClientRect();
    const left = Math.min(innerWidth - tooltip.offsetWidth - 6, Math.max(6, box.left));
    const top = box.bottom + 6 + tooltip.offsetHeight > innerHeight ? box.top - tooltip.offsetHeight - 6 : box.bottom + 6;
    tooltip.style.left = left + 'px';
    tooltip.style.top = Math.max(0, top) + 'px';
  }
  document.querySelectorAll('[data-tip]').forEach(el => {
    el.addEventListener('pointerenter', () => { hovered = el; showTip(); });
    el.addEventListener('pointerleave', () => { hovered = null; showTip(); });
    el.addEventListener('focus', () => { focused = el; showTip(); });
    el.addEventListener('blur', () => { focused = null; showTip(); });
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      hovered = focused = null;
      closePanels();
      tooltip.hidden = true;
    }
  });
  renderConditions();
  fit();
})();
