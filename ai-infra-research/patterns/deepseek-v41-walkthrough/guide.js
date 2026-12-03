(function (global) {
  'use strict';
  const make = (tag, className, text) => Object.assign(document.createElement(tag), {className, textContent: text || ''});
  const button = (text, tip, className = '') => {
    const element = make('button', className, text);
    element.type = 'button';
    element.dataset.controlTip = tip;
    return element;
  };
  const stages = global.DeepSeekArchitectureStages;

  const trainingBase = new URL('../training-graph/', document.currentScript.src);

  function mount(workspace, params, actions) {
    const transport = make('div', 'deepseek-guide-transport');
    const shadow = transport.attachShadow({mode: 'open'});
    for (const file of ['layer-stack-progress.css', 'demo.css']) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = new URL(file, trainingBase).href;
      shadow.append(link);
    }
    const footer = document.createElement('footer');
    footer.setAttribute('aria-label', '架构播放条');
    footer.innerHTML = '<div class="evolution-bottom"><button id="play" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path id="play-symbol"/></svg></button><div class="layer-scroll"><nav id="layer-list" class="layer-list" aria-label="架构讲解进度"></nav><div id="stage-labels" aria-label="架构讲解阶段"></div></div></div>';
    shadow.append(footer);
    const theme = document.createElement('style');
    theme.textContent = ':host([data-light]) #stage-labels button{color:#555}:host([data-light]) #stage-labels .active{color:#111}:host([data-light]) .bar-track{background:#ccc}:host([data-light]) [aria-pressed=true] .bar-track{background:#222}:host([data-light]) #stage-labels button:is(:hover,:focus-visible){background:#ddd}';
    shadow.append(theme);
    const play = shadow.getElementById('play');
    const steps = shadow.getElementById('layer-list');
    const copy = make('section', 'deepseek-guide-copy');
    const number = make('span', 'deepseek-step-number');
    const title = make('h2', 'deepseek-step-title');
    const options = make('div', 'deepseek-guide-options');
    const note = make('p', 'deepseek-guide-note');
    note.setAttribute('aria-live', 'polite');
    copy.append(number, title, note, options);
    workspace.append(copy, transport);
    const state = {step: Math.min(stages.length - 1, Math.max(0, parseInt(params.get('step'), 10) - 1 || 0)),
      choice: parseInt(params.get('choice'), 10), mode: params.get('phase') === 'decode' ? 'decode' : 'prefill'};
    const choices = stages.map(stage => stage.initialChoice ?? 0);
    for (const [i,key] of [[2,'attnLayer'],[3,'kvLayer']]) {
      if (!params.has(key)) continue;
      const found=stages[i].choices.findIndex(choice=>choice.view(state.mode).layer===Number(params.get(key)));
      if(found>=0) {
        choices[i]=found;
        if(stages[i].choiceGroup) stages.forEach((other,j)=>{
          if(other.choiceGroup===stages[i].choiceGroup) choices[j]=found;
        });
      }
    }
    let timer = null;
    let dragging = false;
    let current;
    const stride = TrainingPlaybackTrack.stride;
    let cursor = state.step * stride;
    const track = TrainingPlaybackTrack.mount(steps, shadow.getElementById('stage-labels'),
      stages.map(stage => ({name: stage.title, tip: '查看' + stage.title})), seek);
    workspace.classList.add('has-deepseek-guide');
    const fitButton = workspace.querySelector('#fit');
    fitButton.textContent = '适应';
    fitButton.dataset.controlTip = '适配当前画面';
    workspace.querySelector('#zoom-in').before(fitButton);
    const selectionButton = (text, active, handler) => {
      const item = button(text, '查看 ' + text, 'deepseek-guide-pill');
      item.setAttribute('aria-pressed', String(active));
      item.onclick = handler;
      return item;
    };
    let expertPage=0;
    let overviewOpen=false;
    const overview = button('整网', '查看整网总览', 'deepseek-guide-pill');
    overview.onclick = () => { stop(); overviewOpen=!overviewOpen; update(); overview.focus(); };

    function update() {
      const stage = stages[state.step];
      if (!stage.choices[state.choice]) state.choice = choices[state.step];
      choices[state.step] = state.choice;
      if (stage.choiceGroup) stages.forEach((other,i) => {
        if (other.choiceGroup === stage.choiceGroup) choices[i] = state.choice;
      });
      current = {mode:state.mode, ...stage.choices[state.choice].view(state.mode), step:state.step, expertPage,
        attentionLayer:stages[2].choices[choices[2]].view(state.mode).layer,
        cacheLayer:stages[3].choices[choices[3]].view(state.mode).layer};

      if(overviewOpen) current={...current,...stages[0].choices[1].view(state.mode),highlight:[],evidence:[],trace:false};
      overview.textContent=overviewOpen?'返回当前步骤':'整网';
      overview.dataset.controlTip=overviewOpen?'返回当前步骤':'查看整网总览';
      number.textContent = String(state.step + 1).padStart(2, '0');
      title.textContent = stage.title;
      note.textContent = current.note;
      track.paint(cursor);
      const choiceGroup = make('div', 'deepseek-guide-choices');
      if (stage.choices.length > 1) stage.choices.forEach((choice, index) => {
        choiceGroup.append(selectionButton(choice.label, index === state.choice, () => {
          stop();
          overviewOpen=false;
          state.choice = index;
          update();
          options.firstElementChild.children[index]?.focus();
        }));
      });
      const phases = make('div', 'deepseek-guide-choices');
      if (stage.phase) for (const phase of ['prefill', 'decode']) {
        phases.append(selectionButton(phase === 'prefill' ? 'Prefill' : 'Decode', phase === state.mode, () => {
          stop();
          state.mode = phase;
          update();
          options.children[1].querySelector('[aria-pressed="true"]')?.focus();
        }));
      }
      options.replaceChildren(choiceGroup, phases);
      if(current.expertPool && !overviewOpen) {
        const pageGroup=make('div','deepseek-guide-choices');
        const picker=document.createElement('select');
        picker.className='deepseek-guide-pill';
        picker.setAttribute('aria-label','每组显示的专家');
        picker.dataset.controlTip='八组各有 48 位专家，每次查看各组的 8 位';
        for(let i=0;i<DeepSeekAtlasMoe.pages;i++) picker.add(new Option('组内 '+(8*i+1)+'–'+(8*i+8)+' / 48',String(i)));
        picker.value=String(expertPage);
        picker.onchange=()=>{stop();expertPage=Number(picker.value);update();options.querySelector('select').focus();};
        pageGroup.append(picker); options.append(pageGroup);
      }
      actions.apply(current);
      if (current.evidence) {
        const evidence = make('div', 'deepseek-guide-choices');
        for (const id of current.evidence) {
          const source = actions.node(id);
          const labels = {'shared_kv':'主 KV', 'shared_k':'Indexer K', top:'本层 Top‑K', 'shared_indices':'复用 Top‑K'};
          const label = labels[id.split('/').at(-1)];
          const item = button(label + ' ↗', '查看 ' + source.label + ' 的源码和输入', 'deepseek-guide-pill');
          item.onclick = () => { stop(); actions.inspect(id); };
          evidence.append(item);
        }
        options.append(evidence);
      }
      if (state.step > 0) options.append(overview);
    }
    function stepOrDefault() { return state.step === 0 ? 0 : choices[state.step]; }
    function seek(tick) {
      stop();
      if(overviewOpen){overviewOpen=false;update();}
      cursor = tick;
      const next = Math.round(tick / stride);
      if (next === state.step) { track.paint(tick); return; }
      state.step = next;
      state.choice = stepOrDefault();
      update();
    }
    function go(step, stopPlayback = true) {
      overviewOpen=false;
      cursor = step * stride;
      track.paint(cursor);
      if (stopPlayback) stop();
      if (step === state.step) return;
      state.step = step;
      state.choice = stepOrDefault();
      update();
    }
    function stop() {
      clearInterval(timer);
      timer = null;
      play.dataset.playing = 'false';
      shadow.getElementById('play-symbol').setAttribute('d', 'M8 5L19 12L8 19Z');
      shadow.getElementById('play-symbol').style.fill = 'currentColor';
      play.dataset.controlTip = '播放步骤';
      play.setAttribute('aria-label', '播放步骤');
      play.setAttribute('aria-pressed', 'false');
    }
    play.onclick = () => {
      if (timer !== null) { stop(); return; }
      if (state.step === stages.length - 1) go(0);
      play.dataset.playing = 'true';
      shadow.getElementById('play-symbol').setAttribute('d', 'M8 5v14M16 5v14');
      shadow.getElementById('play-symbol').style.fill = 'none';
      play.dataset.controlTip = '暂停播放';
      play.setAttribute('aria-label', '暂停播放');
      play.setAttribute('aria-pressed', 'true');
      timer = setInterval(() => {
        if (state.step === stages.length - 1) { stop(); return; }
        go(state.step + 1, false);
      }, 6500);
    };
    footer.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const delta = event.key === 'ArrowLeft' ? -1 : 1;
      go(event.key === 'Home' ? 0 : event.key === 'End' ? stages.length - 1
        : Math.min(stages.length - 1, Math.max(0, state.step + delta)));
      track.anchors[state.step].focus();
    };
    steps.onpointerdown = event => {
      if (event.button !== 0) return;
      dragging = true;
      steps.setPointerCapture(event.pointerId);
      seek(track.pointerTick(event));
    };
    steps.onpointermove = event => { if (dragging) seek(track.pointerTick(event)); };
    steps.onlostpointercapture = () => { dragging = false; };
    const syncTheme = () => transport.toggleAttribute('data-light', document.documentElement.dataset.theme === 'light');
    new MutationObserver(syncTheme).observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
    syncTheme();
    stop();
    return {update, stop, state, getCurrent: () => current};
  }

  function decorate(canvas, graph, view) {
    const active = new Set(view.highlight);
    if (view.trace) graph.edges.filter(edge => edge.crossLayer && edge.semanticEdgeType === 'state')
      .filter(edge => active.has(edge.target))
      .forEach(edge => active.add(edge.source));
    for (const element of canvas.querySelectorAll('[data-node-id], [data-cluster-id]')) {
      if (active.has(element.dataset.nodeId || element.dataset.clusterId)) element.classList.add('guide-related');
    }
    for (const path of canvas.querySelectorAll('path[data-source][data-target]')) {
      if (active.has(path.dataset.source) && active.has(path.dataset.target)) path.classList.add('guide-related-edge');
    }

  }
  global.DeepSeekArchitectureGuide = {mount, decorate};
})(window);
