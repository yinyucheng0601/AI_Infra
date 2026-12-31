window.AtlasUI = window.AtlasUI || {};
(() => {
  // Preserve distinct compact handoff pills and standard inspector tags.
  const variants = {
    handoff: 'td-dev-pill',
    chip: 'chip-tag ui-tag',
    sram: 'sram-pill ui-tag',
    metric: 'ui-tag diag-metric',
    evidence: 'ui-tag diag-ev-tag',
    artifact: 'artifact-status-pill',
    shard: 'sw-l3-shard-chip'
  };
  const entities = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};
  // Counts inside existing toolbar buttons keep their node and native visibility.
  window.AtlasUI.updateStatusTag = function updateStatusTag(node, text, {hidden, error} = {}) {
    node.textContent = String(text ?? '');
    if (hidden != null) node.hidden = Boolean(hidden);
    if (error != null) node.classList.toggle('is-error', Boolean(error));
  };
  window.AtlasUI.statusTag = function statusTag(text, {kind, tone = ''}) {
    if (!Object.hasOwn(variants, kind)) throw new TypeError('Unknown status tag variant');
    const suffix = /^[a-z][\w-]*$/i.test(tone) ? ' ' + (tone === 'compute' ? tone : 'is-' + tone) : '';
    const label = String(text ?? '').replace(/[&<>"']/g, char => entities[char]);
    return '<span class="' + variants[kind] + suffix + '">' + label + '</span>';
  };
})();
