// Flash MTP architecture context is supplied by the case document.
// Timings and validation are the single-card results from pypto-lib PR 699.
function mountCsaInvestigation() {
  const entry = document.createElement('button');
  entry.type = 'button';
  entry.textContent = 'CSA 案例 · PR #699';
  entry.setAttribute('aria-controls','csa-investigation');
  entry.setAttribute('aria-expanded','false');
  entry.id = 'csa-entry';
  entry.hidden=true;
  document.getElementById('trace-close').before(entry);
  get('trace-mode').dataset.tooltip='查看 Serving 采集记录与 CSA 基准案例';

  const dialog = document.createElement('section');
  dialog.hidden = true;
  dialog.id = 'csa-investigation';
  dialog.setAttribute('aria-labelledby', 'csa-title');
  document.getElementById('token-workspace').after(dialog);
  const metrics = [
    ['qk_pv_aic · 平均执行', 123.16, 47.46],
    ['qk_pv_aiv · 平均执行', 121.91, 46.04],
    ['Sparse Attention · 算子', 1719.18, 1692.32],
    ['CSA Attention · 完整子层', 2049.50, 1998.56]
  ];
  let row, block, split, stage, resume;
  const action = (key, label) => '<button data-step="'+key+'">'+label+'</button>';
  function benchmark(rows) {
    return '<table><thead><tr><th>测量对象</th><th>切分前 µs</th><th>切分后 µs</th><th>耗时降幅</th></tr></thead><tbody>'+
      rows.map(([label, before, after]) => '<tr><th>'+label+'</th><td>'+before.toFixed(2)+'</td><td>'+after.toFixed(2)+'</td><td>'+((1-after/before)*100).toFixed(1)+'%</td></tr>').join('')+'</tbody></table>';
  }
  function drawMapping() {
    const lanes = split ? [[0,1],[2,3],[4]] : [[0,1,2,3,4]];
    return '<label>Decode 输入行 <select aria-label="Decode 输入行">'+
      Array.from({length:8}, (_, i) => '<option value="'+i+'" '+(i===row?'selected':'')+'>batch '+Math.floor(i/2)+' · seq '+i%2+'</option>').join('')+
      '</select></label> <button data-split="0" aria-pressed="'+!split+'">切分前</button> <button data-split="1" aria-pressed="'+split+'">切分后</button>'+
      '<div class="csa-lanes">'+lanes.map((blocks,lane) => '<div><span>'+(split?'逻辑 Lane '+lane:'Token Task')+'</span>'+
        blocks.map(b => '<button data-block="'+b+'" aria-pressed="'+(block===b)+'">B'+b+'</button>').join('')+'</div>').join('')+'</div>'+
      '<output>输入行 '+row+' · B'+block+' · K 行 '+(block*128)+'–'+(block*128+127)+' · '+(split?'Lane '+Math.floor(block/2)+'　｜　8 × 3 = 24 个逻辑工作单元':'每个 Token 串行处理 5 个 Block 及其 Head Batch')+'</output>';
  }
  function flow() {
    const op = (id,label,x,y,width,category) => window.PtoOpGlyph.render({id,label,x,y,width,height:30,category,compact:true});
    const tensor = (id,label,y) => {
      const parent = document.createElementNS('http://www.w3.org/2000/svg','g');
      return window.PtoInferenceValueGlyph.append(parent,{variant:'kv-cache',id,label,x:14,y,width:146,height:26}).outerHTML;
    };
    return '<svg class="csa-graph" viewBox="0 0 750 144" aria-label="Top-K 索引、原始 KV 和压缩 KV 汇入 Sparse Attention，输出进入 merge_norm">'+
      '<defs><marker id="csa-tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8" fill="currentColor"/></marker></defs>'+
      ['M160 24H213V62H277','M160 72H277','M160 120H213V82H277','M471 72H543'].map(d=>'<path d="'+d+'" fill="none" stroke="currentColor" marker-end="url(#csa-tip)"/>').join('')+
      op('index','Indexer Top-K',14,9,146,'router')+tensor('orig-kv','原始 KV · 128',59)+tensor('cmp-kv','压缩 KV · 512',107)+
      '<g role="button" aria-label="展开 Sparse Attention" tabindex="0" data-step="perf">'+op('sparse','Sparse Attention ↗',278,57,193,'attention')+'</g>'+
      op('merge','merge_norm',545,57,174,'norm')+'</svg>';
  }
  let origin;
  function closeCase(restore=true) {
    if(dialog.hidden) return;
    dialog.hidden=true;
    document.body.classList.remove('csa-active');
    entry.setAttribute('aria-expanded','false');
    if(restore) {
      selectRequest(origin.request,origin.layer);
      setTracePanel(true);
      if(resume && playback===null) togglePlayback();
      entry.focus();
    }
  }
  function render(focusSelector) {
    const content = {
      layer: () => flow(),
      perf: () => '<h3>Sparse Attention</h3><p>8K Decode 下，PR #699 的泳道记录中 qk_pv 耗时最长。</p>'+benchmark(metrics.slice(0,2))+action('task','展开 qk_pv · Task 分配 →'),
      task: () => '<h3>qk_pv · Task 分配</h3>'+drawMapping()+action('parent','返回完整 CSA · 查看收益 →'),
      parent: () => '<h3>完整 CSA 节省 50.94 µs</h3>'+benchmark(metrics)+'<p>设备正确性记录　attn_out PASS</p>'+action('task','查看 Task 分配')
    };
    dialog.innerHTML = '<header><div><small>DeepSeek-V4 Flash · MTP Decode · start_pos 8192 · B4 × S2</small><h2 id="csa-title">L36 · CSA '+(stage==='layer'?'数据流':'性能调查')+'</h2></div><button data-close aria-label="退出调查">×</button></header>'+
      (stage==='layer'?'':'<nav>'+action('layer','CSA 数据流')+' › '+action('perf','Sparse Attention')+'</nav>')+
      '<section>'+content[stage]()+'</section><footer>单卡基准 · <a href="https://github.com/hw-native-sys/pypto-lib/pull/699" target="_blank" rel="noopener">pypto-lib #699 ↗</a></footer>';
    if(focusSelector) dialog.querySelector(focusSelector)?.focus();
  }
  dialog.addEventListener('click', event => {
    const button = event.target.closest('button,[data-step]');
    if(!button) return;
    if(button.hasAttribute('data-close')) return closeCase();
    if(button.dataset.step) {
      stage = button.dataset.step;
      render();
      const heading = dialog.querySelector('h3,h2');
      heading.tabIndex = -1;
      heading.focus();
    } else if(button.dataset.block !== undefined) {
      block = Number(button.dataset.block);
      render('[data-block="'+block+'"]');
    } else if(button.dataset.split !== undefined) {
      split = button.dataset.split === '1';
      render('[data-split="'+Number(split)+'"]');
    }
  });
  dialog.addEventListener('change', event => {
    row = Number(event.target.value);
    render('select');
  });
  entry.onclick = () => {
    if(!dialog.hidden) return closeCase();
    setTracePanel(false);
    origin={request:requestIndex,layer:selected};
    resume = playback !== null;
    pausePlayback();
    row = 0; block = 0; split = false; stage = 'layer';
    render();
    selectRequest(requestIndex,36);
    dialog.hidden=false;
    document.body.classList.add('csa-active');
    entry.setAttribute('aria-expanded','true');
  };
  if (new URLSearchParams(location.search).get('case') === 'csa') {
    const firstDecode=dsRequestSteps.findIndex(step=>step.phase==='decode' && step.profile);
    selectRequest(firstDecode,36);
    setTracePanel(true);
  }
  dialog.addEventListener('keydown', e=>{if(e.key==='Escape')closeCase(); else if(e.target.matches('g[data-step]') && ['Enter',' '].includes(e.key)){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));}});
  document.addEventListener('click', e=>{if(!dialog.hidden && !dialog.contains(e.target) && e.target!==entry && e.target.closest('button,select,#scene,#request-axis'))closeCase(false);},true);
}
