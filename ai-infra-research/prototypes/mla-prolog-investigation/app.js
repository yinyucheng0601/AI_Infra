(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const graph = JSON.parse($('domain').textContent);
  const objects = new Map(graph.objects.map(object => [object.id, object]));
  const { fixture, access } = MlaModel;
  const state = { view: 'flow', layout: 'PA_BSND', token: 2, cache: 'kr',
    selection: 'kr', source: null, open: null, panelReturn: null, sourceOrigin: null };
  const cameras = new Map();
  const ranges = { flow: [1180, 505], cache: [1060, 485], handoff: [1154, 480] };
  const esc = value => String(value).replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const attributes = values => Object.entries(values)
    .map(([key, value]) => ' ' + key + '="' + esc(value) + '"').join('');
  const svg = (tag, values, content = '') => '<' + tag + attributes(values) + '>' + content + '</' + tag + '>';
  const label = (text, x, y, style = 'label') => svg('text', { x, y, class: 'static ' + style }, esc(text));
  const rect = (x, y, width, height, style, rx = 5) => svg('rect', { x, y, width, height, rx, class: style });
  const line = (x1, y1, x2, y2) => svg('line', { x1, y1, x2, y2, class: 'rule static' });
  const button = (text, fields = {}) => '<button' + attributes(fields) + '>' + esc(text) + '</button>';
  const readouts = rows => '<dl>' + rows.map(([key, value]) => '<dt>' + esc(key) + '</dt><dd>' + esc(value) + '</dd>').join('') + '</dl>';
  const position = (id, x, y, w, h = 42) => ({ id, x, y, w, h });

  function upstream(selected) {
    const found = new Set([selected]);
    const types = ['data', 'write', 'slice', 'parameter', 'mapping'];
    if (state.view === 'handoff') types.push('control');
    for (const target of found) {
      for (const edge of graph.edges) {
        if (edge.to.id === target && types.includes(edge.type)) {
          found.add(edge.from.id);
        }
      }
    }
    return found;
  }

  function interactive(id, content, options = {}) {
    const object = objects.get(id);
    const selected = options.selected ?? id === state.selection;
    const related = options.related ?? upstream(state.selection).has(id);
    const style = selected ? 'selected' : related ? 'related' : options.quiet ? 'quiet' : '';
    return svg('g', { class: 'object ' + style + (object.kind === 'parameter' ? ' parameter-box' : ''), tabindex: 0, role: 'button',
      'data-object': id, 'data-key': options.key || id,
      'data-tip': options.tip || object.label + ' · ' + object.detail,
      'aria-label': options.tip || object.label, 'aria-pressed': selected,
      ...(options.token === undefined ? {} : { 'data-token': options.token }) }, content);
  }

  function glyph(box, quiet = false) {
    const { id, x, y, w, h } = box;
    const { kind, label: name, subtitle } = objects.get(id);
    let markup;
    if (kind === 'memory') {
      markup = LogicGlyphs.memory({ x, y, w, h, label: name, detail: id === 'workspace' ? 'GM' : 'BF16' });
    } else if (kind === 'tensor' || kind === 'weight') {
      markup = LogicGlyphs.dataObject({ x, y, w, h, label: name,
        shape: id === 'cache-index' ? 'INT64' : subtitle.split(' · ').at(-1),
        space: kind === 'weight' ? 'mat' : id === 'cache-index' ? 'scalar' : 'gm' });
    } else if (kind === 'barrier' || kind === 'parameter') {
      markup = rect(x, y, w, h, 'sync-bg', 7) + label(name, x + 14, y + 24, 'sync-label');
    } else {
      markup = LogicGlyphs.op({ x, y, w, h, family: kind, label: name });
    }
    return interactive(id, markup, { quiet });
  }

  // Use a direct edge between real ports. Delegate obstructed routes to the Paged Attention router.
  function route(boxes, from, to) {
    const dx = to.x + to.w / 2 - from.x - from.w / 2;
    const dy = to.y + to.h / 2 - from.y - from.h / 2;
    const vertical = Math.abs(dx) < 30 && Math.abs(dy) > 20;
    const start = vertical ? [from.x + from.w / 2, from.y + (dy > 0 ? from.h : 0)] :
      [from.x + (dx >= 0 ? from.w : 0), from.y + from.h / 2];
    const end = vertical ? [to.x + to.w / 2, to.y + (dy > 0 ? 0 : to.h)] :
      [to.x + (dx >= 0 ? 0 : to.w), to.y + to.h / 2];
    const crosses = boxes.some(box => {
      if (box === from || box === to) return false;
      const [x, y] = start;
      const [ex, ey] = end;
      if (Math.max(x, ex) < box.x || Math.min(x, ex) > box.x + box.w) return false;
      if (x === ex) return Math.max(y, ey) > box.y && Math.min(y, ey) < box.y + box.h;
      const yAt = at => y + (ey - y) * (at - x) / (ex - x);
      const leftY = yAt(Math.max(Math.min(x, ex), box.x));
      const rightY = yAt(Math.min(Math.max(x, ex), box.x + box.w));
      return Math.max(leftY, rightY) > box.y && Math.min(leftY, rightY) < box.y + box.h;
    });
    if (crosses) return PtoPreviewArchitectureRoute(boxes, [{ s: from.id, t: to.id, type: 'data' }])[0].path;
    return 'M ' + start.join(' ') + ' L ' + end.join(' ');
  }

  function wires(boxes, edges) {
    const byId = new Map(boxes.map(box => [box.id, box]));
    const related = upstream(state.selection);
    return edges.filter(([from, to]) => byId.has(from) && byId.has(to)).map(([from, to, type]) =>
      svg('path', { class: 'wire ' + type + (related.has(from) && related.has(to) ? ' related' : ''),
        'data-edge': from + '/' + to, d: route(boxes, byId.get(from), byId.get(to)) })).join('');
  }

  function sourceEdges(types) {
    return graph.edges.filter(edge => types.includes(edge.type)).map(edge => [edge.from.id, edge.to.id, edge.type]);
  }

  function flowView() {
    const boxes = [
      position('x', 16, 216, 143, 50),
      position('mm1', 207, 103, 142), position('norm-q', 400, 103, 143),
      position('mm3', 592, 103, 142), position('mm4', 794, 71, 143),
      position('rope-q', 794, 152, 143), position('query', 1001, 67, 153, 50),
      position('query-rope', 1001, 148, 153, 50),
      position('mm2', 207, 332, 142), position('workspace', 400, 326, 161, 54),
      position('norm-kv', 637, 280, 143), position('rope-k', 637, 386, 143),
      position('kv', 1001, 274, 153, 54), position('kr', 1001, 380, 153, 54)
    ];
    const selected = objects.get(state.selection);
    const parameters = graph.edges.filter(edge => edge.to.id === state.selection && edge.type === 'parameter');
    const selectedBox = boxes.find(box => box.id === state.selection);
    for (const [index, edge] of parameters.entries()) {
      if (selectedBox) boxes.push(position(edge.from.id, selectedBox.x + index * 149, 449, 145, 48));
    }
    const visibleEdges = sourceEdges(['data', 'slice', 'write', 'parameter']);
    return label('Query 路径', 208, 39, 'section-title') + line(208, 52, 1154, 52) +
      label('KV 写回路径', 208, 239, 'section-title') + line(208, 252, 1154, 252) +
      label('qC × WᵁK', 797, 61, 'caption') + label('qR', 797, 143, 'caption') +
      label('Ckv · [0, 512)', 638, 272, 'caption') + label('Kr · [512, 576)', 638, 377, 'caption') +
      label('slot ' + fixture.cacheIndex[state.token], 1001, 449, 'caption') +
      wires(boxes, visibleEdges) + boxes.map(box => glyph(box, selected.id !== 'x')).join('');
  }

  function cacheRow(cache, y) {
    const map = access(state.token, cache, state.layout);
    const isNz = state.layout === 'PA_NZ';
    const { blockSize } = fixture;
    const card = position(cache, 18, y + 25, 155, 55);
    const row = map.row;
    const col0 = fixture.alignmentBytes / fixture.elementBytes;
    const tiledCount = isNz ? map.width / col0 : 1;
    const width = 605;
    const pitch = width / tiledCount;
    let footprint = rect(208, y + 23, width, blockSize * 2.25, 'footprint-hit', 0);
    for (let column = 0; column < tiledCount; column += 1) {
      for (let rowIndex = 0; rowIndex < blockSize; rowIndex += 1) {
        footprint += rect(208 + column * pitch, y + 23 + rowIndex * 2.25, pitch - 2, 1.55,
          'physical-cell' + (row === rowIndex ? ' on' : ''), 0);
      }
    }
    const first = map.segments[0];
    const last = map.segments.at(-1);
    const name = objects.get(cache).label;
    const tip = first ? name + ' · ' + map.segments.length + ' 段，首段 [' + first.start + ', ' + first.end + ')' : name + ' · 跳过写回';
    return glyph(card) + label(isNz ? 'C1 列块 · 每块 ' + col0 + ' 元素' : '每行 ' + map.width + ' 元素连续', 208, y + 12, 'caption') +
      (row === undefined ? '' : label('r' + row, 202, y + 27 + row * 2.25, 'row-indicator')) +
      interactive(cache, footprint, { key: cache + '-footprint', tip }) +
      label(first ? '首段 [' + first.start + ', ' + first.end + ')' : '无写回', 833, y + 45, 'caption') +
      label(last && isNz ? '末段 [' + last.start + ', ' + last.end + ')' : '', 833, y + 65, 'caption') +
      label(first ? map.segments.length + ' 段 · 元素偏移' : 'slot < 0', 833, y + 85, 'caption');
  }

  function cacheView() {
    const map = access(state.token, state.cache, state.layout);
    const tokenRow = fixture.cacheIndex.map((slot, token) => {
      const x = 208 + token * 125;
      return interactive('cache-index', rect(x, 143, 115, 46, 'slot-bg', 8) +
        label('T' + token + '  →  ' + slot, x + 12, 171, 'slot-text'), {
        key: 'token-' + token, token, selected: state.token === token,
        related: false, tip: '选择 token ' + token + '，逻辑槽 ' + slot
      });
    }).join('');
    return label('Cache 写回', 18, 39, 'section-title') +
      label(map.slot < 0 ? '跳过写回' : 'Slot ' + map.slot, 18, 88, 'hero') +
      label(map.slot < 0 ? 'cacheIndex[token] < 0' : 'Page ' + map.page + ' · Row ' + map.row + ' · ' + state.layout, 209, 84) +
      line(18, 115, 1030, 115) + label('cacheIndex[token]', 18, 169) + tokenRow +
      line(18, 218, 1030, 218) + cacheRow('kv', 241) + line(18, 359, 1030, 359) + cacheRow('kr', 381);
  }

  function handoffView() {
    const boxes = [
      position('mm2', 174, 85, 163), position('cv-set', 408, 85, 141),
      position('workspace', 408, 176, 173, 55), position('cv-wait', 624, 274, 151),
      position('norm-kv', 818, 278, 138), position('rope-k', 818, 350, 138),
      position('kv', 1005, 274, 124, 50), position('kr', 1005, 346, 124, 50),
      position('vec-done', 818, 420, 138), position('host-tiling', 174, 15, 163)
    ];
    const edges = [
      ['host-tiling', 'mm2', 'parameter'], ['mm2', 'cv-set', 'control'], ['mm2', 'workspace', 'data'],
      ['cv-set', 'cv-wait', 'control'], ['workspace', 'norm-kv', 'slice'],
      ['workspace', 'rope-k', 'slice'], ['cv-wait', 'norm-kv', 'control'],
      ['cv-wait', 'rope-k', 'control'], ['norm-kv', 'kv', 'write'],
      ['rope-k', 'kr', 'write'], ['kv', 'vec-done', 'control'], ['kr', 'vec-done', 'control']
    ];
    return label('Host', 18, 43, 'section-title') + label('Cube / AIC', 18, 111, 'section-title') +
      line(18, 153, 1129, 153) + label('GM workspace', 18, 202, 'section-title') +
      line(18, 249, 1129, 249) + label('Vector / AIV', 18, 301, 'section-title') +
      label('FINISH_MM_CKVKR', 565, 112, 'caption') +
      label('FINISH_VEC_CKVKR', 632, 445, 'caption') +
      label('源码依赖顺序', 18, 457, 'caption') + wires(boxes, edges) +
      boxes.map(box => glyph(box)).join('');
  }

  function camera() {
    if (!cameras.has(state.view)) cameras.set(state.view, fitted());
    return cameras.get(state.view);
  }
  function fitted() {
    const [width, height] = ranges[state.view];
    const narrow = innerWidth <= 760;
    const top = narrow ? 127 : 96;
    const bottom = narrow ? 135 : 83;
    const scale = Math.min(1.2, (innerWidth - (narrow ? 30 : 96)) / width,
      (innerHeight - top - bottom) / height);
    const s = Math.max(.2, scale);
    return { s, x: narrow ? Math.max(16, (innerWidth - width * s) / 2) : (innerWidth - width * s) / 2,
      y: top + Math.max(6, (innerHeight - top - bottom - height * s) / 2), fitted: true };
  }
  function applyCamera() {
    const { x, y, s } = camera();
    $('world').setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + s + ')');
    $('zoomReadout').value = Math.round(s * 100) + '%';
  }
  function zoom(factor, x = innerWidth / 2, y = innerHeight / 2) {
    const current = camera();
    const s = Math.max(.22, Math.min(3.2, current.s * factor));
    const ratio = s / current.s;
    Object.assign(current, { s, x: x - (x - current.x) * ratio, y: y - (y - current.y) * ratio, fitted: false });
    applyCamera();
  }

  function renderCanvas(focusKey) {
    const legend = { flow: [['', '数据依赖'], ['selected', '当前选择']],
      cache: [['selected', '写入行']], handoff: [['', '数据依赖'], ['sync', '同步'], ['selected', '当前选择']] };
    $('world').innerHTML = ({ flow: flowView, cache: cacheView, handoff: handoffView })[state.view]();
    $('legend').innerHTML = legend[state.view].map(([kind, text]) =>
      '<span><i class="' + kind + '"></i>' + text + '</span>').join('');
    applyCamera();
    if (focusKey) $('world').querySelector('[data-key="' + focusKey + '"]')?.focus({ preventScroll: true });
  }

  function currentAccess() {
    return access(state.token, state.cache, state.layout);
  }
  function context() {
    const object = objects.get(state.selection);
    return { case: graph.case, revision: graph.revision, object: { scope: graph.scope, id: object.id },
      question: $('question').value, layout: state.layout, fixture, access: currentAccess(),
      evidence: object.evidence.map(id => ({ id, url: graph.evidence[id].url })) };
  }
  function updateContext() {
    $('contextPreview').textContent = JSON.stringify(context(), null, 2);
  }
  function mapRows(map) {
    const first = map.segments[0];
    return [['token / slot', map.token + ' / ' + map.slot], ['布局', map.layout],
      ...(first ? [['Page / Row', map.page + ' / ' + map.row],
        ['首段 · 元素', '[' + first.start + ', ' + first.end + ')'],
        ['首段 · 字节', '[' + first.byteStart + ', ' + first.byteEnd + ')'],
        ['段数 / 步长', map.segments.length + ' / ' + map.stride + ' 元素']] : [['结果', 'slot < 0 · 跳过写回']])];
  }
  function renderPanel() {
    const object = objects.get(state.selection);
    const map = currentAccess();
    const jump = (text, fields) => button(text, { ...fields, 'data-tip': text });
    $('selectedBody').innerHTML = '<h3>' + esc(object.label) + '</h3><p>' + esc(object.detail) + '</p>' +
      (['kv', 'kr', 'cache-index'].includes(object.id) ? readouts(mapRows(map)) : readouts([['属性', object.subtitle]]));
    $('selectedLinks').innerHTML = jump('查源码', { 'data-source': object.evidence[0] }) +
      (['kv', 'kr', 'cache-index'].includes(object.id) ? jump('查看 Cache 布局', { 'data-view': 'cache' }) : '') +
      (['kv', 'kr', 'rope-k', 'norm-kv', 'mm2', 'workspace'].includes(object.id) ?
        jump('查看核间交接', { 'data-view': 'handoff' }) : '');
    $('auditBody').innerHTML = '<p>两种布局按同一 token 与逻辑槽计算。当前缓冲区为 ' + esc(objects.get(state.cache).label) + '。</p>' +
      MlaModel.layouts.map(layout => '<h3>' + layout + '</h3>' + readouts(mapRows(access(state.token, state.cache, layout)))).join('') +
      '<div class="inline-actions">' + jump('Scatter 地址表达式', { 'data-source': 'scatter' }) + '</div>';
    updateContext();
    if (state.open === 'sourceWindow') renderSource();
  }

  function sourceIds() {
    const object = objects.get(state.selection);
    const cacheEvidence = ['kv', 'kr', 'cache-index'].includes(object.id) ? ['scatter', 'split', 'cube', 'vector', 'host-fields'] : [];
    return [...new Set([...object.evidence, ...cacheEvidence, ...(state.source ? [state.source] : [])])];
  }
  function renderSource() {
    const evidence = graph.evidence[state.source];
    $('sourceTabs').innerHTML = sourceIds().map(id => button(graph.evidence[id].label, {
      'data-source-tab': id, 'aria-pressed': id === state.source, 'data-tip': '查看 ' + graph.evidence[id].label
    })).join('');
    $('sourceLink').href = evidence.url;
    $('sourceLink').textContent = evidence.file.split('/').at(-1) + ':' + evidence.start + '–' + evidence.end + ' ↗';
    $('sourceCode').textContent = evidence.lines.map((line, index) => String(evidence.start + index).padStart(4) + '  ' + line).join('\n');
    $('sourceCode').scrollTop = 0;
  }

  const panels = { auditPanel: 'auditToggle', inspector: 'evidenceToggle', sourceWindow: 'sourceToggle', info: 'infoToggle' };
  function setPanel(panel, focus = true) {
    state.open = panel;
    for (const [id, trigger] of Object.entries(panels)) {
      $(id).hidden = id !== panel;
      $(trigger).setAttribute('aria-expanded', String(id === panel));
    }
    renderPanel();
    if (panel && focus) $(panel).querySelector('[data-close]').focus({ preventScroll: true });
  }
  function openSource(id, previous, origin) {
    state.source = id;
    state.panelReturn = previous;
    state.sourceOrigin = origin;
    setPanel('sourceWindow');
  }
  function closePanel() {
    const previous = state.open;
    const restore = previous === 'sourceWindow' ? state.panelReturn : null;
    const origin = restore && state.sourceOrigin &&
      '#' + restore + ' [data-source="' + state.sourceOrigin + '"]';
    state.panelReturn = null;
    state.sourceOrigin = null;
    setPanel(restore);
    if (origin) document.querySelector(origin)?.focus({ preventScroll: true });
    if (!restore && previous) $(panels[previous]).focus({ preventScroll: true });
  }

  function syncControls() {
    document.querySelectorAll('#viewTabs [data-view]').forEach(el => el.setAttribute('aria-pressed', el.dataset.view === state.view));
    document.querySelectorAll('[data-layout]').forEach(el => el.setAttribute('aria-pressed', el.dataset.layout === state.layout));
    $('tokenTrigger').innerHTML = 'Token ' + state.token + ' <span aria-hidden="true">⌄</span>';
    $('tokenMenu').innerHTML = fixture.cacheIndex.map((slot, token) => button('Token ' + token + '   →   ' + slot, {
      'data-menu-token': token, 'aria-current': token === state.token, 'data-tip': '选择 token ' + token + '，逻辑槽 ' + slot
    })).join('');
  }
  function render(focusKey) {
    syncControls();
    renderCanvas(focusKey);
    renderPanel();
  }
  function select(element, keyboard) {
    if (element.dataset.token !== undefined) {
      state.token = Number(element.dataset.token);
      state.selection = state.cache;
    } else {
      state.selection = element.dataset.object;
      if (['kv', 'kr'].includes(state.selection)) state.cache = state.selection;
    }
    if (state.open === 'sourceWindow') state.source = objects.get(state.selection).evidence[0];
    render(keyboard ? element.dataset.key : undefined);
    $('announcement').textContent = '选中 ' + objects.get(state.selection).label + '，Token ' + state.token;
  }
  function setTokenMenu(open, focus = false) {
    $('tokenMenu').hidden = !open;
    $('tokenTrigger').setAttribute('aria-expanded', String(open));
    if (open && focus) $('tokenMenu').querySelector('[aria-current="true"]').focus();
    if (!open && focus) $('tokenTrigger').focus();
  }

  document.addEventListener('click', event => {
    const target = event.target;
    const object = target.closest('[data-object]');
    const view = target.closest('[data-view]');
    const layout = target.closest('[data-layout]');
    const source = target.closest('[data-source]');
    const sourceTab = target.closest('[data-source-tab]');
    const token = target.closest('[data-menu-token]');
    if (object) select(object, event.detail === 0);
    if (view) {
      state.view = view.dataset.view;
      if (!view.closest('#viewTabs')) setPanel(null, false);
      render();
      if (!view.isConnected || view.closest('[hidden]')) document.querySelector('#viewTabs [data-view="' + state.view + '"]').focus();
    }
    if (layout) { state.layout = layout.dataset.layout; render(); }
    if (source) openSource(source.dataset.source, state.open, source.dataset.source);
    if (sourceTab) {
      state.source = sourceTab.dataset.sourceTab;
      renderSource();
      $('sourceTabs').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    }
    if (token) { state.token = Number(token.dataset.menuToken); setTokenMenu(false, true); render(); }
    if (target.closest('[data-close]')) closePanel();
    if (!$('tokenMenu').hidden && !target.closest('#tokenMenu, #tokenTrigger')) setTokenMenu(false);
  });
  $('tokenTrigger').onclick = () => setTokenMenu($('tokenMenu').hidden, true);
  $('tokenMenu').addEventListener('keydown', event => {
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...$('tokenMenu').querySelectorAll('button')];
    const index = buttons.indexOf(document.activeElement);
    const next = ({ Home: 0, End: buttons.length - 1, ArrowUp: (index + buttons.length - 1) % buttons.length,
      ArrowDown: (index + 1) % buttons.length })[event.key];
    buttons[next].focus();
  });
  $('viewTabs').addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...$('viewTabs').querySelectorAll('button')];
    const index = buttons.indexOf(document.activeElement);
    const next = ({ Home: 0, End: buttons.length - 1, ArrowLeft: (index + 2) % 3, ArrowRight: (index + 1) % 3 })[event.key];
    buttons[next].focus();
    buttons[next].click();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !$('usageWindow').open) {
      if (!$('tokenMenu').hidden) setTokenMenu(false, true);
      else if (state.open) closePanel();
    }
    const object = event.target.closest('[data-object]');
    if (object && ['Enter', ' '].includes(event.key)) { event.preventDefault(); select(object, true); }
  });
  Object.entries(panels).forEach(([panel, trigger]) => {
    $(trigger).onclick = () => {
      if (state.open === panel) closePanel();
      else if (panel === 'sourceWindow') openSource(objects.get(state.selection).evidence[0], state.open);
      else setPanel(panel);
    };
  });
  $('question').addEventListener('input', updateContext);
  $('copyContext').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('contextPreview').textContent);
      $('copyStatus').value = '已复制';
    } catch { $('copyStatus').value = '复制失败，可下载 JSON'; }
  };
  $('exportContext').onclick = () => {
    const url = URL.createObjectURL(new Blob([$('contextPreview').textContent], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mla-' + state.selection + '-token-' + state.token + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  $('repoLink').href = graph.repository + '/tree/' + graph.revision + '/' + graph.directory;
  $('auditToggle').setAttribute('aria-label', '地址核查');
  $('auditToggle').dataset.tip = '对照两种布局的 Cache 写入地址';
  $('minus').onclick = () => zoom(1 / 1.22);
  $('plus').onclick = () => zoom(1.22);
  $('fit').onclick = () => { cameras.set(state.view, fitted()); applyCamera(); };
  $('canvas').addEventListener('wheel', event => {
    event.preventDefault();
    zoom(Math.exp(-event.deltaY * .0014), event.clientX, event.clientY);
  }, { passive: false });
  window.addEventListener('resize', () => {
    for (const [view, value] of cameras) if (value.fitted) cameras.delete(view);
    applyCamera();
  });

  function drag(element, start, move, end) {
    let gesture;
    element.addEventListener('pointerdown', event => {
      if (event.button !== 0 || event.target.closest('button, a, [data-object]')) return;
      gesture = start(event);
      element.setPointerCapture(event.pointerId);
    });
    element.addEventListener('pointermove', event => { if (gesture) move(event, gesture); });
    element.addEventListener('lostpointercapture', () => { if (gesture) end?.(); gesture = null; });
  }
  drag($('canvas'), event => {
    $('canvas').classList.add('dragging');
    return { startX: event.clientX, startY: event.clientY, ...camera() };
  }, (event, initial) => {
    Object.assign(camera(), { x: initial.x + event.clientX - initial.startX, y: initial.y + event.clientY - initial.startY, fitted: false });
    applyCamera();
  }, () => $('canvas').classList.remove('dragging'));
  Object.keys(panels).forEach(id => {
    const panel = $(id);
    drag(panel.querySelector('.panel-head'), event => ({ x: event.clientX, y: event.clientY, bounds: panel.getBoundingClientRect() }),
      (event, initial) => {
        panel.style.right = 'auto';
        panel.style.left = Math.max(8, Math.min(innerWidth - initial.bounds.width - 8,
          initial.bounds.left + event.clientX - initial.x)) + 'px';
        panel.style.top = Math.max(8, Math.min(innerHeight - initial.bounds.height - 8,
          initial.bounds.top + event.clientY - initial.y)) + 'px';
      });
  });
  render();
})();
