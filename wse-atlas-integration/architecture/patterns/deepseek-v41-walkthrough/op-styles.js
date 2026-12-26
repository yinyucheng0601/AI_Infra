// V4.1 walkthrough variants of the formal OP glyph. The original glyph provides
// the icon, sizing, theme fill and label, including for operators inside insets.
(function (root) {
  'use strict';
  const ns = 'http://www.w3.org/2000/svg';
  const roles = {
    linear:'transform', matmul:'transform', conv:'transform',
    norm:'normalize', softmax:'normalize', rope:'position',
    reduce:'aggregate', attention:'aggregate', mix:'aggregate', compress:'aggregate',
    topk:'choice', sample:'choice', router:'choice', cache:'state'
  };
  const measure = document.createElement('canvas').getContext('2d');

  function isProjection(category, name) {
    return category === 'linear' || (category === 'conv' && name === 'Patch Projection');
  }
  const inset = height => height * 27 / 48;
  function sideInset(node) {
    return node.kind === 'op' && isProjection(PtoV41Decorate.categoryOf(node),node.operationName)
      ? inset(node.height) / 2 : 0;
  }
  function centerLabel(label, width, height, available) {
    const x = width / 2;
    label.setAttribute('x',x);
    const size = Number(label.getAttribute('font-size'));
    measure.font = '500 '+size+'px '+getComputedStyle(document.documentElement).getPropertyValue('--font-sans');
    const title = label.textContent;
    if (measure.measureText(title).width <= available) return;
    const lines = [''];
    for (const word of title.split(/\s+/)) {
      const last = lines.length-1;
      const next = lines[last] ? lines[last]+' '+word : word;
      if (lines[last] && measure.measureText(next).width > available) lines.push(word);
      else lines[last] = next;
    }
    label.replaceChildren();
    lines.forEach((line,i)=>{
      const span=document.createElementNS(ns,'tspan');
      span.setAttribute('x',x);
      span.setAttribute('y',height/2+(i-(lines.length-1)/2)*(size+2));
      span.textContent=line;label.append(span);
    });
  }
  function shapeProjection(glyph, badge, icon) {
    const surface=glyph.querySelector('[data-op-surface="capsule"]');
    const w=Number(surface.getAttribute('width')), h=Number(surface.getAttribute('height'));
    const slant=inset(h), radius=4, side=Math.hypot(slant,h);
    const top=slant+radius*(side-slant)/h, bottom=radius*(side+slant)/h;
    const body=document.createElementNS(ns,'polygon');
    body.dataset.opSurface='projection';
    body.setAttribute('points',[[top,radius],[w-top,radius],[w-bottom,h-radius],[bottom,h-radius]].join(' '));
    const fill=surface.getAttribute('fill');
    body.setAttribute('fill',fill);body.setAttribute('stroke',fill);
    body.setAttribute('stroke-width',2*radius);body.setAttribute('stroke-linejoin','round');
    surface.replaceWith(body);
    const dx=h/3;
    badge.setAttribute('cx',Number(badge.getAttribute('cx'))+dx);
    icon.setAttribute('transform','translate('+dx+' 0) '+icon.getAttribute('transform'));
    const badgeEnd=Number(badge.getAttribute('cx'))+Number(badge.getAttribute('r'));
    centerLabel(glyph.querySelector('text'),w,h,w-2*(badgeEnd+5));
  }
  function apply(svg) {
    for (const glyph of svg.querySelectorAll('[data-kind="op"][data-op-category]')) {
      const badge=glyph.querySelector('[data-op-surface="badge"]');
      if (!badge) continue;
      const icon=glyph.querySelector(':scope > path');
      const category=glyph.dataset.opCategory, id=glyph.dataset.object;
      // The collapsed MoE and its shared expert produce features. Only its router chooses IDs.
      const moeOutput = category==='router' && /\/moe(?:\/shared)?$/.test(id);
      glyph.dataset.badgeRole=moeOutput ? 'aggregate' : roles[category] || 'neutral';
      if (isProjection(category,glyph.querySelector('text').textContent)) shapeProjection(glyph,badge,icon);
    }
  }
  root.FlashOpStyles={apply,sideInset};
})(window);
