window.AtlasUI = window.AtlasUI || {};
(() => {
// One visibility lifecycle. Only the existing formatted swimlane template uses HTML.
function tooltipContent(tip) {
  function reveal() { tip.hidden = false; }
  return {
    showText(text) { tip.textContent = text; reveal(); },
    showMarkup(html) { tip.innerHTML = html; reveal(); },
    hide() { tip.hidden = true; }
  };
}
window.AtlasUI.mountTooltip = function mountTooltip(tip, {
  modeGroup, ignore, root = document
}) {
  const {showText, hide} = tooltipContent(tip);
  const events = new AbortController();
  const listen = (name, fn) => root.addEventListener(name, fn, {signal: events.signal});
  tip.setAttribute('role', 'tooltip');
  function modeHelp(btn) {
    tip.classList.add('mode-help');
    showText(btn.dataset.tooltip);
    const r = btn.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, r.left + (r.width - tip.offsetWidth) / 2)) + 'px';
    tip.style.top = r.bottom + 9 + 'px';
  }
  listen('focusin', e => {
    if (e.target.matches(modeGroup + ' button:focus-visible')) modeHelp(e.target);
  });
  listen('focusout', () => { if (tip.classList.contains('mode-help')) hide(); });
  listen('pointerout', e => {
    if (e.target.closest?.(modeGroup) && !e.relatedTarget?.closest?.(modeGroup)) hide();
  });
  listen('pointermove', e => {
    const target = e.target?.closest?.('[data-tooltip]');
    if (target?.matches(modeGroup + ' button')) return modeHelp(target);
    tip.classList.remove('mode-help');
    if (!target || ignore?.(target.dataset.tooltip)) return hide();
    showText(target.dataset.tooltip);
    tip.style.left = Math.min(innerWidth - 310, e.clientX + 14) + 'px';
    tip.style.top = Math.min(innerHeight - 80, e.clientY + 14) + 'px';
  });
  return () => { events.abort(); hide(); };
};

// The host supplies its existing formatted markup. Measure after revealing the tooltip.
window.AtlasUI.createFloatingTip = function createFloatingTip(tip, container) {
  const {showMarkup, hide:hideTip} = tooltipContent(tip);
  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  function showTip(html, cx, cy) {
    if (!container.isConnected || !container.getClientRects().length) return hideTip();
    showMarkup(html);
    const pad = 12, w = tip.offsetWidth, h = tip.offsetHeight;
    let x = cx + 14, y = cy + 14;
    if (x + w > innerWidth - pad) x = cx - w - 14;
    if (y + h > innerHeight - pad) y = cy - h - 14;
    tip.style.left = clamp(x, pad, innerWidth - w - pad) + 'px';
    tip.style.top = clamp(y, pad, innerHeight - h - pad) + 'px';
  }
  return { showTip, hideTip };
};
})();
