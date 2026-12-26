// Keep the camera and timeline adapters independent of toolbar presentation.
window.AtlasControls = (() => {
  const zoomTargets = {
    graph: ['画布', 'btn-zoom-out', 'zoom-readout', 'btn-zoom-in', 'btn-fit'],
    chip: ['芯片', 'hw-minus', 'hw-scale', 'hw-plus', 'btn-chip-fit'],
    swim: ['时间轴', 'zoom-out', 'zoom-readout', 'zoom-in', 'fit']
  };
  function zoom(view, value) {
    const [name, minus, readout, plus, fit] = zoomTargets[view];
    const attr = view === 'swim' ? 'data-sw' : 'id';
    const button = (action, icon, label) =>
      `<button type="button" ${attr}="${action}" aria-label="${label}" title="${label}">
        <svg class="ui-icon" aria-hidden="true"><use href="#ui-${icon}"/></svg>
      </button>`;
    return button(minus,'minus','缩小'+name) +
      `<output ${attr}="${readout}" aria-label="${name}缩放">${value}</output>` +
      button(plus,'plus','放大'+name) + button(fit,'fit','适配'+name);
  }
  document.querySelector('.canvas-tools').insertAdjacentHTML('beforeend',zoom('graph','100%'));

  // The two panes may wrap their navigation onto different numbers of rows.
  const stage = document.getElementById('workspace-stage');
  const bars = ['graph-bar','chip-top-stack'].map(id => document.getElementById(id));
  const align = new ResizeObserver(() => {
    const [graph,chip] = bars.map(bar => bar.offsetTop + bar.offsetHeight);
    const bottom = Math.max(graph,chip);
    stage.style.setProperty('--graph-dial-y', Math.max(112,graph+6)+'px');
    stage.style.setProperty('--dial-y', Math.max(112,bottom+6)+'px');
  });
  bars.forEach(bar => align.observe(bar));
  const footer = document.getElementById('chip-footer');
  new ResizeObserver(() => {
    footer.closest('.ws-pane').style.setProperty('--footer-room',(footer.offsetHeight+30)+'px');
  }).observe(footer);
  return { zoom };
})();
