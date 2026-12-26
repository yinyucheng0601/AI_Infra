// Right-pane Tensor Split View for WSE Atlas:
// Tab 1 ("计算过程"): Interactive tensor shape-transformation & dependency choreography
// Tab 2 ("Tiling 过程"): Multi-level Logical -> Core -> 4-PE -> Micro-Tile / Reduction breakdown
const WseTensorSplit = (() => {
  'use strict';

  const esc = v => String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // Persistent interactive state across re-renders (per open session)
  let activeRaf = 0;
  let lastSessionKey = '';
  let computeState = {
    progress: 0,
    playing: true,
    inspection: null, // { side, operand, tile }
    sequence: []
  };
  let tilingState = {
    progress: 100,
    playing: false,
    stage: 3 // 0..3
  };

  function stopAnim() {
    if (activeRaf) {
      cancelAnimationFrame(activeRaf);
      activeRaf = 0;
    }
    computeState.playing = false;
    tilingState.playing = false;
  }

  // ---------------------------------------------------------------------------
  // 1. Resolve Tensor Context (Producer / Consumer / Step Chain)
  // ---------------------------------------------------------------------------
  function collectLayerTensors(layer, preferredOp) {
    const list = [];
    const seen = new Set();
    const push = (t, group) => {
      if (!t?.id || seen.has(t.id)) return;
      seen.add(t.id);
      list.push({ ...t, _group: group });
    };
    if (preferredOp) {
      (preferredOp.inputs || []).forEach(t => push(t, `${preferredOp.name} · 输入`));
      (preferredOp.steps || []).forEach(st => {
        (st.outputs || []).forEach(t => push(t, `${preferredOp.name} · 内部`));
      });
      (preferredOp.outputs || []).forEach(t => push(t, `${preferredOp.name} · 输出`));
    }
    if (layer) {
      for (const op of layer.operators) {
        (op.inputs || []).forEach(t => push(t, op.name));
        (op.steps || []).forEach(st => {
          (st.outputs || []).forEach(t => push(t, op.name));
        });
        (op.outputs || []).forEach(t => push(t, op.name));
      }
    }
    return list;
  }

  function resolveTensorContext(layer, preferredOp, tensorId, preferredStepIdx, roleMode) {
    if (!layer || !tensorId) return null;

    let producer = null; // { op, stepIdx, step }
    const consumers = []; // [{ op, stepIdx, step }]

    for (const op of layer.operators) {
      const steps = op.steps || [];
      for (let si = 0; si < steps.length; si++) {
        const st = steps[si];
        if ((st.outputs || []).some(t => t.id === tensorId) && !producer) {
          producer = { op, stepIdx: si, step: st };
        }
        if ((st.inputs || []).some(t => t.id === tensorId)) {
          consumers.push({ op, stepIdx: si, step: st });
        }
      }
      if (!producer && (op.outputs || []).some(t => t.id === tensorId)) {
        const si = Math.max(0, steps.length - 1);
        producer = { op, stepIdx: si, step: steps[si] || null };
      }
      if (!consumers.some(c => c.op.id === op.id) && (op.inputs || []).some(t => t.id === tensorId)) {
        consumers.push({ op, stepIdx: 0, step: steps[0] || null });
      }
    }

    // Prefer consumer matching currently selected operator if available
    const prefConsumer = (preferredOp && consumers.find(c => c.op.id === preferredOp.id)) || consumers[0] || null;

    let chosen = null;
    let activeRole = 'produce';

    if (roleMode === 'consume' && prefConsumer) {
      chosen = prefConsumer;
      activeRole = 'consume';
    } else if (roleMode === 'produce' && producer) {
      chosen = producer;
      activeRole = 'produce';
    } else {
      // Auto: if preferredOp explicitly consumes this tensor and doesn't produce it, show consumption;
      // otherwise prefer production when available, falling back to consumption (e.g. weights/caches)
      const prefProduces = producer && preferredOp && producer.op.id === preferredOp.id;
      const prefConsumes = prefConsumer && preferredOp && prefConsumer.op.id === preferredOp.id;
      if (prefProduces) {
        chosen = producer;
        activeRole = 'produce';
      } else if (prefConsumes && !producer) {
        chosen = prefConsumer;
        activeRole = 'consume';
      } else if (producer) {
        chosen = producer;
        activeRole = 'produce';
      } else if (prefConsumer) {
        chosen = prefConsumer;
        activeRole = 'consume';
      }
    }

    if (!chosen) return null;

    const op = chosen.op;
    const steps = op.steps || [];
    let stepIdx = chosen.stepIdx;
    if (preferredStepIdx != null && preferredStepIdx >= 0 && preferredStepIdx < steps.length) {
      stepIdx = preferredStepIdx;
    }
    const step = steps[stepIdx] || {
      name: op.name,
      inputs: op.inputs || [],
      outputs: op.outputs || [],
      compute: null,
      flops: op.flops || 0
    };

    return {
      op,
      steps,
      stepIdx,
      step,
      activeRole,
      hasProducer: Boolean(producer),
      hasConsumer: Boolean(prefConsumer),
      producer,
      consumer: prefConsumer
    };
  }

  // ---------------------------------------------------------------------------
  // 2. Logical 2D Matrix Projection & Dependency Modeling ("计算过程")
  // ---------------------------------------------------------------------------
  function dimProduct(dims, arr) {
    if (!Array.isArray(arr) || !arr.length) return 1;
    return arr.reduce((acc, part) => acc * (typeof part === 'number' ? part : (dims[part] || 1)), 1);
  }

  function dimLabelText(arr) {
    if (!Array.isArray(arr) || !arr.length) return '1';
    return arr.map(String).join('×');
  }

  function classifyStep(op, step) {
    const name = `${op?.id || ''} ${step?.name || ''}`.toLowerCase();
    if (step?.compute?.kind === 'gemm') {
      if (['swa', 'sparse_build', 'sparse_reuse'].includes(op?.id) || /attend/.test(name)) {
        return 'attention';
      }
      return 'gemm';
    }
    if (/norm|rms|softmax|pool|mix|select routes|weight routed|collapse/.test(name)) {
      return 'reduce';
    }
    if (/gather|retrieve|lookup|pack|update/.test(name)) {
      return 'gather';
    }
    if (/broadcast/.test(name)) {
      return 'broadcast';
    }
    return 'elementwise';
  }

  function chooseGridCount(val, maxCells, preferred) {
    if (val <= 1) return 1;
    if (preferred && val >= preferred) return clamp(preferred, 1, maxCells);
    if (val <= maxCells) {
      // Pick clean divisor up to maxCells
      for (let g = Math.min(val, maxCells); g >= 2; g--) {
        if (val % g === 0) return g;
      }
      return Math.min(val, maxCells);
    }
    const candidates = [8, 6, 4, 5, 3, 2].filter(c => c <= maxCells);
    for (const c of candidates) {
      if (val % c === 0) return c;
    }
    return Math.min(4, maxCells);
  }

  function buildOperandModel(tensor, hints = {}) {
    const rawShape = tensor.shape || [];
    const rawRes = tensor.resolved || [];
    let rows = 1, cols = 1, rowSym = '1', colSym = '1';
    let transposedNote = '';

    if (hints.explicit2D) {
      rows = hints.explicit2D.rows;
      cols = hints.explicit2D.cols;
      rowSym = hints.explicit2D.rowSym;
      colSym = hints.explicit2D.colSym;
      transposedNote = hints.explicit2D.note || '';
    } else if (rawRes.length === 0) {
      rows = 1; cols = 1; rowSym = '—'; colSym = '—';
    } else if (rawRes.length === 1) {
      rows = 1; cols = rawRes[0];
      rowSym = '1'; colSym = String(rawShape[0] ?? rawRes[0]);
    } else if (rawRes.length === 2) {
      rows = rawRes[0]; cols = rawRes[1];
      rowSym = String(rawShape[0] ?? rows);
      colSym = String(rawShape[1] ?? cols);
    } else {
      // 3D+ tensor: fold leading dims as rows, last dim as cols unless trailing dims are larger weight group
      const last = rawRes[rawRes.length - 1];
      const lead = rawRes.slice(0, -1).reduce((a, b) => a * b, 1);
      rows = lead;
      cols = last;
      rowSym = rawShape.slice(0, -1).map(String).join('×');
      colSym = String(rawShape[rawShape.length - 1] ?? last);
    }

    const isRowVec = rows === 1 && cols > 1;
    const isColVec = cols === 1 && rows > 1;
    const isScalar = rows === 1 && cols === 1;

    const maxR = hints.maxGridRows || (isRowVec ? 1 : 4);
    const maxC = hints.maxGridCols || (isColVec ? 1 : 8);

    const gridRows = hints.gridRows ?? chooseGridCount(rows, maxR, hints.prefGridRows);
    const gridCols = hints.gridCols ?? chooseGridCount(cols, maxC, hints.prefGridCols);

    const unitRows = Math.max(1, Math.ceil(rows / gridRows));
    const unitCols = Math.max(1, Math.ceil(cols / gridCols));

    return {
      id: tensor.id,
      port: tensor.port,
      label: tensor.label || tensor.port,
      dtype: tensor.dtype || '—',
      kind: tensor.kind || 'activation',
      shapeText: WseAtlasEngine.shapeText(tensor),
      bytesText: WseAtlasEngine.formatBytes(WseAtlasEngine.byteCount(tensor)),
      rows,
      cols,
      rowSym,
      colSym,
      gridRows,
      gridCols,
      unitRows,
      unitCols,
      isRowVec,
      isColVec,
      isScalar,
      roleTag: hints.roleTag || '',
      transposedNote,
      tilingHint: hints.tilingHint || null
    };
  }

  function buildComputeModel(modelDoc, op, step, selectedTensorId) {
    const dims = modelDoc?.model?.dimensions || {};
    const mode = classifyStep(op, step);
    const stepInputs = step.inputs || [];
    const stepOutputs = step.outputs || [];

    let inputs = [];
    let outputs = [];
    let formula = '';
    let modeDesc = '';
    let noteText = '';

    if (mode === 'gemm' && step.compute) {
      const mVal = dimProduct(dims, step.compute.m);
      const kVal = dimProduct(dims, step.compute.k);
      const nVal = dimProduct(dims, step.compute.n) * (step.compute.copies || 1);
      const mSym = dimLabelText(step.compute.m);
      const kSym = dimLabelText(step.compute.k);
      const nSym = (step.compute.copies && step.compute.copies > 1 ? `${step.compute.copies}×` : '') + dimLabelText(step.compute.n);

      const gM = chooseGridCount(mVal, 2);
      const gK = chooseGridCount(kVal, 4);
      const gN = chooseGridCount(nVal, 6);

      // Identify activation A and weight/B among stepInputs
      let weightIdx = stepInputs.findIndex(t => t.kind === 'parameter');
      if (weightIdx < 0 && stepInputs.length >= 2) weightIdx = 1;
      const actIdx = stepInputs.findIndex((_, i) => i !== weightIdx);

      inputs = stepInputs.map((t, idx) => {
        if (idx === actIdx) {
          return buildOperandModel(t, {
            explicit2D: { rows: mVal, cols: kVal, rowSym: mSym, colSym: kSym },
            gridRows: gM,
            gridCols: gK,
            roleTag: '矩阵 A · 行输入',
            tilingHint: { axis: 'row', label: 'M', kSplits: gK }
          });
        }
        if (idx === weightIdx) {
          return buildOperandModel(t, {
            explicit2D: { rows: kVal, cols: nVal, rowSym: kSym, colSym: nSym, note: '转置对齐 K×N' },
            gridRows: gK,
            gridCols: gN,
            roleTag: '矩阵 B · 权重',
            tilingHint: { axis: 'col', label: 'N', kSplits: gK }
          });
        }
        return buildOperandModel(t, {
          maxGridRows: gM,
          maxGridCols: 4,
          roleTag: '辅助路由 / 索引'
        });
      });

      outputs = stepOutputs.map((t, idx) => buildOperandModel(t, idx === 0
        ? {
          explicit2D: { rows: mVal, cols: nVal, rowSym: mSym, colSym: nSym },
          gridRows: gM,
          gridCols: gN,
          roleTag: '输出矩阵 C'
        }
        : { maxGridRows: gM, maxGridCols: gN, roleTag: '辅助输出' }
      ));

      formula = `GEMM · [${mSym}=${mVal}, ${kSym}=${kVal}] × [${kSym}=${kVal}, ${nSym}=${nVal}] → [${mSym}=${mVal}, ${nSym}=${nVal}]`;
      modeDesc = `按输出格归约 · A 行 (${mSym}) × B 列 (${nSym}) 沿 ${kSym} 累加`;
      noteText = `M 行分块 · N 列分块 · 虚线为沿归约维 ${kSym} 的逻辑分段（非硬件切块）`;
    } else if (mode === 'attention') {
      const bVal = dims.B || 8;
      const jVal = dims.J || 64;
      const dVal = dims.D || 512;
      const gHeads = 2;
      const gD = 4;
      const gSeq = 4;

      inputs = stepInputs.map(t => {
        if (t.port === 'query') {
          return buildOperandModel(t, {
            explicit2D: { rows: bVal * jVal, cols: dVal, rowSym: 'B×J', colSym: 'D' },
            gridRows: gHeads,
            gridCols: gD,
            roleTag: 'Query · Q',
            tilingHint: { axis: 'row', label: 'H' }
          });
        }
        if (t.port === 'win' || t.port === 'selected' || t.port === 'gathered') {
          const seqDim = t.port === 'win' ? (dims.W || 128) : (dims.T || 512);
          const seqSym = t.port === 'win' ? 'W' : 'T';
          return buildOperandModel(t, {
            explicit2D: { rows: seqDim, cols: dVal, rowSym: seqSym, colSym: 'D' },
            gridRows: gSeq,
            gridCols: gD,
            roleTag: t.port === 'win' ? '滑窗 KV' : '稀疏检索 KV',
            tilingHint: { axis: 'row', label: 'S' }
          });
        }
        return buildOperandModel(t, {
          explicit2D: { rows: 1, cols: jVal, rowSym: '1', colSym: 'J' },
          gridRows: 1,
          gridCols: gHeads,
          roleTag: 'Sink 偏置'
        });
      });

      outputs = stepOutputs.map(t => buildOperandModel(t, {
        explicit2D: { rows: bVal * jVal, cols: dVal, rowSym: 'B×J', colSym: 'D' },
        gridRows: gHeads,
        gridCols: gD,
        roleTag: '注意力输出'
      }));

      formula = `Attention · Q[B×J, D] × KV[W${step.compute?.nSum ? '+T' : ''}, D]ᵀ → Context[B×J, D]`;
      modeDesc = '按头组与特征块逐格归约 · Q × Kᵀ 归一化后加权汇聚 V';
      noteText = '头组按行对应 · 序列槽位沿键值段归约 · 细网格为逻辑块（非硬件 tile）';
    } else if (mode === 'reduce') {
      const refOut = stepOutputs[0] || stepInputs[0];
      const baseOut = buildOperandModel(refOut, { maxGridRows: 2, maxGridCols: 6 });
      const gR = baseOut.gridRows;
      const gC = baseOut.gridCols;

      inputs = stepInputs.map((t, idx) => {
        const res = t.resolved || [];
        const isSmallVec = res.length <= 1 || (res.length === 2 && res[1] <= 8);
        if (isSmallVec) {
          const sameCols = res[res.length - 1] === baseOut.cols;
          return buildOperandModel(t, {
            gridRows: sameCols ? 1 : gR,
            gridCols: sameCols ? gC : Math.min(4, res[res.length - 1] || 1),
            roleTag: t.kind === 'parameter' ? '缩放权重' : '广播系数'
          });
        }
        return buildOperandModel(t, {
          gridRows: idx === 0 ? Math.max(gR, 2) : gR,
          gridCols: gC,
          roleTag: '归约输入'
        });
      });

      outputs = stepOutputs.map((t, idx) => buildOperandModel(t, idx === 0
        ? { gridRows: gR, gridCols: gC, roleTag: '主输出' }
        : { maxGridRows: gR, maxGridCols: 4, roleTag: '统计 / 系数输出' }
      ));

      formula = `${step.name} · 沿归约维聚合后逐元素缩放写出`;
      modeDesc = '按真实依赖逐格推进 · 跨行/跨维归约并结合广播权重';
      noteText = '普通逻辑网格 · 展示归约与广播依赖关系（非硬件 tile）';
    } else {
      // Elementwise / gather / broadcast
      const ref = stepOutputs[0] || stepInputs[0];
      const base = ref ? buildOperandModel(ref, { maxGridRows: 2, maxGridCols: 6 }) : null;
      const gR = base ? base.gridRows : 2;
      const gC = base ? base.gridCols : 6;

      inputs = stepInputs.map(t => {
        const res = t.resolved || [];
        if (res.length === 1) {
          return buildOperandModel(t, {
            gridRows: 1,
            gridCols: res[0] === base?.cols ? gC : Math.min(4, res[0] || 1),
            roleTag: t.kind === 'parameter' ? '参数向量' : '索引 / 向量'
          });
        }
        return buildOperandModel(t, {
          gridRows: gR,
          gridCols: gC,
          roleTag: t.kind === 'cache' ? '缓存源' : '输入张量'
        });
      });

      outputs = stepOutputs.map(t => buildOperandModel(t, {
        gridRows: gR,
        gridCols: gC,
        roleTag: '输出张量'
      }));

      formula = `${step.name} · 逐格映射 (${inputs.map(i => i.label).join(' + ') || 'const'} → ${outputs.map(o => o.label).join(', ')})`;
      modeDesc = mode === 'gather' ? '按索引槽位从源张量汇聚写入目标槽' : '按真实依赖逐格推进';
      noteText = '普通逻辑网格 · 按依赖一一对应，非硬件 tile';
    }

    // Build dependency steps for every output logical cell
    const sequence = [];
    outputs.forEach((out, oi) => {
      for (let tile = 0; tile < out.gridRows * out.gridCols; tile++) {
        const tr = Math.floor(tile / out.gridCols);
        const tc = tile % out.gridCols;
        const refs = [];

        inputs.forEach((inp, ii) => {
          if (mode === 'gemm') {
            if (inp.tilingHint?.axis === 'row') {
              // Matrix A: entire row matching tr across all K segments
              const ar = clamp(tr, 0, inp.gridRows - 1);
              for (let ac = 0; ac < inp.gridCols; ac++) {
                refs.push({ side: 'input', operand: ii, tile: ar * inp.gridCols + ac });
              }
            } else if (inp.tilingHint?.axis === 'col') {
              // Matrix B: entire col matching tc across all K segments
              const ac = clamp(tc, 0, inp.gridCols - 1);
              for (let ar = 0; ar < inp.gridRows; ar++) {
                refs.push({ side: 'input', operand: ii, tile: ar * inp.gridCols + ac });
              }
            } else {
              const ar = clamp(tr, 0, inp.gridRows - 1);
              const ac = clamp(tc, 0, inp.gridCols - 1);
              refs.push({ side: 'input', operand: ii, tile: ar * inp.gridCols + ac });
            }
          } else if (mode === 'attention') {
            if (inp.port === 'query') {
              const ar = clamp(tr, 0, inp.gridRows - 1);
              for (let ac = 0; ac < inp.gridCols; ac++) {
                refs.push({ side: 'input', operand: ii, tile: ar * inp.gridCols + ac });
              }
            } else if (inp.port === 'sink') {
              const ac = clamp(tr, 0, inp.gridCols - 1);
              refs.push({ side: 'input', operand: ii, tile: ac });
            } else {
              // KV window / selected: all sequence rows on matching D column
              const ac = clamp(tc, 0, inp.gridCols - 1);
              for (let ar = 0; ar < inp.gridRows; ar++) {
                refs.push({ side: 'input', operand: ii, tile: ar * inp.gridCols + ac });
              }
            }
          } else if (mode === 'reduce') {
            if (inp.isRowVec) {
              const ac = clamp(tc, 0, inp.gridCols - 1);
              refs.push({ side: 'input', operand: ii, tile: ac });
            } else if (inp.gridCols === 1) {
              const ar = clamp(tr, 0, inp.gridRows - 1);
              refs.push({ side: 'input', operand: ii, tile: ar });
            } else if (inp.gridRows > out.gridRows) {
              // Reduction across rows (e.g. R streams -> H)
              const ac = clamp(tc, 0, inp.gridCols - 1);
              for (let ar = 0; ar < inp.gridRows; ar++) {
                refs.push({ side: 'input', operand: ii, tile: ar * inp.gridCols + ac });
              }
            } else {
              // Row reduction (e.g. RMSNorm along H): full row participates
              const ar = clamp(tr, 0, inp.gridRows - 1);
              for (let ac = 0; ac < inp.gridCols; ac++) {
                refs.push({ side: 'input', operand: ii, tile: ar * inp.gridCols + ac });
              }
            }
          } else {
            const ar = inp.gridRows === 1 ? 0 : clamp(tr, 0, inp.gridRows - 1);
            const ac = inp.gridCols === 1 ? 0 : clamp(tc, 0, inp.gridCols - 1);
            refs.push({ side: 'input', operand: ii, tile: ar * inp.gridCols + ac });
          }
        });

        sequence.push({
          target: { side: 'output', operand: oi, tile },
          refs
        });
      }
    });

    return { mode, inputs, outputs, sequence, formula, modeDesc, noteText, selectedTensorId };
  }

  function cellCoordRange(opnd, tileIdx) {
    const r = Math.floor(tileIdx / opnd.gridCols);
    const c = tileIdx % opnd.gridCols;
    const r0 = r * opnd.unitRows;
    const r1 = Math.min(opnd.rows, (r + 1) * opnd.unitRows) - 1;
    const c0 = c * opnd.unitCols;
    const c1 = Math.min(opnd.cols, (c + 1) * opnd.unitCols) - 1;
    return {
      r, c,
      rowRange: opnd.rows <= 1 ? '0' : `${r0}..${r1}`,
      colRange: opnd.cols <= 1 ? '0' : `${c0}..${c1}`,
      text: opnd.isRowVec
        ? `${opnd.colSym}[${c0}..${c1}]`
        : `${opnd.rowSym}[${r0}..${r1}] × ${opnd.colSym}[${c0}..${c1}]`
    };
  }

  function renderOperandGrid(opnd, side, idx, cellPx, isSelectedTensor, mode) {
    const isVec = opnd.isRowVec;
    const cw = cellPx;
    const ch = isVec ? Math.max(11, Math.round(cellPx * 0.28)) : cellPx;
    // Compute Explorer csa-tensor-stage.js tiling/grid. WSE supplies the
    // partition axis, and each cell retains its original dependency index.
    const axis = side === 'input' && !isVec
      ? opnd.tilingHint?.axis || (mode === 'reduce' ? 'row' : null) : null;
    const count = axis === 'col' ? opnd.gridCols : axis === 'row' ? opnd.gridRows : 1;
    const gap = axis === 'col' ? 4 : 8;
    const pad = count > 1 ? 6 : 0;
    const dx = cw + (axis === 'col' ? gap : 0);
    const dy = ch + (axis === 'row' ? gap : 0);
    const w = opnd.gridCols*cw + (axis === 'col' ? (count-1)*gap : 0) + 2*pad;
    const h = opnd.gridRows*ch + (axis === 'row' ? (count-1)*gap : 0) + 2*pad;
    const groups = Array(count).fill('');


    for (let r = 0; r < opnd.gridRows; r++) {
      for (let c = 0; c < opnd.gridCols; c++) {
        const i = r * opnd.gridCols + c;
        const group = axis === 'col' ? c : axis === 'row' ? r : 0;
        const x = axis === 'col' ? 0 : c*cw;
        const y = axis === 'row' ? 0 : r*ch;
        const rng = cellCoordRange(opnd, i);
        const label = `${opnd.label} · ${rng.text}`;
        const showTxt = cw >= 26 && ch >= 18;
        groups[group] += `
          <g class="ts-tile tensor-tile" tabindex="0" role="button" aria-label="${esc(label)}"
             data-ts-tile="${i}" data-ts-side="${side}" data-ts-opnd="${idx}"
             transform="translate(${x} ${y})">
            <rect x="1" y="1" width="${cw-2}" height="${ch-2}" rx="2"/>
            ${showTxt ? `<text x="${cw / 2}" y="${ch / 2 + 3.5}" text-anchor="middle">${r},${c}</text>` : ''}
          </g>`;
      }
    }

    const tilesSvg = groups.map((cells,n) => {
      if (count === 1) return cells;
      const col = axis === 'col';
      return `<g class="tensor-input-tile" data-input-tile="${n}" transform="translate(${pad+(col?n*dx:0)} ${pad+(col?0:n*dy)})">
        ${cells}</g>`;
    }).join('');

    // Compact row / col axis badges
    const axisLabels = [];
    if (opnd.tilingHint?.axis === 'row' && !isVec) {
      for (let r = 0; r < opnd.gridRows; r++) {
        axisLabels.push(`<text x="-5" y="${pad + r * dy + ch / 2 + 3}" text-anchor="end" class="ts-axis-tag">${opnd.tilingHint.label}${r}</text>`);
      }
    } else if (opnd.tilingHint?.axis === 'col' && !isVec) {
      for (let c = 0; c < opnd.gridCols; c++) {
        axisLabels.push(`<text x="${pad + c * dx + cw / 2}" y="-5" text-anchor="middle" class="ts-axis-tag">${opnd.tilingHint.label}${c}</text>`);
      }
    }

    const padL = (opnd.tilingHint?.axis === 'row' && !isVec) ? 20 : 2;
    const padT = (opnd.tilingHint?.axis === 'col' && !isVec) ? 14 : 2;
    const svgW = w + padL + 2;
    const svgH = h + padT + 2;

    const kindCls = opnd.kind === 'parameter' ? 'is-param' : opnd.kind === 'cache' ? 'is-cache' : 'is-act';
    const focusAction = !isSelectedTensor
      ? `<button type="button" class="ts-jump-tensor" data-ts-jump-tensor="${esc(opnd.id)}" title="切换到此张量查看其计算与 Tiling">聚焦 ↗</button>`
      : `<span class="tensor-current-label">当前</span>`;

    return `
      <div style="--tile-color:${PtoTensorRoleGlyph.role(opnd.kind).color}" class="ts-volume ${kindCls}${isSelectedTensor ? ' is-target-tensor' : ''}" data-ts-side="${side}" data-ts-opnd="${idx}">
        <div class="ts-vol-head">
          <b title="${esc(opnd.id)}">${esc(opnd.label)}</b>
          <span>${esc(opnd.roleTag || opnd.dtype)}</span>
          ${focusAction}
        </div>
        <div class="ts-grid-zone">
          <svg class="ts-grid tensor-grid" width="${svgW}" height="${svgH}" viewBox="${-padL} ${-padT} ${svgW} ${svgH}" role="group" aria-label="${esc(opnd.label)}">
            ${axisLabels.join('')}
            ${tilesSvg}
          </svg>
        </div>
        <div class="ts-vol-meta">
          ${opnd.rows === 1 ? opnd.cols.toLocaleString('en-US') : `${opnd.rows.toLocaleString('en-US')} × ${opnd.cols.toLocaleString('en-US')}`} · ${esc(opnd.dtype)}${opnd.transposedNote ? ` · ${esc(opnd.transposedNote)}` : ''}
        </div>
      </div>`;
  }

  function renderComputeTab(container, ctx, model, callbacks) {
    const { step, op, steps, stepIdx, activeRole, hasProducer, hasConsumer } = ctx.tCtx;
    const paneW = container.clientWidth || 540;
    const maxCols = Math.max(
      ...model.inputs.map(o => o.gridCols),
      ...model.outputs.map(o => o.gridCols),
      4
    );
    // Fit comfortably inside pane without horizontal overflow
    const inputCount = model.inputs.length;
    const availW = inputCount >= 2 ? Math.max(180, (paneW - 92) / Math.min(2, inputCount)) : Math.max(240, paneW - 76);
    const cellPx = clamp(Math.floor(availW / Math.max(4, maxCols)), 26, 38);

    const stepChainHtml = steps.length > 1
      ? `<div class="ts-step-chain is-compact" role="group" aria-label="算子内部计算步骤"><span class="ts-label">步骤</span>
          ${steps.map((st, i) => `
            <button type="button" class="ts-step-pill" data-ts-step="${i}" aria-current="${i === stepIdx ? 'step' : 'false'}">
              <span>${i + 1}. ${esc(st.name)}</span>
            </button>`).join('<span class="ts-step-arrow">›</span>')}
        </div>`
      : '';

    const sameOp = hasProducer && hasConsumer && ctx.tCtx.producer.op.id === ctx.tCtx.consumer.op.id;
    const roleSwitchHtml = (hasProducer && hasConsumer)
      ? `<div class="ts-role-switch" role="group" aria-label="观察视角"><span class="ts-label">视角</span>
          <button type="button" data-ts-role="produce" aria-pressed="${activeRole === 'produce'}">${sameOp ? '产出' : '产出 · '+esc(ctx.tCtx.producer.op.name)}</button>
          <button type="button" data-ts-role="consume" aria-pressed="${activeRole === 'consume'}">${sameOp ? '消费' : '消费 · '+esc(ctx.tCtx.consumer.op.name)}</button>
        </div>`
      : '';

    const inputsHtml = model.inputs.length
      ? model.inputs.map((o, i) => renderOperandGrid(o, 'input', i, cellPx, o.id === ctx.tensorId, model.mode)).join('')
      : `<div class="ts-const-pill ui-tag">常数初始化</div>`;

    const outputsHtml = model.outputs.map((o, i) =>
      renderOperandGrid(o, 'output', i, cellPx, o.id === ctx.tensorId, model.mode)
    ).join('');

    const flopsBadge = step.flops ? `<span class="ts-flops-tag ui-tag">${esc(WseAtlasEngine.formatFlops(step.flops))}</span>` : '';

    return `
      <div class="ts-compute-wrap is-compact">
        ${(roleSwitchHtml || stepChainHtml) ? `<div class="ts-compute-nav">${roleSwitchHtml}${stepChainHtml}</div>` : ''}
        <div class="ts-transform" data-ts-stage>
          <div class="ts-operands" data-side="input">${inputsHtml}</div>

          <div class="ts-choreography is-compact">
            <div class="ts-op-title"${steps.length > 1 && !flopsBadge ? ' hidden' : ''}>
              ${steps.length > 1 ? '' : '<b>'+esc(step.name)+'</b>'}
              ${flopsBadge}
            </div>

          </div>

          <div class="ts-operands" data-side="output">${outputsHtml}</div>

          <svg class="ts-correspondence tensor-correspondence" aria-hidden="true">
            <g data-ts-hover-arcs data-tensor-hover></g>
            <g data-ts-play-arcs data-tensor-arcs></g>
          </svg>
        </div>

        <div class="ts-readout" data-ts-readout></div>
        ${window.atlasTransport.render('计算过程')}
      </div>`;
  }

  function wireComputeInteractions(container, model, callbacks) {
    const stage = container.querySelector('[data-ts-stage]');
    if (!stage) return;

    const tileSelector = p => `[data-ts-side="${p.side}"][data-ts-opnd="${p.operand}"][data-ts-tile="${p.tile}"]`;

    function tileCenter(el) {
      const sRect = stage.getBoundingClientRect();
      const rectEl = el.classList.contains('tensor-input-tile') ? el : el.querySelector('rect') || el;
      const r = rectEl.getBoundingClientRect();
      // Arc paths live in the unscaled stage, including inside an SVG camera.
      const scale = stage.closest('.td-camera')?.getScreenCTM()?.a || 1;
      return {
        x: (r.left - sRect.left + r.width / 2) / scale,
        y: (r.top - sRect.top + r.height / 2) / scale,
        top: (r.top - sRect.top) / scale,
        bottom: (r.bottom - sRect.top) / scale
      };
    }

    function arcPath(aEl, bEl) {
      const a = tileCenter(aEl.closest('.tensor-input-tile') || aEl);
      const b = tileCenter(bEl);
      const x1 = a.x, y1 = a.bottom;
      const x2 = b.x, y2 = b.top;
      // One horizontal bus per input group. Wrap around earlier rows in split panes.
      const row = bEl.closest('.ts-operands');
      const card = bEl.closest('.ts-volume');
      const lane = row.offsetTop - 68 + 44 * x1 / stage.offsetWidth;
      const start = `M${x1} ${y1} V${lane}`;
      if (card.offsetTop > row.firstElementChild.offsetHeight) {
        const edge = x2 < stage.offsetWidth / 2 ? 6 : stage.offsetWidth - 6;
        const entry = row.offsetTop + card.offsetTop - 24;
        return `${start} H${edge} V${entry} H${x2} V${y2}`;
      }
      return `${start} H${x2} V${y2}`;
    }

    function setReadout(mainText, subText) {
      const el = container.querySelector('[data-ts-readout]');
      if (!el) return;
      el.innerHTML = `<span class="ts-readout-formula">${esc(mainText)}</span><small>${esc(subText)}</small>`;
    }

    function paintInspection(insp) {
      const hoverG = stage.querySelector('[data-ts-hover-arcs]');
      const playG = stage.querySelector('[data-ts-play-arcs]');
      if (!hoverG) return;
      stage.querySelectorAll('.ts-tile').forEach(el => el.classList.remove('is-corr', 'is-focus'));

      if (!insp) {
        hoverG.innerHTML = '';
        paintComputeProgress();
        container.querySelector('[data-ts-readout]')?.replaceChildren();
        return;
      }

      if (playG) playG.innerHTML = '';
      stage.querySelectorAll('.is-feeding,.is-current').forEach(el=>el.classList.remove('is-feeding','is-current'));
      const relatedSteps = insp.side === 'output'
        ? model.sequence.filter(s => s.target.operand === insp.operand && s.target.tile === insp.tile)
        : model.sequence.filter(s => s.refs.some(r => r.operand === insp.operand && r.tile === insp.tile));

      const arcs = [];
      const focusEl = stage.querySelector(tileSelector(insp));
      if (focusEl) focusEl.classList.add('is-focus');

      const touchedInputs = new Set();
      const touchedOutputs = new Set();

      // Compute Explorer csa-tensor-stage.js highlight/routes: only fan out
      // from the inspected source, or collect all inputs of an inspected result.
      const seen = new Set();
      relatedSteps.forEach(s => {
        const outEl = stage.querySelector(tileSelector(s.target));
        if (outEl) {
          outEl.classList.add('is-corr');
          touchedOutputs.add(`${s.target.operand}:${s.target.tile}`);
        }
        s.refs.forEach(ref => {
          if (insp.side === 'input' && (ref.operand !== insp.operand || ref.tile !== insp.tile)) return;
          const inEl = stage.querySelector(tileSelector(ref));
          if (inEl) {
            inEl.classList.add('is-corr');
            touchedInputs.add(`${ref.operand}:${ref.tile}`);
            const group = inEl.closest('.tensor-input-tile')?.dataset.inputTile ?? ref.tile;
            const route = [ref.operand,group,s.target.operand,s.target.tile].join(':');
            if (outEl && !seen.has(route)) {
              seen.add(route);
              arcs.push(`<path d="${arcPath(inEl, outEl)}"/>`);
            }
          }
        });
      });

      hoverG.innerHTML = arcs.join('');

      // Detailed coordinate readout
      const opnd = (insp.side === 'input' ? model.inputs : model.outputs)[insp.operand];
      if (opnd) {
        const coord = cellCoordRange(opnd, insp.tile);
        if (insp.side === 'output') {
          const step0 = relatedSteps[0];
          const srcSummary = (step0?.refs || []).reduce((map, ref) => {
            const io = model.inputs[ref.operand];
            if (!io) return map;
            const list = map.get(io.label) || [];
            list.push(cellCoordRange(io, ref.tile).text);
            map.set(io.label, list);
            return map;
          }, new Map());
          const srcDesc = [...srcSummary.entries()].map(([k, v]) => `${k} (${v.length > 2 ? `${v[0]} … ${v[v.length - 1]}` : v.join(', ')})`).join(' + ');
          setReadout(
            `输出 ${opnd.label} · 格 (${coord.r},${coord.c}) · ${coord.text}`,
            srcDesc ? `依赖输入：${srcDesc}` : '常数或本地初始化生成'
          );
        } else {
          setReadout(
            `输入 ${opnd.label} · 格 (${coord.r},${coord.c}) · ${coord.text}`,
            `参与生成下游 ${touchedOutputs.size} 个输出逻辑格`
          );
        }
      }
    }

    function paintComputeProgress() {
      const seq = model.sequence;
      const playG = stage.querySelector('[data-ts-play-arcs]');
      window.atlasTransport.update(container,computeState.progress,computeState.playing,'计算过程');
      if (!seq.length || computeState.inspection) return;

      const pos = (computeState.progress / 100) * seq.length;
      const idx = Math.min(seq.length - 1, Math.floor(pos));
      const phase = computeState.progress >= 100 ? 1 : (pos - idx);
      const step = seq[idx];

      stage.querySelectorAll('.ts-tile').forEach(el => {
        el.classList.remove('is-complete', 'is-current', 'is-feeding');
      });

      for (let i = 0; i < seq.length; i++) {
        const s = seq[i];
        const outEl = stage.querySelector(tileSelector(s.target));
        if (!outEl) continue;
        if (i < idx || computeState.progress >= 100) outEl.classList.add('is-complete');
        if (i === idx && computeState.progress < 100) outEl.classList.add('is-current');
      }

      const arcs = [];
      const outEl = stage.querySelector(tileSelector(step.target));
      if (outEl) {
        const totalRefs = Math.max(1, step.refs.length);
        step.refs.forEach((ref, j) => {
          const inEl = stage.querySelector(tileSelector(ref));
          if (!inEl) return;
          const t = clamp(phase * totalRefs - j, 0, 1);
          if (computeState.progress < 100 && t > 0) inEl.classList.add('is-feeding');
          if (t > 0) {
            arcs.push(`<path d="${arcPath(inEl, outEl)}" style="opacity:${t >= 1 ? 0.45 : 0.95}" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${(1 - t).toFixed(3)}"/>`);
          }
        });
      }
      if (playG) playG.innerHTML = arcs.join('');
    }

    let rate = 1;
    function startComputePlay() {
      stopAnim();
      computeState.inspection = null;
      container.querySelector('[data-ts-readout]')?.replaceChildren();
      const hoverG = stage.querySelector('[data-ts-hover-arcs]');
      if (hoverG) hoverG.innerHTML = '';
      if (computeState.progress >= 100) computeState.progress = 0;
      computeState.playing = true;

      const initial = computeState.progress;
      const start = performance.now();
      const duration = clamp(model.sequence.length * 260, 2200, 5600) / rate;

      const tick = now => {
        if (!computeState.playing) return;
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        computeState.progress = reduced ? 100 : clamp(initial + ((now - start) / duration) * 100, 0, 100);
        if (computeState.progress >= 100) {
          computeState.playing = false;
        }
        paintComputeProgress();
        if (computeState.playing) activeRaf = requestAnimationFrame(tick);
        else activeRaf = 0;
      };
      activeRaf = requestAnimationFrame(tick);
    }

    // Bind buttons & sliders
    const playBtn = container.querySelector('[data-ts-play]');
    if (playBtn) {
      playBtn.onclick = () => {
        if (computeState.playing) {
          stopAnim();
          paintComputeProgress();
        } else {
          startComputePlay();
        }
      };
    }

    const rangeEl = container.querySelector('[data-ts-progress]');
    if (rangeEl) {
      rangeEl.oninput = () => {
        stopAnim();
        computeState.inspection = null;
        computeState.progress = Number(rangeEl.value);
        paintInspection(null);
      };
    }

    container.querySelector('[data-ts-reset]').onclick = () => { computeState.progress=0; startComputePlay(); };
    container.querySelector('[data-ts-rate]').onclick = e => {
      rate = rate===1 ? 2 : rate===2 ? .5 : 1;
      e.currentTarget.textContent = rate+'×';
      if(computeState.playing) startComputePlay();
    };

    // Tile hover / click inspection
    stage.querySelectorAll('.ts-tile').forEach(el => {
      const payload = {
        side: el.dataset.tsSide,
        operand: Number(el.dataset.tsOpnd),
        tile: Number(el.dataset.tsTile)
      };
      el.addEventListener('pointerenter', () => {
        computeState.inspection = payload;
        paintInspection(payload);
      });
      el.addEventListener('focus', () => {
        computeState.inspection = payload;
        paintInspection(payload);
      });
      el.addEventListener('click', () => {
        stopAnim();
        paintComputeProgress();
        computeState.inspection = payload;
        paintInspection(payload);
      });
    });

    stage.addEventListener('pointerleave', () => {
      if (computeState.inspection) {
        computeState.inspection = null;
        paintInspection(null);
      }
    });

    // Step chain & role switching & tensor jumping
    container.querySelectorAll('[data-ts-step]').forEach(btn => {
      btn.onclick = () => {
        stopAnim();
        callbacks.onPickStep?.(Number(btn.dataset.tsStep));
      };
    });
    container.querySelectorAll('[data-ts-role]').forEach(btn => {
      btn.onclick = () => {
        stopAnim();
        callbacks.onRoleChange?.(btn.dataset.tsRole);
      };
    });
    container.querySelectorAll('[data-ts-jump-tensor]').forEach(btn => {
      btn.onclick = () => {
        stopAnim();
        callbacks.onPickTensor?.(btn.dataset.tsJumpTensor);
      };
    });

    // Initial paint / autoplay
    requestAnimationFrame(() => {
      if (!container.isConnected) return;
      if (computeState.playing) startComputePlay();
      else paintComputeProgress();
    });
  }

  // ---------------------------------------------------------------------------
  // 3. Multi-Level Tiling View ("Tiling 过程": Logical -> Core -> 4-PE -> Micro-Tile)
  // ---------------------------------------------------------------------------
  function buildCoreTilingSvg(tDesc, focusCore) {
    const owners = tDesc.owners || [];
    const n = owners.length;
    const W = 460;

    if (!n) {
      return `<svg class="ts-tiling-svg" viewBox="0 0 ${W} 88"><rect x="16" y="18" width="${W - 32}" height="48" rx="8" class="ts-core-empty"/><text x="${W / 2}" y="46" text-anchor="middle" class="ts-svg-muted">未分配固定核片（逻辑张量）</text></svg>`;
    }

    // 2D Grid modes: Attention 16 groups x 5 rows (80 cores) or 16 root cores
    if (tDesc.mode === 'grid-token-head' || tDesc.mode === 'grid-window-pos' || tDesc.mode === 'grid-roots-16') {
      const isRoots = tDesc.mode === 'grid-roots-16';
      const rows = isRoots ? 1 : 5;
      const cols = 16;
      const padL = 56, padT = 24, padR = 12, padB = 18;
      const cellW = (W - padL - padR) / cols;
      const cellH = isRoots ? 38 : 22;
      const H = padT + rows * cellH + padB;
      const winLabels = ['W 0..25', 'W 26..51', 'W 52..77', 'W 78..102', 'W 103..127'];

      let inner = '';
      for (let t = 0; t < 8; t++) {
        const gx = padL + t * 2 * cellW;
        inner += `<text x="${(gx + cellW).toFixed(1)}" y="14" text-anchor="middle" class="ts-svg-tick">T${t}</text>`;
        if (t > 0) inner += `<line x1="${gx.toFixed(1)}" y1="${padT - 4}" x2="${gx.toFixed(1)}" y2="${padT + rows * cellH}" class="ts-svg-sep"/>`;
      }

      for (let r = 0; r < rows; r++) {
        const lbl = isRoots ? '根核输出' : (tDesc.mode === 'grid-window-pos' ? winLabels[r] : `行 ${r}`);
        inner += `<text x="${padL - 6}" y="${(padT + r * cellH + cellH / 2 + 3.5).toFixed(1)}" text-anchor="end" class="ts-svg-tick">${lbl}</text>`;
        for (let g = 0; g < 16; g++) {
          const token = Math.floor(g / 2);
          const half = g % 2;
          const reticle = Math.floor(token / 2);
          const col = (token % 2) * 3 + half;
          const idx = (reticle * 5 + r) * 6 + col;
          const cid = `c${idx}`;
          const isSel = cid === focusCore;
          const isRoot = r === 0;
          const x = padL + g * cellW + 1;
          const y = padT + r * cellH + 1;
          inner += `
            <g class="ts-core-hit" data-ts-core="${cid}" tabindex="0" role="button" aria-label="${cid} Token ${token} 头 ${half * 32}-${half * 32 + 31}">
              <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(cellW - 2).toFixed(1)}" height="${(cellH - 2).toFixed(1)}" rx="3"
                    class="ts-core-cell${isSel ? ' is-sel' : ''}${isRoot ? ' is-root' : ''}"/>
              ${isSel || isRoots ? `<text x="${(x + (cellW - 2) / 2).toFixed(1)}" y="${(y + (cellH - 2) / 2 + 3).toFixed(1)}" text-anchor="middle" class="ts-core-lbl${isSel ? ' is-sel' : ''}">${cid}</text>` : ''}
            </g>`;
        }
      }
      return `<svg class="ts-tiling-svg" viewBox="0 0 ${W} ${H}">${inner}</svg>`;
    }

    // 64-core WoA / WoB: 8 Groups (G) x 8 Cores (Z/K)
    if (tDesc.mode === 'linear-woa-64' || tDesc.mode === 'linear-wob-64') {
      const rows = 8, cols = 8;
      const padL = 44, padT = 22, padR = 12, padB = 14;
      const cellW = (W - padL - padR) / cols;
      const cellH = 19;
      const H = padT + rows * cellH + padB;

      let inner = `<text x="${padL + (W - padL - padR) / 2}" y="13" text-anchor="middle" class="ts-svg-tick">${tDesc.mode === 'linear-woa-64' ? '组内输出列 Z（每核 128 列）' : '输入归约维 K = G×Z（每核 128 列）'}</text>`;
      for (let g = 0; g < rows; g++) {
        inner += `<text x="${padL - 6}" y="${(padT + g * cellH + cellH / 2 + 3.5).toFixed(1)}" text-anchor="end" class="ts-svg-tick">G${g}</text>`;
        for (let j = 0; j < cols; j++) {
          const cid = `c${g * 8 + j}`;
          const isSel = cid === focusCore;
          const x = padL + j * cellW + 1.5;
          const y = padT + g * cellH + 1.5;
          inner += `
            <g class="ts-core-hit" data-ts-core="${cid}" tabindex="0" role="button" aria-label="${cid} 组 G${g} 槽 ${j}">
              <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(cellW - 3).toFixed(1)}" height="${(cellH - 3).toFixed(1)}" rx="3"
                    class="ts-core-cell${isSel ? ' is-sel' : ''}"/>
              <text x="${(x + (cellW - 3) / 2).toFixed(1)}" y="${(y + (cellH - 3) / 2 + 3).toFixed(1)}" text-anchor="middle" class="ts-core-lbl${isSel ? ' is-sel' : ''}">${cid}</text>
            </g>`;
        }
      }
      return `<svg class="ts-tiling-svg" viewBox="0 0 ${W} ${H}">${inner}</svg>`;
    }

    // Replicated tensor
    if (tDesc.mode === 'replicated') {
      const H = 82;
      const preview = owners.slice(0, 12);
      const pw = (W - 32) / Math.max(1, preview.length);
      let strips = preview.map((cid, i) => {
        const isSel = cid === focusCore;
        return `<g class="ts-core-hit" data-ts-core="${cid}">
          <rect x="${(16 + i * pw + 1.5).toFixed(1)}" y="24" width="${(pw - 3).toFixed(1)}" height="32" rx="4" class="ts-core-cell${isSel ? ' is-sel' : ''}"/>
          <text x="${(16 + i * pw + pw / 2).toFixed(1)}" y="43" text-anchor="middle" class="ts-core-lbl${isSel ? ' is-sel' : ''}">${cid}</text>
        </g>`;
      }).join('');
      return `<svg class="ts-tiling-svg" viewBox="0 0 ${W} ${H}">
        <text x="16" y="15" class="ts-svg-tick">完整张量副本 · 驻留于 ${n} 个核${n > 12 ? '（展示前 12 核）' : ''}</text>
        ${strips}
        <text x="${W / 2}" y="72" text-anchor="middle" class="ts-svg-muted">未沿维度切分，各参与核共享读取完整小张量</text>
      </svg>`;
    }

    // Linear sharding across 1..80+ cores (e.g. H=5120 / 80 cores = 64 cols/core, or 40 cores = 128 cols/core)
    const padX = 16, padT = 22, barH = 44, padB = 26;
    const H = padT + barH + padB;
    const barW = W - padX * 2;
    const stepW = barW / n;
    const roots = tDesc.roots || new Set();

    let strips = '';
    owners.forEach((cid, i) => {
      const isSel = cid === focusCore;
      const isRoot = roots.has(cid);
      const x = padX + i * stepW;
      const w = Math.max(2, stepW - (n <= 40 ? 1.2 : 0.45));
      strips += `
        <g class="ts-core-hit" data-ts-core="${cid}" tabindex="0" role="button" aria-label="${cid} 切片 ${i + 1}/${n}">
          <rect x="${x.toFixed(2)}" y="${padT}" width="${w.toFixed(2)}" height="${barH}" rx="${n <= 20 ? 3 : 1}"
                class="ts-core-cell${isSel ? ' is-sel' : ''}${isRoot ? ' is-root' : ''}${i % 2 === 1 ? ' is-alt' : ''}"/>
          ${n <= 16 ? `<text x="${(x + w / 2).toFixed(1)}" y="${padT + barH / 2 + 3.5}" text-anchor="middle" class="ts-core-lbl${isSel ? ' is-sel' : ''}">${cid}</text>` : ''}
        </g>`;
    });

    // Focus marker above selected strip
    const selIdx = owners.indexOf(focusCore);
    let focusMarker = '';
    if (selIdx >= 0) {
      const fx = padX + (selIdx + 0.5) * stepW;
      focusMarker = `
        <path d="M${fx.toFixed(1)} ${padT} l-4 -6 h8 Z" class="ts-focus-pin"/>
        <text x="${clamp(fx, 78, W - 78).toFixed(1)}" y="${padT + barH + 16}" text-anchor="middle" class="ts-svg-focus">已选 ${focusCore} · 第 ${selIdx + 1}/${n} 片</text>`;
    }

    const axisTitle = tDesc.splitAxis
      ? `沿 ${tDesc.splitAxis}${tDesc.splitTotal ? ` (${tDesc.splitTotal.toLocaleString('en-US')})` : ''} 维均分 ${n} 核`
      : `分布于 ${n} 核`;

    return `
      <svg class="ts-tiling-svg" viewBox="0 0 ${W} ${H}">
        <text x="${padX}" y="13" class="ts-svg-tick">${esc(axisTitle)}</text>
        <text x="${W - padX}" y="13" text-anchor="end" class="ts-svg-tick">${esc(owners[0])} … ${esc(owners[n - 1])}</text>
        ${strips}
        ${focusMarker}
      </svg>`;
  }

  function buildMicroTileBlock(tDesc, slice, opCore, focusPe, focusCore) {
    const peSlice = slice?.peSlices?.[focusPe] || null;
    const peOp = opCore?.pes?.[focusPe] || null;

    let title = `PE${focusPe} 本地微块与执行节拍`;
    let badges = [];
    let tilesHtml = '';
    let flowText = peOp?.detail || peSlice?.range || '按本 PE 本地切片顺序访存计算';

    if (tDesc.mode === 'linear-wob-64') {
      title = `PE${focusPe} 轮转列块循环（b ≡ ${focusPe} mod 4 · 共 40 块 × N32）`;
      badges = ['总输出 160 块 × 32 列', `PE${focusPe} 负责 40 块 (1280 列)`, '64 核部分和 → 80 核定向归约'];
      const cells = Array.from({ length: 16 }, (_, b) => {
        const hit = b % 4 === focusPe;
        return `<div class="ts-micro-cell${hit ? ' is-active' : ''}"><span>B${b}</span><small>${b * 32}</small></div>`;
      }).join('');
      tilesHtml = `<div class="ts-micro-grid cols-8">${cells}</div><div class="ts-micro-cap">示意前 16 个 N32 输出块（总 160 块），步长 128 列，零跨 PE 搬运直对下游归约核</div>`;
    } else if (tDesc.mode === 'linear-woa-64') {
      title = `PE${focusPe} 连续 N32 输出面板累加`;
      badges = ['单核 128 列 ÷ 4 PE', '每 PE 连续 32 列 (N32)', '沿 K=4096 分块累加'];
      const cells = [0, 1, 2, 3].map(p => `<div class="ts-micro-cell${p === focusPe ? ' is-active' : ''}"><span>PE${p}</span><small>N32</small></div>`).join('');
      tilesHtml = `<div class="ts-micro-grid cols-4">${cells}</div><div class="ts-micro-cap">本核 128 列平分给 4 个执行单元，各连续负责 32 列</div>`;
    } else if (tDesc.mode === 'linear-h80-parity') {
      const idx = Number(String(focusCore).slice(1)) || 0;
      const even = idx % 2 === 0;
      title = `${focusCore}（${even ? '偶数核' : '奇数核'}）定向归约 · 奇偶 PE 对齐`;
      badges = [even ? '活跃：PE0 / PE1' : '活跃：PE2 / PE3', '按序累加 64 生产核部分和', '直接写出紧凑 BF16'];
      const cells = [0, 1, 2, 3].map(p => {
        const active = even ? p < 2 : p >= 2;
        return `<div class="ts-micro-cell${p === focusPe ? ' is-active' : ''}${!active ? ' is-idle' : ''}"><span>PE${p}</span><small>${active ? '归约 32 列' : '空闲'}</small></div>`;
      }).join('');
      tilesHtml = `<div class="ts-micro-grid cols-4">${cells}</div><div class="ts-micro-cap">奇偶核配对使读块 PE 编号与生产端写块 PE 严格一致，消除核内跨 PE 搬运</div>`;
    } else if (['grid-token-head', 'grid-window-pos', 'grid-roots-16'].includes(tDesc.mode)) {
      title = `同列 5 核窗口分段 → 组根核归约 · PE${focusPe} 负责 8 个注意力头`;
      badges = ['5 核切分 128 槽 (26/26/26/25/25)', '每 PE 独享 8 个头', '局部峰值与加权和回传根核'];
      const splits = ['行0·根核 [0..25]', '行1 [26..51]', '行2 [52..77]', '行3 [78..102]', '行4 [103..127]'];
      const cells = splits.map((s, i) => `<div class="ts-micro-cell${i === 0 ? ' is-active' : ''}"><span>${s.split(' ')[0]}</span><small>${s.split(' ')[1] || ''}</small></div>`).join('');
      tilesHtml = `<div class="ts-micro-grid cols-5">${cells}</div><div class="ts-micro-cap">同列 5 个核并行计算各窗口段，行 1–4 局部结果汇入行 0 组根核合并</div>`;
    } else if (tDesc.mode === 'linear-h80-cols' || tDesc.mode === 'linear-h40-cols') {
      const isShared = tDesc.mode === 'linear-h40-cols';
      title = `PE${focusPe} 微块计算 (${isShared ? 'M8×N32' : 'M8×N16'}) → 汇集至槽根核`;
      badges = [isShared ? '后 40 核 · 每核 128 列' : '前 80 核 · 每核 64 列', isShared ? '根核 c90' : '根核 c0 / c30 / c60', `当前 PE 切片 ${peSlice?.shape || '—'}`];
      const cells = [0, 1, 2, 3].map(p => `<div class="ts-micro-cell${p === focusPe ? ' is-active' : ''}"><span>PE${p}</span><small>${isShared ? 'N32' : 'N16'}</small></div>`).join('');
      tilesHtml = `<div class="ts-micro-grid cols-4">${cells}</div><div class="ts-micro-cap">各核沿隐藏维横切并行算出局部列片，随后按专家槽汇集至根核</div>`;
    } else if (tDesc.mode === 'linear-h80-token') {
      title = `PE${focusPe} 按 Token 切分（2 行 × 64 列）与跨核归一化统计`;
      badges = ['80 核各持 64 列', '4 PE 各领 2 Token', '跨 80 核汇总 RMS 统计量'];
      const cells = [0, 1, 2, 3].map(p => `<div class="ts-micro-cell${p === focusPe ? ' is-active' : ''}"><span>T${p * 2}–T${p * 2 + 1}</span><small>PE${p}</small></div>`).join('');
      tilesHtml = `<div class="ts-micro-grid cols-4">${cells}</div><div class="ts-micro-cap">每个执行单元处理连续 2 个 token 的 64 列，并参与跨核归约求和</div>`;
    } else {
      badges = [`${tDesc.owners.length} 参与核`, `聚焦核 ${focusCore}`, `PE${focusPe} · ${peSlice?.shape || '共享读'}`];
      const cells = [0, 1, 2, 3].map(p => `<div class="ts-micro-cell${p === focusPe ? ' is-active' : ''}"><span>PE${p}</span><small>${slice?.peSlices?.[p]?.label?.slice(0, 10) || '切片'}</small></div>`).join('');
      tilesHtml = `<div class="ts-micro-grid cols-4">${cells}</div>`;
    }

    return `
      <div class="ts-micro-panel">
        <div class="ts-micro-head">
          <b>${esc(title)}</b>
          <div class="ts-micro-badges">${badges.map(b => `<span class="ui-tag">${esc(b)}</span>`).join('')}</div>
        </div>
        ${tilesHtml}
        <p class="ts-micro-note">${esc(flowText)}</p>
      </div>`;
  }

  function renderTilingTab(container, ctx, tDesc) {
    const owners = tDesc.owners || [];
    const focusCore = owners.includes(ctx.focusCore) ? ctx.focusCore : (owners[0] || 'c0');
    const focusPe = clamp(ctx.focusPe ?? 0, 0, 3);
    const slice = tDesc.sliceForCore(focusCore);
    const opCore = ctx.op ? window.WseTensorObserve?.describeOpCore?.(ctx.deployDoc, ctx.layer, ctx.op, focusCore) : null;
    const coreIdx = owners.indexOf(focusCore);
    const meta = window.WseTensorObserve?.coreMeta?.(focusCore) || { reticleId: 'D0', row: 0, col: 0 };

    // Quick contrast core chips (e.g. even vs odd core for wo output, root vs worker for attention)
    const quickCores = [];
    if (owners.length >= 2) {
      quickCores.push({ cid: owners[0], tag: tDesc.mode === 'linear-h80-parity' ? `${owners[0]} 偶` : (tDesc.roots?.has(owners[0]) ? `${owners[0]} 根` : owners[0]) });
      const second = tDesc.mode === 'linear-h80-parity'
        ? owners.find(c => Number(c.slice(1)) % 2 === 1)
        : (tDesc.mode === 'grid-token-head' || tDesc.mode === 'grid-window-pos')
          ? owners.find(c => !tDesc.roots?.has(c))
          : owners[Math.floor(owners.length / 2)];
      if (second && second !== owners[0]) {
        quickCores.push({ cid: second, tag: tDesc.mode === 'linear-h80-parity' ? `${second} 奇` : (tDesc.mode === 'grid-token-head' ? `${second} 组员` : second) });
      }
      const last = owners[owners.length - 1];
      if (last && !quickCores.some(q => q.cid === last)) {
        quickCores.push({ cid: last, tag: last });
      }
    }

    const stages = [
      { id: 0, label: '① 逻辑张量' },
      { id: 1, label: '② 核级切分' },
      { id: 2, label: '③ 核内 4-PE' },
      { id: 3, label: '④ 微块与归约' }
    ];
    const activeStage = tilingState.stage;

    const peCardsHtml = (slice?.peSlices || [0, 1, 2, 3].map(p => ({ pe: p, inactive: false, label: '共享读', shape: tDesc.logicalShape, bytes: '—', range: '' })))
      .map(ps => `
        <button type="button" class="ts-pe-card ui-card${ps.inactive ? ' is-idle' : ''}${ps.pe === focusPe ? ' is-sel' : ''}" data-ts-pe="${ps.pe}" aria-pressed="${ps.pe === focusPe}">
          <div class="ts-pe-top">
            <span class="ts-pe-name"><i></i>PE${ps.pe}</span>
            <span class="ts-pe-bytes">${esc(ps.bytes)}</span>
          </div>
          <div class="ts-pe-shape">${esc(ps.shape)}</div>
          <div class="ts-pe-range">${esc(ps.label)}</div>
        </button>`).join('');

    const coreSvg = ctx.detailOnly ? '' : buildCoreTilingSvg(tDesc, focusCore);
    const microHtml = buildMicroTileBlock(tDesc, slice, opCore, focusPe, focusCore);

    const provTag = tDesc.verifiedPe
      ? '<span class="ts-prov is-real">实测切分规则</span>'
      : '<span class="ts-prov">核集实测 · 切片推导</span>';

    if (ctx.detailOnly) {
      return `
        <div class="ts-tiling-wrap is-detail-only" data-ts-tiling-stage="3">
          <section class="ts-tcard is-s2 is-lit">
            <div class="ts-tcard-head">
              <div>
                <b>核内 4-PE 切片明细（${esc(focusCore)} → PE0–PE3）</b>
                ${provTag}
              </div>
              <div class="ts-core-nav">
                <button type="button" data-ts-core-step="-1" ${coreIdx <= 0 ? 'disabled' : ''} aria-label="上一核" data-ui-action="prev"><svg class="ui-icon" aria-hidden="true"><use href="#ui-prev"/></svg></button>
                <span class="ts-core-cur">${esc(focusCore)} · ${esc(meta.reticleId)} (${meta.row},${meta.col})</span>
                <button type="button" data-ts-core-step="1" ${coreIdx < 0 || coreIdx >= owners.length - 1 ? 'disabled' : ''} aria-label="下一核" data-ui-action="next"><svg class="ui-icon" aria-hidden="true"><use href="#ui-next"/></svg></button>
              </div>
            </div>
            ${quickCores.length ? `<div class="ts-quick-cores"><span>快速对比核：</span>${quickCores.map(q => `<button type="button" data-ts-core="${q.cid}" aria-pressed="${q.cid === focusCore}">${esc(q.tag)}</button>`).join('')}<span style="margin-left:auto;">${esc(slice?.localShape || tDesc.logicalShape)}（${esc(slice?.bytes || tDesc.totalBytes)}）${slice?.coord ? ` · ${esc(slice.coord)}` : ''}</span></div>` : ''}
            <div class="ts-pe-grid">${peCardsHtml}</div>
            <p class="ts-tcard-rule">${esc(tDesc.peRule)}</p>
          </section>

          <div class="ts-tflow-arrow is-lit">
            <span>↓ PE${focusPe} 微块计算与跨核归约</span>
          </div>

          <section class="ts-tcard is-s3 is-lit">
            ${microHtml}
          </section>
        </div>`;
    }

    return `
      <div class="ts-tiling-wrap" data-ts-tiling-stage="${activeStage}">
        <div class="ts-tiling-bar">
          <div class="ts-stage-pills" role="group" aria-label="Tiling 阶段">
            ${stages.map(s => `<button type="button" class="ts-stage-pill${activeStage >= s.id ? ' is-reached' : ''}${activeStage === s.id ? ' is-cur' : ''}" data-ts-tstage="${s.id}">${s.label}</button>`).join('')}
          </div>
          <div class="ts-tiling-play">
            <button type="button" class="ts-play-btn" data-ts-tplay>${tilingState.playing ? '暂停' : (tilingState.progress >= 100 ? '重播 Tiling' : '演示 Tiling')}</button>
            <input type="range" class="ts-range" data-ts-trange min="0" max="100" step="1" value="${tilingState.progress}" aria-label="Tiling 演进进度">
          </div>
        </div>

        <!-- Stage 1: Logical Tensor -> Core Sharding -->
        <section class="ts-tcard is-s1${activeStage >= 1 ? ' is-lit' : ''}${activeStage === 1 ? ' is-active' : ''}">
          <div class="ts-tcard-head">
            <div>
              <b>Stage 1 · 核级切分（Logical → ${owners.length} Cores）</b>
              ${provTag}
            </div>
            <div class="ts-core-nav">
              <button type="button" data-ts-core-step="-1" ${coreIdx <= 0 ? 'disabled' : ''} aria-label="上一核" data-ui-action="prev"><svg class="ui-icon" aria-hidden="true"><use href="#ui-prev"/></svg></button>
              <span class="ts-core-cur">${esc(focusCore)} · ${esc(meta.reticleId)} (${meta.row},${meta.col})</span>
              <button type="button" data-ts-core-step="1" ${coreIdx < 0 || coreIdx >= owners.length - 1 ? 'disabled' : ''} aria-label="下一核" data-ui-action="next"><svg class="ui-icon" aria-hidden="true"><use href="#ui-next"/></svg></button>
            </div>
          </div>
          ${quickCores.length ? `<div class="ts-quick-cores"><span>快速对比核：</span>${quickCores.map(q => `<button type="button" data-ts-core="${q.cid}" aria-pressed="${q.cid === focusCore}">${esc(q.tag)}</button>`).join('')}</div>` : ''}
          <div class="ts-tcard-svg">${coreSvg}</div>
          <p class="ts-tcard-rule">${esc(tDesc.coreRule)}</p>
        </section>

        <div class="ts-tflow-arrow${activeStage >= 2 ? ' is-lit' : ''}">
          <span>↓ 核内局部切片：<b>${esc(focusCore)}</b> 持有 ${esc(slice?.localShape || tDesc.logicalShape)}（${esc(slice?.bytes || tDesc.totalBytes)}）· ${esc(slice?.coord || '')}</span>
        </div>

        <!-- Stage 2: Core Slice -> 4 PEs -->
        <section class="ts-tcard is-s2${activeStage >= 2 ? ' is-lit' : ''}${activeStage === 2 ? ' is-active' : ''}">
          <div class="ts-tcard-head">
            <b>Stage 2 · 核内 4-PE 二级切分（${esc(focusCore)} → PE0–PE3）</b>
            <span class="ts-tcard-sub">点击任一 PE 查看其微块任务</span>
          </div>
          <div class="ts-pe-grid">${peCardsHtml}</div>
          <p class="ts-tcard-rule">${esc(tDesc.peRule)}</p>
        </section>

        <div class="ts-tflow-arrow${activeStage >= 3 ? ' is-lit' : ''}">
          <span>↓ PE${focusPe} 微块计算与跨核归约</span>
        </div>

        <!-- Stage 3: Micro-Tile Schedule & Reduction -->
        <section class="ts-tcard is-s3${activeStage >= 3 ? ' is-lit' : ''}${activeStage === 3 ? ' is-active' : ''}">
          ${microHtml}
        </section>

        ${ctx.hideDieLink ? '' : `
        <div class="ts-tiling-foot">
          <button type="button" class="ts-die-link" data-ts-open-die>在 120-Core Die 分屏中查看空间落点 →</button>
        </div>`}
      </div>`;
  }

  function wireTilingInteractions(container, tDesc, focusCore, callbacks) {
    const owners = tDesc.owners || [];
    const wrap = container.querySelector('.ts-tiling-wrap');

    function updateStageUi() {
      if (!wrap) return;
      const st = tilingState.progress < 25 ? 0 : tilingState.progress < 55 ? 1 : tilingState.progress < 82 ? 2 : 3;
      tilingState.stage = st;
      wrap.dataset.tsTilingStage = String(st);

      wrap.querySelectorAll('[data-ts-tstage]').forEach(btn => {
        const id = Number(btn.dataset.tsTstage);
        btn.classList.toggle('is-reached', st >= id);
        btn.classList.toggle('is-cur', st === id);
      });
      wrap.querySelector('.is-s1')?.classList.toggle('is-lit', st >= 1);
      wrap.querySelector('.is-s1')?.classList.toggle('is-active', st === 1);
      wrap.querySelector('.is-s2')?.classList.toggle('is-lit', st >= 2);
      wrap.querySelector('.is-s2')?.classList.toggle('is-active', st === 2);
      wrap.querySelector('.is-s3')?.classList.toggle('is-lit', st >= 3);
      wrap.querySelector('.is-s3')?.classList.toggle('is-active', st === 3);

      const arrows = wrap.querySelectorAll('.ts-tflow-arrow');
      if (arrows[0]) arrows[0].classList.toggle('is-lit', st >= 2);
      if (arrows[1]) arrows[1].classList.toggle('is-lit', st >= 3);

      const range = wrap.querySelector('[data-ts-trange]');
      if (range) range.value = String(Math.round(tilingState.progress));
      const btn = wrap.querySelector('[data-ts-tplay]');
      if (btn) btn.textContent = tilingState.playing ? '暂停' : (tilingState.progress >= 100 ? '重播 Tiling' : '演示 Tiling');
    }

    function playTiling() {
      stopAnim();
      if (tilingState.progress >= 100) tilingState.progress = 0;
      tilingState.playing = true;
      const initial = tilingState.progress;
      const start = performance.now();
      const duration = 3200;

      const tick = now => {
        if (!tilingState.playing) return;
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        tilingState.progress = reduced ? 100 : clamp(initial + ((now - start) / duration) * 100, 0, 100);
        if (tilingState.progress >= 100) tilingState.playing = false;
        updateStageUi();
        if (tilingState.playing) activeRaf = requestAnimationFrame(tick);
        else activeRaf = 0;
      };
      activeRaf = requestAnimationFrame(tick);
    }

    container.querySelectorAll('[data-ts-tstage]').forEach(btn => {
      btn.onclick = () => {
        stopAnim();
        const id = Number(btn.dataset.tsTstage);
        tilingState.progress = [12, 42, 70, 100][id] ?? 100;
        updateStageUi();
      };
    });

    const playBtn = container.querySelector('[data-ts-tplay]');
    if (playBtn) {
      playBtn.onclick = () => {
        if (tilingState.playing) { stopAnim(); updateStageUi(); }
        else playTiling();
      };
    }
    const rangeEl = container.querySelector('[data-ts-trange]');
    if (rangeEl) {
      rangeEl.oninput = () => {
        stopAnim();
        tilingState.progress = Number(rangeEl.value);
        updateStageUi();
      };
    }

    container.querySelectorAll('[data-ts-core]').forEach(el => {
      el.onclick = () => {
        stopAnim();
        callbacks.onPickCore?.(el.dataset.tsCore);
      };
    });
    container.querySelectorAll('[data-ts-core-step]').forEach(btn => {
      btn.onclick = () => {
        stopAnim();
        const idx = owners.indexOf(focusCore);
        const next = idx + Number(btn.dataset.tsCoreStep);
        if (next >= 0 && next < owners.length) callbacks.onPickCore?.(owners[next]);
      };
    });
    container.querySelectorAll('[data-ts-pe]').forEach(btn => {
      btn.onclick = () => {
        stopAnim();
        callbacks.onPickPe?.(Number(btn.dataset.tsPe));
      };
    });
    const dieBtn = container.querySelector('[data-ts-open-die]');
    if (dieBtn) dieBtn.onclick = () => { stopAnim(); callbacks.onOpenDieSplit?.(); };

    if (tilingState.playing) {
      requestAnimationFrame(() => playTiling());
    } else {
      updateStageUi();
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Main Entry: Render Right Split Pane
  // ---------------------------------------------------------------------------
  function render(container, ctx, callbacks = {}) {
    if (!container) return;
    const {
      modelDoc, deployDoc, graph, layer, op, tensorId,
      activeTab = 'compute', stepIndex = null, roleMode = 'auto',
      focusCore = 'c0', focusPe = 0,
      hideHeader = false, hideDieLink = false, detailOnly = false
    } = ctx;

    const TO = window.WseTensorObserve;
    const tDesc = TO ? TO.describeTensor(modelDoc, deployDoc, graph, layer, tensorId) : null;
    const tCtx = resolveTensorContext(layer, op, tensorId, stepIndex, roleMode);

    if (!tDesc || !tCtx) {
      stopAnim();
      container.hidden = true;
      return;
    }

    container.hidden = false;

    // Reset animation when switching tensor / step / tab
    const sessionKey = `${tensorId}|${tCtx.op.id}|${tCtx.stepIdx}|${tCtx.activeRole}|${activeTab}`;
    if (sessionKey !== lastSessionKey) {
      stopAnim();
      lastSessionKey = sessionKey;
      if (activeTab === 'compute') {
        computeState = { progress: 0, playing: false, inspection: null, sequence: [] };
      } else {
        tilingState = { progress: 100, playing: false, stage: 3 };
      }
    }

    const computeModel = activeTab === 'compute'
      ? buildComputeModel(modelDoc, tCtx.op, tCtx.step, tensorId)
      : null;

    const bodyHtml = activeTab === 'compute'
      ? renderComputeTab(container, { ...ctx, tCtx }, computeModel, callbacks)
      : renderTilingTab(container, { ...ctx, hideDieLink, detailOnly, op: tCtx.op, tCtx }, tDesc);

    if (hideHeader) {
      container.innerHTML = `<div class="ts-body is-embedded">${bodyHtml}</div>`;
    } else {
      const layerTensors = collectLayerTensors(layer, tCtx.op);
      const selectOpts = layerTensors.map(t =>
        `<option value="${esc(t.id)}" ${t.id === tensorId ? 'selected' : ''}>${esc(t.label || t.port)} · ${esc(t._group)}</option>`
      ).join('');

      const kindText = tDesc.sInfo?.cores?.length ? `${tDesc.owners.length} cores` : '逻辑张量';
      const roleLabel = tDesc.id.includes('weight') || tDesc.id.includes('gamma') || tDesc.id.includes('table')
        ? 'PARAMETER'
        : (tDesc.port === 'win' || tDesc.port === 'window0' || tDesc.port === 'kv' || tDesc.port === 'oldkv' ? 'CACHE' : 'ACTIVATION');

      container.innerHTML = `
        <header class="ts-header">
          <div class="ts-head-top">
            <div class="ts-identity">
              <select class="ts-tensor-select" id="ts-sel-tensor" aria-label="切换本层张量">${selectOpts}</select>
              <div class="ts-specs">
                <span>ROLE ${roleLabel}</span>
                <span>SHAPE ${esc(tDesc.logicalShape)}</span>
                <span>${esc(tDesc.dtype)}</span>
                <span>${esc(tDesc.totalBytes)}</span>
                <span>${esc(kindText)}</span>
              </div>
            </div>
            <button type="button" class="ts-close-btn" id="ts-btn-close" aria-label="关闭张量分屏视图" title="关闭 (Esc)" data-ui-action="close"><svg class="ui-icon" aria-hidden="true"><use href="#ui-close"/></svg></button>
          </div>
          <div class="ts-head-tools">
            <nav class="ts-tabs" role="tablist" aria-label="张量分析维度">
              <button type="button" role="tab" data-ts-tab="compute" aria-pressed="${activeTab === 'compute'}">计算过程</button>
              <button type="button" role="tab" data-ts-tab="tiling" aria-pressed="${activeTab === 'tiling'}">Tiling 过程</button>
            </nav>
            <div class="ts-quick">
              <button type="button" id="ts-btn-die" title="切换到模型 + 120-Core Die 硬件分屏联动">Die 分布 ↗</button>
            </div>
          </div>
        </header>
        <div class="ts-body">${bodyHtml}</div>
      `;

      // Bind header controls
      container.querySelector('#ts-btn-close').onclick = () => { stopAnim(); callbacks.onClose?.(); };
      container.querySelector('#ts-btn-die').onclick = () => { stopAnim(); callbacks.onOpenDieSplit?.(); };
      container.querySelector('#ts-sel-tensor').onchange = ev => {
        stopAnim();
        callbacks.onPickTensor?.(ev.target.value);
      };
      container.querySelectorAll('[data-ts-tab]').forEach(btn => {
        btn.onclick = () => {
          if (btn.dataset.tsTab === activeTab) return;
          stopAnim();
          callbacks.onTabChange?.(btn.dataset.tsTab);
        };
      });
    }

    if (activeTab === 'compute' && computeModel) {
      wireComputeInteractions(container, computeModel, callbacks);
    } else {
      const owners = tDesc.owners || [];
      const effCore = owners.includes(focusCore) ? focusCore : (owners[0] || 'c0');
      wireTilingInteractions(container, tDesc, effCore, callbacks);
    }
  }

  function restart() {
    stopAnim();
    lastSessionKey = '';
  }

  return { render, stop: stopAnim, restart, buildCoreTilingSvg, collectLayerTensors };
})();

window.WseTensorSplit = WseTensorSplit;
