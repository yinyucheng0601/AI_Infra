const find = selector => document.querySelector(selector);
// DeepSeek V4 Flash Decode State transport icons
const [playIcon,pauseIcon,restartIcon] = [
`<svg width="18" height="18" viewBox="0 0 20 20"><path d="M5 3Q5 1 7 2L18 9Q19 10 18 11L7 18Q5 19 5 17Z"/></svg>`,
`<svg width="18" height="18" viewBox="0 0 20 20"><rect x="4" y="3" width="4" height="14" rx="1"/><rect x="12" y="3" width="4" height="14" rx="1"/></svg>`,
`<svg width="17" height="17" viewBox="0 0 20 20"><path d="M3 8A7.2 7.2 0 1 1 4.4 14M3 3V8H8"/></svg>`
];

// One transport for both tensor views. Each view owns its clock.
window.atlasTransport = {
  render(name) {
    const icons = {playIcon,restartIcon};
    return `        <div class="tensor-transport training-progress" role="group" aria-label="${name}播放">
          <div class="mb-process">
            <button type="button" data-ts-play title="播放${name}" aria-label="播放${name}">${icons.playIcon}</button>
            <button type="button" data-ts-reset aria-label="从头播放${name}" title="从头播放">${icons.restartIcon}</button>
          </div>
          <div class="request-track"><input type="range" data-ts-progress min="0" max="100" step="any" value="0" aria-label="${name}进度"></div>
          <output class="ts-pct" data-ts-pct></output>
          <button type="button" data-ts-rate aria-label="切换播放速度" title="切换播放速度">1×</button>
        </div>
`;
  },
  update(root, progress, playing, name) {
    const bar = root.querySelector('.tensor-transport');
    if (!bar) return;
    const range = bar.querySelector('[data-ts-progress]');
    range.value = progress;
    range.style.setProperty('--played',progress+'%');
    bar.querySelector('[data-ts-pct]').textContent = Math.round(progress)+'%';
    const play = bar.querySelector('[data-ts-play]');
    if (play.dataset.playing !== String(playing)) {
      play.dataset.playing = String(playing);
      play.innerHTML = playing ? pauseIcon : playIcon;
    }
    play.title = (playing ? '暂停' : progress >= 100 ? '重播' : '播放') + name;
    play.setAttribute('aria-label',play.title);
  }
};

