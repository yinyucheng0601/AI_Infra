// Same-origin extension of the existing Inference Layer Stack document.
// The hardware view still uses the original Layer Stack dial.
(() => {
  pausePlayback();
  saveSceneState = () => {};
  selectRequest(requestSteps.findIndex(step => step.phase === 'decode'),0);
  window.wseAtlas = {
    // Import rendered V4.1 faces, including their formal operator glyphs.
    stackLayer(i,active){
      const preset=viewPresets[0]
      const {x,y}=window.layerNeighborDock(i*layerStepX,-i*preset.stepY,i-active)
      const plane=groups[i].cloneNode(true)
      plane.classList.add('stack-layer')
      plane.classList.toggle('chosen',i===active)
      plane.classList.remove('preview')
      plane.querySelector('.outline').setAttribute('fill',i===active?'var(--selected-plane)':'var(--plane)')
      plane.setAttribute('transform','matrix('+[preset.px,preset.py,0,1,x,y]+')')
      plane.removeAttribute('data-tooltip')
      const number=labels[i].cloneNode(true)
      number.setAttribute('x',x-8)
      number.setAttribute('y',y-8)
      number.setAttribute('font-size',i===active?18:13)
      number.setAttribute('fill',i===active?'var(--ink)':'var(--muted)')
      number.setAttribute('opacity',1)
      return {plane,number}
    },
    stackStyle(svg){
      const style=getComputedStyle(planes)
      for(const key of ['--plane','--selected-plane','--muted','--ink','--line','--bg','--op','--activation','--cache-blue','--token-blue','--surface'])svg.style.setProperty(key,style.getPropertyValue(key))
      const css=el('style')
      for(const sheet of document.styleSheets){
        for(const rule of sheet.cssRules){
          if(!rule.selectorText||!rule.selectorText.match(/^\.(plane\b|external-layer-number)/))continue
          css.textContent+=rule.cssText+'\n'
        }
      }
      svg.append(css)
    },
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
