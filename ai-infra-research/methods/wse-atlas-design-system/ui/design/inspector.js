// HTML slots accept the view's existing escaped templates. No raw data in slots.
window.AtlasUI = window.AtlasUI || {};
window.AtlasUI.renderInspector = function renderInspector(panel, {
  titleHTML, closeId, closeTitle, onClose, badgeHTML = '', bodyClass = '', bodyHTML
}) {
  const heading = document.createElement('div');
  heading.className = 'panel-head';
  heading.innerHTML = '<h3>' + titleHTML + '</h3>';
  const actions = badgeHTML ? document.createElement('div') : heading;
  if (badgeHTML) {
    actions.className = 'inspector-actions';
    actions.innerHTML = badgeHTML;
    heading.append(actions);
  }
  const close = document.createElement('button');
  close.id = closeId;
  if (closeTitle) close.title = closeTitle;
  AtlasUI.mountButton(close, {variant:'close', onClick:onClose});
  actions.append(close);
  const body = document.createElement('div');
  body.className = bodyClass ? 'panel-body ' + bodyClass : 'panel-body';
  body.innerHTML = bodyHTML;
  panel.replaceChildren(heading, body);
};


// Text-only rows. Formatting, units and any interactive slots belong to the host.
window.AtlasUI.renderKeyValue = function renderKeyValue(rows) {
  const escape = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  return '<dl class="kv-list">' + rows.map(([term, value]) =>
    '<dt>' + escape(term) + '</dt><dd>' + escape(value) + '</dd>'
  ).join('') + '</dl>';
};
