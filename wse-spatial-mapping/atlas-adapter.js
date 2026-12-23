// Same-origin extension of the existing Inference Layer Stack document.
// The hardware view still uses the original Layer Stack dial.
(() => {
  pausePlayback();
  saveSceneState = () => {};
  selectRequest(requestSteps.findIndex(step => step.phase === 'decode'),0);
  window.wseAtlas = {
    mountDial(onView) {
      // Keep Layer Stack's actual cycle-view event, viewPresets and syncStackDial.
      applyView = onView;
      const dial = document.querySelector('.view-dial');
      document.body.append(dial);
      const css = document.createElement('style');
      css.textContent = 'html,body{background:transparent!important}body>*:not(.view-dial){visibility:hidden!important;pointer-events:none!important}body .view-dial{display:block!important;visibility:visible!important;position:fixed!important;inset:0 auto auto 0!important;opacity:1!important;pointer-events:auto!important} .view-actions{display:none!important}#cycle-view{pointer-events:auto!important}';
      document.head.append(css);
      get('cycle-view').title='空间映射 · 2.5D / Front / Side';
    },
    setProjection: setViewInstant,
  };
})();
