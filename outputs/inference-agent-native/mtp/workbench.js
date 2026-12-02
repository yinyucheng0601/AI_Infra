'use strict';

const $ = id => document.getElementById(id);
const evidence = JSON.parse($('evidence').textContent);
const historyById = new Map(evidence.history.map(run => [run.id, run]));
const state = { mode: 'canonical', index: 48, side: 'ar', token: 3831, check: 'ar-repeat' };
const view = { x: 0, y: 0, scale: 1, fitted: 1 };
const missing = [
  ['specStepId', '验证窗口 ID'],
  ['draftTokenIds', '草稿 Token ID'],
  ['acceptedCount', '接受长度'],
  ['committedSuffix', '实际提交窗口']
];
const sides = { ar: 'AR · S=1', target: 'MTP 主模型 · S=2' };
const escaped = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const text = (x, y, label, size, kind = '', anchor = 'start') =>
  `<text x="${x}" y="${y}" class="${kind}" font-size="${size}" text-anchor="${anchor}" dominant-baseline="middle">${escaped(label)}</text>`;
const rect = (x, y, width, height, kind, radius = 3) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" class="${kind}"/>`;
const sourceLink = (id, label) => `<a href="${evidence.source[id]}" target="_blank" rel="noopener" data-tip="打开 ${escaped(label)}">${escaped(label)} ↗</a>`;
const run = () => historyById.get(state.mode);
const comparison = () => run()?.firstDiff === state.index ? run().top : null;
const baseline = () => evidence.retest.checks.find(item => item.id === state.check);
const counts = run => Array.from({ length: run.firstDiff + 1 }, (_, index) => index);
let width = 1120;
const height = 568;
let navigation;
let drag;
let tipTarget;

const officialMarkers = new DOMParser().parseFromString(VisualSystem.wrap(''), 'image/svg+xml');
$('markers').append(document.importNode(officialMarkers.querySelector('#map'), true));
$('markers').insertAdjacentHTML('beforeend', `<pattern id="uncollected" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M-1 1L1 -1M0 5L5 0M4 6L6 4" stroke="#474747" stroke-width="1"/></pattern>`);

function layout() {
  const compact = width < 800;
  return { compact, left: compact ? 150 : 182, right: width - 22 };
}

function renderTapes(record) {
  const { compact, left, right } = layout();
  const step = (right - left) / (record.firstDiff + 1);
  const center = left + step * (state.index + .5);
  const split = left + step * (record.firstDiff + .5);
  const rows = [
    ['AR 输出', 'S=1', record.top?.ar[0][0]],
    ['MTP 草稿', 'K=1', null],
    ['MTP 目标验证', 'row 0', record.top?.target[0][0]],
    ['MTP 接受', '长度', null],
    ['MTP 提交', 'Serving', record.top?.target[0][0]]
  ];
  const rowY = index => 104 + index * 24;
  let body = text(0, 18, '生成 Token 序列', compact ? 22 : 21);
  body += text(0, 45, record.label + ' · 2026-08-15', 13, 'muted mono');
  body += text(left, 24, `[0, ${record.firstDiff})  提交序列一致`, 13, 'muted mono');
  body += text(right, 24, `首个分叉 #${record.firstDiff}`, 14, 'diff-text mono', 'end');
  body += text(left, 52, '0', 12, 'dim mono');
  for (let index = 8; index < record.firstDiff - 2; index += 8) {
    body += text(left + step * (index + .5), 52, index, 12, 'dim mono', 'middle');
  }
  body += text(right, 52, record.firstDiff, 12, 'diff-text mono', 'end');
  body += `<path class="index-rule" d="M${center} 79V214"/>`;
  rows.forEach(([label, detail, value], index) => {
    const y = rowY(index);
    const prefixCompared = index === 0 || index === rows.length - 1;
    body += text(0, y + 7, label, 14);
    body += text(left - 14, y + 7, detail, 11, 'dim mono', 'end');
    body += rect(left, y, prefixCompared ? step * record.firstDiff : right - left, 14, prefixCompared ? 'band' : 'tape-empty', 2);
    if (prefixCompared || value !== null) {
      body += rect(split - step / 2 + .5, y, step - 1, 14, 'tape-mark', 2);
    }
  });
  body += `<path class="rule" d="M0 229H${right}"/>`;
  return body;
}

