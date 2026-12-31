window.AtlasUI = window.AtlasUI || {};
// Reuse the existing SVG. Additional panes get independent markers, without duplicate IDs.
window.AtlasUI.mountProjectionDial = function mountProjectionDial(template, {id, parent} = {}) {
  const dial = parent ? template.cloneNode(true) : template;
  if (parent) {
    dial.id = id;
    dial.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    parent.append(dial);
  }
  const button = dial.querySelector('.dial-btn');
  const caption = dial.querySelector('.dial-caption');
  const marker = dial.querySelector('g:has(.dial-marker)');
  const paths = dial.querySelectorAll('.dial-cube path');
  const defaultAngle = {iso:-35, front:0, side:90};
  const cube = ['M74 45 99 59 74 74 49 59Z', 'M49 59 74 74 74 103 49 88Z', 'M74 74 99 59 99 88 74 103Z'];
  function update(mode, {flatLabel = 'Front', angle = defaultAngle[mode], title, includeValue = false} = {}) {
    const isoLabel = angle === defaultAngle.iso ? '2.5D' : angle + '°';
    caption.textContent = mode === 'iso' ? isoLabel : mode === 'front' ? flatLabel : 'Side';
    marker.setAttribute('transform', 'rotate(' + angle + ' 74 74)');
    paths.forEach((path, i) => path.setAttribute('d', mode === 'iso' ? cube[i] : 'M49 49H99V99H49Z'));
    if (title) {
      button.title = title;
      button.setAttribute('aria-label', includeValue ? caption.textContent + ' · ' + title : title);
    }
  }
  return { element: dial, button, update };
};
