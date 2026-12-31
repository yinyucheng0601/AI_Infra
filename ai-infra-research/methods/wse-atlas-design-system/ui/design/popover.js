window.AtlasUI = window.AtlasUI || {};
// Controlled panels keep their state and dismissal policy in their host.
window.AtlasUI.setPopoverOpen = function setPopoverOpen(panel, trigger, open, available = true) {
  trigger?.setAttribute('aria-expanded', String(Boolean(open)));
  if (!panel) return false;
  panel.hidden = !open || !available;
  return Boolean(open && available);
};

// The browser still owns top-layer ordering, light dismissal and Escape.
window.AtlasUI.positionPopover = function positionPopover(panel, trigger, {
  gap, boundary, width, inset, minHeight, bottomInset
}) {
  const r = trigger.getBoundingClientRect();
  let left = r.left;
  if (boundary) {
    const pane = boundary.getBoundingClientRect();
    const w = Math.min(width, pane.width - 2 * inset);
    panel.style.width = w + 'px';
    left = Math.max(pane.left + inset, Math.min(r.left + (r.width - w) / 2, pane.right - w - inset));
    panel.style.maxHeight = Math.max(minHeight, pane.bottom - r.bottom - (gap + bottomInset)) + 'px';
  }
  panel.style.left = left + 'px';
  panel.style.top = r.bottom + gap + 'px';
};
window.AtlasUI.openPopover = function openPopover(panel, trigger, { focusSelector, ...anchor }) {
  window.AtlasUI.positionPopover(panel, trigger, anchor);
  panel.showPopover({source: trigger});
  trigger.setAttribute('aria-expanded', 'true');
  const current = focusSelector && panel.querySelector(focusSelector);
  current?.scrollIntoView({block:'nearest'});
  current?.focus({preventScroll:true});
};

window.AtlasUI.bindPopoverAnchor = function bindPopoverAnchor(panel, trigger, anchor) {
  const position = event => {
    if (event.newState === 'open') window.AtlasUI.positionPopover(panel, trigger, anchor);
  };
  panel.addEventListener('beforetoggle', position);
  return () => panel.removeEventListener('beforetoggle', position);
};
