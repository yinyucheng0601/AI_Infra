(() => {
  'use strict';

  const LAYERS = 16;
  const STEPS = 24;
  const EXPLODE_THRESHOLD = 4.0;
  const VANISH_THRESHOLD = 0.08;

  function generateMatrix() {
    const matrix = [];
    for (let l = 0; l < LAYERS; l++) {
      const row = [];
      for (let s = 0; s < STEPS; s++) {
        const wave = Math.sin((l + 1) * 0.47 + (s + 1) * 0.31) * 0.35 +
                     Math.cos((l * 0.83) - (s * 0.27)) * 0.25;
        let norm = 0.95 + wave;
        if (s >= 14 && s <= 16 && l >= 6 && l <= 12) {
          const dist = Math.abs(s - 15) + Math.max(0, 11 - l) * 0.4;
          norm = Math.max(norm, 6.8 - dist * 1.15);
        }
        if (s >= 18 && l <= 2) {
          norm = Math.max(0.015, 0.06 - (2 - l) * 0.015 - (s - 18) * 0.004);
        }
        row.push(Number(norm.toFixed(3)));
      }
      matrix.push(row);
    }
    return matrix;
  }

  function generateHistogram(norm) {
    const bins = 12;
    const counts = [];
    const center = norm > EXPLODE_THRESHOLD ? 9 : norm < VANISH_THRESHOLD ? 1 : 5;
    for (let i = 0; i < bins; i++) {
      const d = Math.abs(i - center);
      const val = Math.max(2, Math.round(36 * Math.exp(-(d * d) / 5.5) + ((i * 7 + Math.round(norm * 10)) % 5)));
      counts.push(val);
    }
    return counts;
  }

  function colorForNorm(norm) {
    if (norm >= EXPLODE_THRESHOLD) {
      const t = Math.min(1, (norm - EXPLODE_THRESHOLD) / 4.0);
      return `rgba(255, 107, 107, ${0.55 + t * 0.45})`;
    }
    if (norm <= VANISH_THRESHOLD) return 'rgba(110, 168, 254, 0.72)';
    const t = Math.min(1, Math.max(0, (norm - VANISH_THRESHOLD) / (EXPLODE_THRESHOLD - VANISH_THRESHOLD)));
    return `rgba(232, 232, 232, ${(0.14 + t * 0.34).toFixed(2)})`;
  }

  function statusLabel(norm) {
    if (norm >= EXPLODE_THRESHOLD) return { text: '梯度爆炸', cls: 'explode' };
    if (norm <= VANISH_THRESHOLD) return { text: '梯度消失', cls: 'vanish' };
    return { text: '正常', cls: 'normal' };
  }

  const matrix = generateMatrix();
  let selected = { layer: 10, step: 15 };

  function renderIntoInspector(contentEl) {
    const cellW = 20;
    const cellH = 18;
    const padL = 32;
    const padT = 10;
    const width = padL + STEPS * cellW + 6;
    const height = padT + LAYERS * cellH + 20;

    let rects = '';
    for (let l = 0; l < LAYERS; l++) {
      const y = padT + (LAYERS - 1 - l) * cellH;
      if (l % 3 === 0 || l === LAYERS - 1) {
        rects += `<text x="${padL - 5}" y="${y + 10}" text-anchor="end" fill="#9a9a9a" font-size="9">L${l}</text>`;
      }
      for (let s = 0; s < STEPS; s++) {
        const x = padL + s * cellW;
        const val = matrix[l][s];
        const isSel = selected.layer === l && selected.step === s;
        rects += `<rect data-l="${l}" data-s="${s}" x="${x + 1}" y="${y + 1}" width="${cellW - 2}" height="${cellH - 2}" rx="2" fill="${colorForNorm(val)}" stroke="${isSel ? '#ffffff' : 'rgba(255,255,255,0.06)'}" stroke-width="${isSel ? 1.5 : 0.75}" style="cursor:pointer"><title>L${l} · Step ${s + 1}: ${val}</title></rect>`;
      }
    }

    let xLabels = '';
    for (let s = 0; s < STEPS; s += 4) {
      const x = padL + s * cellW + cellW / 2;
      xLabels += `<text x="${x}" y="${padT + LAYERS * cellH + 13}" text-anchor="middle" fill="#9a9a9a" font-size="9">S${s + 1}</text>`;
    }

    const { layer, step } = selected;
    const norm = matrix[layer][step];
    const prevNorm = step > 0 ? matrix[layer][step - 1] : norm;
    const deltaPct = prevNorm > 0 ? (((norm - prevNorm) / prevNorm) * 100).toFixed(1) : '0.0';
    const st = statusLabel(norm);
    const hist = generateHistogram(norm);
    const maxHist = Math.max(...hist);
    const bars = hist.map((c, idx) => {
      const h = Math.round((c / maxHist) * 44);
      const fill = st.cls === 'explode' ? '#ff6b6b' : st.cls === 'vanish' ? '#6ea8fe' : '#cfcfcf';
      return `<rect x="${idx * 18 + 2}" y="${50 - h}" width="13" height="${h}" rx="2" fill="${fill}" opacity="0.85"></rect>`;
    }).join('');

    contentEl.innerHTML = `
      <div class="gradient-layout">
        <div class="dispatch-card" style="margin-top:0;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;flex-wrap:wrap;font-size:11px;color:var(--ui-muted);">
            <span>Layer × Step 梯度范数 · 16 层 / 24 步合成样本</span>
            <span style="display:flex;gap:8px;align-items:center;">
              <span><i style="display:inline-block;width:8px;height:8px;background:rgba(255,107,107,0.85);border-radius:2px;margin-right:3px"></i>L2 ≥ ${EXPLODE_THRESHOLD.toFixed(1)}</span>
              <span><i style="display:inline-block;width:8px;height:8px;background:rgba(110,168,254,0.72);border-radius:2px;margin-right:3px"></i>L2 ≤ ${VANISH_THRESHOLD}</span>
            </span>
          </div>
          <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:auto;display:block;">
            ${rects}
            ${xLabels}
          </svg>
        </div>
        <div class="dispatch-card" style="margin-top:0;">
          <p class="dispatch-scope">L${layer} · Step ${step + 1}</p>
          <div class="investigation-metrics">
            <div><span>梯度 L2 范数</span><strong class="investigation-value">${norm}</strong><small>${st.text}</small></div>
            <div><span>较上一步</span><strong>${step ? `${Number(deltaPct) >= 0 ? '+' : ''}${deltaPct}%` : '—'}</strong></div>
          </div>
          <p class="investigation-chart-title">参数梯度分布 <small>由选中范数合成</small></p>
          <svg viewBox="0 0 220 56" role="img" aria-label="选中单元的合成梯度分布" style="width:100%;height:56px;">${bars}</svg>
        </div>
      </div>`;

    contentEl.querySelectorAll('rect[data-l]').forEach((rect) => {
      rect.addEventListener('click', () => {
        selected = { layer: Number(rect.dataset.l), step: Number(rect.dataset.s) };
        renderIntoInspector(contentEl);
      });
    });
  }

  window.GradientAnomalyPattern = {
    run: Object.freeze({
      id: 'training-mock-01',
      steps: STEPS,
      peakAt(step) {
        const index = step - 1;
        if (!Number.isInteger(index) || index < 0 || index >= STEPS) return null;
        const norms = matrix.map(row => row[index]);
        const norm = Math.max(...norms);
        return { step: index, layer: norms.indexOf(norm), norm };
      }
    }),
    open(contentEl, selection) {
      if (selection) selected = { layer: selection.layer, step: selection.step };
      renderIntoInspector(contentEl);
    }
  };
})();
