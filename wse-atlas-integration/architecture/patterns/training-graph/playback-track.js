/* Training Graph's segmented scrubber and stage anchors. */
(function (global) {
  'use strict';
  const stride = 8;
  function mount(nav, labels, stages, onSeek) {
    const end = (stages.length - 1) * stride;
    const buttons = [];
    nav.style.gridTemplateColumns = 'repeat(' + (end + 1) + ',minmax(0,1fr))';
    const anchors = stages.map(({name, tip}, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = name;
      button.dataset.stage = index;
      button.dataset.tip = tip;
      button.style.left = (100 * index / (stages.length - 1)) + '%';
      button.style.transform = 'translateX(' + (index === 0 ? 0 : index === stages.length - 1 ? -100 : -50) + '%)';
      button.onclick = () => onSeek(index * stride);
      labels.append(button);
      return button;
    });
    for (let tick = 0; tick <= end; tick++) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'layer-button';
      button.dataset.layer = tick;
      button.innerHTML = '<span class="bar-track" aria-hidden="true"><span class="layer-bar"></span></span><span class="layer-number"></span>';
      button.setAttribute('aria-label', '推导进度 ' + tick + '/' + end);
      button.dataset.tip = tick % stride ? '拖动查看阶段变化' : stages[tick / stride].name;
      button.onclick = () => onSeek(tick);
      nav.append(button);
      buttons.push(button);
    }
    function paint(tick) {
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === tick)));
      anchors.forEach((button, i) => {
        const active = i === Math.round(tick / stride);
        button.classList.toggle('active', active);
        button.setAttribute('aria-current', active ? 'step' : 'false');
      });
    }
    function pointerTick(event) {
      const {left, width} = nav.getBoundingClientRect();
      return Math.max(0, Math.min(end, Math.floor((event.clientX - left) / width * (end + 1))));
    }
    return {anchors, paint, pointerTick};
  }
  global.TrainingPlaybackTrack = {mount, stride};
})(window);