function renderRanks(record) {
  const { compact, right } = layout();
  const titleSize = compact ? 24 : 27;
  const selectedFirst = record.firstDiff === state.index;
  let body = text(0, 268, `#${state.index}`, titleSize, 'mono');
  const headingX = compact ? 76 : 88;
  if (!comparison()) {
    body += text(headingX, 268, selectedFirst ? '首个分叉位置' : '提交序列一致', titleSize);
    body += text(0, 310, selectedFirst ? '该运行记录未公开此位置的候选 Token 和 logits。' : '记录确认了这段提交序列一致。', compact ? 17 : 15, 'muted');
    body += text(0, 336, selectedFirst ? '在修正发布后的记录中，索引 48 有 Top-4 对照。' : '此位置的 Token ID 与 Top-4 未公开。', compact ? 17 : 15, 'muted');
    body += rect(0, 370, right, 116, 'tape-empty', 8);
    body += text(right / 2, 428, '当前索引 · 缺少候选分数', 16, '', 'middle');
    return body;
  }

  body += text(headingX, 268, '同一前缀，Top‑1 换位', titleSize);
  body += text(right, 268, '48 个已提交 Token 一致', 13, 'muted mono', 'end');
  const top = comparison();
  const cardWidth = compact ? 174 : 284;
  const leftCard = compact ? 16 : 104;
  const rightCard = right - leftCard - cardWidth;
  const y = rank => 346 + rank * 43;
  const centerY = rank => y(rank) + 18;
  body += text(leftCard, 321, sides.ar, 16);
  body += text(rightCard, 321, sides.target, 16);
  body += text(leftCard + cardWidth, 321, 'LOGIT', 10, 'dim mono', 'end');
  body += text(rightCard + cardWidth, 321, 'LOGIT', 10, 'dim mono', 'end');
  const targetRanks = new Map(top.target.map(([id], rank) => [id, rank]));
  top.ar.forEach(([id], rank) => {
    if (!targetRanks.has(id)) return;
    const targetRank = targetRanks.get(id);
    const x1 = leftCard + cardWidth;
    const x2 = rightCard;
    body += `<g class="rank-match ${rank === 0 || targetRank === 0 ? 'first' : ''}" data-link="${id}"><path data-relation="mapping" d="M${x1} ${centerY(rank)} L${x2} ${centerY(targetRank)}" fill="none" stroke="#aaa" stroke-width="1.5" stroke-dasharray="2 5" marker-end="url(#map)"/></g>`;
  });
  for (const [side, x] of [['ar', leftCard], ['target', rightCard]]) {
    top[side].forEach(([id, value], rank) => {
      const label = `${sides[side]}，第 ${rank + 1} 名，Token ${id}，logit ${value.toFixed(6)}`;
      body += `<g data-token="${id}" data-side="${side}" role="button" tabindex="0" aria-label="${escaped(label)}" data-tip="${escaped(label)}">`;
      body += rect(x, y(rank), cardWidth, 36, 'rank-cell' + (rank === 0 ? ' winner' : ''), 4);
      body += text(x + 13, centerY(rank), String(rank + 1).padStart(2, '0'), 11, 'rank-value mono');
      body += text(x + 43, centerY(rank), id, compact ? 16 : 19, 'rank-id mono');
      body += text(x + cardWidth - 12, centerY(rank), value.toFixed(compact ? 3 : 6), compact ? 13 : 15, 'rank-value mono', 'end');
      body += '</g>';
    });
  }
  body += text(right / 2, 535, '虚线连接相同 Token ID', 12, 'muted', 'middle');
  return body;
}

