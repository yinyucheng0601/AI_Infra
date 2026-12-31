window.AtlasUI = window.AtlasUI || {};
// Two camera poses on the existing product dial. The scene owns its geometry.
window.AtlasUI.mountProjectionSwitch = function(host, {value='iso', onChange}={}) {
  if(!host.matches('.view-dial')){
    if(!AtlasUI.projectionDialTemplate)throw Error('Load the canvas kit or provide the product .view-dial element');
    const template=document.createElement('template');
    template.innerHTML=AtlasUI.projectionDialTemplate;
    const el=template.content.firstElementChild;
    el.removeAttribute('id');
    el.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
    host.replaceChildren(el);
    host=el;
  }
  const dial=AtlasUI.mountProjectionDial(host);
  let flatLabel='Top';
  function update(mode,label=flatLabel) {
    flatLabel=label;
    value=mode;
    dial.element.dataset.projection=mode;
    dial.update(mode==='top'?'front':'iso',{
      flatLabel, includeValue:true,
      title:mode==='top'?'切换到 2.5D':'切换到 '+flatLabel
    });
  }
  dial.button.onclick=()=>{
    update(value==='iso'?'top':'iso');
    onChange?.(value);
  };
  update(value);
  return {...dial, update, get flatLabel(){return flatLabel}};
};
