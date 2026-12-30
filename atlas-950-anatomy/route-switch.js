// A single playback path, with the same Liquid Glass shell as the workspace.
window.mountAnatomyRoutes = function(host, {onChange}={}) {
  const items=[{id:'compute',label:'NPU 拆解'},{id:'lingqu',label:'灵衢互联'}];
  const view=AtlasUI.mountViewSwitcher(host,{
    label:'播放路径', items, pressed:['compute'], exclusive:true,
    onToggle:onChange
  });
  return {update:view.select,destroy:view.destroy};
};
