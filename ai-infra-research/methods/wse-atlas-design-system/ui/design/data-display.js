// Host supplies measurements and presentation tokens. Never accept raw label HTML.
(function (ui) {
  const text = v => String(v ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const attr = (name,value) => value == null ? '' : ` ${name}="${text(value)}"`;
  const cls = value => attr('class',value);

  ui.renderCrumb = ({label, current, id, level, title, className}) =>
    `<button type="button"${attr('id',id)}${attr('data-hwlv',level)}${cls(className)}${current?' aria-current="location"':''}${attr('title',title)}>${text(label)}</button>`;

  ui.renderMetric = (label,value,{box,tone,key,title,hidden=false,containerKey,inline=false}={}) => {
    if (inline) return `<span${cls(box)}${attr('title',title)}><b>${text(value)}</b> ${text(label)}</span>`;
    return `<div${cls(box)}${attr('data-sw',containerKey)}${hidden?' hidden':''}${attr('title',title)}><span>${text(label)}</span><strong${cls(tone)}${attr('data-sw',key)}>${text(value)}</strong></div>`;
  };

  ui.legendItem = (label,{color,marker,wrapper,value}={}) => {
    const style = color ? attr('style','background:'+color) : '';
    const count = value == null ? '' : ` <b>${text(value)}</b>`;
    return `<span${cls(wrapper)}><i${cls(marker)}${style}></i>${text(label)}${count}</span>`;
  };

  // Denominators, visibility and any minimum widths stay with the measurement.
  ui.barSegment = (percent,{color,className,decimals=1,title,compact=false}={}) => {
    const tag = compact ? 'i' : 'span';
    const style = 'width:'+percent.toFixed(decimals)+'%'+(color?';background:'+color:'');
    return `<${tag}${cls(className)}${attr('style',style)}${attr('title',title)}></${tag}>`;
  };
})(window.AtlasUI = window.AtlasUI || {});

// Reuse the same row templates with host-specific labels and measurements.
window.AtlasUI.renderBreadcrumb = function renderBreadcrumb(items) {
  return items.map(window.AtlasUI.renderCrumb).join('<span class="sep">›</span>');
};
window.AtlasUI.renderMetrics = function renderMetrics(rows, defaults = {}) {
  return rows.map(([label, value, options]) =>
    window.AtlasUI.renderMetric(label, value, {...defaults, ...options})).join('');
};
