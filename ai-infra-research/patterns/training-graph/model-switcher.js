(() => {
  const script = document.currentScript;
  const base = new URL('../', script.src);
  const entries = {
    training: ['训练 · 分布式 Transformer', 'training-graph/index.html'],
    flash: ['推理 · DeepSeek V4.1 Flash', 'deepseek-v41-walkthrough/index.html'],
    pro: ['推理 · DeepSeek V4 Pro', 'deepseek-v4-walkthrough/index.html'],
  };

  function mount(heading, current) {
    const [label] = entries[current];
    const select = document.createElement('select');
    select.setAttribute('aria-label', '切换训练或推理模型');
    select.dataset.controlTip = select.dataset.tip = '切换训练或推理模型';
    for (const [id, [name]] of Object.entries(entries)) {
      select.add(new Option(name, id, id === current, id === current));
    }
    select.onchange = () => {
      const target = new URL(entries[select.value][1], base);
      if (select.value !== 'training' && document.documentElement.dataset.theme === 'light') {
        target.searchParams.set('theme', 'light');
      }
      select.value = current;
      location.assign(target);
    };
    heading.classList.add('architecture-model-title');
    heading.setAttribute('aria-label', label);
    heading.replaceChildren(select);
    document.title = label + ' · 计算图';
  }

  window.ArchitectureModelSwitcher = {mount};
  const heading = document.querySelector('h1[data-architecture-view]');
  if (heading) mount(heading, heading.dataset.architectureView);
})();
