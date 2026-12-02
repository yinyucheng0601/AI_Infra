(function(root){
  'use strict';
  const observations = new Set(['query','in','out']);

  function initial(search, count) {
    const params = new URLSearchParams(search);
    const raw = params.get('layer');
    const layer = raw != null && /^\d+$/.test(raw) && Number(raw)<count ? Number(raw) : null;
    return {layer, observation:observations.has(params.get('observation')) ? params.get('observation') : 'query',
      reference:params.get('reference') === 'openpangu-92b'};
  }

  function boundary(layer, observation, count) {
    if (observation === 'root-in') return 0;
    if (observation === 'root-out') return count;
    return layer + (observation === 'in' ? 0 : 1);
  }

  function updateReference(anchor, input, layer, observation) {
    if (!input.reference) return;
    const data = root.LayerAtlasReference;
    const record = data?.layers[layer];
    anchor.hidden = false;
    if (!record) {
      anchor.removeAttribute('href');
      anchor.textContent = 'OpenPanGu 92B · 此层暂无主干结构参考';
      return;
    }
    const entry = '../ai-infra-research/patterns/model-architecture-pangu/index.html';
    anchor.href = entry + '?view=layer&layer=' + layer;
    const tensor = observation === 'query' ? ' · ' + record.query.name : '';
    anchor.textContent = `OpenPanGu 92B 结构参考 · L${layer} · ${record.attention} / ${record.ffn}${tensor} ↗`;
  }

  const api = {initial,boundary,updateReference};
  if (typeof module !== 'undefined') module.exports = api;
  root.LayerAtlasSelection = api;
})(globalThis);
