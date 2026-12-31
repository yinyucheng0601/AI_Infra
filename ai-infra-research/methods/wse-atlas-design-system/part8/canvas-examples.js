// Standalone snippets are also the source of the catalog frames. Only the
// preview's viewport and optional canvas backdrop are supplied by the catalog.
(()=>{
 const examples={
  ViewSwitcher: function setup(host) {
    AtlasUI.mountViewSwitcher(host, {
      label: '播放路径', exclusive: true, pressed: ['compute'],
      items: [{id: 'compute', label: '结构视图'}, {id: 'connections', label: '连接视图'}],
      onToggle(value) { host.dataset.route = value; }
    });
  },
  ProjectionDial: function setup(host) {
    AtlasUI.mountProjectionSwitch(host, {
      value: 'iso',
      onChange(value) { host.dataset.camera = value; }
    });
  },
  atlasTransport: function setup(host) {
    const name = '结构视图', duration = 23;
    let progress = 0, rate = 1, playing = false, last = 0, frame;
    host.innerHTML = atlasTransport.render(name);
    function draw() {
      atlasTransport.update(host, progress, playing, name);
    }
    function tick(now) {
      progress = Math.min(100, progress + (now - last) * rate / (10 * duration));
      last = now;
      if (progress === 100) playing = false;
      draw();
      if (playing) frame = requestAnimationFrame(tick);
    }
    function seek(value) {
      cancelAnimationFrame(frame);
      playing = false;
      progress = value;
      draw();
    }
    atlasTransport.bind(host, {
      getRate: () => rate,
      onRate: value => { rate = value; },
      onReset: () => seek(0),
      onSeek: seek,
      onPlay() {
        if (playing) return seek(progress);
        if (progress === 100) progress = 0;
        playing = true;
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    });
    draw();
  }
 };
 function source(key,theme){
   const layout={
    ViewSwitcher:'',
    ProjectionDial:'#workspace-stage .view-dial {position:static}',
    atlasTransport:'#workspace-stage .training-progress {width:min(696px, 90vw)}'
   };
   return `<!doctype html>
<html lang="zh-CN" data-theme="${theme}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="canvas-controls.css">
<style>
  body {margin:0; min-height:100vh; display:grid; place-items:center; background:var(--bg); color:var(--ink)}
  ${layout[key]}
</style>
<body id="workspace-stage">
<div id="host"></div>
<script src="canvas-controls.js"></script>
<script>
(${examples[key]})(document.getElementById('host'));
</script>
</body></html>`;
 }
 window.atlasCanvasExamples={source};
})();
