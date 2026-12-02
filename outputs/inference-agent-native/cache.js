const evidence = window.cacheEvidence;
const byId = id => document.getElementById(id);
const selectedByScope = new Map(evidence.scopes.map(scope => [scope.id, evidence.revisions[0].id]));
const actions = new Map();
let scope = evidence.scopes[0];
let actionSequence = 0;

function makeButton(text, tip, onClick) {
  const button = document.createElement('button');
  button.textContent = text;
  button.dataset.tip = tip;
  button.onclick = onClick;
  return button;
}

function currentKey() {
  return scope.id + ':' + selectedByScope.get(scope.id);
}

function renderResult() {
  const action = actions.get(currentKey());
  byId('result').textContent = action?.message ?? '';
}

function render() {
  byId('topology').textContent = scope.topology;
  for (const button of byId('scopes').children) {
    button.setAttribute('aria-pressed', button.dataset.scope === scope.id);
  }
  for (const revision of evidence.revisions) {
    const article = byId(revision.id);
    const run = revision.runs[scope.id];
    article.querySelector('button').setAttribute('aria-pressed', selectedByScope.get(scope.id) === revision.id);
    article.querySelector('strong').textContent = revision.restores ? '报告实际 DDR LOAD' : '本轮未发生 LOAD';
    article.querySelector('.counts').textContent = run.responses + ' 个完成响应 · ' + run.cancels + ' 次主动取消';
    article.querySelector('.recovery').textContent = run.recovery;
  }
  renderResult();
}

for (const item of evidence.scopes) {
  const button = makeButton(item.label, item.topology, () => { scope = item; render(); });
  button.dataset.scope = item.id;
  byId('scopes').append(button);
}
for (const revision of evidence.revisions) {
  const article = document.createElement('article');
  article.id = revision.id;
  const title = document.createElement('h2');
  title.append(makeButton(revision.id + ' · ' + revision.label, '定位该 revision 的验证范围', () => {
    selectedByScope.set(scope.id, revision.id);
    render();
  }));
  const counts = document.createElement('p');
  counts.className = 'counts';
  const recovery = document.createElement('p');
  recovery.className = 'recovery';
  article.append(title, document.createElement('strong'), counts, recovery);
  byId('flow').append(article);
}
byId('source').href = evidence.source;
byId('verify').onclick = () => {
  const key = currentKey();
  const revision = selectedByScope.get(scope.id);
  const topology = scope.topology;
  const actionId = ++actionSequence;
  actions.set(key, {actionId, scope: scope.id, revision, message: '正在核查 ' + revision});
  renderResult();
  setTimeout(() => {
    const action = actions.get(key);
    if (action?.actionId !== actionId) return;
    action.message = topology + ' · ' + revision + '。发布验证待补目标合并 revision 的自然回收、LOAD 与取消链路产物，包含 cache group、owner、page generation 和完成记录。';
    if (key === currentKey()) renderResult();
  }, 450);
};
render();
