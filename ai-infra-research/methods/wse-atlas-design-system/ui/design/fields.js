// The element remains the source of truth for values, native validation and autofill.
(function (ui) {
  const bindings = new WeakMap();
  function mount(field, events) {
    bindings.get(field)?.abort();
    const group = new AbortController();
    bindings.set(field, group);
    for (const [name, listener] of Object.entries(events)) {
      if (listener) field.addEventListener(name, listener, {signal: group.signal});
    }
    return {destroy: () => group.abort(), focus: options => field.focus(options)};
  }
  ui.mountInput = (field, {onInput, onKeyDown, onFocus} = {}) =>
    mount(field, {input:onInput, keydown:onKeyDown, focus:onFocus});
  ui.mountSelect = (field, onChange) => mount(field, {
    change: event => onChange(field.value, event)
  });

  // Read only on submit. Keep coercion and trimming in the calling form.
  ui.readFields = (form, attribute, read = field => field.value) =>
    Object.fromEntries(Array.from(form.querySelectorAll('[' + attribute + ']'),
      field => [field.getAttribute(attribute), read(field)]));
})(window.AtlasUI = window.AtlasUI || {});


// Keep the value and the selection on the native text control.
window.AtlasUI.mountComposer = function mountComposer(field, {submit, dismiss, onText}) {
  return window.AtlasUI.mountInput(field, {
    onKeyDown(event) {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        submit();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        dismiss();
      }
    },
    onInput() { onText(field.value); }
  });
};

window.AtlasUI.mountFileUpload = function mountFileUpload(zone, {inputs, onDrop}) {
  const group = new AbortController();
  const listen = (el, type, fn) => el.addEventListener(type, fn, {signal:group.signal});
  const leave = () => zone.classList.remove('is-dragover');
  listen(zone, 'dragover', event => {
    event.preventDefault();
    zone.classList.add('is-dragover');
  });
  listen(zone, 'dragleave', leave);
  listen(zone, 'drop', event => {
    event.preventDefault();
    leave();
    const data = event.dataTransfer;
    const entries = [...data.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
    onDrop(data.files, entries);
  });
  for (const [input, receive] of inputs) {
    listen(input, 'change', () => {
      receive(input.files);
      input.value = '';
    });
  }
  return {destroy() { group.abort(); leave(); }};
};

window.AtlasUI.fileSlot = function fileSlot({title, origin, detail, state, status}) {
  const text = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const source = origin == null ? '' : `<span class="artifact-origin">${text(origin)}</span>`;
  const badge = window.AtlasUI.statusTag(status, {kind:'artifact', tone:state.replace(/^is-/, '')});
  return `<div class="artifact-slot ${state}"><div class="artifact-slot-main">
    <div class="artifact-slot-head"><strong>${text(title)}</strong>${source}</div>
    <div class="artifact-slot-desc">${text(detail)}</div>
  </div>${badge}</div>`;
};

// Preserve strict selection and let the native select handle keyboard and form behavior.
window.AtlasUI.renderOptions = function renderOptions(options, current) {
  return options.map(([id, label]) => {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = label;
    option.defaultSelected = id === current;
    return option.outerHTML;
  }).join('');
};
