window.AtlasUI = window.AtlasUI || {};
// Bind the current rows, leaving pressed/current flags and rerendering to the host.
window.AtlasUI.mountOptionList = function mountOptionList(root, {attribute, onChange, verticalKeys = false}) {
  const selector = 'button[' + attribute + ']';
  const buttons = [...root.querySelectorAll(selector)];
  if (onChange) for (const button of buttons) {
    button.onclick = event => {
      if (!button.disabled) onChange(button.getAttribute(attribute), button, event);
    };
  }
  if (verticalKeys) root.onkeydown = event => {
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    const n = buttons.length;
    const next = {ArrowDown:(index+1)%n, ArrowUp:(index+n-1)%n, Home:0, End:n-1}[event.key];
    if (next == null) return;
    event.preventDefault();
    buttons[next].focus();
  };
  return buttons;
};

// One template for text segments. Render first, then bind the host callbacks.
window.AtlasUI.renderSegmentedControl = function renderSegmentedControl({
  label, options, value, variant = 'standard', attribute = 'data-segment', className = ''
}) {
  if (!/^data-[a-z][a-z0-9-]*$/.test(attribute)) throw new TypeError('Invalid segment attribute');
  if (!['standard','secondary'].includes(variant)) throw new TypeError('Unknown segment variant');
  const group = document.createElement('div');
  group.className = (className + ' ui-switch').trim();
  group.dataset.segmentVariant = variant;
  group.setAttribute('role','group');
  group.setAttribute('aria-label',label);
  for (const [id, text] of options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute(attribute, id);
    button.setAttribute('aria-pressed',String(id) === String(value));
    button.textContent = text;
    group.append(button);
  }
  return group.outerHTML;
};

// Controlled selection. The host owns business state, including repeated clicks.
// Secondary tabs point to one host-rendered panel. Global views use ViewSwitcher.
window.AtlasUI.mountSegmentedControl = function mountSegmentedControl(root, {
  mode = 'choice', attribute = 'data-segment', value, onChange, activeClass, panel, arrowKeys = false, verticalKeys = false
}) {
  const tabs = mode === 'tabs';
  if (!tabs && mode !== 'choice') throw new TypeError('Unknown segmented control mode');
  if (tabs) {
    if (!panel?.id) throw new TypeError('Tabs require a panel id');
    root.setAttribute('role', 'tablist');
    panel.setAttribute('role', 'tabpanel');
  }
  const buttons = window.AtlasUI.mountOptionList(root, {attribute, onChange, verticalKeys});
  for (const [index, button] of buttons.entries()) {
    if (tabs) {
      button.id ||= panel.id + '-tab-' + index;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', panel.id);
    }
  }
  function update(next) {
    for (const button of buttons) {
      const active = button.getAttribute(attribute) === String(next);
      button.setAttribute('aria-pressed', String(active));
      if (activeClass) button.classList.toggle(activeClass, active);
      if (tabs) {
        button.setAttribute('aria-selected', String(active));
        if (active) panel.setAttribute('aria-labelledby', button.id);
      }
    }
  }
  // Omit value for views that already render pressed state, including independent overlay flags.
  if (value !== undefined || tabs) update(value);
  // Opt in only when the host does not handle these keys.
  if (tabs && arrowKeys) root.onkeydown = event => {
    const enabled = buttons.filter(b => !b.disabled);
    const i = enabled.indexOf(event.target);
    if (i < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
    const n = enabled.length;
    const index = {ArrowLeft:(i+n-1)%n, ArrowRight:(i+1)%n, Home:0, End:n-1}[event.key];
    if (index == null) return;
    event.preventDefault();
    enabled[index].focus();
  };
  return {update};
};

// The host supplies plain text, stable keys and the current selection.
window.AtlasUI.renderOptionCards = function renderOptionCards({attribute, options, value}) {
  if (!/^data-[a-z][a-z0-9-]*$/.test(attribute)) throw new TypeError('Invalid list attribute');
  return options.map(([id, label, badge]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'item-btn ui-card';
    button.setAttribute(attribute, id);
    button.setAttribute('aria-pressed', id === value);
    button.innerHTML = '<span class="item-btn-top"><span></span>' + AtlasUI.statusTag(badge, {kind:'chip'}) + '</span>';
    button.firstElementChild.firstElementChild.textContent = label;
    return button.outerHTML;
  }).join('');
};