function player(root, source, select, name) {
  const range = root.querySelector('input') || document.createElement('input');
  range.type = 'range';
  range.setAttribute('aria-label', name+'进度');
  const controls = document.createElement('div');
  controls.className = 'mb-process';
  const track = document.createElement('div');
  track.className = 'request-track';
  const steps = document.createElement('div');
  steps.className = 'training-steps';
  const current = document.createElement('span');
  current.className = 'layer-current';
  current.setAttribute('aria-hidden','true');
  track.append(range, steps);
  function button(title, html, parent = controls) {
    const b = document.createElement('button');
    b.title = title;
    b.setAttribute('aria-label',title);
    b.innerHTML = html;
    parent.append(b);
    return b;
  }
  const play = button(name,playIcon);
  const restart = button('从头播放',restartIcon);
  root.append(controls,track);
  const speed = button('切换播放速度','1×',root);
  let timer, rate = 1, labelsKey;
  const isCapture = () => root.classList.contains('capture-steps');
  const interval = () => (isCapture() ? 1800 : 600) / rate;
  function stop() {
    clearTimeout(timer);
    timer = null;
    play.innerHTML = playIcon;
    play.title = name;
    play.setAttribute('aria-label',name);
  }
  function sync() {
    const {index,labels} = source();
    const capture = isCapture();
    const key = JSON.stringify([capture,labels]);
    const last = labels.length-1;
    const position = i => 100*i/Math.max(1,last)+'%';
    if (key !== labelsKey) {
      labelsKey = key;
      steps.replaceChildren();
      labels.forEach((label,i)=>{
        if (!capture && i%5 !== 0 && i !== last) return;
        const item = button(label,'',steps);
        item.textContent = label;
        if (!capture) item.style.left = position(i);
        item.onclick = () => select(i);
      });
      if (!capture) steps.append(current);
    }
    range.max = Math.max(0,last);
    range.value = Math.max(0,index);
    const fraction = range.value/Math.max(1,last);
    range.style.setProperty('--played',capture ? position(range.value)
      : `calc(var(--thumb-width)/2 + (100% - var(--thumb-width)) * ${fraction})`);
    if (!capture) {
      current.hidden = !labels[index];
      current.textContent = labels[index] || '';
      current.style.left = position(range.value);
      return;
    }
    for (const [i,step] of [...steps.children].entries()) {
      if (i === index) step.setAttribute('aria-current','step');
      else step.removeAttribute('aria-current');
    }
    const active = steps.children[index];
    if (!active) steps.scrollLeft = 0;
    else if (active.offsetLeft < steps.scrollLeft || active.offsetLeft + active.offsetWidth > steps.scrollLeft + steps.clientWidth)
      steps.scrollLeft = active.offsetLeft - (steps.clientWidth-active.offsetWidth)/2;
  }
  function advance(first=false) {
    if (!play.offsetWidth || document.hidden) return stop();
    const {index,labels} = source();
    const target = first || index === labels.length-1 ? 0 : index+1;
    if (!labels.length) return stop();
    const nextAt = performance.now()+interval();
    select(target);
    if (target === labels.length-1) return stop();
    timer = setTimeout(advance,Math.max(0,nextAt-performance.now()));
  }
  function start(first) {
    stop();
    play.innerHTML = pauseIcon;
    play.title = '暂停';
    play.setAttribute('aria-label','暂停');
    advance(first);
  }
  play.onclick = () => timer ? stop() : start(false);
  restart.onclick = () => start(true);
  speed.onclick = () => {
    rate = rate===1 ? 2 : rate===2 ? 0.5 : 1;
    speed.textContent = rate+'×';
    if (timer) {clearTimeout(timer);timer=setTimeout(advance,interval())}
  };
  document.addEventListener('pointerdown',e=>{
    if (timer && !play.contains(e.target) && !speed.contains(e.target)) stop();
  },true);
  document.addEventListener('keydown',()=>{if(timer && ![play,speed].includes(document.activeElement)) stop()});
  sync();
  return sync;
}
const range = find('#layer-range');
const counter = find('#layer-count');
const syncGraph = player(find('#layer-scrubber'),
  ()=>({index:parseInt(counter.textContent,10)-1,labels:JSON.parse(range.dataset.labels || '[]')}),
  i=>{range.value=i;range.dispatchEvent(new Event('input'))},'逐层播放');
// Size against the actual graph pane, including split resizing and zoom readout changes.
const playback = find('#layer-scrubber');
const tools = find('#pane-graph .canvas-tools');
function fitPlayback(){
  if(!playback.offsetWidth)return;
  const pane=playback.offsetParent.getBoundingClientRect();
  const dock=tools.getBoundingClientRect();
  const space=dock.width ? dock.left-pane.left-14 : pane.width-12;
  const capture=playback.classList.contains('capture-steps');
  const steps=playback.querySelector('.training-steps');
  const buttons=[...steps.children];
  const chrome=playback.clientWidth-steps.clientWidth;
  const needed=capture ? chrome+buttons.length*96+Math.max(0,buttons.length-1)*3 : 420;
  const above=space-12<needed && dock.width>0;
  const limit=above ? pane.width-12 : space;
  const width=Math.min(capture?needed:696,Math.max(0,limit-12));
  playback.style.width=width+'px';
  playback.style.left=Math.max(12,Math.min((pane.width-width)/2,limit-width))+'px';
  playback.style.transform='none';
  playback.style.bottom=(above?pane.bottom-dock.top+12:18)+'px';
  syncGraph();
}
const playSize=new ResizeObserver(fitPlayback);
for(const el of [playback,tools,find('#pane-graph')])playSize.observe(el);
new MutationObserver(()=>{syncGraph();fitPlayback()}).observe(counter,{childList:true});

