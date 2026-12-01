(function (root) {
  const escape = value => String(value).replace(/[&<>"']/g, char =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[char]);

  function render({id, category, label, x = 0, y = 0, width, height, compact = false, theme = 'dark'}) {
    const icon = root.PtoOpIcons?.find(entry => entry.id === category);
    if (!icon || category === 'add') {
      throw new TypeError(`OP ${id}: unsupported capsule category "${category}"`);
    }
    if (![x, y, width, height].every(Number.isFinite) || height <= 0 || width <= height) {
      throw new RangeError(`OP ${id}: expected finite coordinates and width > height > 0`);
    }

    const fill = theme === 'light' ? '#d5d5d5' : '#505050';
    const ink = theme === 'light' ? '#161616' : '#eee';
    const center = height / 2;
    const iconSize = height * 15 / 32;
    const iconStart = center - iconSize / 2;
    return `<g data-object="${escape(id)}" data-kind="op" data-op-category="${escape(category)}" transform="translate(${x} ${y})">
  <rect data-op-surface="capsule" width="${width}" height="${height}" rx="${center}" fill="var(--op-glyph-fill, ${fill})" stroke="none"/>
${compact ? '' : `  <circle data-op-surface="badge" cx="${center}" cy="${center}" r="${height * 11 / 32}" fill="#101010" stroke="none"/>
  <path d="${escape(icon.path)}" transform="translate(${iconStart} ${iconStart}) scale(${iconSize / 24})" fill="none" stroke="#eee" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`}
  <text x="${compact ? width / 2 : (width + height) / 2}" y="${center}" fill="var(--op-glyph-ink, ${ink})" font-size="${height * (compact ? 5 / 8 : 5 / 16)}" font-weight="${compact ? 650 : 500}" text-anchor="middle" dominant-baseline="middle">${escape(label)}</text>
</g>`;
  }

  function renderResidual({variant, cx, cy, diameter}) {
    const symbols = {add: 'M4 12h16M12 4v16', 'hc-merge': root.PtoOpIcons?.find(icon => icon.id === 'mix')?.path};
    if (!Object.hasOwn(symbols, variant) || !symbols[variant]) {
      throw new TypeError(`Unsupported residual variant "${variant}"`);
    }
    if (![cx, cy, diameter].every(Number.isFinite) || diameter <= 0) {
      throw new RangeError('Residual glyph requires finite coordinates and a positive diameter');
    }
    const scale = diameter / 48;
    return `<g class="residual-glyph" data-residual-variant="${variant}" transform="translate(${cx} ${cy}) scale(${scale})">
  <circle class="residual-circle" r="24" fill="var(--residual-fill, #111)" stroke="var(--residual-ring, #ddd)" stroke-width="${Math.max(1.2, diameter * 1.6 / 38) / scale}"/>
  <path class="add-mark" d="${escape(symbols[variant])}" transform="translate(-12 -12)" fill="none" stroke="var(--residual-ink, #eee)" stroke-width="${Math.max(1, diameter / 24) / scale}" pointer-events="none"/>
</g>`;
  }

  root.PtoOpGlyph = {render, renderResidual};
})(typeof window === 'undefined' ? globalThis : window);
