// Delegate to the stable menu container as hosts replace results and commands.
(function (ui) {
  ui.mountMenu = function (root, {onSelect, trigger}) {
    const controller = new AbortController();
    const listen = (node, name, handler) =>
      node.addEventListener(name, handler, {signal: controller.signal});
    listen(root, 'click', event => {
      const button = event.target.closest('button');
      if (button && root.contains(button) && !button.disabled) onSelect(button);
    });
    return {
      setOpen: open => ui.setPopoverOpen(root, trigger, open),
      destroy: () => controller.abort()
    };
  };

  ui.mountSearch = function (input, menu, {wrap, render, onSelect}) {
    const results = ui.mountMenu(menu, {
      trigger:input, onSelect:button => onSelect(button, close)
    });
    function close() { results.setOpen(false); }
    function refresh() {
      const term = input.value.trim().toLowerCase();
      menu.replaceChildren();
      if (!term) return close();
      render(term, menu);
      results.setOpen(true);
    }
    const field = ui.mountInput(input, {
      onInput:refresh,
      onFocus:() => { if (input.value.trim()) refresh(); },
      onKeyDown:event => {
        event.stopPropagation();
        if (event.key === 'Escape') { close(); input.blur(); }
        else if (event.key === 'Enter') {
          event.preventDefault();
          if (menu.hidden) refresh();
          menu.querySelector('button')?.click();
        } else if (event.key === 'ArrowDown' && !menu.hidden) {
          event.preventDefault();
          menu.querySelector('button')?.focus();
        }
      }
    });
    function outside(event) { if (!wrap.contains(event.relatedTarget)) close(); }
    wrap.addEventListener('focusout', outside);
    return {close, destroy() {
      wrap.removeEventListener('focusout', outside);
      field.destroy();
      results.destroy();
    }};
  };
})(window.AtlasUI = window.AtlasUI || {});
