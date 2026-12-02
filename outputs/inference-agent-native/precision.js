const data = window.precisionCase;
const byId = id => document.getElementById(id);
const checks = data.reported_run.checks;
const selections = { historical: checks[0].id, merged: checks[0].id };
const results = new Map();
const pending = new Set();
let scope = 'merged';
let nextAction = 0;

const percent = ratio => (ratio * 100).toFixed(4).replace(/0+$/, '').replace(/\.$/, '') + '%';
const coordinate = ratio => (ratio / 0.03) * 100;
const keyOf = (scope, id) => scope + ':' + id;
const selected = () => checks.find(check => check.id === selections[scope]);

function render() {
  const check = selected();
  const ratio = check.mismatches / check.elements;
  const revision = scope === 'merged' ? data.merged_head : data.historical_head;
  const key = keyOf(scope, check.id);
  for (const button of document.querySelectorAll('[data-object]')) {
    button.setAttribute('aria-pressed', button.dataset.object === check.id);
  }
  for (const button of document.querySelectorAll('[data-scope]')) {
    button.setAttribute('aria-pressed', button.dataset.scope === scope);
  }
  byId('context').textContent = revision + ' · rank 1 · active rows [0, 72)';
  byId('context').className = 'mono';
  byId('track').innerHTML = `<div class="observed" style="width:${coordinate(ratio)}%"></div>
    <span class="marker" style="left:${coordinate(check.old_budget)}%"></span>
    <span class="marker merged" style="left:${coordinate(check.merged_budget)}%"></span>`;
  const metrics = `旧 CI 报告 ${check.mismatches}/${check.elements}（${percent(ratio)}） · 原预算 ${percent(check.old_budget)} · 合并预算 ${percent(check.merged_budget)}`;
  byId('track').setAttribute('aria-label', metrics);
  byId('metrics').textContent = metrics;
  byId('result').textContent = pending.has(key) ? '正在核查 ' + check.id : (results.get(key)?.message ?? '');
}

function startAction(type) {
  const check = selected();
  const origin = scope;
  const key = keyOf(origin, check.id);
  const actionId = ++nextAction;
  pending.add(key);
  const context = {actionId, objectId: check.id, scope: origin,
    revision: origin === 'merged' ? data.merged_head : data.historical_head,
    runId: data.reported_run.job};
  results.set(key, context);
  render();
  setTimeout(() => {
    if (results.get(key)?.actionId !== actionId) return;
    pending.delete(key);
    const ratio = check.mismatches / check.elements;
    if (type === 'verify') {
      context.message = `旧计数按原预算${ratio > check.old_budget ? '超限' : '达标'}，按合并预算${ratio > check.merged_budget ? '超限' : '达标'}。同输入设备复核待补固定输入、设备输出及合并 revision 的运行产物。`;
    } else if (origin === 'merged') {
      context.message = `合并 diff 将 ${check.id} 的异常比例预算从 ${percent(check.old_budget)} 调至 ${percent(check.merged_budget)}。逐元素容差保持 atol=0.01、rtol=1/128。`;
    } else {
      context.message = 'Issue 报告该历史 head 以设备中间值构造下游参考。历史 diff 和对应的 CI 原日志待核查。';
    }
    if (key === keyOf(scope, selected().id)) render();
  }, 450);
}

for (const check of checks) {
  const button = document.createElement('button');
  button.textContent = check.id;
  button.dataset.tip = '定位 ' + check.id + ' 的检查记录';
  button.dataset.object = check.id;
  button.onclick = () => { selections[scope] = check.id; render(); };
  byId('outputs').append(button);
}
for (const button of document.querySelectorAll('[data-scope]')) {
  button.onclick = () => { scope = button.dataset.scope; render(); };
}
for (const [label, href] of [
  ['Issue #1680', data.reported_run.source],
  ['PR #1678 合并 diff', data.merged_source + '/files'],
  ['旧 CI job', 'https://github.com/hw-native-sys/pypto-lib/actions/runs/41766889722/job/' + data.reported_run.job],
]) {
  const link = document.createElement('a');
  link.href = href;
  link.textContent = label;
  link.dataset.tip = '打开 GitHub 原始记录';
  byId('sources').append(link, '　');
}
byId('start').onclick = () => {
  byId('workspace').hidden = false;
  byId('start').hidden = true;
  render();
  byId('outputs').querySelector('button').focus();
};
byId('inspect').onclick = () => startAction('inspect');
byId('verify').onclick = () => startAction('verify');