function renderRetest() {
  const { compact, right } = layout();
  const rowTop = 163;
  const rowPitch = 61;
  const titleWidth = compact ? 196 : 360;
  const tokensX = titleWidth + 12;
  const answerX = compact ? 423 : 790;
  let body = text(0, 51, '同路径重复基线', 27);
  body += text(0, 84, '2026-08-24 · A2/A3 · K=1 · 串行运行', 14, 'muted mono');
  body += text(12, 142, '比较对象', 14, 'muted');
  body += text(tokensX + 12, 142, '逐 Token 对照', 14, 'muted');
  body += text(answerX + 12, 142, '核心答案', 14, 'muted');
  evidence.retest.checks.forEach((item, index) => {
    const y = rowTop + index * rowPitch + (index > 2 ? 14 : 0);
    const label = `${item.label} · ${item.path} · ${item.detail}`;
    body += `<g data-check="${item.id}" role="button" tabindex="0" aria-label="${escaped(label)}" aria-pressed="${item.id === state.check}" data-tip="${escaped(label)}">`;
    body += rect(0, y, titleWidth, 48, 'check-title', 4);
    body += text(12, y + 24, item.label, 16, 'check-name');
    body += text(titleWidth - 12, y + 24, item.path, 12, 'check-name mono', 'end');
    body += rect(tokensX, y, answerX - tokensX - 12, 48, `check-sequence ${item.tokens}`, 4);
    body += text(tokensX + 12, y + 24, item.tokens === 'equal' ? '一致 · 24 Token' : '序列有差异', 15, item.tokens === 'equal' ? '' : 'diff-text');
    body += rect(answerX, y, right - answerX, 48, item.answer ? 'check-answer' : 'tape-empty', 4);
    body += text(answerX + 12, y + 24, item.answer ?? '未单列', 15, item.answer ? 'skill mono' : 'muted');
    body += '</g>';
  });
  body += `<path class="rule" d="M0 350H${right}"/>`;
  body += text(0, 527, '同一路径内也出现序列差异。精确 A/B 需要可重复的 AR 基线。', compact ? 15 : 16, 'muted');
  return body;
}

function syncHighlight(peek = null) {
  for (const node of $('scene').querySelectorAll('[data-token]')) {
    const id = +node.dataset.token;
    const selected = id === state.token && node.dataset.side === state.side;
    node.setAttribute('aria-pressed', selected);
    node.classList.toggle('related', id === state.token && !selected);
    node.classList.toggle('peek', id === peek && id !== state.token);
  }
  for (const node of $('scene').querySelectorAll('[data-link]')) {
    node.classList.toggle('related', +node.dataset.link === state.token);
    node.classList.toggle('peek', +node.dataset.link === peek);
  }
}

function renderScene() {
  const record = run();
  $('scene').innerHTML = record ? renderTapes(record) + renderRanks(record) : renderRetest();
  syncHighlight();
  if (!record) return;
  navigation.update({ index: state.index });
  for (const [index, button] of [...$('sequence').querySelectorAll('button')].entries()) {
    button.tabIndex = index === state.index ? 0 : -1;
  }
}

function mountNavigation() {
  navigation?.destroy();
  const record = run();
  const { left, right } = layout();
  $('sequence-host').hidden = !record;
  if (!record) return;
  Object.assign($('sequence-host').style, { left: left + 'px', top: '63px', width: right - left + 'px' });
  navigation = SequenceNavigation.mount($('sequence'), {
    items: counts(record).map(index => ({
      label: `生成 Token #${index}`,
      detail: index === record.firstDiff ? '首个分叉' : '两条路径的提交序列一致',
      alert: index === record.firstDiff
    })),
    onSelect: index => selectIndex(index),
    onFocus: index => { selectIndex(index); openPanel('inspector'); }
  });
  for (const button of $('sequence').querySelectorAll('button')) {
    button.dataset.tip = button.getAttribute('aria-label');
    button.removeAttribute('title');
  }
}

function selectIndex(index) {
  state.index = index;
  state.side = 'ar';
  state.token = comparison()?.ar[0][0] ?? null;
  closeTip();
  renderScene();
  renderInspector();
}

function switchMode(mode) {
  if (mode === state.mode) return;
  state.mode = mode;
  for (const button of $('modes').querySelectorAll('[data-mode]')) {
    button.setAttribute('aria-pressed', button.dataset.mode === mode);
  }
  $('locate').hidden = mode === 'retest';
  $('legend').innerHTML = run()
    ? '<span><i></i>前缀一致</span><span><i class="diff"></i>首个分叉</span><span><i class="gap"></i>字段未公开</span>'
    : '<span><i class="diff"></i>逐 Token 有差异</span><span><i class="gap"></i>结果未单列</span>';
  mountNavigation();
  if (run()) selectIndex(run().firstDiff);
  else { renderScene(); renderInspector(); }
}

