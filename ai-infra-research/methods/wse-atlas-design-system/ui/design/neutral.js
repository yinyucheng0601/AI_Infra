// Canvas and the SVG shading helpers need resolved sRGB values. Only the
// theme-independent foundation is cached. Callers still select the theme.
window.AtlasNeutral = (() => {
  const colors = new Map();
  return name => {
    if (!colors.has(name)) {
      const value = getComputedStyle(document.documentElement).getPropertyValue('--ref-' + name).trim();
      if (!value) throw new Error('Missing neutral token: ' + name);
      colors.set(name, value);
    }
    return colors.get(name);
  };
})();
