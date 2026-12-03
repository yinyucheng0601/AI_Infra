// Focused Device Perf Lane result tag geometry in SVG user units.
globalThis.DevicePerfLaneTag = (() => {
  const namespace = 'http://www.w3.org/2000/svg';
  const colors = Object.freeze({
    tail: '#fd5644', parallel: '#9ef04b', imbalance: '#bca0f3',
    underfill: '#79d4f2', fragmented: '#087cfa', setup: '#f2c45f', bubble: '#33c69a'
  });
  const measure = value => Array.from(value).reduce((width, char) => width + (char.codePointAt(0) > 255 ? 13 : 7.8), 0);
  function truncate(value, limit) {
    if (measure(value) <= limit) return value;
    const chars = Array.from(value);
    while (chars.length && measure(chars.join('') + '…') > limit) chars.pop();
    return chars.length ? chars.join('') + '…' : '';
  }
  function create({label, feature, iconPath, reason = '', maxWidth = 260, onActivate}) {
    const fill = colors[feature];
    if (!fill) throw new RangeError('Unknown Device Perf Lane feature: ' + feature);
    const limit = Math.max(46, Math.min(260, maxWidth));
    const title = truncate(label, limit - 38);
    const detail = truncate(reason, 308);
    const width = Math.ceil(measure(title) + 38);
    const detailWidth = detail ? Math.ceil(measure(detail) + 12) : 0;
    const group = document.createElementNS(namespace, 'g');
    group.classList.add('device-perf-tag');
    group.setAttribute('aria-label', [label, reason].filter(Boolean).join(' · '));
    function append(tag, attrs, content) {
      const element = document.createElementNS(namespace, tag);
      for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
      if (content !== undefined) element.textContent = content;
      group.append(element);
    }
    append('rect', {width, height: 22, rx: 11, fill});
    append('circle', {cx: 12, cy: 11, r: 9, fill: '#111'});
    append('path', {d: iconPath, transform: 'translate(5 4) scale(.5833333333)', fill: 'none',
      stroke: '#fff', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true'});
    append('text', {x: 26, y: 15, fill: '#111', 'font-size': 13,
      'font-family': 'ui-monospace, SFMono-Regular, Consolas, monospace'}, title);
    if (detail) {
      append('rect', {y: 23, width: Math.max(width, detailWidth), height: 20, rx: 3, fill: '#181818', 'fill-opacity': .95});
      append('text', {x: 6, y: 37, fill: '#c8c8c8', 'font-size': 12, 'font-family': 'system-ui, sans-serif'}, detail);
    }
    if (onActivate) {
      group.setAttribute('role', 'button');
      group.setAttribute('tabindex', '0');
      group.addEventListener('click', onActivate);
      group.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onActivate(event);
      });
    }
    return {element: group, width: Math.max(width, detailWidth), height: detail ? 43 : 22};
  }
  return {create, colors};
})();