function candidateReadouts() {
  const top = comparison();
  if (!top || state.token == null) return [];
  return Object.entries(top).map(([side, values]) => {
    const rank = values.findIndex(([id]) => id === state.token);
    return rank === -1 ? { side, rank: null, logit: null } : { side, rank: rank + 1, logit: values[rank][1] };
  });
}

function handoff() {
  const record = run();
  if (!record) {
    const check = baseline();
    return {
      scope: { id: evidence.retest.id, task: evidence.retest.task, serving: evidence.retest.serving, lib: evidence.retest.lib },
      object: { id: check.id, path: check.path, tokenSequence: check.tokens, answer: check.answer },
      evidence: evidence.source.retest,
      question: '固定请求与运行配置，重复执行 AR，确认基线逐 Token 可重复后，再进行 AR 与 K=1 MTP 的严格对照。',
      inputsNeeded: ['requestConfiguration', 'samePathRepeatedTokenIds', 'deterministicTargetReduction']
    };
  }
  const config = evidence.scope;
  const atDiff = state.index === record.firstDiff;
  return {
    scope: { id: record.id, task: record.task, serving: config.serving, lib: config.lib },
    config,
    object: {
      id: `generated-token:${state.index}`, index: state.index, indexBase: evidence.indexBase,
      tokenId: state.token, selectedLane: state.token === null ? null : state.side
    },
    firstReportedDifference: record.firstDiff,
    reportedWinner: comparison() ? { ar: comparison().ar[0][0], target: comparison().target[0][0] } : null,
    candidate: candidateReadouts(),
    evidence: evidence.source[record.source],
    question: !atDiff
      ? '补采这个位置的提交 Token ID 与对应验证窗口，核对两条路径的前缀相等。'
      : record.top
        ? '固定 row 0 与已提交历史，只改变 S=2 的 row 1 草稿，复测 row 0 logits。同步记录接受长度与实际提交窗口。'
        : '重放该位置的 MTP 验证，核对 accepted_count、sampled_ids 与实际发布窗口，定位提交序列为何开始分叉。',
    inputsNeeded: [...missing.map(([key]) => key), ...(!comparison() ? ['topKLogits'] : [])]
  };
}

