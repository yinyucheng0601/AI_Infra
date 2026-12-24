(() => {
  const script = document.currentScript;
  const base = new URL('../', script.src);
  const entries = {
    training: ['训练 · 分布式 Transformer', 'training-graph/index.html'],
    flash: ['推理 · DeepSeek V4.1 Flash', 'deepseek-v41-walkthrough/index.html'],
    wse: ['推理 · DS 4.1 WSE', '../../wse-model-match/?mode=wse&step=1'],
    v4flash: ['推理 · DeepSeek V4 Flash', 'model-architecture-v41/vendor/patterns/model-architecture-v41/pattern.html?model=v4flash&guide=architecture&rev=flash-native-2'],
    pro: ['推理 · DeepSeek V4 Pro', 'deepseek-v4-walkthrough/index.html'],
  };

  function mount(heading, current) {
    const [label] = entries[current];
    const picker = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = label;
    summary.dataset.controlTip = summary.dataset.tip = '切换训练或推理模型';
    summary.setAttribute('aria-label', '切换训练或推理模型 · ' + label);
    const menu = document.createElement('nav');
    menu.setAttribute('aria-label', '模型列表');
    for (const [id, [name, path]] of Object.entries(entries)) {
      const link = document.createElement('a');
      link.textContent = name;
      if (id === current) link.setAttribute('aria-current', 'page');
      const update = () => {
        const target = new URL(path, base);
        if (id === 'v4flash') {
          const from = new URLSearchParams(location.search);
          for (const key of ['layer', 'phase', 'infoLayers']) {
            if (from.has(key)) target.searchParams.set(key, from.get(key));
          }
          target.searchParams.set('step', '3');
        }
        if (id !== 'training' && document.documentElement.dataset.theme === 'light') {
          target.searchParams.set('theme', 'light');
        }
        link.href = target.href;
      };
      update();
      picker.addEventListener('toggle', () => { if (picker.open) update(); });
      menu.append(link);
    }
    picker.append(summary, menu);
    picker.addEventListener('keydown', event => {
      if (event.key === 'Escape') { picker.open = false; summary.focus(); }
    });
    document.addEventListener('pointerdown', event => {
      if (!picker.contains(event.target)) picker.open = false;
    });
    heading.classList.add('architecture-model-title');
    heading.setAttribute('aria-label', label);
    heading.replaceChildren(picker);
    document.title = label + ' · 计算图';
  }

  window.ArchitectureModelSwitcher = {mount};
  const heading = document.querySelector('h1[data-architecture-view]');
  if (heading) mount(heading, heading.dataset.architectureView);
})();
