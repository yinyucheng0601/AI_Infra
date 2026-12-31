// The host decides which panes can open and how a third choice changes the pair.
window.AtlasUI = window.AtlasUI || {};
window.AtlasUI.mountViewSwitcher = function mountViewSwitcher(container, props) {
  let group;
  function update({items, pressed, onToggle, exclusive = false, label = '视角单屏或双屏开关'}) {
    const single = pressed.length === 1;
    const next = document.createElement('div');
    next.className = 'view-toggles';
    next.dataset.liquidGlass = 'control';
    next.setAttribute('role', 'group');
    next.setAttribute('aria-label', label);
    for (const {id, label} of items) {
      const active = pressed.includes(id);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'view-toggle-btn';
      button.dataset.view = id;
      button.setAttribute('aria-pressed', String(active));
      button.title = exclusive ? label : active
        ? (single ? `当前全屏视图：${label}` : `点击关闭「${label}」，另一视图自动全屏`)
        : (single ? `点击分屏打开「${label}」` : `点击将右侧分屏切换为「${label}」`);
      button.innerHTML = `
        <i class="vt-dot" aria-hidden="true"></i>
        <span></span>
        ${!exclusive && !active && single ? '<span class="vt-plus" aria-hidden="true">+</span>' : ''}
      `;
      button.querySelector('span').textContent = label;
      button.onclick = () => {
        if (exclusive) select(id);
        onToggle(id);
      };
      next.append(button);
    }
    // Retain the host's original replacement, focus and glass refresh behavior.
    container.replaceChildren(next);
    group = next;
  }
  function select(id) {
    for (const button of group.querySelectorAll('[data-view]')) {
      button.setAttribute('aria-pressed', String(button.dataset.view === id));
    }
  }
  update(props);
  return { update, select, destroy() { group.remove(); } };
};


// The host controls the allowed split and the per-pane refit strategy.
window.AtlasUI.mountDivider = function mountDivider(div, {min, max, onChange, onCommit, onReset}) {
  const controller = new AbortController();
  const listen = (name, handler) => div.addEventListener(name, handler, {signal: controller.signal});
  let dragging = false;
  listen('pointerdown', event => {
    if (event.button !== 0) return;
    dragging = true;
    div.setPointerCapture(event.pointerId);
    div.classList.add('dragging');
  });
  listen('pointermove', event => {
    if (!dragging) return;
    const pct = Math.round((event.clientX / window.innerWidth) * 100);
    onChange(Math.max(min, Math.min(max, pct)));
  });
  function stop() {
    if (!dragging) return;
    dragging = false;
    div.classList.remove('dragging');
    onCommit();
  }
  listen('pointerup', stop);
  listen('pointercancel', stop);
  listen('dblclick', onReset);
  return {destroy() { controller.abort(); div.classList.remove('dragging'); }};
};