function renderInspector() {
  const payload = handoff();
  const record = run();
  const rows = values => '<dl>' + values.map(([label, value]) => `<dt>${escaped(label)}</dt><dd>${escaped(value)}</dd>`).join('') + '</dl>';
  const callout = comparison()
    ? '<p>在相同的已提交前缀上，两条路径的主模型 Top‑1 已不同。</p>'
    : state.index === record?.firstDiff
      ? '<p>记录给出首个分叉位置，窗口与 logits 待补采。</p>'
      : '<p>此索引位于报告的一致前缀内。</p>';
  const detail = record
    ? `<h3>#${state.index}${state.token !== null ? ' · Token ' + state.token : ''}</h3>${callout}
       ${candidateReadouts().length ? rows(candidateReadouts().map(item => [sides[item.side], item.rank === null ? 'Top‑4 之外' : `#${item.rank} · ${item.logit.toFixed(6)}`])) : ''}
       ${rows([['Serving', evidence.scope.serving.slice(0, 12)], ['Lib', evidence.scope.lib.slice(0, 12)]])}
       <p>待补采 · ${missing.map(([, value]) => value).join('、')}</p>
       ${sourceLink(record.source, 'Issue #161 原始记录')}`
    : `<h3>${escaped(baseline().label)}</h3><p>${escaped(baseline().detail)}</p>
       ${rows([['比较路径', baseline().path], ['Serving', evidence.retest.serving.slice(0, 12)], ['Lib', evidence.retest.lib.slice(0, 12)]])}
       ${sourceLink('retest', '2026-08-24 真机复测记录')}`;
  $('readouts').innerHTML = detail;
  $('question').textContent = payload.question;
  $('payload').textContent = JSON.stringify(payload, null, 2);
  $('copy-status').textContent = '';
}

const toggles = { inspector: 'evidenceToggle', info: 'infoToggle' };
let panelReturnFocus;
function openPanel(id, opener = document.activeElement) {
  for (const [name, toggle] of Object.entries(toggles)) {
    $(name).hidden = name !== id;
    $(toggle).setAttribute('aria-expanded', String(name === id));
  }
  panelReturnFocus = opener;
}
function closePanel(id) {
  $(id).hidden = true;
  $(toggles[id]).setAttribute('aria-expanded', 'false');
  closeTip();
  if ($(id).contains(document.activeElement)) {
    const target = panelReturnFocus?.isConnected ? panelReturnFocus : $(toggles[id]);
    target.focus();
  }
}

function transform() {
  $('world').style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
  $('zoom').textContent = Math.round(view.scale / view.fitted * 100) + '%';
}

function fit() {
  const narrow = innerWidth < 740;
  const nextWidth = narrow ? 620 : 1120;
  if (nextWidth !== width) {
    width = nextWidth;
    mountNavigation();
    renderScene();
  }
  const top = innerWidth <= 860 ? 164 : 133;
  const bottom = innerWidth <= 860 ? 116 : 78;
  const available = Math.max(260, innerHeight - top - bottom);
  const margin = innerWidth <= 860 ? 18 : 58;
  view.fitted = Math.min((innerWidth - 2 * margin) / width, available / height, 1.26);
  view.scale = view.fitted;
  view.x = (innerWidth - width * view.scale) / 2;
  view.y = top + (available - height * view.scale) / 2;
  Object.assign($('world').style, { width: width + 'px', height: height + 'px' });
  $('diagram').setAttribute('viewBox', `0 0 ${width} ${height}`);
  transform();
}

function zoomAt(factor, x = innerWidth / 2, y = innerHeight / 2) {
  const scale = Math.min(view.fitted * 4, Math.max(view.fitted * .48, view.scale * factor));
  view.x = x - (x - view.x) * scale / view.scale;
  view.y = y - (y - view.y) * scale / view.scale;
  view.scale = scale;
  transform();
}

function closeTip() {
  if (tipTarget) tipTarget.removeAttribute('aria-describedby');
  tipTarget = null;
  $('tooltip').hidden = true;
  syncHighlight();
}

function showTip(target) {
  if (!target?.dataset.tip) return;
  if (target === tipTarget) return;
  closeTip();
  const tip = $('tooltip');
  const dialog = target.closest('dialog');
  (dialog ?? document.body).append(tip);
  tipTarget = target;
  target.setAttribute('aria-describedby', 'tooltip');
  tip.hidden = false;
  tip.textContent = target.dataset.tip;
  const anchor = target.getBoundingClientRect();
  const x = anchor.left + (anchor.width - tip.offsetWidth) / 2;
  tip.style.left = Math.max(6, Math.min(innerWidth - tip.offsetWidth - 6, x)) + 'px';
  tip.style.top = (anchor.top > tip.offsetHeight + 14 ? anchor.top - tip.offsetHeight - 7 : anchor.bottom + 7) + 'px';
  if (target.dataset.token) syncHighlight(+target.dataset.token);
}

async function copyText(text, status, fallbackId) {
  try {
    await navigator.clipboard.writeText(text);
    $(status).textContent = '已复制';
  } catch {
    const selection = getSelection();
    const range = document.createRange();
    range.selectNodeContents($(fallbackId));
    selection.removeAllRanges();
    selection.addRange(range);
    $(status).textContent = '内容已选中，可手动复制。';
  }
}

function selectDiagramObject(target) {
  if (target.dataset.check) {
    state.check = target.dataset.check;
    for (const item of $('scene').querySelectorAll('[data-check]')) {
      item.setAttribute('aria-pressed', String(item.dataset.check === state.check));
    }
  } else {
    state.token = +target.dataset.token;
    state.side = target.dataset.side;
    syncHighlight(state.token);
  }
  renderInspector();
  openPanel('inspector', target);
}

$('scene').addEventListener('click', event => {
  const node = event.target.closest('[data-token], [data-check]');
  if (node) selectDiagramObject(node);
});
$('scene').addEventListener('keydown', event => {
  const node = event.target.closest('[data-token], [data-check]');
  if (!node || !['Enter', ' '].includes(event.key)) return;
  event.preventDefault();
  selectDiagramObject(node);
});
$('modes').addEventListener('click', event => {
  const button = event.target.closest('[data-mode]');
  if (button) switchMode(button.dataset.mode);
});
$('modes').addEventListener('keydown', event => {
  if (!['ArrowRight', 'ArrowLeft'].includes(event.key)) return;
  const buttons = [...$('modes').querySelectorAll('button')];
  const index = buttons.indexOf(event.target);
  if (index < 0) return;
  event.preventDefault();
  const delta = event.key === 'ArrowRight' ? 1 : -1;
  const button = buttons[(index + delta + buttons.length) % buttons.length];
  switchMode(button.dataset.mode);
  button.focus();
});
for (const [panel, toggle] of Object.entries(toggles)) {
  $(toggle).addEventListener('click', () => $(panel).hidden ? openPanel(panel, $(toggle)) : closePanel(panel));
  document.querySelector(`[data-close="${panel}"]`).addEventListener('click', () => closePanel(panel));
}
$('locate').addEventListener('click', () => { selectIndex(run().firstDiff); fit(); });
$('next').addEventListener('click', () => {
  openPanel('inspector', $('next'));
  $('handoff').open = true;
  $('handoff').querySelector('summary').focus({ preventScroll: true });
  $('handoff').scrollIntoView({ block: 'nearest' });
});
$('copy').addEventListener('click', () => copyText($('payload').textContent, 'copy-status', 'payload'));
$('copy-prompt').addEventListener('click', () => copyText($('prompt-text').textContent, 'prompt-status', 'prompt-text'));
$('usage').addEventListener('click', () => { closeTip(); $('tutorial').showModal(); });
$('tutorial-close').addEventListener('click', () => $('tutorial').close());
$('tutorial').addEventListener('close', closeTip);
$('fit').addEventListener('click', fit);
$('plus').addEventListener('click', () => zoomAt(1.22));
$('minus').addEventListener('click', () => zoomAt(1 / 1.22));
$('info-links').innerHTML = [
  sourceLink('issue', 'Issue #161 原始记录'),
  sourceLink('correction', '重复性更正'),
  sourceLink('retest', '固定版本复测')
].map(link => '<p>' + link + '</p>').join('');

const canvas = $('canvas');
canvas.addEventListener('wheel', event => {
  event.preventDefault();
  closeTip();
  zoomAt(Math.exp(-Math.max(-110, Math.min(110, event.deltaY)) * .004), event.clientX, event.clientY);
}, { passive: false });
canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || event.target.closest('button, [role="button"]')) return;
  closeTip();
  drag = { pointer: event.pointerId, dx: event.clientX - view.x, dy: event.clientY - view.y };
  canvas.setPointerCapture(event.pointerId);
  canvas.classList.add('dragging');
});
canvas.addEventListener('pointermove', event => {
  if (drag?.pointer !== event.pointerId) return;
  view.x = event.clientX - drag.dx;
  view.y = event.clientY - drag.dy;
  transform();
});
canvas.addEventListener('lostpointercapture', () => { drag = null; canvas.classList.remove('dragging'); });

document.addEventListener('pointerover', event => {
  if (event.pointerType !== 'touch') showTip(event.target.closest('[data-tip]'));
});
document.addEventListener('pointerout', event => {
  if (tipTarget && tipTarget.contains(event.target) && !tipTarget.contains(event.relatedTarget)) closeTip();
});
document.addEventListener('focusin', event => showTip(event.target.closest('[data-tip]')));
document.addEventListener('focusout', event => {
  if (tipTarget?.contains(event.target)) closeTip();
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || $('tutorial').open) return;
  if (!$('info').hidden) closePanel('info');
  else if (!$('inspector').hidden) closePanel('inspector');
  else closeTip();
});
window.addEventListener('resize', fit);

const initialMode = state.mode;
state.mode = null;
switchMode(initialMode);
fit();
