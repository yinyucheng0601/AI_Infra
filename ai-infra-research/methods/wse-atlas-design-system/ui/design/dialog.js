window.AtlasUI = window.AtlasUI || {};
// The workspace dispatches Escape in priority order. Native dialogs retain
// browser dismissal and focus handling. Custom backdrops opt into focus moves.
window.AtlasUI.mountDialog = function mountDialog(panel, {
  trigger, title, name, closeButtons = [], onDismiss, initialFocus, restoreFocus = false,
  onClose, isolateKeys = false
} = {}) {
  const native = panel instanceof HTMLDialogElement;
  if (title) panel.setAttribute('aria-labelledby', title.id);
  if (name) panel.setAttribute('aria-label', name);
  if (isolateKeys) panel.addEventListener('keydown', event => event.stopPropagation());
  let previous;
  function setOpen(next) {
    const open = Boolean(next);
    trigger?.setAttribute('aria-expanded', String(open));
    if (native) {
      if (open && !panel.open) panel.showModal();
      if (!open && panel.open) panel.close();
      return;
    }
    if (open === !panel.hidden) return;
    if (open && restoreFocus) previous = document.activeElement;
    panel.hidden = !open;
    if (open) initialFocus?.focus({preventScroll:true});
    else {
      if (restoreFocus && previous?.isConnected) previous.focus({preventScroll:true});
      onClose?.();
    }
  }
  if (native) panel.addEventListener('close', () => {
    trigger?.setAttribute('aria-expanded','false');
    onClose?.();
  });
  const dismiss = onDismiss || (() => setOpen(false));
  for (const button of closeButtons) button.onclick = () => dismiss();
  if (!native) panel.addEventListener('click', event => {
    if (event.target === panel) dismiss();
  });
  return {setOpen};
};
