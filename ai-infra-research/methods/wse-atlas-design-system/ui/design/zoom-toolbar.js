// A container can already contain leading actions (e.g. the graph's layer menu).
// Legacy selectors are supplied by adapters; new consumers only need label and onAction.
window.AtlasUI = window.AtlasUI || {};
(() => {
  const mounted = new WeakMap();
  function mountZoomToolbar(container, {label, readout, disabled = [], onAction, ids = {}, dataKeys = {}}) {
    mounted.get(container)?.destroy();
    const ownedClass = !container.classList.contains('ui-zoom');
    container.classList.add('ui-zoom');
    const nodes = new Map();
    function add(key, node, name) {
      if (ids[key]) node.id = ids[key];
      for (const [name, keys] of Object.entries(dataKeys)) {
        if (keys[key]) node.dataset[name] = keys[key];
      }
      node.setAttribute('aria-label', name);
      nodes.set(key, node);
      container.append(node);
      return node;
    }
    function button(action, icon, verb) {
      const node = add(action, document.createElement('button'), verb + label);
      node.title = verb + label;
      AtlasUI.mountButton(node, {variant:'icon', icon, onClick:() => onAction(action)});
    }
    button('out', 'minus', '缩小');
    const output = add('readout', document.createElement('output'), label + '缩放');
    button('in', 'plus', '放大');
    button('fit', 'fit', '适配');

    function update(next) {
      if (next.readout !== undefined) output.textContent = next.readout;
      if (next.disabled) {
        for (const action of ['out', 'in', 'fit']) nodes.get(action).disabled = next.disabled.includes(action);
      }
    }
    function destroy() {
      if (mounted.get(container) !== api) return;
      for (const node of nodes.values()) {
        node.onclick = null;
        node.remove();
      }
      if (ownedClass) container.classList.remove('ui-zoom');
      mounted.delete(container);
    }
    const api = { update, destroy };
    mounted.set(container, api);
    update({ readout, disabled });
    return api;
  }
  window.AtlasUI.mountZoomToolbar = mountZoomToolbar;
})();
