(function (global) {
  'use strict';
  const make = (tag, className, text) => Object.assign(document.createElement(tag), {className, textContent: text || ''});
  const button = (text, tip, className = '') => {
    const element = make('button', className, text);
    element.type = 'button';
    element.dataset.controlTip = tip;
    return element;
  };


  const trainingBase = new URL('../training-graph/', document.currentScript.src);

  function picker(title, key, entries, value, choose) {
    const details=make('details','guide-picker');
    const summary=make('summary','',entries.find(([v])=>v===value)[1]);
    summary.dataset.key=key;
    summary.dataset.controlTip='切换'+title;
    summary.setAttribute('aria-label',title+' · '+summary.textContent);
    const row=make('div','deepseek-guide-choices');
    for(const [id,text] of entries){
      const item=button(text,'查看'+text,'deepseek-guide-pill');
      item.dataset.key=key;item.setAttribute('aria-pressed',String(id===value));
      item.onclick=()=>choose(id);row.append(item);
    }
    details.append(summary,row);return details;
  }
  function mount(workspace, params, actions, stages = global.DeepSeekArchitectureStages) {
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
    if(workspace.querySelector('.v41-guide-graph')){
      // Keep each caption centered on its tick, including both endpoints.
      const fitTrack=()=>{
        const widths=track.anchors.map(b=>b.getBoundingClientRect().width);
        const pitch=Math.max(...widths.slice(1).map((w,i)=>
          (widths[i]+w)/2+10));
        transport.style.setProperty('--track-width',Math.ceil(pitch*(widths.length-1)+(widths[0]+widths.at(-1))/2+8)+'px');
        transport.style.setProperty('--track-start',Math.ceil(widths[0]/2)+'px');
        transport.style.setProperty('--track-end',Math.ceil(widths.at(-1)/2)+'px');
      };
      const observer=new ResizeObserver(fitTrack);track.anchors.forEach(b=>observer.observe(b));
      theme.textContent+='footer{display:flex;justify-content:center;padding-inline:0;width:100%}footer .evolution-bottom{flex:0 1 auto;width:fit-content;max-width:100%;margin:0 auto;gap:12px}footer .layer-scroll{flex:0 1 var(--track-width);width:var(--track-width);max-width:calc(100vw - 84px);padding-inline:var(--track-start) var(--track-end)}#stage-labels button{transform:translateX(-50%)!important}@media(max-width:600px){#stage-labels button{font-size:9px;max-width:4em;white-space:normal;line-height:1.1}}';
    }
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
    let contextOpen=false;
    let overviewOpen=false;
    const overview = button('整网', '查看整网总览', 'deepseek-guide-pill');
    overview.onclick = () => { stop(); overviewOpen=!overviewOpen; update(); overview.focus(); };

    function update() {
      const stage = stages[state.step];
      const flash=!!workspace.querySelector('.v41-guide-graph');
      const kvControls=flash && stage.phase;
      copy.classList.toggle('kv-guide-copy',flash);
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
      choiceGroup.dataset.group='layer';
      if (stage.choices.length > 1) stage.choices.forEach((choice, index) => {
        choiceGroup.append(selectionButton(choice.label, index === state.choice, () => {
          stop();
          overviewOpen=false;
          state.choice = index;
          update();
          options.querySelector('[data-group="layer"] [aria-pressed="true"]')?.focus();
        }));
      });
      const phases = make('div', 'deepseek-guide-choices');
      phases.dataset.group='phase';
      if (stage.phase) for (const phase of ['prefill', 'decode']) {
        phases.append(selectionButton(phase === 'prefill' ? 'Prefill' : 'Decode', phase === state.mode, () => {
          stop();
          state.mode = phase;
          update();
          options.querySelector('[data-group="phase"] [aria-pressed="true"]')?.focus();
        }));
      }
      options.replaceChildren(choiceGroup, phases);
      if(current.expertPool && flash && !overviewOpen){
        const entries=Array.from({length:DeepSeekAtlasMoe.pages},(_,i)=>[i,(8*i+1)+'–'+(8*i+8)+' / 48']);
        options.append(make('span','kv-field-title','每组展示的专家'),picker('每组展示的专家','experts',entries,expertPage,i=>{
          stop();expertPage=i;update();options.querySelector('summary[data-key="experts"]').focus();
        }));
      }else if(current.expertPool && !overviewOpen) {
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
        evidence.dataset.group='evidence';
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
      if(current.open?.includes('v41/dspark') && !current.overview){
        const source=make('a','fc-source','验证调度 · 论文 §2.4.3 ↗');
        source.href='https://arxiv.org/html/2609.19969v1#S2.SS4.SSS3';
        source.target='_blank';source.rel='noopener';source.dataset.controlTip='查看草稿置信度与送验长度的选择依据';
        options.append(source);
      }
      if (state.step > 0) options.append(overview);
      if(flash && !kvControls) {
        const labelGroup=(row,name)=>{
          if(!row?.childElementCount)return;
          row.before(make('span','kv-field-title',name));
          row.setAttribute('role','group');row.setAttribute('aria-label',name);
        };
        labelGroup(choiceGroup,['架构范围','','','','','输入分支','输出分支'][state.step]);
        if(state.step>0)overview.textContent=overviewOpen?'返回当前步骤':'查看整网 →';
      }
      if(kvControls && !overviewOpen) {
        const details=make('details','kv-context');
        details.open=contextOpen;
        const summary=make('summary','',stage.choices[state.choice].label+' · '+(state.mode==='prefill'?'Prefill':'Decode'));
        summary.dataset.controlTip='展开层与推理阶段设置';
        summary.prepend(make('span','kv-field-title','当前上下文'));
        details.append(summary);
        for(const [key,name] of [['layer',state.step===3?'共享路径':'观察层'],['phase','推理阶段'],['evidence','查看节点源码']]) {
          const row=options.querySelector('[data-group="'+key+'"]');
          if(row){row.setAttribute('role','group');row.setAttribute('aria-label',name);details.append(make('span','kv-field-title',name),row);}
        }
        overview.textContent='查看整网 →';
        details.append(overview);options.replaceChildren(details);
        details.ontoggle=()=>{if(details.isConnected)contextOpen=details.open;};
      }
    }
    function stepOrDefault() { return choices[state.step]; }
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
    const lastStep = stages.length - 1;
    function advance() {
      if (state.step === lastStep) { stop(); return; }
      go(state.step + 1, false);
      if (actions.advanceOnPlay && state.step === lastStep) stop();
    }
    play.onclick = () => {
      if (timer !== null) { stop(); return; }
      const replay = state.step === lastStep;
      if (replay) go(0);
      play.dataset.playing = 'true';
      shadow.getElementById('play-symbol').setAttribute('d', 'M8 5v14M16 5v14');
      shadow.getElementById('play-symbol').style.fill = 'none';
      play.dataset.controlTip = '暂停播放';
      play.setAttribute('aria-label', '暂停播放');
      play.setAttribute('aria-pressed', 'true');
      timer = setInterval(advance, 6500);
      // Replaying already moved the camera to the first step.
      if (actions.advanceOnPlay && !replay) advance();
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
    return {update, stop, state, getCurrent: () => current, openChoice(step, choice) {
      stop(); overviewOpen=false; cursor=step*stride; state.step=step; state.choice=choice; update();
    }};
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
  global.DeepSeekArchitectureGuide = {mount, decorate, picker};
})(window);
