window.AtlasUI = window.AtlasUI || {};
// Enhance the original native button. Icon hosts may keep their own artwork and badges.
window.AtlasUI.mountButton = function mountButton(button, {
  mode = 'action', pressed = false, controlled = false, onChange,
  variant = 'host', icon, fullWidth = false, type = button.type, label, name, disabled, onClick
} = {}) {
  if (!['action', 'toggle'].includes(mode)) throw new TypeError('Unknown button mode');
  const classes = {
    primary: fullWidth ? ['primary-btn'] : ['primary-btn', 'ui-action'], secondary: ['secondary-btn', 'ui-action'],
    login: ['primary-btn', 'login-submit'],
    icon: [], back: ['to-back'], attachment: ['ag-mini-btn'],
    assistant: ['ui-assistant'], close: [], host: []
  };
  if (!Object.hasOwn(classes, variant)) throw new TypeError('Unknown button variant');
  if (classes[variant].length) button.classList.add(...classes[variant]);
  // Action, layout and artwork are independent. Existing callers can still use
  // back and attachment. Icon-only controls never submit a surrounding form.
  const iconOnly = ['icon','close','back','attachment'].includes(variant);
  if (iconOnly) {
    button.classList.add('ui-icon-button');
    type = 'button';
    if (variant === 'close') icon = 'close';
    else if (variant === 'back') icon = 'back';
    else if (variant === 'attachment') icon = 'plus';
    name ??= button.getAttribute('aria-label') || button.title || (icon === 'close' ? '关闭' : null);
  }
  function drawIcon(key) {
    const symbol = document.getElementById('ui-' + key);
    if (symbol?.localName !== 'symbol') throw new TypeError('Unknown button icon: ' + key);
    const doc = button.ownerDocument;
    const svg = doc.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.classList.add('ui-icon');
    svg.setAttribute('aria-hidden','true');
    if (doc === document) {
      const use = doc.createElementNS(svg.namespaceURI,'use');
      use.setAttribute('href','#' + symbol.id);
      svg.append(use);
    } else {
      // SVG references cannot resolve the parent sprite across a frame boundary.
      svg.setAttribute('viewBox',symbol.getAttribute('viewBox'));
      for (const shape of symbol.children) svg.append(doc.importNode(shape,true));
    }
    if (['prev','next','back','close'].includes(key)) button.dataset.uiAction = key;
    else if (['prev','next','back'].includes(button.dataset.uiAction)) delete button.dataset.uiAction;
    // Close replaces a legacy text cross. Other icons preserve counters and glass layers.
    if (variant === 'close') {
      svg.setAttribute('viewBox',symbol.getAttribute('viewBox'));
      button.replaceChildren(svg);
    } else {
      const previous = button.querySelector(':scope > svg.ui-icon');
      if (previous) previous.replaceWith(svg);
      else button.prepend(svg);
    }
  }
  button.type = type;
  if (name != null) button.setAttribute('aria-label', name);
  const toggle = mode === 'toggle';
  function update({label, disabled, pressed, icon}) {
    if (iconOnly && icon) drawIcon(variant === 'close' ? 'close' : icon);
    if (toggle && pressed != null) {
      const value = String(Boolean(pressed));
      if (button.getAttribute('aria-pressed') !== value) button.setAttribute('aria-pressed', value);
    }
    if (label != null) {
      if (iconOnly) button.setAttribute('aria-label', label);
      else button.textContent = label;
    }
    if (disabled != null) button.disabled = Boolean(disabled);
  }
  update({label, disabled, pressed, icon});
  if (toggle) {
    button.onclick = () => {
      const next = button.getAttribute('aria-pressed') !== 'true';
      // Controlled hosts render the next value on a replacement node.
      if (!controlled) update({pressed:next});
      onChange?.(next);
    };
  } else if (onClick) button.onclick = onClick;
  return {update, focus: options => button.focus(options)};
};

// Pair the two split-pane actions without changing either host callback.
window.AtlasUI.mountPaneActions = function mountPaneActions(solo, close, {onSolo, onClose}) {
  if (solo) AtlasUI.mountButton(solo, {variant:'icon', icon:'fit', onClick:onSolo});
  if (close) AtlasUI.mountButton(close, {variant:'close', onClick:onClose});
};
