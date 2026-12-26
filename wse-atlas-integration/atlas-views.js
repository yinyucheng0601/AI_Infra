// DeepSeek V4.1-faithful 2.5D Isometric Layer Stack, Front Graph, and Unified Hardware/Deploy Renderers
const WseAtlasViews = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const COS30 = Math.sqrt(3) / 2;
  const PES_PER_CORE = 4;

  const isLight = () => document.documentElement.dataset.theme === 'light';

  function shade(hex, factor) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.round(((n >> 16) & 255) * factor));
    const g = Math.min(255, Math.round(((n >> 8) & 255) * factor));
    const b = Math.min(255, Math.round((n & 255) * factor));
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  }

  function palette() {
    const light = isLight();
    return {
      light,
      bg: light ? '#f6f6f6' : '#111111',
      panel: light ? '#ffffff' : '#1c1c1c',
      surface: light ? '#e6e6e6' : '#292929',
      plane: light ? '#efefef' : '#131313',
      selectedPlane: light ? '#dedede' : '#1b1b1b',
      op: light ? '#d5d5d5' : '#494949',
      ink: light ? '#252525' : '#eeeeee',
      muted: light ? '#626262' : '#aaaaaa',
      line: light ? '#999999' : '#555555',
      die: light ? '#d8dce0' : '#23262b',
      reticle: light ? '#c7cdd4' : '#31363e',
      reticleStroke: light ? '#8d96a0' : '#58606d',
      core: light ? '#b6bec7' : '#424954',
      coreAlt: light ? '#aab3bd' : '#4b5360',
      gated: light ? '#d5d9de' : '#282d34',
      sram: light ? '#2875d1' : '#2a6ec0',
      sharedMem: light ? '#4c5ec2' : '#6373cf',
      localMem: light ? '#3684c8' : '#539ad6',
      pe: light ? '#cfd5dc' : '#3d4450',
      wire: light ? '#555555' : '#dddddd',
      bus: light ? '#7a8490' : '#8590a0',
      cube: light ? '#2c9ec4' : '#7ad7f0',
      vector: light ? '#5ca62d' : '#9ee05a',
      scalar: light ? '#d4941a' : '#eab84d',
      compute: '#3187ec',
      data: light ? '#2b9c6c' : '#45b885',
      bailu: light ? '#d4941a' : '#e0a23a',
      host: light ? '#7f8a99' : '#8a97ab',
      focus: '#ffd866'
    };
  }

  function svgEl(tag, attrs = {}, inner = '') {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    if (inner) node.innerHTML = inner;
    return node;
  }

  function esc(str) {
    return String(str ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  }

  function makeProjector(mode) {
    if (mode === 'top') return (x, y) => [x, y];
    return (x, y, z = 0) => [(x - y) * COS30, (x + y) * 0.5 - z];
  }

  function ptsStr(P, vertices) {
    return vertices.map(v => P(v[0], v[1], v[2]).map(n => n.toFixed(1)).join(',')).join(' ');
  }

  function isoTextTransform(P, mode, x, y, z, plane = 'top') {
    const [px, py] = P(x, y, z);
    if (mode === 'top') return `translate(${px.toFixed(1)} ${py.toFixed(1)})`;
    if (P.axes) {
      const [a,b,c,d]=P.axes;
      const basis=plane==='left'?[a,b,0,1]:plane==='right'?[-c,-d,0,1]:P.axes;
      return `matrix(${basis.join(' ')} ${px} ${py})`;
    }
    if (plane === 'left') return `matrix(0.866 0.5 0 1 ${px.toFixed(1)} ${py.toFixed(1)})`;
    if (plane === 'right') return `matrix(0.866 -0.5 0 1 ${px.toFixed(1)} ${py.toFixed(1)})`;
    return `matrix(0.866 0.5 -0.866 0.5 ${px.toFixed(1)} ${py.toFixed(1)})`;
  }

  function blockMarkup(P, mode, x, y, z, w, d, h, color, opts = {}) {
    const stroke = opts.stroke || 'none';
    const sw = opts.strokeWidth || 0.8;
    const op = opts.opacity != null ? ` fill-opacity="${opts.opacity}"` : '';
    if (mode === 'top') {
      return `<polygon points="${ptsStr(P, [[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]])}" fill="${shade(color, 0.96)}"${op} stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    }
    const faces = opts.faces;
    const topOp = opts.topOpacity == null ? op : ` fill-opacity="${opts.topOpacity}"`;
    const leftFace = `<polygon points="${ptsStr(P, [[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]])}" fill="${faces?.left ?? shade(color, 0.80)}"${op} stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    const rightFace = `<polygon points="${ptsStr(P, [[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]])}" fill="${faces?.right ?? shade(color, 1.04)}"${op} stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    const topFace = `<polygon points="${ptsStr(P, [[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]])}" fill="${faces?.top ?? shade(color, 0.94)}"${topOp} stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    const surface = leftFace + rightFace + topFace;
    if (!P.materials || !opts.material) return surface;
    // Retain the SVG faces as the picking mesh and the non-WebGL renderer.
    P.materials.push({ x, y, z, w, d, h, ...opts.material });
    return `<g class="chip-surface">${surface}</g>`;
  }

  function wireframeMarkup(P, mode, x, y, z, w, d, h, stroke, sw = 1.5, dash = '') {
    const da = dash ? ` stroke-dasharray="${dash}"` : '';
    if (mode === 'top') {
      return `<polygon points="${ptsStr(P, [[x, y, 0], [x + w, y, 0], [x + w, y + d, 0], [x, y + d, 0]])}" fill="none" stroke="${stroke}" stroke-width="${sw}"${da} pointer-events="none"/>`;
    }
    const p = (dx, dy, dz) => P(x + dx, y + dy, z + dz).map(n => n.toFixed(1)).join(',');
    const dStr = `M${p(0, d, h)}L${p(0, 0, h)}L${p(w, 0, h)}L${p(w, d, h)}Z ` +
      `M${p(0, d, h)}L${p(0, d, 0)}L${p(w, d, 0)}L${p(w, 0, 0)}L${p(w, 0, h)} ` +
      `M${p(w, d, h)}L${p(w, d, 0)}`;
    return `<path class="wse-focus-ring" d="${dStr}" fill="none" stroke="${stroke}" stroke-width="${sw}"${da} stroke-linejoin="round" pointer-events="none"/>`;
  }

  function line3D(P, a, b, stroke, sw = 1.4, dash = '') {
    const [x1, y1] = P(a[0], a[1], a[2]);
    const [x2, y2] = P(b[0], b[1], b[2]);
    const da = dash ? ` stroke-dasharray="${dash}"` : '';
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="${sw}"${da} pointer-events="none"/>`;
  }

  function cubicPtTan(p0, p1, p2, p3, t) {
    const mt = 1 - t;
    const x = mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0];
    const y = mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1];
    const tx = 3 * mt * mt * (p1[0] - p0[0]) + 6 * mt * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
    const ty = 3 * mt * mt * (p1[1] - p0[1]) + 6 * mt * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
    return { x, y, angle: Math.atan2(ty, tx) * 180 / Math.PI };
  }

  function buildFlowArc(P, mode, a, b, devCenters3D, isFar, bend = 0) {
    const p0 = P(a.x, a.y, a.z);
    const p3 = P(b.x, b.y, b.z);
    let p1, p2;
    if (mode !== 'top') {
      if (isFar) {
        const da = devCenters3D[a.dev] || [a.x, a.y, 46];
        const db = devCenters3D[b.dev] || [b.x, b.y, 46];
        const zPeak = 92 + bend;
        p1 = P(a.x * 0.42 + da[0] * 0.58, a.y * 0.42 + da[1] * 0.58, zPeak);
        p2 = P(b.x * 0.42 + db[0] * 0.58, b.y * 0.42 + db[1] * 0.58, zPeak);
      } else {
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        const zLow = Math.max(a.z, b.z) + 22 + Math.min(20, dist * 0.16);
        p1 = P(a.x + (b.x - a.x) * 0.25, a.y + (b.y - a.y) * 0.25, zLow);
        p2 = P(a.x + (b.x - a.x) * 0.75, a.y + (b.y - a.y) * 0.75, zLow);
      }
    } else {
      const dx = p3[0] - p0[0], dy = p3[1] - p0[1], len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      if (isFar) {
        const da = devCenters3D[a.dev] || [a.x, a.y, 0];
        const db = devCenters3D[b.dev] || [b.x, b.y, 0];
        const bow = 14 + bend * 0.22;
        p1 = [a.x * 0.48 + da[0] * 0.52 + nx * bow, a.y * 0.48 + da[1] * 0.52 + ny * bow];
        p2 = [b.x * 0.48 + db[0] * 0.52 + nx * bow, b.y * 0.48 + db[1] * 0.52 + ny * bow];
      } else {
        const bow = Math.min(24, len * 0.22);
        p1 = [p0[0] + dx * 0.3 + nx * bow, p0[1] + dy * 0.3 + ny * bow];
        p2 = [p0[0] + dx * 0.7 + nx * bow, p0[1] + dy * 0.7 + ny * bow];
      }
    }
    const d = `M${p0[0].toFixed(1)},${p0[1].toFixed(1)}C${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)} ${p3[0].toFixed(1)},${p3[1].toFixed(1)}`;
    return { d, p0, p1, p2, p3 };
  }

  function renderInterDeviceTrunks(targetG, P, mode, devCenters3D, route, pal) {
    const mat = route?.matrix;
    if (!Array.isArray(mat) || mat.length < 2) { targetG.innerHTML = ''; return; }
    let maxBytes = 0;
    for (let s = 0; s < mat.length; s++) {
      for (let d = 0; d < mat[s].length; d++) {
        if (s !== d && mat[s][d] > maxBytes) maxBytes = mat[s][d];
      }
    }
    if (maxBytes <= 0) { targetG.innerHTML = ''; return; }

    const fmtB = n => (window.WseAtlasComm ? window.WseAtlasComm.fmtBytes(n) : `${Math.round(n / 1024)} KiB`);
    let html = '';
    const pairMidLabels = [];

    for (let s = 0; s < mat.length; s++) {
      for (let d = 0; d < mat[s].length; d++) {
        if (s === d) continue;
        const bytes = mat[s][d] || 0;
        if (bytes <= 0) continue;
        const cA = devCenters3D[s];
        const cB = devCenters3D[d];
        if (!cA || !cB) continue;

        const dx = cB[0] - cA[0], dy = cB[1] - cA[1], len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const hasReverse = (mat[d]?.[s] || 0) > 0;
        const side = hasReverse ? (s < d ? 1 : -1) : 0;
        const lat = side * 12;
        const ratio = bytes / maxBytes;
        const zPeak = (mode === 'top' ? 0 : 94 + ratio * 28 + (side > 0 ? 5 : -3));

        const p0 = P(cA[0] + nx * lat, cA[1] + ny * lat, cA[2]);
        const p3 = P(cB[0] + nx * lat, cB[1] + ny * lat, cB[2]);
        let p1, p2;
        if (mode !== 'top') {
          p1 = P(cA[0] + dx * 0.28 + nx * lat, cA[1] + dy * 0.28 + ny * lat, zPeak);
          p2 = P(cA[0] + dx * 0.72 + nx * lat, cA[1] + dy * 0.72 + ny * lat, zPeak);
        } else {
          const bow = side ? side * 22 : 16;
          p1 = [p0[0] + (p3[0] - p0[0]) * 0.3 + nx * bow, p0[1] + (p3[1] - p0[1]) * 0.3 + ny * bow];
          p2 = [p0[0] + (p3[0] - p0[0]) * 0.7 + nx * bow, p0[1] + (p3[1] - p0[1]) * 0.7 + ny * bow];
        }
        const pathD = `M${p0[0].toFixed(1)},${p0[1].toFixed(1)}C${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)} ${p3[0].toFixed(1)},${p3[1].toFixed(1)}`;
        const baseW = (2.4 + ratio * 4.2).toFixed(1);
        const pulseW = (1.6 + ratio * 1.9).toFixed(1);
        const tip = cubicPtTan(p0, p1, p2, p3, 0.74);

        html += `<path d="${pathD}" fill="none" stroke="#f43f5e" stroke-opacity="0.22" stroke-width="${baseW}" stroke-linecap="round"/>`;
        html += `<path d="${pathD}" class="wse-flow-pulse is-trunk" fill="none" stroke="#fb7185" stroke-opacity="0.88" stroke-width="${pulseW}" stroke-linecap="round"/>`;
        html += `<polygon points="-5,-3.2 3.6,0 -5,3.2" fill="#fb7185" transform="translate(${tip.x.toFixed(1)} ${tip.y.toFixed(1)}) rotate(${tip.angle.toFixed(1)})"/>`;

        if (s < d || !hasReverse) {
          const mid = cubicPtTan(p0, p1, p2, p3, 0.5);
          const lbl = hasReverse ? `⇄ ${fmtB(bytes)}` : `→ ${fmtB(bytes)}`;
          pairMidLabels.push({ x: mid.x, y: mid.y - (side > 0 ? 7 : 0), lbl });
        }
      }
    }

    for (const m of pairMidLabels) {
      const w = Math.max(46, m.lbl.length * 6.2 + 10);
      html += `<g transform="translate(${m.x.toFixed(1)} ${m.y.toFixed(1)})">` +
        `<rect x="${(-w / 2).toFixed(1)}" y="-8" width="${w.toFixed(1)}" height="16" rx="8" fill="${pal.light ? 'rgba(255,255,255,0.9)' : 'rgba(13,18,26,0.88)'}"/>` +
        `<text text-anchor="middle" dominant-baseline="central" font-size="9" font-weight="600" font-family="var(--font-mono)" fill="${pal.light ? '#be123c' : '#fda4af'}">${esc(m.lbl)}</text>` +
        `</g>`;
    }
    targetG.innerHTML = html;
  }

  function renderCoreFlowBundle(targetG, P, mode, coreTop3D, devCenters3D, trOv, pal, isPreview = false) {
    const focusPt = coreTop3D.get(trOv?.focusCoreId);
    if (!focusPt) { targetG.innerHTML = ''; return; }
    const isSend = trOv.dir === 'send';
    const fProj = P(focusPt.x, focusPt.y, focusPt.z);

    let nearBase = '', nearPulse = '', farBase = '', farPulse = '', dots = '';
    const peers = [...trOv.byCore.values()].filter(e => e.isPeer && e.coreId !== trOv.focusCoreId);
    const farCount = peers.filter(e => e.kind === 'far').length;
    const farOpacity = farCount > 45 ? 0.14 : (farCount > 20 ? 0.19 : 0.26);
    const pulseOpacity = farCount > 45 ? 0.72 : 0.88;

    peers.forEach((pe, idx) => {
      const peerPt = coreTop3D.get(pe.coreId);
      if (!peerPt) return;
      const srcPt = isSend ? focusPt : peerPt;
      const dstPt = isSend ? peerPt : focusPt;
      const isFar = pe.kind === 'far';
      const bend = isFar ? ((idx % 5) - 2) * 3.5 : 0;
      const arc = buildFlowArc(P, mode, srcPt, dstPt, devCenters3D, isFar, bend);
      const pEnd = P(peerPt.x, peerPt.y, peerPt.z);
      // Direction remains readable with reduced motion. Avoid stacking arrows at the hub.
      if (peers.length <= 16) {
        const tip = cubicPtTan(arc.p0, arc.p1, arc.p2, arc.p3, isSend ? .68 : .32);
        dots += `<path d="M-4 -2.5L3 0L-4 2.5Z" fill="${isFar ? '#fb7185' : '#7dd3fc'}" transform="translate(${tip.x} ${tip.y}) rotate(${tip.angle})"/>`;
      }

      if (isFar) {
        farBase += `<path d="${arc.d}" fill="none" stroke="#f43f5e" stroke-opacity="${farOpacity}" stroke-width="1.15" stroke-linecap="round"/>`;
        farPulse += `<path d="${arc.d}" class="wse-flow-pulse is-far" fill="none" stroke="#fb7185" stroke-opacity="${pulseOpacity}" stroke-width="1.5" stroke-linecap="round"/>`;
        dots += `<circle cx="${pEnd[0].toFixed(1)}" cy="${pEnd[1].toFixed(1)}" r="${isPreview ? 3.1 : 2.3}" fill="#fb7185" stroke="${pal.light ? '#ffffff' : '#0b1016'}" stroke-width="0.7"/>`;
      } else {
        nearBase += `<path d="${arc.d}" fill="none" stroke="#38bdf8" stroke-opacity="0.21" stroke-width="1.05" stroke-linecap="round"/>`;
        nearPulse += `<path d="${arc.d}" class="wse-flow-pulse is-near" fill="none" stroke="#7dd3fc" stroke-opacity="0.9" stroke-width="1.35" stroke-linecap="round"/>`;
        dots += `<circle cx="${pEnd[0].toFixed(1)}" cy="${pEnd[1].toFixed(1)}" r="${isPreview ? 3.0 : 2.2}" fill="#7dd3fc" stroke="${pal.light ? '#ffffff' : '#0b1016'}" stroke-width="0.7"/>`;
      }
    });

    let focusMarkup = '';
    if (trOv.localPeerCount > 0) {
      focusMarkup += `<circle cx="${fProj[0].toFixed(1)}" cy="${fProj[1].toFixed(1)}" r="10.5" fill="none" stroke="#2dd4bf" stroke-width="2" stroke-opacity="0.9"/>`;
    }
    focusMarkup += `<circle cx="${fProj[0].toFixed(1)}" cy="${fProj[1].toFixed(1)}" r="8.5" fill="none" stroke="${pal.focus}" stroke-width="1.35"/>`;
    if (isPreview) {
      const fmtB = window.WseAtlasComm ? window.WseAtlasComm.fmtBytes(trOv.sliceBytes) : '';
      const tag = isSend
        ? `${trOv.focusCoreId} 外发 → ${trOv.uniquePeerCount} 核 (${fmtB})`
        : `${trOv.focusCoreId} 接收 ← ${trOv.uniquePeerCount} 核 (${fmtB})`;
      const tw = Math.max(96, tag.length * 6.8 + 16);
      focusMarkup += `<g transform="translate(${fProj[0].toFixed(1)} ${(fProj[1] - 24).toFixed(1)})">` +
        `<rect x="${(-tw / 2).toFixed(1)}" y="-10" width="${tw.toFixed(1)}" height="20" rx="10" fill="${pal.light ? 'rgba(255,255,255,0.96)' : 'rgba(13,18,26,0.94)'}"/>` +
        `<text text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="600" font-family="var(--font-sans)" fill="${pal.ink}">${esc(tag)}</text>` +
        `</g>`;
    }

    targetG.innerHTML = farBase + nearBase + farPulse + nearPulse + dots + focusMarkup;
  }

  function attachPanZoom(svg, onZoomChange, initial) {
    let zoom = 1;
    let pan = null;
    let moved = false;

    const parseVb = () => {
      const raw = (svg.getAttribute('viewBox') || '').trim().split(/\s+/).map(Number);
      if (raw.length === 4 && raw.every(Number.isFinite) && raw[2] > 0 && raw[3] > 0) return raw;
      return [0, 0, Math.max(1, svg.clientWidth || 1000), Math.max(1, svg.clientHeight || 700)];
    };

    const applyBox = (x, y, w, h) => {
      if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return;
      svg.setAttribute('viewBox', `${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`);
      if (onZoomChange) onZoomChange(zoom);
    };

    if (initial) {
      zoom = initial.zoom;
      applyBox(...initial.box);
    }
    const fit = (safe = {}) => {
      const world = svg.querySelector('[data-atlas-world]');
      if (!world) return;
      const b = world.stackBounds || world.getBBox();
      if (!(b.width > 0 && b.height > 0)) return;
      const rect = svg.getBoundingClientRect();
      const sw = rect.width || window.innerWidth || 1200;
      const sh = rect.height || window.innerHeight || 800;

      const left = safe.left || 48;
      const right = safe.right || 48;
      const top = safe.top || 78;
      const bottom = safe.bottom || 82;
      const availW = Math.max(180, sw - left - right);
      const availH = Math.max(180, sh - top - bottom);

      const padRatio = safe.tight ? 0.025 : 0.06;
      const padMin = safe.tight ? 12 : 36;
      const padX = Math.max(padMin, b.width * padRatio);
      const padY = Math.max(padMin, b.height * padRatio);
      const contentW = b.width + padX * 2;
      const contentH = b.height + padY * 2;

      const scale = Math.min(availW / contentW, availH / contentH);
      const vw = sw / scale;
      const vh = sh / scale;

      // Center content inside the safe viewport rectangle
      const safeCenterX = left + availW / 2;
      const safeCenterY = top + availH / 2;
      const worldCx = b.x + b.width / 2;
      const worldCy = b.y + b.height / 2;
      const vx = worldCx - safeCenterX / scale;
      const vy = worldCy - safeCenterY / scale;

      zoom = 1;
      applyBox(vx, vy, vw, vh);
    };

    const zoomBy = (factor, clientX, clientY) => {
      const next = Math.max(0.35, Math.min(8, zoom * factor));
      if (Math.abs(next - zoom) < 1e-5) return;
      const [bx, by, bw, bh] = parseVb();
      let cx = bx + bw / 2;
      let cy = by + bh / 2;
      if (clientX != null && clientY != null) {
        const ctm = svg.getScreenCTM();
        if (ctm) {
          const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
          if (Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
            cx = pt.x;
            cy = pt.y;
          }
        }
      }
      const ratio = zoom / next;
      zoom = next;
      applyBox(cx + (bx - cx) * ratio, cy + (by - cy) * ratio, bw * ratio, bh * ratio);
    };

    svg.addEventListener('wheel', e => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? (svg.clientHeight || 800) : 1);
      zoomBy(Math.exp(-Math.max(-160, Math.min(160, delta)) * 0.0015), e.clientX, e.clientY);
    }, { passive: false });

    svg.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      pan = { id: e.pointerId, x: e.clientX, y: e.clientY, vb: parseVb() };
      moved = false;
    });

    svg.addEventListener('pointermove', e => {
      if (!pan || e.pointerId !== pan.id) return;
      const dx = e.clientX - pan.x;
      const dy = e.clientY - pan.y;
      if (!moved && Math.hypot(dx, dy) > 4) {
        moved = true;
        svg.setPointerCapture(e.pointerId);
        svg.classList.add('is-panning');
      }
      if (!moved) return;
      const ctm = svg.getScreenCTM();
      const scale = (ctm && ctm.a > 0) ? ctm.a : 1;
      applyBox(pan.vb[0] - dx / scale, pan.vb[1] - dy / scale, pan.vb[2], pan.vb[3]);
    });

    const endPan = e => {
      if (!pan || e.pointerId !== pan.id) return;
      pan = null;
      svg.classList.remove('is-panning');
      if (moved) svg.addEventListener('click', ev => ev.stopPropagation(), { once: true, capture: true });
    };
    svg.addEventListener('pointerup', endPan);
    svg.addEventListener('pointercancel', endPan);

    return { snapshot: () => ({zoom, box:parseVb()}), fit, zoomIn: () => zoomBy(1.2), zoomOut: () => zoomBy(1 / 1.2), getZoom: () => zoom };
  }

  function makeInteractive(node, label, tooltip, onClick, onDblClick) {
    node.setAttribute('role', 'button');
    node.setAttribute('tabindex', '0');
    node.setAttribute('aria-label', label);
    if (tooltip) node.dataset.tooltip = tooltip;
    node.addEventListener('click', e => { e.stopPropagation(); onClick && onClick(e); });
    if (onDblClick) node.addEventListener('dblclick', e => { e.stopPropagation(); onDblClick(e); });
    node.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onClick && onClick(e); }
    });
    return node;
  }

  // =========================================================================
  // The first click can replace the SVG nodes or lift the selected object
  // away from the cursor. Resolve the browser's second click on the stable SVG.
  const drillClicks = new WeakMap();
  function drillTarget(node,label,tooltip,select,enter) {
    makeInteractive(node,label,tooltip,event=>{
      if(event.key==='Enter') return enter();
      const svg=node.ownerSVGElement;
      if(svg && event.detail===1){
        if(!drillClicks.has(svg)){
          svg.addEventListener('click',e=>{
            const first=drillClicks.get(svg);
            drillClicks.set(svg,null);
            if(e.detail!==2 || !first || Math.hypot(e.clientX-first.x,e.clientY-first.y)>6)return;
            e.stopPropagation();
            first.enter();
          },true);
        }
        drillClicks.set(svg,{x:event.clientX,y:event.clientY,enter});
      }
      select(event);
    });
  }

  function stackStatus(vCode) {
    const statusColor = {PASS:'#13834f',FAIL:'#d63540',EXEMPT:'#a45e06'}[vCode];
    const statusText = {PASS:'PASS ✓',FAIL:'FAIL ✕',EXEMPT:'EXEMPT'}[vCode];
    return statusColor ? `<g class="stack-status" pointer-events="none">
      <rect width="120" height="38" rx="19" fill="${statusColor}"/>
      <text x="60" y="19" dominant-baseline="central" text-anchor="middle" fill="#fff" font-size="19" font-weight="700" font-family="var(--font-mono)">${statusText}</text>
    </g>` : '';
  }

  // PanGu Stack3D geometry with WSE operator faces and verification states.
  function buildModelStackScene(world, graph, state, callbacks) {
    const pal = palette();
    // Only transformer layers are part of the stack.
    const backbone = graph.layers.filter(l => l.family !== 'Input' && l.family !== 'Output');
    const layers = backbone.length ? backbone : graph.layers;
    const lastIdx = layers.length - 1;
    const isSide = state.modelCamera === 'side';

    const flat = document.documentElement.dataset.skin === 'flat';
    const planeW = 362, planeH = 462;
    // Both receding axes share the chip's default isometric projection.
    const slope30 = .5 / COS30;
    // Leave room for the centered input tensor above the next card.
    const layerStepX = isSide ? 65 : 75, stepY = isSide ? 0 : layerStepX * slope30;
    const px = isSide ? .035 : .69, py = isSide ? 0 : -px * slope30;
    const selectedIdx = state.layerId ? layers.findIndex(l => l.id === state.layerId) : -1;
    const selectedLayer = selectedIdx >= 0 ? layers[selectedIdx] : null;

    const filterFam = state.previewFamily || state.filterFamily || null;

    // Precompute tensor-highlight roles (read/write) on 2.5D stack when user hovers/selects an aggregated tensor in bottom dock
    const tensorRoleByLayer = new Map();
    const activeTensorKey = state.previewTensorKey || state.selectedTensorKey || null;
    if (activeTensorKey && state.tensorGroups?.has(activeTensorKey)) {
      const grp = state.tensorGroups.get(activeTensorKey);
      grp.readLayers.forEach(lid => tensorRoleByLayer.set(lid, 'read'));
      grp.writeLayers.forEach(lid => tensorRoleByLayer.set(lid, tensorRoleByLayer.has(lid) ? 'both' : 'write'));
    }

    // Reuse the same dependency groups as the dock moves.
    let skipInBySource = new Map();
    let skipOutByLabel = new Map();
    if (selectedLayer && state.showDeps !== false) {
      const deps = WseAtlasEngine.crossLayerDependencies(graph, selectedLayer.id);
      const idxMap = new Map(layers.map((l, i) => [l.id, i]));
      deps.incoming
        .filter(d => idxMap.has(d.fromLayerId) && selectedIdx - idxMap.get(d.fromLayerId) > 1)
        .forEach(d => {
          if (!skipInBySource.has(d.fromLayerId)) skipInBySource.set(d.fromLayerId, []);
          const arr = skipInBySource.get(d.fromLayerId);
          if (!arr.includes(d.label)) arr.push(d.label);
        });
      deps.outgoing
        .filter(d => idxMap.has(d.toLayerId) && idxMap.get(d.toLayerId) - selectedIdx > 1)
        .forEach(d => {
          if (!skipOutByLabel.has(d.label)) skipOutByLabel.set(d.label, []);
          const tidx = idxMap.get(d.toLayerId);
          if (!skipOutByLabel.get(d.label).includes(tidx)) skipOutByLabel.get(d.label).push(tidx);
        });
    }

    const params = {
      px, py, stepX:layerStepX, stepY, daylight:pal.light, selection:selectedIdx, hover:null,
      spread:isSide ? 32 : 130, taper:isSide ? 6 : 3, rise:isSide ? 108 : 346,
      families:[], dimmed:[]
    };
    let positions = layers.map((_,i)=>({
      x:170+i*layerStepX, y:365+i*stepY-(i===selectedIdx?params.rise:0), lift:+(i===selectedIdx)
    }));
    const cornerX = 42;
    const actualBottom = idx => ({
      x:positions[idx].x+px*cornerX,
      y:positions[idx].y+planeH+py*cornerX+(isSide && idx===selectedIdx ? 85 : 0)
    });
    const planesGroup = svgEl('g', {id:'planes'});
    const labelsGroup = svgEl('g', {id:'annotation'});
    const TA = window.WseTrackA;
    const items = [], sideLabels = [], serials = [], tags = [];
    const layerBadges = [];
    const consumers = new Set([...skipOutByLabel.values()].flat());
    function layerBadge(idx, dimmed, tip) {
      const {id} = layers[idx];
      const role = !filterFam && tensorRoleByLayer.get(id);
      const fill = idx===selectedIdx ? 'var(--tag-blue)' : role==='both' ? 'var(--tag-teal)'
        : role==='write' || (!filterFam && consumers.has(idx)) ? 'var(--tag-green)'
        : role || filterFam || skipInBySource.has(id) ? 'var(--tag-purple)' : 'var(--tag-neutral)';
      const badge=svgEl('g',{'data-layer-number':id,class:'wse-iso-hit stack-id',opacity:dimmed ? .35 : 1},
        `<rect x="-21" y="-11" width="42" height="22" rx="11" fill="${fill}"/>
         <text text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="600" fill="#fff">${esc(id)}</text>`);
      drillTarget(badge,id,tip,()=>callbacks.onSelectLayer(id),()=>callbacks.onOpenLayerFront(id));
      labelsGroup.append(badge);
      layerBadges.push(badge);
    }

    // The slab shows the residual path only. Front retains the full KV branches.
    const bindings = new Map((state.modelDoc?.layers || []).map(l=>[l.id,l.bindings || {}]));
    const glyphs = new Map(window.PtoOpIcons.map(icon=>[icon.id, icon.path]));
    const faceMarkup = (layer, lifted) => {
      const width = 158, left = 32;
      const inputs = bindings.get(layer.id) || {};
      const ratio = layer.family.match(/^C([12])/)?.[1];
      const mode = !inputs.kv ? 'Full' : inputs.ids ? 'Reuse' : 'Reindex';
      const attention = !ratio ? 'SWA' : `CSA2 (${ratio}, ${mode})`;
      const ink=pal.light ? '#19212b' : '#f5f5f5';
      const line=pal.light ? '#526072' : '#c1c6cc';
      const text=(x,y,label,size,fill=ink,anchor='middle')=>
        `<text x="${x}" y="${y}" font-size="${size}" font-weight="600" text-anchor="${anchor}" dominant-baseline="central" fill="${fill}">${esc(label)}</text>`;
      const tensor=(x,y,w,label)=>
        `<g class="stack-tensor"><rect x="${x}" y="${y}" width="${w}" height="24" rx="4" fill="#89dafa"/>
          <rect x="${x}" y="${y}" width="${w}" height="24" rx="4" fill="url(#stack-grid)"/>
          ${text(x+w/2,y+12,label,14,'#101820')}</g>`;
      const op=(y,label,icon)=>
        `<g transform="translate(${left} ${y})"><rect width="${width}" height="26" rx="13" fill="${pal.light ? '#fff' : lifted ? '#191b20' : '#505050'}" fill-opacity="${pal.light ? .78 : lifted ? .68 : 1}"/>
         <circle cx="14" cy="13" r="10" fill="${icon==='norm'?'#ffc5ac':'#def101'}"/>
         <path d="${glyphs.get(icon)}" transform="translate(5 4) scale(.75)" stroke="#15152b" stroke-width="2" stroke-linecap="round" fill="none"/>
         ${text(31,13,label,14,ink,'start')}</g>`;
      function block(y,name,main,icon){
        return `<g transform="translate(0 ${y})">
          <rect x="12" y="0" width="188" height="158" rx="12" fill="${pal.light ? '#aebbc8' : lifted ? '#101010' : '#262626'}" fill-opacity="${lifted ? .42 : .62}"/>
          ${text(left-2,13,name,13,ink,'start')}
          <path d="M111 -2 V28 M111 54 V63 M111 89 V97 M111 123 V165" stroke="${line}" stroke-width="1.4"/>
          ${[28,63,97,134].map(pos=>`<path d="M107 ${pos-6}h8l-4 6z" fill="${line}"/>`).join('')}
          ${[0,2.6,5.2,7.8].map(d=>`<path d="M${left} ${-8+d}H${d}V${148-d}H108" fill="none" stroke="${pal.light ? '#1676a4' : '#8cdafa'}" stroke-width="1.2"/>`).join('')}
          ${op(28,'HC Pre','mix')}${op(63,'RMSNorm','norm')}${op(97,main,icon)}
          <circle cx="111" cy="144" r="10" fill="#101010"/>
          <path d="M105 144h12m-6 -6v12" stroke="#fff" stroke-width="1.8"/>
        </g>`;
      }
      const x=layer.family.includes('Engram')?'X · '+layer.id+' Engram':'X · '+layer.id+' Input';
      // Share identical operator groups while keeping the tensor labels layer-specific.
      const key = [attention, lifted].join('/');
      if (!blocks.has(key)) {
        const id = 'stack-blocks-' + blocks.size;
        defs.append(svgEl('g',{id},block(22,'Attention',attention,'attention')+block(206,'FFN','MoE','router')));
        blocks.set(key,id);
      }
      return `<use href="#${blocks.get(key)}"/>` +
        tensor(left,0,width,x)+tensor(left,184,width,'Y · Residual')+
        tensor(left,368,width,'Z · '+layer.id+' Output');
    };

    const defs=svgEl('defs',{},`<pattern id="stack-grid" width="10" height="8" patternUnits="userSpaceOnUse">
      <path d="M0 8V0H10" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.5"/>
    </pattern>
    <filter id="stack-shadow" x="-25%" y="-20%" width="150%" height="140%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="18 14"/>
      <feOffset dx="-15" dy="6"/>
      <feComposite in2="SourceAlpha" operator="out"/>
    </filter>`);
    const blocks = new Map(), faceClips = [];
    world.append(defs);

    // SVG card fills occlude each other in the flat skin. The WebGL faces live
    // behind the SVG, so clip the artwork at the projected edges of nearer cards.
    function faceClip(idx) {
      if (flat || idx === lastIdx) return '';
      const id = 'stack-face-' + idx;
      const clip = svgEl('clipPath',{id},'<path/>');
      defs.append(clip);
      faceClips.push(clip.firstChild);
      return `clip-path="url(#${id})"`;
    }

    for(let idx=0;idx<=lastIdx;idx++){
      const layer=layers[idx], p=positions[idx];
      const active=idx===selectedIdx;
      const color=WseAtlasEngine.FAMILY_META[layer.family]?.color || '#6cb0ff';
      const dimmed=filterFam ? layer.family!==filterFam : !!activeTensorKey && !tensorRoleByLayer.has(layer.id);
      params.families.push(color.slice(1).match(/../g).map(v=>parseInt(v,16)/255));
      params.dimmed.push(dimmed);
      const vCode = TA?.getLayerStatusCode?.(layer.id);
      const badge = stackStatus(vCode);
      // The frontmost slab stays readable with no selection. Other slabs
      // expose their complete graph as they lift out of the stack.
      const front = idx===lastIdx;
      const wide = active || front;
      const clip = isSide ? '' : faceClip(idx);
      // The SVG overlay sits above the WebGL material. Cast only outside the
      // silhouette and keep the same foreground occlusion as the face artwork.
      const shadow = isSide ? '' : `<g class="stack-shadow" ${clip} pointer-events="none">
        <rect width="${planeW}" height="${planeH}" rx="${flat?0:19}" filter="url(#stack-shadow)"/>
      </g>`;
      const face = isSide ? '' : `<g class="stack-diagram" ${clip} pointer-events="none">
        ${wide ? `<text x="22" y="38" font-size="20" font-weight="600" fill="${active && !flat?'#16180f':pal.ink}">${esc(layer.family)}</text>` : ''}
        <g class="stack-graph" transform="translate(${planeW/2} 51) scale(1 .88) translate(-100 0)">${faceMarkup(layer,active && !flat)}</g>
      </g>`;
      const sparse = layer.family.startsWith('C');
      const typeLines = wide ? (sparse ? ['CSA2',layer.family] : [layer.family])
        : [...(sparse ? ['CSA2'] : []), ...layer.family.split('-')];
      const caption = `<g class="stack-caption" fill="#bbbccc">
        ${typeLines.map((part,j)=>{
          const y=(wide || flat ? 436 : 394)-(typeLines.length-1-j)*21;
          const size=wide ? (part.length>12?15:19) : (part.length>5?16:19);
          return `<text x="${wide?81:42}" y="${y}" text-anchor="${wide?'start':'middle'}" font-weight="600" font-size="${size}">${esc(part)}</text>`;
        }).join('')}
        ${flat ? '' : `<text class="serial" data-layer-number="${esc(layer.id)}" x="42" y="436">${idx}</text>`}</g>`;
      const surface = flat
        ? `<rect class="outline" width="${planeW}" height="${planeH}" fill="${active ? pal.selectedPlane : pal.plane}"/>
           <rect class="stack-band" width="${planeW}" height="${isSide ? 14 : 6}" fill="${color}" fill-opacity="${active || filterFam ? 1 : .78}" pointer-events="none"/>`
        : `<rect class="outline" width="${planeW}" height="${planeH}" rx="19" fill="${active?'#d0ef56':pal.light?'#d5dce6':'#242426'}"/>`;
      const planeG = svgEl('g', {
        class:`plane${flat?' flat-plane':''}${active?' chosen':''}${dimmed?' is-dimmed':''}`,
        'data-layer':idx,'data-family':layer.family,
        opacity:dimmed && !flat ? .25 : 1,
        transform:`matrix(${px} ${py} 0 1 ${p.x} ${p.y})`
      }, shadow + surface + face + (isSide ? '' : badge+caption));
      if(badge && !isSide) tags.push({idx,node:planeG.querySelector('.stack-status')});
      const tip = `${layer.label} · ${layer.family} (${layer.familyTitle}) · ${layer.operators.length} 算子${badge?' · '+vCode:''} · 单击选中，双击展开层内图`;
      drillTarget(planeG, `${layer.label} · ${layer.family}`, tip,
        ()=>callbacks.onSelectLayer(layer.id), ()=>callbacks.onOpenLayerFront(layer.id));
      items.push(planeG);
      planesGroup.append(planeG);
      if(flat && !isSide) layerBadge(idx,dimmed,tip);
      if(isSide){
        const label=svgEl('g',{'data-layer-number':layer.id,class:'wse-iso-hit',opacity:dimmed ? .25 : 1},
          `<text transform="translate(6 -24) rotate(-90)" font-size="18" fill="${pal.ink}">${sparse?'CSA2 · ':''}${esc(layer.family)}</text>
           <text x="6" y="${planeH+30}" text-anchor="middle" fill="${pal.ink}" font-size="18">${esc(layer.id)}</text>
           ${badge?`<g transform="translate(-7 100) rotate(-90) scale(.72)">${badge}</g>`:''}`);
        drillTarget(label,layer.label,tip,()=>callbacks.onSelectLayer(layer.id),()=>callbacks.onOpenLayerFront(layer.id));
        labelsGroup.append(label);
        sideLabels.push(label);
      } else serials.push(planeG.querySelector('.stack-caption'));
    }
    world.append(planesGroup);
    const wires = svgEl('g', {id:'stack-dependencies','pointer-events':'none'});
    const indexById = new Map(layers.map((l,i)=>[l.id,i]));
    // Share a rail only when the complete set of consumers agrees.
    const outgoing = new Map();
    for (const [label,indices] of skipOutByLabel) {
      const targets = [...indices].sort((a,b)=>a-b);
      const key = targets.join(',');
      if (!outgoing.has(key)) outgoing.set(key,{targets,labels:[]});
      outgoing.get(key).labels.push(label);
    }
    // Route outgoing lines closest to the cards so the inbound captions
    // below them stay clear of every consumer's arrow.
    const routes = Array.from(outgoing.values(),group=>({source:selectedIdx,...group}));
    for (const [fromId,labels] of skipInBySource) {
      const broken = TA?.getHandoffStatus?.(fromId,selectedLayer.id)?.status === 'BROKEN';
      routes.push({source:indexById.get(fromId),targets:[selectedIdx],labels,broken});
    }
    const slope = stepY/layerStepX;
    const angle = Math.atan(slope)*180/Math.PI;
    const neutral = pal.light ? '#74777d' : '#969aa2';
    const rails = routes.map(({source,targets,labels,broken},lane)=>{
      const first = targets[0], last = targets[targets.length-1];
      const destinations = targets.length>2 && last-first+1===targets.length
        ? `${layers[first].id}–${layers[last].id}` : targets.map(i=>layers[i].id).join(', ');
      const title = `${layers[source].id} → ${destinations} · ${broken?'SHA 断链 ✕ · ':''}${labels.join(' · ')}`;
      const color = broken ? '#ef4444' : neutral;
      const path = svgEl('path',{fill:'none',stroke:color,'stroke-width':broken?3:1.8,
        'stroke-dasharray':broken?'9 6':source===selectedIdx?'6 4':'none'});
      const labelLeft = source===selectedIdx || selectedIdx>lastIdx-5;
      const label = svgEl('text',{'text-anchor':labelLeft?'end':'start',
        'dominant-baseline':'central',fill:broken?color:pal.muted,'font-size':15,
        'font-family':'var(--font-mono)','font-weight':500},esc(title));
      wires.append(path,label);
      return {source,targets,path,label,labelLeft,broken,lane};
    });
    const branches=svgEl('path',{fill:'none',stroke:neutral,'stroke-width':1.8});
    const arrows=svgEl('path',{fill:neutral});
    const joints=svgEl('path',{fill:neutral});
    const alerts=svgEl('path',{fill:'none',stroke:'#ef4444','stroke-width':3});
    const alertTips=svgEl('path',{fill:'#ef4444'});
    wires.append(branches,arrows,joints,alerts,alertTips);
    function routeDependencies() {
      if(!rails.length)return;
      // Anchor at the resting bottom edge, so lifting one layer never pulls
      // the shared rails away from the rest of the stack.
      const base = 365+planeH+cornerX*(py-px*slope)+(isSide?62:42);
      const stems=new Map();
      let dots='';
      for(const {source,targets,path,label,labelLeft,broken,lane} of rails){
        const port=i=>{
          const p=actualBottom(i);
          if (flat && !isSide) p.y+=16;
          if(i===selectedIdx && outgoing.size && skipInBySource.size)
            p.x+=i===source ? 10 : -10;
          return p;
        };
        const start=port(source), end=port(targets[targets.length-1]);
        const yAt=x=>base+(x-170)*slope+lane*30;
        path.setAttribute('d',`M${start.x} ${yAt(start.x)} L${end.x} ${yAt(end.x)}`);
        // Put descriptions beyond each rail, outside the fan of vertical arrows.
        const x=labelLeft ? start.x-28 : end.x+28;
        label.setAttribute('transform',`translate(${x} ${yAt(x)}) rotate(${angle})`);
        for(const i of [source,...targets]){
          const p=port(i), y=yAt(p.x);
          const key=i===selectedIdx && i===source?'out':i;
          let stem=stems.get(key);
          if(!stem) {
            stem={p,y,tip:i!==source,broken};
            stems.set(key,stem);
          }
          stem.y=Math.max(stem.y,y);
          stem.broken ||= broken;
          if(i!==source && source===selectedIdx)
            dots+=`M${p.x-3} ${y}a3 3 0 1 0 6 0a3 3 0 1 0 -6 0`;
        }
      }
      let lines='',heads='',errors='',errorHeads='';
      for(const {p,y,tip,broken} of stems.values()){
        const stop=p.y+(tip?16:3);
        const segment=`M${p.x} ${y} V${stop}`;
        const head=tip?`M${p.x} ${p.y+6}l-4.5 11h9z`:'';
        if(broken){errors+=segment;errorHeads+=head;}
        else {lines+=segment;heads+=head;}
      }
      branches.setAttribute('d',lines);
      arrows.setAttribute('d',heads);
      joints.setAttribute('d',dots);
      alerts.setAttribute('d',errors);
      alertTips.setAttribute('d',errorHeads);
    }

    world.append(wires,labelsGroup);

    function paint(next){
      positions=next;
      faceClips.forEach((path,i)=>{
        const p=next[i];
        // Include the soft falloff beyond the edges of the casting card.
        const pad=80;
        let edge=planeH+pad, d=`M${-pad} ${-pad}V${edge}`;
        for(let j=i+1;j<next.length;j++){
          const gap=(next[j].x-p.x)/px;
          if(gap>=planeW+pad+10) break;
          const top=Math.max(-pad,next[j].y-p.y-py*gap-8);
          if(top>=edge) continue;
          d+=`H${gap-10}V${top}`;
          edge=top;
          if(edge===-pad) break;
        }
        path.setAttribute('d',d+`H${planeW+pad}V${-pad}Z`);
      });
      for(const {idx,node} of tags){
        const p=next[idx],other=next[idx+1];
        const gap=other?(other.x-p.x)/px:planeW;
        const top=other?other.y-p.y-py*gap:planeH;
        // Keep the entire text inside the exposed left strip during the dock wave.
        const open=idx===lastIdx || (idx===selectedIdx && top>65);
        const scale=open || top>=59 ? 1 : Math.min(1,(gap-17)/120);
        node.setAttribute('transform',`translate(${open?220:10} ${top>=59?11:17}) scale(${scale} ${Math.max(.85,scale)})`);
      }
      for(let i=0;i<next.length;i++){
        const p=next[i];
        if (isSide) sideLabels[i].setAttribute('transform',`translate(${p.x} ${p.y})`);
        else {
          if(flat){
            const {x,y}=actualBottom(i);
            layerBadges[i].setAttribute('transform',`translate(${x} ${y+5})`);
          }
          const lit=!flat && selectedIdx>=0 && Math.abs(i-selectedIdx)<=2;
          serials[i].setAttribute('fill',lit?'#10120c':pal.light?'#263140':'#ccd1dd');
          serials[i].setAttribute('opacity',lit?1:.86);
        }
      }
      routeDependencies();
    }
    world.stackScene={items,params,paint,flat};
    paint(positions);
  }

  // =========================================================================
  // 1B. MODEL FRONT VIEW — V4.1 Top-to-Bottom Orthogonal Layer Graph
  //     Reuses original V4.1 demo visual grammar (layer frame + sublayer clusters +
  //     shared OP and Tensor glyphs with in-place +/- drill-down)
  //     driven 100% by wse-ide prototype dsv41-flash.json operators, steps & tensors.
  // =========================================================================
  function buildLayerFrontScene(world, layer, deploy, state, callbacks) {
    const pal = palette();
    const ops = layer.operators;
    const openOps = state.openOps || new Set();
    let selectedTensorAnchor = null;

    // Orchestrator Task overlay integration: embed real dispatched Tasks & redundant edges directly into the compute graph
    const taskMode = state.graphMode === 'tasks';
    const dagInfo = taskMode ? (window.WseTaskDag?.analyzeCapture?.(layer.id, layer.family) || null) : null;
    const phaseLabels = window.WseTaskDag?.PHASE_LABELS || {};
    const fmtDur = window.WseTaskDag?.fmtDur || (ns => `${Math.round(ns || 0)} ns`);
    const taskEdgeFilter = state.taskEdgeFilter || 'all';
    const selTaskId = taskMode ? state.selectedTaskId : null;
    const selEdgeId = taskMode ? state.selectedTaskEdgeId : null;
    const selTask = (dagInfo && selTaskId != null) ? (dagInfo.taskById.get(selTaskId) || null) : null;
    const selEdge = (dagInfo && selEdgeId) ? (dagInfo.edges.find(e => e.id === selEdgeId) || null) : null;

    const tasksByOp = new Map();
    if (dagInfo && ops.length) {
      const opIds = new Set(ops.map(o => o.id));
      const findFallbackOp = (t) => {
        if (t.opId && opIds.has(t.opId)) return t.opId;
        const p = t.phase || '';
        const rules = [
          [/^front$/, /^(window|pre)$/],
          [/^compressor$/, /^(c2|c1)$/],
          [/^(index_project|retrieve|reindex)$/, /^(qw2|reindex|li)$/],
          [/^swa$/, /^swa$/],
          [/^indexed_attention$/, /^(sparse_reuse|sparse_build)$/],
          [/^(wo_input|wo_projection)$/, /^wo$/],
          [/^hc_ffn$/, /^residual$/],
          [/^gate$/, /^router$/],
          [/^ffn$/, /^(routed|shared)$/]
        ];
        for (const [pRe, oRe] of rules) {
          if (pRe.test(p)) {
            const hit = ops.find(o => oRe.test(o.id));
            if (hit) return hit.id;
          }
        }
        return ops[0].id;
      };
      for (const t of dagInfo.tasks) {
        const oid = findFallbackOp(t);
        if (!tasksByOp.has(oid)) tasksByOp.set(oid, []);
        tasksByOp.get(oid).push(t);
      }
      for (const arr of tasksByOp.values()) arr.sort((a, b) => a.id - b.id);
    }

    // Covering path sets when a redundant edge is selected
    const coverEdgeSet = new Set();
    const coverNodeSet = new Set();
    if (selEdge && selEdge.coveringPath) {
      for (let i = 0; i < selEdge.coveringPath.length; i++) {
        coverNodeSet.add(selEdge.coveringPath[i]);
        if (i + 1 < selEdge.coveringPath.length) {
          coverEdgeSet.add(`${selEdge.coveringPath[i]}->${selEdge.coveringPath[i + 1]}`);
        }
      }
    }

    // Group operators into V4.1 semantic sublayers (Attention vs. MoE FFN)
    const ffnStartIdx = ops.findIndex(o => ['residual', 'router', 'shared', 'routed', 'exit'].includes(o.id));
    const attnOps = ffnStartIdx > 0 ? ops.slice(0, ffnStartIdx) : ops;
    const ffnOps = ffnStartIdx > 0 ? ops.slice(ffnStartIdx) : [];

    // Compact, high-readability Front Graph proportions (fills viewport with minimal dead space)
    const centerX = 425;
    const collapsedW = window.WseOpLayout.width, collapsedH = window.WseOpLayout.height;
    const expandedW = 480, stepW = 400, stepH = 42, stepGap = 36;
    const {width:taskCardW,height:taskCardH} = window.WseTaskDag.taskSize, taskGapY = 14;
    const rowGap = 20;

    const tensor = window.WseTensorNode;
    const layout = window.WseOpLayout;
    const taskHeaderH = layout.height + 10;
    function drawTensor(parent,x,y,opts){
      const group=svgEl('g',{transform:`translate(${x} ${y})`,'pointer-events':'none'});
      tensor.append(group,opts);
      parent.append(group);
    }

    // Helper: deduplicate tensor list by id
    const uniqTensors = (list, limit) => list.filter((t, idx, arr) => arr.findIndex(x => x.id === t.id) === idx).slice(0, limit);
    const dm = state.frontDataMode !== undefined ? state.frontDataMode : state.dataMode;
    const showData = dm && dm !== 'off';
    const shouldShowOpData = (op) => showData && (dm === 'all' || state.operatorId === op.id);

    // Measure compact grouped tensor tray (placed ABOVE for inputs, BELOW for outputs)
    const shelfItemW = tensor.width(3,680), shelfItemH = tensor.height, shelfGapX = 8, shelfGapY = 6, shelfCols = 3;
    const trayPadX = 10, trayPadTop = 20, trayPadBot = 8, trayStem = 15;
    const measureShelf = (count) => {
      if (!count) return { h: 0, w: 0, boxH: 0, rows: 0, cols: 0 };
      const cols = Math.min(shelfCols, count);
      const rows = Math.ceil(count / cols);
      const boxW = cols * shelfItemW + (cols - 1) * shelfGapX + trayPadX * 2;
      const boxH = trayPadTop + rows * shelfItemH + (rows - 1) * shelfGapY + trayPadBot;
      return {
        w: boxW,
        boxH,
        h: boxH + trayStem, // tray box + single clean downward connector arrow
        rows,
        cols
      };
    };

    // Helper: build an operator block — shares the exact base pill geometry across Logic & Task lenses,
    // expanding in-place only when the operator is opened in state.openOps.
    const measureOp = (op) => {
      const opTasks = taskMode ? (tasksByOp.get(op.id) || []) : [];
      const isTaskHost = taskMode && openOps.has(op.id) && opTasks.length > 0;
      const isOpen = !taskMode && openOps.has(op.id) && op.steps.length > 0;
      let coreW = isOpen ? expandedW : collapsedW;
      let coreH = isOpen ? (44 + op.steps.length * stepH + Math.max(0, op.steps.length - 1) * stepGap + 18) : collapsedH;
      if (isTaskHost) {
        coreW = taskCardW + 40;
        coreH = taskHeaderH + opTasks.length * taskCardH + Math.max(0, opTasks.length - 1) * taskGapY + 16;
      }
      const inline = shouldShowOpData(op);
      const inList = inline ? uniqTensors(op.inputs, dm === 'relevant' ? 6 : 3) : [];
      const outList = inline ? uniqTensors(op.outputs, dm === 'relevant' ? 6 : 2) : [];
      const inShelf = measureShelf(inList.length);
      const outShelf = measureShelf(outList.length);
      return {
        w: Math.max(coreW, inShelf.w, outShelf.w),
        coreW,
        coreH,
        h: inShelf.h + coreH + outShelf.h,
        open: isOpen,
        isTaskHost,
        opTasks,
        inList,
        outList,
        inShelf,
        outShelf
      };
    };

    // Build rows inside a sublayer, placing parallel branches (shared + routed) side-by-side
    const packRows = (list) => {
      const rows = [];
      for (let i = 0; i < list.length; i++) {
        const cur = list[i];
        const next = list[i + 1];
        if (cur.id === 'shared' && next && next.id === 'routed') {
          rows.push([cur, next]);
          i++;
        } else {
          rows.push([cur]);
        }
      }
      return rows;
    };

    const attnRows = packRows(attnOps);
    const ffnRows = packRows(ffnOps);

    // Measure vertical layout
    let cursorY = 34;
    const inputY = cursorY;
    cursorY += tensor.height + 20;

    const placed = new Map();
    const clusters = [];

    const placeOp = (op, x, y, m) => {
      const ox = x + (m.w - m.coreW) / 2;
      const oy = y + m.inShelf.h;
      placed.set(op.id, { op, x, y, ox, oy, ow: m.coreW, oh: m.coreH, ...m });
    };

    const layoutSection = (title, rows) => {
      if (!rows.length) return;
      const secTop = cursorY;
      cursorY += 22;
      rows.forEach(row => {
        if (row.length === 2) {
          const m0 = measureOp(row[0]);
          const m1 = measureOp(row[1]);
          const gap = 18;
          const totalRowW = m0.w + m1.w + gap;
          const x0 = centerX - totalRowW / 2;
          const x1 = x0 + m0.w + gap;
          placeOp(row[0], x0, cursorY, m0);
          placeOp(row[1], x1, cursorY, m1);
          cursorY += Math.max(m0.h, m1.h) + rowGap;
        } else {
          const m = measureOp(row[0]);
          placeOp(row[0], centerX - m.w / 2, cursorY, m);
          cursorY += m.h + rowGap;
        }
      });
      const secBot = cursorY - rowGap + 14;
      clusters.push({ title, top: secTop, bottom: secBot });
      cursorY = secBot + 20;
    };

    layoutSection('Attention 子层', attnRows);
    layoutSection('MoE FFN 子层', ffnRows);

    const outputY = cursorY;
    cursorY += tensor.height + 16;

    // Tight frame bounds while keeping dedicated left gutter for skip/residual lanes
    // and dedicated right gutter for Orchestrator redundant dependency arcs when in task mode
    const taskRightGutter = (taskMode && dagInfo && dagInfo.redundantEdges.length)
      ? Math.max(88, Math.min(184, dagInfo.redundantEdges.length * 14 + 34))
      : 0;
    let minX = centerX - 240, maxX = centerX + 240;
    placed.forEach(p => {
      minX = Math.min(minX, p.x - 54);
      maxX = Math.max(maxX, p.x + p.w + 24);
    });
    const contentRightX = maxX;
    maxX += taskRightGutter;
    const frameX = minX - 10;
    const frameW = (maxX - minX) + 20;
    const frameY = -10;
    const frameH = cursorY - frameY;

    // Defs: crisp orthogonal arrow markers (neutral, highlighted, input, output, plus task dependency markers)
    world.append(svgEl('defs', {},
      `<marker id="front-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z" fill="${pal.muted}"/></marker>` +
      `<marker id="front-arrow-hi" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z" fill="${pal.ink}"/></marker>` +
      `<marker id="front-arrow-in" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6.5" markerHeight="6.5" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z" fill="${pal.compute}"/></marker>` +
      `<marker id="front-arrow-out" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6.5" markerHeight="6.5" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z" fill="${pal.data}"/></marker>` +
      `<marker id="front-task-data" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M0 1.5L9 5L0 8.5Z" fill="#6cb0ff"/></marker>` +
      `<marker id="front-task-muted" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1.5L9 5L0 8.5Z" fill="#64748b"/></marker>` +
      `<marker id="front-task-tail" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M0 1.5L9 5L0 8.5Z" fill="#f59e0b"/></marker>` +
      `<marker id="front-task-sel" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 1.5L9 5L0 8.5Z" fill="#ef4444"/></marker>` +
      `<marker id="front-task-cover" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 1.5L9 5L0 8.5Z" fill="#22c55e"/></marker>`
    ));

    // Outer Layer Frame (exact V4.1 .layer-architecture-frame)
    const taskHdrMeta = (taskMode && dagInfo)
      ? ` · ${dagInfo.tasks.length} Tasks · ${dagInfo.redundantEdges.length} 冗余边${!dagInfo.exact ? ` (映射 ${dagInfo.layerId})` : ''}`
      : '';
    world.append(svgEl('g', { class: 'layer-architecture-frame', 'pointer-events': 'none' },
      `<rect x="${frameX.toFixed(1)}" y="${frameY}" width="${frameW.toFixed(1)}" height="${frameH.toFixed(1)}" fill="${pal.plane}" stroke="${pal.line}" stroke-width="1.5"/>` +
      `<text x="${(frameX + 18).toFixed(1)}" y="${frameY + 26}" fill="${pal.ink}" font-size="16" font-weight="600" font-family="var(--font-mono)">${esc(layer.label)} · ${esc(layer.family)} (${esc(layer.familyTitle)}) · ${ops.length} 算子 · ${WseAtlasEngine.formatFlops(layer.flops)}${esc(taskHdrMeta)}</text>`
    ));

    // Close button (×) at top-right of layer frame (reuses V4.1 #layer-frame-close)
    const closeBtn = svgEl('g', { class: 'layer-frame-close', transform: `translate(${(frameX + frameW - 44).toFixed(1)} ${frameY + 6})` },
      `<rect x="0" y="0" width="34" height="34" rx="17" fill="transparent"/>` +
      `<path d="M11 11 l12 12 M23 11 l-12 12" fill="none" stroke="${pal.ink}" stroke-width="1.5" pointer-events="none"/>`
    );
    makeInteractive(closeBtn, '收回当前层，返回 2.5D 层栈', '收回当前层，返回 2.5D 模型层栈 (Esc)', () => callbacks.onCloseFront && callbacks.onCloseFront());
    world.append(closeBtn);

    // Sublayer cluster frames (exact V4.1 .decoder-sublayer-fill)
    clusters.forEach(c => {
      world.append(svgEl('g', { class: 'module-frame', 'pointer-events': 'none' },
        `<rect x="${(frameX + 24).toFixed(1)}" y="${c.top.toFixed(1)}" width="${(frameW - 48).toFixed(1)}" height="${(c.bottom - c.top).toFixed(1)}" rx="12" fill="${pal.ink}" fill-opacity="0.05"/>` +
        `<text x="${(frameX + 38).toFixed(1)}" y="${(c.top - 7).toFixed(1)}" fill="${pal.muted}" font-size="12.5">${esc(c.title)}</text>`
      ));
    });

    // Input & Output layer tensor glyphs (using real prototype dimensions)
    const dims = state.modelDoc?.model?.dimensions || {};
    const streamShape = `[B=${dims.B ?? 8}, R=${dims.R ?? 4}, H=${dims.H ?? 5120}] · BF16`;
    for(const [id,y] of [['Input',inputY],['Output',outputY]]){
      drawTensor(world,centerX-tensor.width()/2,y,{id:layer.id+'-'+id,
        label:'Layer '+id+' · Residual Streams',metadata:streamShape});
    }

    // Draw orthogonal dataflow edges (from real prototype layerOpEdges, toggled by state.showDeps)
    const edges = WseAtlasEngine.layerOpEdges(layer);
    const edgeG = svgEl('g', { 'pointer-events': 'none' });

    if (state.showDeps !== false) {
      // Input -> first op, last op -> Output
      if (ops.length) {
        const first = placed.get(ops[0].id);
        const last = placed.get(ops[ops.length - 1].id);
        if (first) {
          edgeG.innerHTML += `<path d="M${centerX} ${inputY + tensor.height} V${(first.y - 2).toFixed(1)}" fill="none" stroke="${pal.muted}" stroke-width="1.3" marker-end="url(#front-arrow)"/>`;
        }
        if (last) {
          edgeG.innerHTML += `<path d="M${(last.ox + last.ow / 2).toFixed(1)} ${(last.y + last.h).toFixed(1)} V${outputY - 2}" fill="none" stroke="${pal.muted}" stroke-width="1.3" marker-end="url(#front-arrow)"/>`;
        }
      }

      // Inter-operator edges: direct top-to-bottom spine + left-gutter skip wires anchored strictly to operator pills
      let skipLane = 0;
      const outPortUsed = new Map();
      const inPortUsed = new Map();
      const nextOffset = (map, id) => {
        const n = map.get(id) || 0;
        map.set(id, n + 1);
        return n === 0 ? 0 : (n % 2 === 1 ? 1 : -1) * Math.ceil(n / 2) * 7;
      };

      // Draw non-highlighted edges first, highlighted edges on top so active paths stay crisp
      const orderedEdges = [...edges].sort((u, v) => {
        const ru = state.operatorId && (u.from === state.operatorId || u.to === state.operatorId) ? 1 : 0;
        const rv = state.operatorId && (v.from === state.operatorId || v.to === state.operatorId) ? 1 : 0;
        return ru - rv;
      });

      orderedEdges.forEach(e => {
        const a = placed.get(e.from);
        const b = placed.get(e.to);
        if (!a || !b) return;
        const related = Boolean(state.operatorId && (e.from === state.operatorId || e.to === state.operatorId));
        const stroke = related ? pal.ink : pal.muted;
        const marker = related ? 'url(#front-arrow-hi)' : 'url(#front-arrow)';
        const opacity = state.operatorId ? (related ? 0.95 : 0.22) : 0.72;
        const sw = related ? 1.8 : 1.2;

        const ax = a.ox + a.ow / 2, ay = a.y + a.h;
        const bx = b.ox + b.ow / 2, by = b.y;
        const gapY = by - ay;

        if (gapY > 0 && gapY <= rowGap + 24 && Math.abs(ax - bx) < 4) {
          // Direct vertical backbone between adjacent rows
          const d = `M${ax.toFixed(1)} ${ay.toFixed(1)} V${(by - 2).toFixed(1)}`;
          edgeG.innerHTML += `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-opacity="${opacity}" marker-end="${marker}"/>`;
        } else if (gapY > 0 && gapY <= rowGap + 64) {
          // Short branch fan-out / fan-in (e.g. router -> shared/routed -> exit)
          const midY = ay + gapY / 2;
          const d = `M${ax.toFixed(1)} ${ay.toFixed(1)} V${midY.toFixed(1)} H${bx.toFixed(1)} V${(by - 2).toFixed(1)}`;
          edgeG.innerHTML += `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-opacity="${opacity}" marker-end="${marker}" stroke-linejoin="round"/>`;
        } else {
          // Skip / residual connection: strictly anchored from source operator pill left edge -> left gutter -> target operator pill left edge
          const laneX = frameX + 34 + (skipLane % 6) * 12;
          skipLane++;
          const sy = a.oy + Math.min(a.oh * 0.5, 22) + nextOffset(outPortUsed, e.from);
          const ty = b.oy + Math.min(b.oh * 0.5, 22) + nextOffset(inPortUsed, e.to);
          const sx = a.ox;
          const tx = b.ox - 2;
          const d = `M${sx.toFixed(1)} ${sy.toFixed(1)} H${laneX.toFixed(1)} V${ty.toFixed(1)} H${tx.toFixed(1)}`;
          edgeG.innerHTML +=
            `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-opacity="${opacity}" stroke-dasharray="${related ? '' : '4 3'}" marker-end="${marker}" stroke-linejoin="round"/>` +
            `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${related ? 3.2 : 2.3}" fill="${stroke}" fill-opacity="${opacity}"/>`;
        }
      });
    }
    world.append(edgeG);

    // Draw operator nodes (collapsed pills, expanded step subgraphs, OR Orchestrator Task host containers)
    const taskPos = new Map();
    ops.forEach(op => {
      const p = placed.get(op.id);
      const isSel = state.operatorId === op.id;
      const cores = WseAtlasEngine.placementOf(deploy, layer.id, op.id);
      const coreHit = Boolean(state.focusCore && cores.includes(state.focusCore));
      const coreDim = Boolean(state.focusCore && !coreHit && !isSel);
      const hasSteps = op.steps.length > 0;
      const dotColor = /swa|sparse|reuse|window|c2|c1/.test(op.id) ? pal.compute : /routed|shared|router/.test(op.id) ? '#bca0f3' : '#b1ef6b';
      const { ox, oy, ow, oh } = p;

      // Map each I/O tensor to the exact internal step(s) that consume/produce it when expanded
      const activeStepIdx = (isSel && p.open && state.stepIndex != null) ? state.stepIndex : null;
      const stepRefsForTensor = (tensorId, dir) => {
        if (!p.open || !op.steps.length) return [];
        const refs = [];
        op.steps.forEach((st, idx) => {
          const arr = dir === 'in' ? st.inputs : st.outputs;
          if (arr && arr.some(x => x.id === tensorId)) refs.push(idx + 1);
        });
        return refs;
      };

      // Render a clearly bounded Input Tray ABOVE (dir='in') or Output Tray BELOW (dir='out')
      // with explicit step port tags (#1 / #2) when expanded so big-OP vs small-step ownership is unmistakable.
      const drawShelf = (list, shelf, dir) => {
        if (!list.length) return;
        const g = svgEl('g', { class: 'inline-tensors' });
        const trayX = p.x + (p.w - shelf.w) / 2;
        const trayY = dir === 'in' ? p.y : (oy + oh + trayStem);
        const opCx = ox + ow / 2;
        const isIn = dir === 'in';
        const accent = isIn ? pal.compute : pal.data;

        // Subtle dashed tray container + concise role header
        g.append(svgEl('rect', {
          x: trayX.toFixed(1),
          y: trayY.toFixed(1),
          width: shelf.w.toFixed(1),
          height: shelf.boxH.toFixed(1),
          rx: 9,
          fill: pal.ink,
          'fill-opacity': '0.025',
          stroke: accent,
          'stroke-opacity': '0.32',
          'stroke-width': '1',
          'stroke-dasharray': '3 3',
          'pointer-events': 'none'
        }));
        const trayTitle = p.open
          ? `${isIn ? '外部输入 · IN' : '最终输出 · OUT'} (${list.length})${activeStepIdx != null ? ` · 高亮 #${activeStepIdx + 1}` : ''}`
          : `${isIn ? '输入 · IN' : '输出 · OUT'} (${list.length})`;
        g.append(svgEl('text', {
          x: (trayX + trayPadX).toFixed(1),
          y: (trayY + 13).toFixed(1),
          'font-size': 9.5,
          'font-weight': 600,
          'font-family': 'var(--font-mono)',
          fill: accent,
          opacity: '0.88',
          'pointer-events': 'none'
        }, trayTitle));

        // Clean connector arrow between tray and operator container
        const arrowD = isIn
          ? `M${opCx.toFixed(1)} ${(trayY + shelf.boxH).toFixed(1)} V${(oy - 2).toFixed(1)}`
          : `M${opCx.toFixed(1)} ${(oy + oh).toFixed(1)} V${(trayY - 2).toFixed(1)}`;
        g.append(svgEl('path', {
          d: arrowD,
          fill: 'none',
          stroke: accent,
          'stroke-width': 1.5,
          'marker-end': isIn ? 'url(#front-arrow-in)' : 'url(#front-arrow-out)',
          'pointer-events': 'none'
        }));

        const cols = shelf.cols;
        list.forEach((t, i) => {
          const r = Math.floor(i / cols);
          const c = i % cols;
          const itemsInRow = Math.min(cols, list.length - r * cols);
          const thisRowW = itemsInRow * shelfItemW + (itemsInRow - 1) * shelfGapX;
          const rowStartX = trayX + (shelf.w - thisRowW) / 2;
          const tx = rowStartX + c * (shelfItemW + shelfGapX);
          const ty = trayY + trayPadTop + r * (shelfItemH + shelfGapY);
          const tSel = state.tensorId === t.id;
          if (tSel && !selectedTensorAnchor) {
            selectedTensorAnchor = { id: t.id, label: t.label, x: tx, y: ty, w: shelfItemW, h: shelfItemH };
          }

          const stepRefs = stepRefsForTensor(t.id, dir);
          const matchesActiveStep = activeStepIdx != null && stepRefs.includes(activeStepIdx + 1);
          const dimForStep = activeStepIdx != null && !matchesActiveStep && !tSel;
          const stepBadgeTxt = stepRefs.length
            ? (isIn ? `→#${stepRefs.join(',')}` : `#${stepRefs.join(',')}→`)
            : '';
          const tNode = svgEl('g', { class: 'wse-iso-hit', 'data-inline-tensor': t.id, opacity: dimForStep ? '0.32' : '1' });
          const spec=tensor.port(t);
          tensor.append(tNode,{...spec,width:shelfItemW,active:tSel||matchesActiveStep,
            metadata:[stepBadgeTxt,spec.metadata].filter(Boolean).join(' · ')});
          tNode.firstChild.setAttribute('x',tx);
          tNode.firstChild.setAttribute('y',ty);
          const tHint = state.views?.includes('chip')
            ? '单击联动右侧芯片分片，点「下钻 →」或双击进入张量切分视图'
            : '单击选中，点「下钻 →」或双击查看计算过程与 Tiling';
          const stepNote = stepRefs.length ? (isIn ? ` · 输入至步骤 #${stepRefs.join('/#')}` : ` · 由步骤 #${stepRefs.join('/#')} 产出`) : '';
          makeInteractive(
            tNode,
            t.label,
            `${isIn ? '输入' : '输出'} · ${t.label} (${t.id})${stepNote} · ${t.dtype || ''} · ${WseAtlasEngine.shapeText(t)} · ${WseAtlasEngine.formatBytes(WseAtlasEngine.byteCount(t))} · ${tHint}`,
            () => callbacks.onSelectTensor && callbacks.onSelectTensor(t.id),
            () => callbacks.onDrillTensor && callbacks.onDrillTensor(t.id)
          );
          g.append(tNode);
        });
        world.append(g);
      };

      drawShelf(p.inList, p.inShelf, 'in');

      const hasSelectedOp = Boolean(state.operatorId && !selTask && !selEdge);
      // The execution view retains the logical operator glyph, even as a task group header.
      function taskOperator(node,tasks,red,dead,cover=false,endpoint=false){
        const categories={pre:'mix',residual:'mix',exit:'mix',window:'linear',wo:'linear',head:'linear',
          swa:'attention',sparse_build:'attention',sparse_reuse:'attention',c1:'compress',c2:'compress',
          router:'router',shared:'matmul',routed:'matmul',engram:'cache'};
        const category=categories[op.id]||'topk';
        node.classList.add('execution-op');
        node.setAttribute('aria-pressed',String(isSel));
        if(cover||endpoint)node.classList.add(endpoint?'is-endpoint':'is-cover');
        node.innerHTML=PtoOpGlyph.render({id:'task-op-'+op.id,category,label:op.name,
          x:ox,y:oy,width:ow,height:layout.height,theme:document.documentElement.dataset.theme});
        FlashOpStyles.apply(node);
        const glyph=node.querySelector('[data-kind=op]');
        const projection=!!glyph.querySelector('[data-op-surface=projection]');
        const info=svgEl('text',{fill:'var(--op-glyph-ink,var(--ink))','data-op-stats':''});
        const span=tasks.length?Math.max(...tasks.map(t=>t.endNs))-Math.min(...tasks.map(t=>t.startNs)):0;
        info.textContent=[tasks.length+' Tasks',cores.length?cores.length+' 核':'逻辑节点',span>0?fmtDur(span):''].filter(Boolean).join(' · ');
        glyph.append(info);
        const right=ow-(projection?58:44);
        const rf=window.WseTrackA.getOpBottleneck(layer,op,dagInfo);
        const badges=[];
        if(red)badges.push([red+' 冗',pal.light!==isSel?'#975900':'#ffce63']);
        if(dead)badges.push([dead+' 孤立',pal.light!==isSel?'#7531b9':'#cfafff']);
        if(rf)badges.push([rf.code+'·'+rf.label,pal.light!==isSel?rf.lightColor:rf.color]);
        let end=right;
        for(const [text,color] of badges){
          const w=text.includes('冗')?34:46;
          const tag=svgEl('g',{transform:`translate(${end-w} 7)`,fill:color,'pointer-events':'none'});
          tag.append(svgEl('rect',{width:w,height:18,rx:6,opacity:.17}));
          const label=svgEl('text',{x:w/2,y:13,'font-size':11,'font-weight':600,'text-anchor':'middle'});
          label.textContent=text;tag.append(label);glyph.append(tag);
          end-=w+5;
        }
        layout.lines(glyph.querySelector('text'),info,projection?61:48,right,false,right-end);
      }
      function taskToggle(open){
        const x=ox+ow-(/^(window|wo|head)$/.test(op.id)?37:23);
        const toggle=svgEl('g',{class:'pa-expand task-toggle',transform:`translate(${x} ${oy+24})`,
          [open?'data-close-tasks':'data-op-toggle']:op.id,'aria-expanded':String(open)},
          '<circle r="14" fill="currentColor" opacity=".14"/><path d="M-6 0H6'+(open?'':' M0 -6V6')+'" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>');
        const text=(open?'收起 ':'展开 ')+op.name+' 内部 Task';
        makeInteractive(toggle,text,text,()=>callbacks.onToggleOp(op.id));
        return toggle;
      }
      if (p.isTaskHost) {
        // Operator container embedding its real dispatched Orchestrator Tasks
        const opTasks = p.opTasks;
        const opRedCount = dagInfo ? opTasks.reduce((acc, t) => acc + dagInfo.edges.filter(e => e.to === t.id && e.redundant).length, 0) : 0;
        const opHasFocusTask = Boolean(
          (selTask && opTasks.some(t => t.id === selTask.id || selTask.preds.has(t.id) || selTask.succs.has(t.id))) ||
          (selEdge && opTasks.some(t => coverNodeSet.has(t.id) || selEdge.from === t.id || selEdge.to === t.id))
        );
        const hostDim = Boolean((selTask || selEdge) && !opHasFocusTask);
        const hostG = svgEl('g', { 'data-op-task-host': op.id, opacity: hostDim ? '0.45' : '1' });

        hostG.innerHTML = `<rect class="task-host-bg" x="${ox}" y="${oy}" width="${ow}" height="${oh}" rx="20" fill="${isSel && !selTask && !selEdge ? 'var(--task-host-active)' : pal.panel}"/>`;

        // Clickable operator header bar
        const hdrG=svgEl('g',{class:'wse-iso-hit','data-op-id':op.id});
        taskOperator(hdrG,opTasks,opRedCount,opTasks.filter(t=>dagInfo.deadTaskIds.has(t.id)).length);
        makeInteractive(
          hdrG,
          `${op.name}（${opTasks.length} 个下发 Task）`,
          `${op.name} (${op.id}) · 包含 ${opTasks.length} 个 Orchestrator 下发 Task${opRedCount ? ` · ${opRedCount} 条冗余入边` : ''}`,
          () => callbacks.onSelectOperator(op.id),
          () => callbacks.onToggleOp(op.id)
        );
        hostG.append(hdrG);

        hostG.append(taskToggle(true));

        // Layout embedded Orchestrator Task pills in a clean single-column stack (matching logical OP steps)
        // Full-capsule pills (rx = taskCardH / 2) keep OP/Task visual grammar distinct from rectangular Tensor nodes,
        // and guarantee zero edge crossings over cards.
        const tx = ox + (ow - taskCardW) / 2;
        const startY = oy + taskHeaderH;


        opTasks.forEach((t, idx) => {
          const ty = startY + idx * (taskCardH + taskGapY);
          taskPos.set(t.id, { x: tx, y: ty, w: taskCardW, h: taskCardH, cx: tx + taskCardW / 2, cy: ty + taskCardH / 2, opRight: ox + ow });


          const tSel = selTask?.id === t.id;
          const isInCover = coverNodeSet.has(t.id);
          const isRedEnd = Boolean(selEdge && (selEdge.from === t.id || selEdge.to === t.id));
          const isDead = Boolean(dagInfo?.deadTaskIds?.has(t.id));
          const redInCount = dagInfo ? dagInfo.edges.filter(e => e.to === t.id && e.redundant).length : 0;
          const filterDim = (state.taskEdgeFilter === 'dead' && !isDead)
            || (state.taskEdgeFilter === 'redundant' && !dagInfo.redundantEdges.some(e=>e.from===t.id||e.to===t.id) && !isRedEnd && !isInCover);
          const tDim = Boolean(
            filterDim ||
            (selEdge && !isInCover && !isRedEnd) ||
            (selTask && !tSel && !selTask.preds.has(t.id) && !selTask.succs.has(t.id))
          );

          const tNode = svgEl('g', {
            class:'wse-iso-hit tdag-inline-node', 'data-task-id':t.id,
            transform:`translate(${tx},${ty})`
          });
          window.WseTaskDag.paintTask(tNode,t,{selected:tSel,cover:isInCover,endpoint:isRedEnd,
            dead:isDead,dim:tDim,red:redInCount});
          makeInteractive(
            tNode,
            `${t.label} ${t.name}`,
            `${t.label} ${t.name} · ${phaseLabels[t.phase] || t.phase} · ${t.coreCount} 核 · 跨度 ${fmtDur(t.spanNs)}${redInCount ? ` · 含 ${redInCount} 条冗余入边` : ''} · 点击查看详情并联动芯片落核`,
            () => callbacks.onSelectTask && callbacks.onSelectTask(t, dagInfo)
          );
          hostG.append(tNode);
        });

        world.append(hostG);
      } else if (!p.open) {
        // Shared base operator pill: overlays Orchestrator Task stats & badges in-place when taskMode is active
        const opTasks = p.opTasks || [];
        const canExpand = taskMode ? (opTasks.length > 0) : hasSteps;
        const opRedCount = (taskMode && dagInfo)
          ? opTasks.reduce((acc, t) => acc + dagInfo.edges.filter(e => e.to === t.id && e.redundant).length, 0)
          : 0;
        const opOnCover = Boolean(taskMode && selEdge && opTasks.some(t => coverNodeSet.has(t.id)));
        const opIsRedEnd = Boolean(taskMode && selEdge && opTasks.some(t => selEdge.from === t.id || selEdge.to === t.id));
        const opTouchesSelTask = Boolean(taskMode && selTask && opTasks.some(t => t.id === selTask.id || selTask.preds.has(t.id) || selTask.succs.has(t.id)));
        const taskDim = Boolean(taskMode && ((selEdge && !opOnCover && !opIsRedEnd) || (selTask && !opTouchesSelTask)));

        if (taskMode && opTasks.length) {
          for (const t of opTasks) {
            taskPos.set(t.id, { x: ox, y: oy, w: ow, h: oh, cx: ox + ow / 2, cy: oy + oh / 2, collapsedOpId: op.id });
          }
        }

        if(taskMode){
          const g=svgEl('g',{class:'wse-iso-hit','data-op-id':op.id,opacity:(coreDim||taskDim||hasSelectedOp&&!isSel) ? .3 : 1});
          taskOperator(g,opTasks,opRedCount,opTasks.filter(t=>dagInfo?.deadTaskIds.has(t.id)).length,opOnCover,opIsRedEnd);
          makeInteractive(g,op.name,op.name+' · '+opTasks.length+' 个下发 Task'+(canExpand?' · 点击 + 展开':''),
            ()=>callbacks.onSelectOperator(op.id),()=>canExpand&&callbacks.onToggleOp(op.id));
          world.append(g);
          if(canExpand)world.append(taskToggle(false));
          drawShelf(p.outList,p.outShelf,'out');
          return;
        }
        const TA = window.WseTrackA;
        const accState = (!taskMode && TA?.getOperatorAccuracyState) ? TA.getOperatorAccuracyState(layer.id, op.id) : null;
        const rfInfo = (!taskMode && TA?.getOpBottleneck) ? TA.getOpBottleneck(layer, op, dagInfo) : null;
        const opDelta = (!taskMode && state.showDiffOverlay && TA?.getOpDelta) ? TA.getOpDelta(state, layer, op) : null;
        

        const pillFill = isSel
          ? (pal.light ? '#dff0ff' : '#162d4a')
          : (opOnCover ? (pal.light ? '#e9fbed' : '#112a1d')
            : (opIsRedEnd || accState?.role === 'first' ? (pal.light ? '#feeceb' : '#2d1517')
              : (accState?.role === 'cascade' ? (pal.light ? '#fef7e6' : '#2a2212') : pal.op)));
        const pillStroke = isSel
          ? pal.compute
          : (opOnCover ? '#22c55e'
            : (opIsRedEnd || accState?.role === 'first' ? '#ef4444'
              : (accState?.role === 'cascade' ? '#f59e0b'
                : (pal.line))));
        const pillSw = (isSel || opOnCover || opIsRedEnd || accState) ? 2.2 : 1.1;
        const pillDash = accState?.role === 'cascade' ? '6 4' : '';
        const cardOpacity = (coreDim || taskDim) ? '0.32' : (hasSelectedOp && !isSel ? '0.68' : '1');
        const haloMarkup = isSel
          ? `<rect x="${(ox - 2).toFixed(1)}" y="${(oy - 2).toFixed(1)}" width="${ow + 4}" height="${oh + 4}" rx="26" fill="none" stroke="${pal.compute}" stroke-opacity="0.28" stroke-width="6" pointer-events="none"/>`
          : (accState?.role === 'first'
              ? `<rect x="${(ox - 2).toFixed(1)}" y="${(oy - 2).toFixed(1)}" width="${ow + 4}" height="${oh + 4}" rx="26" fill="none" stroke="#ef4444" stroke-opacity="0.24" stroke-width="5" pointer-events="none"/>`
              : '');

        const subText = `${op.steps.length} steps · ${cores.length ? cores.length + ' cores' : 'logical'}${op.flops ? ' · ' + WseAtlasEngine.formatFlops(op.flops) : ''}${coreHit ? ` · 含 ${state.focusCore}` : ''}`;

        let rightBadgeMarkup = '';
        let cursorRight = ox + ow - (canExpand ? 40 : 12);
        if (!taskMode && rfInfo) {
          const rfCol = pal.light ? rfInfo.lightColor : rfInfo.color;
          cursorRight -= 44;
          rightBadgeMarkup +=
            `<rect x="${cursorRight.toFixed(1)}" y="${(oy + (oh - 18) / 2).toFixed(1)}" width="42" height="18" rx="6" fill="${rfCol}" fill-opacity="0.16" stroke="${rfCol}" stroke-opacity="0.55" stroke-width="0.9" pointer-events="none"/>` +
            `<text x="${(cursorRight + 21).toFixed(1)}" y="${(oy + oh / 2 + 3.5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" font-family="var(--font-mono)" fill="${rfCol}" pointer-events="none">${rfInfo.code}·${rfInfo.label}</text>`;
          cursorRight -= 4;
        }
        if (!taskMode && accState) {
          const isFirst = accState.role === 'first';
          const col = isFirst ? '#ef4444' : '#f59e0b';
          const bw = isFirst ? 44 : 44;
          cursorRight -= bw;
          rightBadgeMarkup +=
            `<rect x="${cursorRight.toFixed(1)}" y="${(oy + (oh - 18) / 2).toFixed(1)}" width="${bw}" height="18" rx="9" fill="${isFirst ? '#ef4444' : 'rgba(245,158,11,0.22)'}" stroke="${col}" stroke-width="0.9" pointer-events="none"/>` +
            `<text x="${(cursorRight + bw / 2).toFixed(1)}" y="${(oy + oh / 2 + 3.5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${isFirst ? '#ffffff' : '#f59e0b'}" pointer-events="none">${isFirst ? '首差' : '级联'}</text>`;
          cursorRight -= 4;
        }
        if (!taskMode && opDelta && opDelta.changed) {
          const isUp = opDelta.latPct > 0;
          const col = isUp ? '#ef4444' : '#22c55e';
          const lbl = `Δ${isUp ? '+' : ''}${opDelta.latPct.toFixed(1)}%`;
          const dw = Math.max(52, lbl.length * 6.5 + 10);
          rightBadgeMarkup +=
            `<rect x="${(ox + ow - dw - 10).toFixed(1)}" y="${(oy + oh - 9).toFixed(1)}" width="${dw}" height="17" rx="8.5" fill="${pal.panel}" stroke="${col}" stroke-width="1.2" pointer-events="none"/>` +
            `<text x="${(ox + ow - dw / 2 - 10).toFixed(1)}" y="${(oy + oh + 3).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" font-family="var(--font-mono)" fill="${col}" pointer-events="none">${lbl}</text>`;
        } else if (isSel && !taskMode) {
          cursorRight -= 38;
          rightBadgeMarkup +=
            `<rect x="${cursorRight.toFixed(1)}" y="${(oy + (oh - 18) / 2).toFixed(1)}" width="36" height="18" rx="9" fill="${pal.compute}" pointer-events="none"/>` +
            `<text x="${(cursorRight + 18).toFixed(1)}" y="${(oy + oh / 2 + 3.5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#ffffff" pointer-events="none">当前</text>`;
        }

        const g = svgEl('g', { class: 'wse-iso-hit', 'data-op-id': op.id, opacity: cardOpacity },
          (haloMarkup ? `<g class="op-halo">${haloMarkup}</g>` : '') +
          `<rect class="wse-focus-ring" x="${ox.toFixed(1)}" y="${oy.toFixed(1)}" width="${ow}" height="${oh}" rx="24" fill="${pillFill}" stroke="${pillStroke}" stroke-width="${pillSw}" ${pillDash ? `stroke-dasharray="${pillDash}"` : ''}/>` +
          `<circle cx="${(ox + 19).toFixed(1)}" cy="${(oy + oh / 2).toFixed(1)}" r="5" fill="${isSel ? pal.compute : dotColor}" pointer-events="none"/>` +
          `<text x="${(ox + 33).toFixed(1)}" y="${(oy + 20).toFixed(1)}" font-size="15.5" font-weight="${isSel ? 700 : 600}" fill="${pal.ink}" pointer-events="none">${esc(op.name)}</text>` +
          `<text x="${(ox + 33).toFixed(1)}" y="${(oy + 37.5).toFixed(1)}" font-size="11.5" font-family="var(--font-mono)" fill="${isSel ? (pal.light ? '#1d4ed8' : '#93c5fd') : pal.muted}" pointer-events="none">${esc(subText)}</text>` +
          rightBadgeMarkup
        );
        makeInteractive(
          g,
          taskMode
            ? `${op.name}（${opTasks.length} 个下发 Task，双击或点 + 展开内部 Task）`
            : `${op.name}（点击选中，双击或点 + 展开内部步骤）`,
          taskMode
            ? `${op.name} (${op.id}) · 包含 ${opTasks.length} 个下发 Task${opRedCount ? ` · ${opRedCount} 条冗余入边` : ''} · 单击查看详情，点 + 或双击展开内部 Task`
            : `${op.name} (${op.id}) · ${op.summary} · 单击查看详情，点 + 或双击下钻展开 ${op.steps.length} 个内部步骤`,
          () => callbacks.onSelectOperator(op.id),
          () => canExpand && callbacks.onToggleOp(op.id)
        );
        world.append(g);

        if (canExpand) {
          const bx = ox + ow - 22, by = oy + oh / 2;
          const tog = svgEl('g', { class: 'pa-expand', 'data-op-toggle': op.id, opacity: cardOpacity },
            `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="12" fill="${isSel ? pal.compute : pal.panel}" fill-opacity="${isSel ? '0.2' : '1'}" stroke="${isSel ? pal.compute : pal.line}" stroke-width="1.1"/>` +
            `<path d="M${(bx - 4.5).toFixed(1)} ${by.toFixed(1)} h9 M${bx.toFixed(1)} ${(by - 4.5).toFixed(1)} v9" stroke="${pal.ink}" stroke-width="1.5" fill="none" pointer-events="none"/>`
          );
          makeInteractive(
            tog,
            taskMode ? `展开 ${op.name} 内部 Task` : `展开 ${op.name} 子计算图`,
            taskMode ? `展开 ${op.name} 内部 ${opTasks.length} 个 Orchestrator Task` : `下钻展开 ${op.name} 内部 ${op.steps.length} 个步骤`,
            () => callbacks.onToggleOp(op.id)
          );
          world.append(tog);
        }
      } else {
        // Expanded V4.1 operator cluster showing all prototype steps & internal dataflow
        const clusterG = svgEl('g', { 'data-op-cluster': op.id, opacity: hasSelectedOp && !isSel ? '0.72' : '1' });
        clusterG.innerHTML =
          (isSel ? `<rect x="${(ox - 2).toFixed(1)}" y="${(oy - 2).toFixed(1)}" width="${ow + 4}" height="${oh + 4}" rx="14" fill="none" stroke="${pal.compute}" stroke-opacity="0.24" stroke-width="5" pointer-events="none"/>` : '') +
          `<rect x="${ox.toFixed(1)}" y="${oy.toFixed(1)}" width="${ow}" height="${oh}" rx="12" fill="${isSel ? (pal.light ? '#edf5ff' : '#122136') : pal.panel}" stroke="${isSel ? pal.compute : pal.line}" stroke-width="${isSel ? 2.4 : 1.4}" stroke-dasharray="${isSel ? '' : '5 3'}"/>` +
          `<circle cx="${(ox + 18).toFixed(1)}" cy="${(oy + 20).toFixed(1)}" r="5" fill="${isSel ? pal.compute : dotColor}"/>` +
          `<text x="${(ox + 32).toFixed(1)}" y="${(oy + 25).toFixed(1)}" font-size="15.5" font-weight="700" fill="${pal.ink}">${esc(op.name)}</text>` +
          `<text x="${(ox + ow - 42).toFixed(1)}" y="${(oy + 25).toFixed(1)}" text-anchor="end" font-size="11.5" font-family="var(--font-mono)" fill="${isSel ? (pal.light ? '#1d4ed8' : '#93c5fd') : pal.muted}">${cores.length} cores · ${WseAtlasEngine.formatFlops(op.flops)}</text>`;

        // Collapse (-) button
        const bx = ox + ow - 22, by = oy + 20;
        const colBtn = svgEl('g', { class: 'pa-expand' },
          `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="12" fill="${pal.surface}" stroke="${pal.line}" stroke-width="1.1"/>` +
          `<path d="M${(bx - 4.5).toFixed(1)} ${by.toFixed(1)} h9" stroke="${pal.ink}" stroke-width="1.5" fill="none" pointer-events="none"/>`
        );
        makeInteractive(colBtn, `收起 ${op.name}`, `收起 ${op.name} 子计算图`, () => callbacks.onToggleOp(op.id));
        clusterG.append(colBtn);

        // Internal steps top-to-bottom
        const sx = ox + (ow - stepW) / 2;
        op.steps.forEach((st, idx) => {
          const sy = oy + 42 + idx * (stepH + stepGap);
          const stepSelected = isSel && state.stepIndex === idx;
          if (idx > 0) {
            const prevY = sy - stepGap;
            const prevOuts = op.steps[idx - 1].outputs || [];
            const curIns = st.inputs || [];
            // Pick the true handoff tensor between step idx-1 and step idx (fallback to first output)
            const midT = prevOuts.find(o => curIns.some(inp => inp.id === o.id)) || prevOuts[0] || null;
            const outLabel = midT?.label || '';
            const cx = ox + ow / 2;
            if (midT && outLabel) {
              const midSel = state.tensorId === midT.id;
              const midHitStep = activeStepIdx != null && (activeStepIdx === idx - 1 || activeStepIdx === idx);
              const metaStr = `${midT.dtype || ''} · ${WseAtlasEngine.formatBytes(WseAtlasEngine.byteCount(midT))}`;
              const cardW = Math.min(260, Math.max(150, outLabel.length * 6.8 + metaStr.length * 5.2 + 34));
              const cardH = 22;
              const px = cx - cardW / 2;
              const py = prevY + (stepGap - cardH) / 2;
              if (midSel && !selectedTensorAnchor) {
                selectedTensorAnchor = { id: midT.id, label: midT.label, x: px, y: py, w: cardW, h: cardH };
              }
              // Clean vertical OP -> Tensor -> OP arrows
              clusterG.append(svgEl('g', { 'pointer-events': 'none' },
                `<path d="M${cx.toFixed(1)} ${prevY.toFixed(1)} V${(py - 1).toFixed(1)}" fill="none" stroke="${midHitStep ? pal.data : pal.muted}" stroke-width="1.2"/>` +
                `<path d="M${cx.toFixed(1)} ${(py + cardH).toFixed(1)} V${(sy - 2).toFixed(1)}" fill="none" stroke="${midHitStep ? pal.data : pal.muted}" stroke-width="1.2" marker-end="url(#front-arrow)"/>`
              ));
              const shortMidLbl = outLabel.length > 20 ? outLabel.slice(0, 19) + '…' : outLabel;
              const midNode = svgEl('g', { class: 'wse-iso-hit', 'data-inline-tensor': midT.id },
                `<rect class="wse-focus-ring" x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${cardW.toFixed(1)}" height="${cardH}" rx="6" fill="${midSel ? pal.surface : pal.panel}" stroke="${midSel ? pal.focus : (midHitStep ? pal.data : pal.line)}" stroke-width="${(midSel || midHitStep) ? 1.6 : 0.9}"/>` +
                `<rect x="${(px + 5).toFixed(1)}" y="${(py + 4).toFixed(1)}" width="3" height="${cardH - 8}" rx="1.5" fill="${pal.data}" pointer-events="none"/>` +
                `<text x="${(px + 12).toFixed(1)}" y="${(py + 14.2).toFixed(1)}" font-size="10.5" font-weight="600" fill="${pal.ink}" pointer-events="none">${esc(shortMidLbl)}</text>` +
                `<text x="${(px + cardW - 8).toFixed(1)}" y="${(py + 14.2).toFixed(1)}" text-anchor="end" font-size="9.2" font-family="var(--font-mono)" fill="${pal.muted}" pointer-events="none">${esc(metaStr)}</text>`
              );
              const midHint = state.views?.includes('chip')
                ? '单击联动右侧芯片分片，点「下钻 →」或双击进入张量切分视图'
                : '单击选中，点「下钻 →」或双击查看计算过程与 Tiling';
              makeInteractive(
                midNode,
                midT.label,
                `内部交接张量 (#${idx} → #${idx + 1}) · ${midT.label} (${midT.dtype || ''} · ${WseAtlasEngine.shapeText(midT)} · ${WseAtlasEngine.formatBytes(WseAtlasEngine.byteCount(midT))}) · ${midHint}`,
                () => callbacks.onSelectTensor && callbacks.onSelectTensor(midT.id),
                () => callbacks.onDrillTensor && callbacks.onDrillTensor(midT.id)
              );
              clusterG.append(midNode);
            } else {
              clusterG.append(svgEl('g', { 'pointer-events': 'none' },
                `<path d="M${cx.toFixed(1)} ${prevY.toFixed(1)} V${(sy - 2).toFixed(1)}" fill="none" stroke="${pal.muted}" stroke-width="1.2" marker-end="url(#front-arrow)"/>`
              ));
            }
          }
          const outLabels = st.outputs.map(o => o.label).filter(Boolean);
          const fullOutStr = outLabels.join(', ') || '—';
          const shortOutStr = !outLabels.length
            ? '—'
            : (outLabels.length === 1
                ? (outLabels[0].length > 36 ? outLabels[0].slice(0, 35) + '…' : outLabels[0])
                : `${outLabels[0].length > 24 ? outLabels[0].slice(0, 23) + '…' : outLabels[0]} 等 ${outLabels.length} 个输出张量`);
          const shortStName = st.name.length > 30 ? st.name.slice(0, 29) + '…' : st.name;
          const stNode = svgEl('g', { class: 'wse-iso-hit', 'data-step-idx': idx },
            `<rect class="wse-focus-ring" x="${sx.toFixed(1)}" y="${sy.toFixed(1)}" width="${stepW}" height="${stepH}" rx="21" fill="${stepSelected ? pal.surface : pal.op}" stroke="${stepSelected ? pal.compute : pal.line}" stroke-width="${stepSelected ? 2 : 1}"/>` +
            `<text x="${(sx + 18).toFixed(1)}" y="${(sy + 17.5).toFixed(1)}" font-size="13.5" font-weight="600" fill="${pal.ink}" pointer-events="none">${idx + 1}. ${esc(shortStName)}</text>` +
            `<text x="${(sx + stepW - 18).toFixed(1)}" y="${(sy + 17.5).toFixed(1)}" text-anchor="end" font-size="11" font-family="var(--font-mono)" fill="${st.flops ? pal.compute : pal.muted}" pointer-events="none">${st.flops ? WseAtlasEngine.formatFlops(st.flops) : 'eltwise'}</text>` +
            `<text x="${(sx + 18).toFixed(1)}" y="${(sy + 33.5).toFixed(1)}" font-size="10.5" font-family="var(--font-mono)" fill="${pal.muted}" pointer-events="none">${esc(shortOutStr)}</text>`
          );
          makeInteractive(
            stNode,
            `${op.name} · ${st.name}`,
            `${st.name} · ${st.flops ? WseAtlasEngine.formatFlops(st.flops) : 'elementwise/memory'} · 输出：${fullOutStr} · 点击查看输入输出张量详情`,
            () => callbacks.onSelectStep(op.id, idx)
          );
          clusterG.append(stNode);
        });

        world.append(clusterG);
      }

      drawShelf(p.outList, p.outShelf, 'out');
    });

    // Orchestrator Task dependency & redundant edge overlay directly on the compute graph
    if (taskMode && dagInfo && taskPos.size) {
      const taskEdgeLayer = svgEl('g', { class: 'front-task-edges' });

      // Sort edges so dimmed/normal draw first, then redundant, then green cover path, then selected red edge on top
      const edgePriority = e => {
        if (selEdge?.id === e.id) return 4;
        if (coverEdgeSet.has(e.id)) return 3;
        if (selTask && (e.from === selTask.id || e.to === selTask.id)) return 2;
        if (e.redundant) return 1;
        return 0;
      };
      const sortedTaskEdges = [...dagInfo.edges].sort((a, b) => edgePriority(a) - edgePriority(b));

      let redLaneIdx = 0;
      let dataSkipIdx = 0;
      const redLaneMap = new Map();
      for (const e of dagInfo.redundantEdges) {
        redLaneMap.set(e.id, contentRightX + 18 + (redLaneIdx++) * 14);
      }

      for (const e of sortedTaskEdges) {
        if (taskEdgeFilter === 'clean' && e.redundant) continue;
        const p1 = taskPos.get(e.from);
        const p2 = taskPos.get(e.to);
        if (!p1 || !p2) continue;

        const isSelected = selEdge?.id === e.id;
        const isCover = coverEdgeSet.has(e.id);
        const touchesSelTask = Boolean(selTask && (e.from === selTask.id || e.to === selTask.id));
        const dim = (selEdge && !isSelected && !isCover)
          || (selTask && !touchesSelTask)
          || (taskEdgeFilter === 'redundant' && !e.redundant && !isCover);

        // Keep unfocused essential edges subtle so the compute graph remains crisp & legible
        if (taskEdgeFilter==='dead' && !dagInfo.deadTaskIds.has(e.to) && !dagInfo.deadTaskIds.has(e.from)) continue;
        if (!e.redundant && !isCover && !touchesSelTask && taskEdgeFilter === 'redundant') continue;

        // Skip non-redundant self-loops when both tasks sit inside the same collapsed operator pill
        const sameCollapsedOp = Boolean(p1.collapsedOpId && p1.collapsedOpId === p2.collapsedOpId);
        if (sameCollapsedOp && !e.redundant) continue;

        let d;
        if (e.redundant) {
          // Route redundant edges cleanly in the dedicated right-hand gutter (zero crossings over pills)
          const laneX = redLaneMap.get(e.id) || (contentRightX + 24);
          const sx = p1.x + p1.w;
          const sy = sameCollapsedOp ? (p1.cy - 9) : p1.cy;
          const tx = p2.x + p2.w;
          const ty = sameCollapsedOp ? (p2.cy + 9) : p2.cy;
          const r = 10;
          const dirY = ty >= sy ? 1 : -1;
          const bend = Math.min(r, Math.abs(ty - sy) / 2);
          d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} H ${(laneX - bend).toFixed(1)} Q ${laneX.toFixed(1)} ${sy.toFixed(1)} ${laneX.toFixed(1)} ${(sy + dirY * bend).toFixed(1)} V ${(ty - dirY * bend).toFixed(1)} Q ${laneX.toFixed(1)} ${ty.toFixed(1)} ${(laneX - bend).toFixed(1)} ${ty.toFixed(1)} H ${(tx + 3).toFixed(1)}`;
        } else {
          // Essential dependency edge: straight center spine for adjacent tasks, clean left-side orthogonal channel for skips
          const gapY = p2.y - (p1.y + p1.h);
          const aligned = Math.abs(p1.cx - p2.cx) < 8;
          if (aligned && gapY >= -2 && gapY <= taskGapY + 26) {
            d = `M ${p1.cx.toFixed(1)} ${(p1.y + p1.h).toFixed(1)} V ${(p2.y - 2).toFixed(1)}`;
          } else {
            const leftLane = Math.min(p1.x, p2.x) - 12 - (dataSkipIdx++ % 4) * 7;
            const sy = p1.cy;
            const ty = p2.cy;
            const r = 8;
            const dirY = ty >= sy ? 1 : -1;
            const bend = Math.min(r, Math.abs(ty - sy) / 2);
            d = `M ${p1.x.toFixed(1)} ${sy.toFixed(1)} H ${(leftLane + bend).toFixed(1)} Q ${leftLane.toFixed(1)} ${sy.toFixed(1)} ${leftLane.toFixed(1)} ${(sy + dirY * bend).toFixed(1)} V ${(ty - dirY * bend).toFixed(1)} Q ${leftLane.toFixed(1)} ${ty.toFixed(1)} ${(leftLane + bend).toFixed(1)} ${ty.toFixed(1)} H ${(p2.x - 2).toFixed(1)}`;
          }
        }

        let stroke = e.redundant ? '#f59e0b' : '#6cb0ff';
        let marker = e.redundant ? 'url(#front-task-tail)' : 'url(#front-task-data)';
        let sw = e.redundant ? 1.8 : 1.4;
        let opacity = e.redundant ? '0.88' : '0.28';
        if (isSelected) { stroke = '#ef4444'; marker = 'url(#front-task-sel)'; sw = 2.8; opacity = '1'; }
        else if (isCover) { stroke = '#22c55e'; marker = 'url(#front-task-cover)'; sw = 2.6; opacity = '1'; }
        else if (touchesSelTask) { sw = e.redundant ? 2.2 : 2.0; opacity = '0.95'; }
        else if (dim) { stroke = e.redundant ? '#f59e0b' : '#64748b'; marker = 'url(#front-task-muted)'; sw = 1.1; opacity = '0.16'; }

        const gEdge = svgEl('g', {
          class: `tdag-edge ${e.redundant ? 'is-redundant' : 'is-data'} ${isSelected ? 'is-selected' : ''}`,
          opacity,
          'data-tooltip': `T${e.from} (${e.fromName}) → T${e.to} (${e.toName}) · ${e.reason}`
        });
        gEdge.append(svgEl('path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': 12 }));
        gEdge.append(svgEl('path', {
          d,
          fill: 'none',
          stroke,
          'stroke-width': sw,
          'stroke-dasharray': (e.redundant && !isSelected) ? '6 4' : null,
          'marker-end': marker
        }));
        gEdge.addEventListener('click', ev => {
          ev.stopPropagation();
          callbacks.onSelectTaskEdge && callbacks.onSelectTaskEdge(e, dagInfo);
        });
        taskEdgeLayer.append(gEdge);
      }
      world.append(taskEdgeLayer);
    }

    // Floating drill-down pill anchored cleanly at top-right of selected tensor (never covering neighbor cards)
    if (selectedTensorAnchor && !state.tensorViewOpen) {
      const a = selectedTensorAnchor;
      const btnW = 60, btnH = 21;
      const bx = a.x + a.w - btnW + 2;
      const by = a.y - btnH + 5;
      const drillLabel = state.views?.includes('chip') ? '切分 →' : '下钻 →';
      const drillTip = state.views?.includes('chip')
        ? `下钻查看 ${a.label} 的张量切分与落核动画`
        : `下钻查看 ${a.label} 的计算过程与切分详情`;
      const tDrillBtn = svgEl('g', { class: 'wse-iso-hit wse-drill-fab', 'data-tensor-drill': a.id },
        `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${btnW}" height="${btnH}" rx="${btnH / 2}" fill="${pal.compute}" stroke="${pal.bg}" stroke-width="2"/>` +
        `<text x="${(bx + btnW / 2).toFixed(1)}" y="${(by + btnH / 2 + 3.6).toFixed(1)}" text-anchor="middle" font-size="10.2" font-weight="600" fill="#ffffff" pointer-events="none">${drillLabel}</text>`
      );
      makeInteractive(
        tDrillBtn,
        drillTip,
        drillTip,
        () => callbacks.onDrillTensor && callbacks.onDrillTensor(a.id)
      );
      world.append(tDrillBtn);
    }
  }

  // =========================================================================
  // 2. MINI PIP CARDS (Bottom-Right Rank/Stack Swap Previews)
  // =========================================================================
  function buildMiniDieSvg(hw, activeCores, label) {
    const pal = palette();
    const pkg = hw?.packages?.[0];
    const svg = svgEl('svg', { viewBox: '-170 -20 340 218', class: 'mini-pip-svg', 'aria-hidden': 'true' });
    if (!pkg) return svg;
    const P = makeProjector('2.5d');
    const active = new Set(activeCores || []);
    const cell = 11, gap = 2.5, pad = 7;
    const r0 = pkg.reticles[0] || { rows: 5, columns: 6 };
    const retW = r0.columns * cell + (r0.columns - 1) * gap + pad * 2;
    const retD = r0.rows * cell + (r0.rows - 1) * gap + pad * 2;
    const retGap = 10, diePad = 8;
    const dieW = retW * 2 + retGap + diePad * 2;
    const dieD = retD * 2 + retGap + diePad * 2;

    let inner = blockMarkup(P, '2.5d', 0, 0, 0, dieW, dieD, 7, pal.die, { stroke: pal.reticleStroke, strokeWidth: 0.7 });
    pkg.reticles.forEach((reticle, idx) => {
      const rx = diePad + (idx % 2) * (retW + retGap);
      const ry = diePad + Math.floor(idx / 2) * (retD + retGap);
      const sites = new Map((reticle.sites || []).map(s => [`${s.row},${s.column}`, s]));
      inner += blockMarkup(P, '2.5d', rx, ry, 7, retW, retD, 5, pal.reticle);
      for (let r = 0; r < reticle.rows; r++) {
        for (let c = 0; c < reticle.columns; c++) {
          const site = sites.get(`${r},${c}`);
          const on = site?.core && active.has(site.core);
          inner += blockMarkup(P, '2.5d', rx + pad + c * (cell + gap), ry + pad + r * (cell + gap), 12, cell, cell, on ? 10 : 4, on ? pal.compute : pal.core);
        }
      }
    });
    inner += wireframeMarkup(P, '2.5d', 0, 0, 0, dieW, dieD, 26, pal.wire, 1.0, '4 3');
    svg.innerHTML = inner + `<text x="0" y="188" text-anchor="middle" font-size="11" font-family="var(--font-mono)" fill="${pal.muted}">${esc(label)}</text>`;
    return svg;
  }

  function buildMiniStackSvg(graph, layerId) {
    const pal = palette();
    const svg = svgEl('svg', { viewBox: '0 0 240 138', class: 'mini-pip-svg', 'aria-hidden': 'true' });
    const layers = (graph?.layers || []).filter(l => l.family !== 'Input' && l.family !== 'Output');
    const count = Math.min(20, layers.length || 16);
    const selIdx = Math.max(0, layers.findIndex(l => l.id === layerId));
    const selNorm = Math.round((selIdx / Math.max(1, layers.length - 1)) * (count - 1));
    let html = '';
    for (let i = count - 1; i >= 0; i--) {
      const x = 18 + i * 9;
      const y = 62 - i * 2.2 - (i === selNorm ? 12 : 0);
      const active = i === selNorm;
      html += `<g transform="matrix(0.866 0.5 0 1 ${x.toFixed(1)} ${y.toFixed(1)})">` +
        `<rect x="0" y="0" width="28" height="44" fill="${active ? pal.compute : pal.plane}" stroke="${active ? pal.ink : pal.line}" stroke-width="${active ? 1.4 : 0.8}"/></g>`;
    }
    html += `<text x="120" y="128" text-anchor="middle" font-size="11" font-family="var(--font-mono)" fill="${pal.muted}">返回模型层栈 · ${esc(layerId)}</text>`;
    svg.innerHTML = html;
    return svg;
  }

  // =========================================================================
  // 3. UNIFIED HARDWARE & DEPLOYMENT STAGE (5 Non-Overlapping Physical Levels)
  //    Supernode (128 Chips) -> Server (16 Chips) -> Chip (Bailu + 4 Reticles / 120 Cores) -> Core (4 PEs + 3D SRAM) -> PE (Units)
  // =========================================================================
  // Kitchen Guide materials, projected with the Atlas camera and original block dimensions.
  const darkFinish = {
    base: { top: '#28282a', left: '#49494c', right: '#1b1b1d' },
    body: { top: '#333334', left: '#48484e', right: '#1e1e24' },
    cap: { top: '#333334', left: '#555557', right: '#1b1b1d' },
    litCap: { top: '#747474', left: '#999999', right: '#474747' },
    lit: { top: '#d3d7df', left: '#adb2ba', right: '#656972' },
    memory: { top: '#434347', left: '#616166', right: '#29292e' }
  };

  const lightFinish = {
    base:{top:'#bac4d0',left:'#95a3b5',right:'#758397'},
    body:{top:'#d5dce6',left:'#a4b1c0',right:'#8190a2'},
    cap:{top:'#e8eef6',left:'#b1bece',right:'#8997ac'},
    litCap:{top:'#fbfcff',left:'#c6d2e3',right:'#a5b2c4'},
    lit:{top:'#adb2ba',left:'#9398a0',right:'#656972'},
    memory:{top:'#e0e8f2',left:'#acbdcf',right:'#8a9bb2'}
  };
  function installChipLighting(world, compact) {
    world.append(svgEl('defs', {},
      '<linearGradient id="wse-spectrum"><stop stop-color="#db47ff"/><stop offset=".48" stop-color="#36cef8"/><stop offset="1" stop-color="#cdff23"/></linearGradient>' +
      `<filter id="wse-footlight" x="-60%" y="-130%" width="220%" height="360%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${compact ? 2.2 : 5}"/></filter>`
    ));
  }

  function graphiteBlock(P, x, y, z, w, d, h, faces, opts = {}) {
    const graphite = isLight() ? lightFinish : darkFinish;
    const { lit, grid, opacity, edge = '#85858b', weight = 0.9 } = opts;
    const surface = blockMarkup(P, '2.5d', x, y, z, w, d, h, faces.top, {
      material: { lit, grid, opacity, dim: opts.dim, finish: opts.finish || (lit ? 'lit' :
        faces === graphite.base ? 'base' : faces === graphite.litCap ? 'bright' : 'matte') },
      faces: lit ? graphite.lit : faces, stroke: edge, strokeWidth: weight * .18,
      opacity: !lit && opacity != null ? 0.72 : undefined, topOpacity: opacity
    });
    let detail = '';
    if (grid) {
      // Recessed SRAM tile seams on the top plane only.
      const cols = Math.round(w / 22), rows = Math.round(d / 22);
      let seams = '';
      const point = (a, b) => P(x + a, y + b, z + h).map(n => n.toFixed(1)).join(',');
      for (let i = 1; i < cols; i++) seams += `M${point(w * i / cols, 0)}L${point(w * i / cols, d)}`;
      for (let i = 1; i < rows; i++) seams += `M${point(0, d * i / rows)}L${point(w, d * i / rows)}`;
      detail = `<g pointer-events="none" fill="none"><path d="${seams}" stroke="#161619" stroke-width="2"/><path d="${seams}" stroke="#67676d" stroke-width=".65"/></g>`;
    }
    if (detail) detail = `<g class="chip-fallback">${detail}</g>`;
    if (!lit) return surface + detail;

    // The luminous seam follows only the two visible lower faces. Keep all hits on the original mesh.
    const scale = Math.min(1.3, w / 110);
    const foot = [[x, y + d, z], [x + w, y + d, z], [x + w, y, z]];
    const band = Math.min(10, h * 0.23);
    const strip = (a, b, fill) => {
      const raised = ([u, v]) => [u, v, z + band];
      return `<polygon points="${ptsStr(P, [a, b, raised(b), raised(a)])}" fill="${fill}"/>`;
    };
    const line = ptsStr(P, foot);
    const seam = `<polyline points="${line}" fill="none" stroke="url(#wse-spectrum)" pointer-events="none"`;
    return `<g class="chip-fallback chip-glow">${seam} stroke-width="${13 * scale}" filter="url(#wse-footlight)" opacity=".86"/></g>` +
      surface + detail + '<g class="chip-fallback chip-glow"><g pointer-events="none">' +
      strip(foot[0], foot[1], '#cf82d5') + strip(foot[1], foot[2], '#995ab1') +
      `</g>${seam} stroke-width="${Math.max(1.6, 2.4 * scale)}"/></g>`;
  }

  function buildHardwareStage(world, hwDoc, dieDoc, deployDoc, modelDoc, paint, state, callbacks) {
    const pal = palette();
    // Keep this palette local to the chip. Task roles and SRAM use their own data colors.
    const lv = state.hwLevel;
    if (lv !== 'server' && lv !== 'supernode') {
      Object.assign(pal, {
        focus: pal.light ? '#996918' : '#f4ca67',
        bailu: pal.light ? '#aab0b9' : '#494a4d',
        sram: '#45474e', sharedMem: '#565960', localMem: '#656972',
        cube: '#c7cbd3', vector: '#b4bac4', scalar: '#a2a9b4'
      });
    }
    const isStacked = lv === 'core' || lv === 'pe';
    const mode = state.hwProjection !== 'ortho' ? '2.5d' : (isStacked ? 'front' : 'top');
    // One set of projected world axes for the SVG hits, lettering and WebGL faces.
    const angle=state.hwAngle ?? -35;
    const yaw=(45+(angle+35)*.22)*Math.PI/180;
    const axes=[Math.cos(yaw)*Math.sqrt(1.5),Math.sin(yaw)*Math.SQRT1_2,
                -Math.sin(yaw)*Math.sqrt(1.5),Math.cos(yaw)*Math.SQRT1_2];
    const [a,b,c,d]=axes;
    const P=mode==='top'?makeProjector('top'):(x,y,z=0)=>[a*x+c*y,b*x+d*y-z];
    P.axes=axes;

    if (mode === '2.5d' && (isStacked || ['chip', 'die', 'reticle'].includes(lv))) {
      installChipLighting(world, !isStacked);
      P.materials = [];
      world.chipScene = { blocks: P.materials, level: lv, axes };
    }

    if (lv === 'supernode' || lv === 'server') {
      // The racks stand in the X/Z plane. Apply its basis to the entire
      // assembly, including the links, labels and pointer targets.
      const rack = svgEl('g', {transform:isoTextTransform(P,mode,0,0,0,'left')});
      world.append(rack);
      const slab = rackSlab(P, mode);
      if (lv === 'supernode') buildSupernodeScene(rack, slab, mode, modelDoc, paint, state, pal, callbacks);
      else buildServerScene(rack, slab, modelDoc, paint, state, pal, callbacks);
    } else if (lv === 'chip' || lv === 'die' || lv === 'reticle') {
      // Unified Chip level: Bailu L/R + 4 Reticles (in-place R0–R3 focus) + 120 Cores deploy overlay
      buildDeployDieScene(world, P, mode, dieDoc?.parts?.hardware, hwDoc?.parts?.hardware, modelDoc, paint, state, pal, callbacks);
    } else if (lv === 'core') {
      if (mode === 'front') buildCoreFrontScene(world, state, pal, callbacks);
      else buildCoreIsoScene(world, P, state, pal, callbacks);
    } else {
      if (mode === 'front') buildPeFrontScene(world, state, pal, callbacks);
      else buildPeIsoScene(world, P, state, pal, callbacks);
    }
  }

  function buildDeployDieScene(world, P, mode, dieHw, pkgHw, modelDoc, paint, state, pal, callbacks) {
    const graphite = isLight() ? lightFinish : darkFinish;
    const pkg = dieHw?.packages?.[0];
    if (!pkg) return;
    const meta = clusterDeployMeta(modelDoc, paint, state.hwScale);
    const serverIdx = state.hwServer || 1;
    const chipIdx = state.hwChip || 1;
    const globalChip = (serverIdx - 1) * WseAtlasEngine.CHIPS_PER_SERVER + (chipIdx - 1);
    const eLo = globalChip * meta.perChip;
    const eHi = Math.min(meta.totalExperts - 1, eLo + meta.perChip - 1);

    // Optional Bailu memory wings from wse-lite-package.json
    const refPkg = pkgHw?.packages?.[0];
    const bailuReg = refPkg ? WseAtlasEngine.bailuRegion(pkgHw, refPkg) : null;
    const bailuOpt = refPkg ? WseAtlasEngine.bailuOption(refPkg, bailuReg) : null;
    const bailuLabel = bailuOpt ? WseAtlasEngine.decimalGB(bailuOpt.capacityB) : 'Off';

    const r0 = pkg.reticles[0] || { rows: 5, columns: 6 };
    // All lenses share the same physical die and projected hit planes.
    const h = 11, zTop = 26 + h;
    const cell = 28, gap = 6, padX = 18, padY = 18;
    const retW = r0.columns * cell + (r0.columns - 1) * gap + padX * 2;
    const retD = r0.rows * cell + (r0.rows - 1) * gap + padY * 2;
    const retGap = 28, diePad = 24;
    const bailuW = 46, bailuGap = 18;
    const coreAreaW = retW * 2 + retGap;
    const dieW = coreAreaW + (bailuW + bailuGap) * 2 + diePad * 2;
    const dieD = retD * 2 + retGap + diePad * 2;
    const coreOffsetX = diePad + bailuW + bailuGap;
    const retFilter = state.hwReticleFilter || null;
    const devShort = id => String(id || '').replace(/^R(\d+)$/, 'D$1');
    const devFull = id => String(id || '').replace(/^R(\d+)$/, 'Device $1');

    const iso = !!P.materials;
    const overview = !paint.op && !paint.hold.size && paint.run.size === 120;
    const sramMode = state.chipOverlay === 'sram' && Boolean(paint.sramProfile);
    const sram = sramMode ? paint.sramProfile : null;
    const peAct = paint.peActivity || null;
    const commOv = paint.commOverlay || null;
    const labelMode = state.hwLabelMode === 'block' ? 'block' : 'core';
    const dataFocusMode = !commOv && paint.hold.size > 0;
    const rootTotal = peAct?.byCore
      ? [...peAct.byCore.values()].filter(c => c.isRoot).length
      : 0;
    let subLine = dataFocusMode
      ? `张量分片 ${paint.hold.size} 核${rootTotal ? ` · 汇总根核 ${rootTotal} 核` : ''}`
      : (peAct
        ? `${peAct.activePeTotal}/480 PE · 计算 ${paint.run.size} 核`
        : `计算 ${paint.run.size} 核`);
    if (commOv?.mode === 'roles') {
      subLine = `${commOv.displayName || commOv.kernelName} · ${commOv.activeCores} 核 · ${commOv.blockCount} 块 · ${labelMode === 'block' ? '格内显示块号' : '格内显示核号'}`;
    } else if (commOv?.mode === 'traffic') {
      subLine = commOv.dir === 'send'
        ? `${commOv.route.displayLabel || commOv.route.label} · 外发 ${commOv.focusCoreId} (D${commOv.focusDev}) → 发往 ${commOv.uniquePeerCount} 个接收核`
        : `${commOv.route.displayLabel || commOv.route.label} · 接收 ${commOv.focusLabel} (${commOv.focusCoreId}) ← 来自 ${commOv.uniquePeerCount} 个外发核`;
    }
    if (sramMode) {
      subLine = `40层累加 SRAM (${sram.quantMode.toUpperCase()} · 红线 ${sram.limitMB} MiB) · 超限 ${sram.overCount} 核 · 预警 ${sram.warnCount} 核 · 峰值 ${sram.maxCore?.id || 'c0'} (${sram.maxCore?.totalMB.toFixed(1) || 0} MiB)`;
    }

    // 1. Back layer: base substrate + Bailu L (smaller x -> behind the 4 reticles in isometric painter's order)
    world.append(svgEl('g', { 'pointer-events': 'none' },
      blockMarkup(P, mode, 0, 0, 0, dieW, dieD, 14, pal.die, { material: { finish: 'base' }, faces: iso ? graphite.base : undefined, stroke: 'none' }) +
      blockMarkup(P, mode, diePad, diePad, 14, bailuW, dieD - diePad * 2, bailuOpt ? 24 : 10, bailuOpt ? pal.bailu : pal.gated, { material: { finish: bailuOpt ? 'wing' : 'base', dim: !!retFilter }, faces: iso && bailuOpt ? graphite.litCap : undefined, stroke: 'none', opacity: retFilter ? 0.35 : 0.92 }) +
      `<text transform="${isoTextTransform(P, mode, diePad + bailuW / 2, dieD / 2, bailuOpt ? 39 : 25, 'top')}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="${bailuOpt ? pal.ink : pal.muted}" opacity="${retFilter ? 0.35 : 1}">Bailu L</text>`
    ));

    // 2. Middle layer: 4 Devices (D0..D3) & 120 Cores + 3D anchor coordinates for spatial flow arcs
    const devCenters3D = [];
    const coreTop3D = new Map();
    const hoverCoreHandlers = [];

    pkg.reticles.forEach((reticle, idx) => {
      const rx = coreOffsetX + (idx % 2) * (retW + retGap);
      const ry = diePad + Math.floor(idx / 2) * (retD + retGap);
      devCenters3D[idx] = [rx + retW * 0.5, ry + retD * 0.5, 48];
      const sites = new Map((reticle.sites || []).map(s => [`${s.row},${s.column}`, s]));
      const isFocusedRet = retFilter === reticle.id;
      const isDimRet = Boolean(retFilter && !isFocusedRet);

      const dName = devFull(reticle.id);
      const dShort = devShort(reticle.id);
      const retG = svgEl('g', { class: 'wse-iso-hit', opacity: isDimRet ? '0.24' : '1' },
        blockMarkup(P, mode, rx, ry, 14, retW, retD, 12, pal.reticle, { material: { finish: isFocusedRet ? 'reticle-lit' : 'reticle', dim: isDimRet },
          faces: iso ? (isFocusedRet ? graphite.lit : graphite.body) : undefined, stroke: 'none' }) +
        `<text transform="${isoTextTransform(P, mode, rx + 8, ry + retD + 12, 20, 'left')}" font-size="12" font-weight="700" font-family="var(--font-mono)" fill="${isFocusedRet ? pal.focus : pal.ink}">${esc(dName)}</text>`
      );
      makeInteractive(
        retG,
        dName,
        isFocusedRet ? `点击取消 ${dName} 聚焦，恢复全芯片 4 个 Device` : `点击原地聚焦 ${dName} (30 核)`,
        () => callbacks.onFocusReticle && callbacks.onFocusReticle(isFocusedRet ? null : reticle.id)
      );
      world.append(retG);

      for (let row = 0; row < reticle.rows; row++) {
        for (let col = 0; col < reticle.columns; col++) {
          const site = sites.get(`${row},${col}`);
          if (!site?.core) continue;
          const coreId = site.core;
          const ownerNum = Number(coreId.replace(/^c/, ''));
          const cx = rx + padX + col * (cell + gap);
          const cy = ry + padY + row * (cell + gap);

          const cAct = peAct?.byCore?.get(coreId) || null;
          const runs = cAct ? cAct.anyRun : paint.run.has(coreId);
          const holds = cAct ? cAct.anyHold : paint.hold.has(coreId);
          const focused = state.focusCore === coreId;

          if (sramMode) {
            const sc = sram.byCore.get(coreId);
            const mb = sc ? sc.totalMB : 0;
            const st = sc?.status || 'ok';
            const fill = st==='over' ? '#ff354b' : st==='warn' ? '#ffab00' : '#12dc92';
            const topFill = focused ? ({over:'#ff8492',warn:'#ffd45e',ok:'#78ffba'})[st] : fill;
            const cg = svgEl('g', { class: 'wse-iso-hit', 'data-core': coreId, opacity: isDimRet ? '0.22' : '1' },
              blockMarkup(P, mode, cx, cy, 26, cell, cell, h, fill, {
                stroke: 'none',
                material: /^#[0-9a-f]{6}$/i.test(fill) ? { finish: 'semantic', tint: fill, lit: focused } : null
              })
            );
            // Crisp thermal top cap
            const pad = 2.0;
            const topPoly = svgEl('polygon', {
              points: ptsStr(P, [
                [cx + pad, cy + pad, zTop + 0.3],
                [cx + cell - pad, cy + pad, zTop + 0.3],
                [cx + cell - pad, cy + cell - pad, zTop + 0.3],
                [cx + pad, cy + cell - pad, zTop + 0.3]
              ]),
              fill: topFill, 'fill-opacity': 1,
              stroke: 'none',
              'stroke-width': focused ? 1.6 : 0.6,
              'stroke-linejoin': 'round',
              'data-die-core': coreId
            });
            const overTxt = st === 'over'
              ? `超出红线 +${sc.overMB.toFixed(1)} MiB`
              : (st === 'warn' ? `预警（>${sram.warnMB.toFixed(0)} MiB）` : '安全范围');
            const tipDetail = sc
              ? `${coreId} (${reticle.id}, r${row}c${col}) · 40层累计 ${mb.toFixed(1)} / ${sram.limitMB} MiB · ${overTxt} · 权重 ${sc.weightMB.toFixed(1)} / 缓存 ${sc.cacheMB.toFixed(1)} / 峰值激活 ${sc.actPeakMB.toFixed(1)} MiB · 单击查看张量构成，双击下钻`
              : `${coreId} (${reticle.id})`;
            drillTarget(
              topPoly, `${coreId} · ${mb.toFixed(1)} MiB`, tipDetail,
              ev => callbacks.onSelectCore(coreId, reticle.id, 0, ev),
              () => callbacks.onZoomHw('core', { coreId, reticleId: reticle.id, pe: 0 })
            );
            cg.append(topPoly);

            // Redline alert dot for overloaded cores
            if (st === 'over') {
              const [axp, ayp] = P(cx + cell - 3.6, cy + 3.6, zTop + 0.9);
              cg.append(svgEl('circle', {
                cx: axp.toFixed(1), cy: ayp.toFixed(1), r: 2.7,
                fill: '#ff3b4a', stroke: '#ffffff', 'stroke-width': 0.8, 'pointer-events': 'none'
              }));
            }

            // MB readout on top face
            const numG = svgEl('g', {
              transform: isoTextTransform(P, mode, cx + cell * 0.5, cy + cell * 0.52, zTop + 0.9, 'top'),
              'pointer-events': 'none'
            });
            numG.append(svgEl('text', {
              'text-anchor': 'middle', 'dominant-baseline': 'central',
              'font-size': 8.4, 'font-weight': 700,
              'font-family': 'var(--font-mono)',
              fill: '#151515'
            }, String(Math.round(mb))));
            cg.append(numG);
            world.append(cg);
            continue;
          }

          const baseCoreFill = (row + col) % 2 === 0 ? pal.core : pal.coreAlt;
          let fill = baseCoreFill;
          let stroke = pal.light ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.12)', sw = 0.7;

          if (commOv?.mode === 'roles') {
            const re = commOv.byCore.get(coreId);
            const active = Boolean(re?.active);
            const isSyncOnly = active && re.role === '同步' && !re.mixed;
            let coreOpacity = isDimRet ? 0.22 : 1;
            if (active) {
              fill = re.mixed ? re.secondaryColor : re.color;
              if (isSyncOnly && !isDimRet) coreOpacity = 0.48;
              stroke = pal.light ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.24)';
              sw = isSyncOnly ? 0.7 : 1.05;
            } else {
              if (!isDimRet) coreOpacity = 0.42;
            }
            if (focused) { stroke = pal.focus; sw = 2.4; coreOpacity = 1; }

            coreTop3D.set(coreId, { x: cx + cell * 0.5, y: cy + cell * 0.5, z: zTop + 1, dev: idx });
            const cg = svgEl('g', { class: 'wse-iso-hit', 'data-core': coreId, opacity: String(coreOpacity) },
              blockMarkup(P, mode, cx, cy, 26, cell, cell, h, fill, {
                stroke, strokeWidth: sw,
                material: /^#[0-9a-f]{6}$/i.test(fill) ? { finish: 'semantic', tint: fill, lit: focused, strength: coreOpacity } : null
              })
            );

            // Hybrid core (compute + send/recv): diagonal corner badge on top face
            if (re?.mixed && re.color) {
              const tri = ptsStr(P, [
                [cx + 1.4, cy + 1.4, zTop + 0.35],
                [cx + cell * 0.56, cy + 1.4, zTop + 0.35],
                [cx + 1.4, cy + cell * 0.56, zTop + 0.35]
              ]);
              cg.append(svgEl('polygon', { points: tri, fill: re.color, 'pointer-events': 'none' }));
            }

            const dispTxt = labelMode === 'block' ? (re?.blockLabel ?? '·') : String(ownerNum);
            const numG = svgEl('g', {
              transform: isoTextTransform(P, mode, cx + cell * 0.5, cy + cell * 0.52, zTop + 0.8, 'top'),
              'pointer-events': 'none'
            });
            numG.append(svgEl('text', {
              'text-anchor': 'middle', 'dominant-baseline': 'central',
              'font-size': dispTxt.length > 2 ? 7.6 : 8.8, 'font-weight': (active && !isSyncOnly) ? 700 : 500,
              'font-family': 'var(--font-mono)',
              fill: (active && !isSyncOnly) ? '#ffffff' : pal.muted
            }, dispTxt));
            cg.append(numG);

            const taskList = (re?.items || []).map(it => `任务 ${it.tid} · 块 ${it.block}`).join(' / ');
            const hasTrafficRole = commOv.hasRoute && active && re.role !== '同步' && re.role !== '计算';
            const tipDesc = active
              ? `${coreId} (${dShort} · C${re.localCore}) · ${re.description} · ${taskList} · ${hasTrafficRole ? '悬停预览飞线，单击锁定，双击进 3D' : '单击查看，双击进 3D'}`
              : `${coreId} (${dShort}) · 未参与 ${commOv.displayName || commOv.kernelName}`;
            drillTarget(
              cg, `${coreId} · ${re?.description || '未参与'}`, tipDesc,
              ev => callbacks.onSelectCore(coreId, reticle.id, state.hwPe ?? 0, ev),
              () => callbacks.onZoomHw('core', { coreId, reticleId: reticle.id, pe: state.hwPe ?? 0 })
            );
            if (hasTrafficRole) hoverCoreHandlers.push({ cg, coreId });
            world.append(cg);
            continue;
          }

          if (commOv?.mode === 'traffic') {
            const te = commOv.byCore.get(coreId);
            const isSendDir = commOv.dir === 'send';
            const isFocus = Boolean(te?.isFocus ?? te?.isDest);
            const isPeer = Boolean(te?.isPeer ?? te?.isSrc);
            const isCand = Boolean(te?.isCandidate ?? te?.isCandidateDest);
            let coreOpacity = isDimRet ? 0.22 : 1;
            if (isPeer) {
              fill = te.color;
              stroke = isFocus ? pal.focus : (pal.light ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.22)');
              sw = isFocus ? 2.6 : 1.0;
            } else if (isFocus) {
              fill = pal.light ? '#334155' : '#263447';
              stroke = pal.focus;
              sw = 2.6;
            } else {
              if (!isDimRet) coreOpacity = isCand ? 0.44 : 0.3;
              if (isCand) {
                stroke = pal.light ? 'rgba(24,88,168,0.45)' : 'rgba(108,176,255,0.34)';
                sw = 0.9;
              }
            }
            if (focused && !isFocus) { stroke = pal.focus; sw = 2.0; }

            coreTop3D.set(coreId, { x: cx + cell * 0.5, y: cy + cell * 0.5, z: zTop + 1, dev: idx });
            const cg = svgEl('g', { class: 'wse-iso-hit', 'data-core': coreId, opacity: String(coreOpacity) },
              blockMarkup(P, mode, cx, cy, 26, cell, cell, h, fill, {
                stroke, strokeWidth: sw,
                material: /^#[0-9a-f]{6}$/i.test(fill) ? { finish: 'semantic', tint: fill, lit: focused || isFocus, strength: coreOpacity } : null
              })
            );

            // Silver landing surface keeps the ID legible beneath the flow endpoint.
            if (isFocus) {
              const top = [[cx,cy],[cx+cell,cy],[cx+cell,cy+cell],[cx,cy+cell]];
              cg.append(svgEl('polygon', {
                points: ptsStr(P, top.map(([x,y])=>[x,y,zTop+.4])),
                fill: graphite.lit.top, 'pointer-events': 'none'
              }));
            }

            const numFill = isFocus ? '#17191d' : isPeer
              ? (te.kind === 'far' ? '#ffffff' : '#08111a')
              : pal.muted;
            const numG = svgEl('g', {
              transform: isoTextTransform(P, mode, cx + cell * 0.5, cy + cell * 0.52, zTop + 0.8, 'top'),
              'pointer-events': 'none'
            });
            numG.append(svgEl('text', {
              'text-anchor': 'middle', 'dominant-baseline': 'central',
              'font-size': 8.6, 'font-weight': (isPeer || isFocus) ? 700 : 500,
              'font-family': 'var(--font-mono)',
              fill: numFill
            }, String(ownerNum)));
            cg.append(numG);

            const tipDesc = isFocus
              ? `${isSendDir ? `当前外发核 ${coreId} → 发往 ${commOv.uniquePeerCount} 核` : `当前接收核 ${coreId} ← 来自 ${commOv.uniquePeerCount} 核`} · 点空白返回全核，双击下钻`
              : isPeer
                ? `${coreId} (${te.desc}) · 点击切换到此核查看搬运`
                : `${coreId} · ${te?.desc || '未参与'} · 单击选中，双击下钻`;
            drillTarget(
              cg, `${coreId} · ${te?.desc || '未参与'}`, tipDesc,
              ev => callbacks.onSelectCore(coreId, reticle.id, state.hwPe ?? 0, ev),
              () => callbacks.onZoomHw('core', { coreId, reticleId: reticle.id, pe: state.hwPe ?? 0 })
            );
            world.append(cg);
            continue;
          }

          if (dataFocusMode) {
            if (holds) {
              fill = paint.tensorColor;
              stroke = paint.tensorColor;
              sw = cAct?.isRoot ? 1.6 : 1.2;
            } else if (runs) {
              stroke = pal.light ? 'rgba(24,88,168,0.22)' : 'rgba(108,176,255,0.22)';
              sw = 0.85;
            }
          } else {
            if (runs && holds) { fill = pal.light ? '#256c54' : '#1b362d'; stroke = pal.compute; sw = 1.6; }
            else if (holds) { fill = paint.tensorColor; stroke = pal.light ? '#1b6d4a' : '#45b885'; sw = 1.1; }
            else if (runs) { fill = pal.light ? '#2a5f9e' : '#1a2c44'; stroke = pal.light ? '#1b5399' : '#6cb0ff'; sw = 1.2; }

          }


          coreTop3D.set(coreId, { x: cx + cell * 0.5, y: cy + cell * 0.5, z: zTop + 1, dev: idx });
          const cg = svgEl('g', { class: 'wse-iso-hit', 'data-core': coreId, opacity: isDimRet ? '0.22' : '1' },
            iso ? graphiteBlock(P, cx, cy, 26, cell, cell, h, graphite.cap, { lit: focused, dim: isDimRet, edge: '#919197' })
                : blockMarkup(P, mode, cx, cy, 26, cell, cell, h, focused ? graphite.lit.top : overview ? graphite.body.top : fill, { stroke: 'none' })
          );

          // Include the faces and the gutters between the four PE hit zones.
          drillTarget(cg,coreId,`${coreId} · 单击选中，双击下钻 Core 3D 封装`,
            ev=>callbacks.onSelectCore(coreId,reticle.id,state.hwPe,ev),
            ()=>callbacks.onZoomHw('core',{coreId,reticleId:reticle.id,pe:state.hwPe}));

          // Subdivide core top face into 2x2 PE cells (PE0 TL, PE1 TR, PE2 BL, PE3 BR) in BOTH 2.5D & Ortho
          const pad = 2.2, gHalf = 0.85, mid = cell * 0.5;
          const quads = [
            [cx + pad, cy + pad, cx + mid - gHalf, cy + mid - gHalf],
            [cx + mid + gHalf, cy + pad, cx + cell - pad, cy + mid - gHalf],
            [cx + pad, cy + mid + gHalf, cx + mid - gHalf, cy + cell - pad],
            [cx + mid + gHalf, cy + mid + gHalf, cx + cell - pad, cy + cell - pad]
          ];
          quads.forEach(([x0, y0, x1, y1], p) => {
            const rOn = cAct ? cAct.runPes[p] : runs;
            const hOn = cAct ? cAct.holdPes[p] : holds;
            const active = dataFocusMode ? hOn : rOn || hOn;
            // Focus changes the substrate and label, never the PE occupancy.
            let pFill = pal.light ? '#e3eaf3' : '#242427';
            if (hOn) pFill = paint.tensorColor;
            else if (overview && rOn) pFill = pal.light ? '#c8cdd5' : '#606165';
            else if (active) pFill = pal.compute;
            if (focused && (overview || !active)) {
              pFill = pal.light ? '#c7d2df' : '#adb7c6';
            }

            const poly = svgEl('polygon', {
              points: ptsStr(P, [[x0, y0, zTop + 0.3], [x1, y0, zTop + 0.3], [x1, y1, zTop + 0.3], [x0, y1, zTop + 0.3]]),
              class: iso && !focused && (overview || !active) ? 'chip-tile' : '',
              fill: pFill,
              'data-die-core': coreId,
              'data-die-pe': String(p),
              'data-pe-active': active ? '1' : '0'
            });
            const pState = dataFocusMode
              ? (hOn ? (cAct?.isRoot ? '张量分片 · 汇总根核' : '持有张量分片') : (rOn ? '所属算子核（未持有该张量）' : '空闲'))
              : (rOn && hOn ? '计算 + 张量分片' : rOn ? '计算活跃' : hOn ? '持有张量分片' : '空闲');
            drillTarget(
              poly, `${coreId} · PE${p}`, `${coreId} PE${p} (${dShort}, r${row}c${col}) · ${pState} · 单击定位，双击下钻 Core 3D 封装`,
              ev => callbacks.onSelectCore(coreId, reticle.id, p, ev),
              () => callbacks.onZoomHw('core', { coreId, reticleId: reticle.id, pe: p })
            );
            cg.append(poly);
          });

          // Optional amber dot for true gather root cores
          if (cAct?.isRoot) {
            const [rxp, ryp] = P(cx + cell - 3.2, cy + 3.2, zTop + 0.7);
            cg.append(svgEl('circle', {
              cx: rxp.toFixed(1), cy: ryp.toFixed(1), r: 2.6,
              fill: '#f5b95b', stroke: '#0b1016', 'stroke-width': 0.7, 'pointer-events': 'none'
            }));
          }

          // Subtle centered core number with halo so both core ID and 4 PE states read cleanly
          const isLit = dataFocusMode ? holds : (runs || holds);
          const numG = svgEl('g', {
            transform: isoTextTransform(P, mode, cx + cell * 0.5, cy + cell * 0.52, zTop + 0.8, 'top'),
            'pointer-events': 'none'
          });
          if (focused || (!overview && isLit)) {
            numG.append(svgEl('rect', {
              x: -10, y: -5.5, width: 20, height: 11, rx: 2.5,
              fill: focused ? (pal.light ? '#222932' : '#f4f6fa') : pal.light ? 'rgba(255,255,255,0.88)' : 'rgba(11,16,22,0.8)'
            }));
          }
          numG.append(svgEl('text', {
            'text-anchor': 'middle', 'dominant-baseline': 'central',
            'font-size': 9, 'font-weight': focused || isLit ? 600 : 500,
            'font-family': 'var(--font-mono)',
            fill: focused ? (pal.light ? '#ffffff' : '#17191d') : pal.light ? '#17191d' : isLit ? '#f2f2f3' : pal.muted
          }, String(ownerNum)));
          cg.append(numG);

          world.append(cg);
        }
      }
    });

    // 3. Front layer: Bailu R (larger x -> in front of reticles in isometric painter's order) + outer wireframe & title
    world.append(svgEl('g', { 'pointer-events': 'none' },
      blockMarkup(P, mode, dieW - diePad - bailuW, diePad, 14, bailuW, dieD - diePad * 2, bailuOpt ? 24 : 10, bailuOpt ? pal.bailu : pal.gated, { material: { finish: bailuOpt ? 'wing' : 'base', dim: !!retFilter }, faces: iso && bailuOpt ? graphite.litCap : undefined, stroke: 'none', opacity: retFilter ? 0.35 : 0.92 }) +
      `<text transform="${isoTextTransform(P, mode, dieW - diePad - bailuW / 2, dieD / 2, bailuOpt ? 39 : 25, 'top')}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" fill="${bailuOpt ? pal.ink : pal.muted}" opacity="${retFilter ? 0.35 : 1}">Bailu R</text>` +
      `<g transform="${mode === 'top' ? isoTextTransform(P, mode, 0, -34, 0, 'right') : isoTextTransform(P, mode, 0, dieD * 0.88, 62, 'right')}">` +
        `<text font-size="21" font-weight="700" fill="${pal.ink}">S${serverIdx} / Chip #${chipIdx} · E${eLo}–E${eHi}${retFilter ? ` · ${devFull(retFilter)}` : ''}</text>` +
        `<text y="19" font-size="11" fill="${pal.muted}">120 Cores + Bailu (${bailuLabel}) · ${subLine}</text>` +
      `</g>`
    ));

    // 4. Spatial 2.5D Flow Overlay: Inter-Device trunks (Global), Hover Preview arcs, or Locked Core arcs
    if (commOv?.mode === 'traffic') {
      const lockedFlowG = svgEl('g', { class: 'wse-flow-layer', 'pointer-events': 'none' });
      renderCoreFlowBundle(lockedFlowG, P, mode, coreTop3D, devCenters3D, commOv, pal, false);
      world.append(lockedFlowG);
    } else if (commOv?.mode === 'roles' && commOv.hasRoute) {
      const trunkLayerG = svgEl('g', { class: 'wse-flow-layer wse-trunk-layer', 'pointer-events': 'none' });
      if (!retFilter) {
        renderInterDeviceTrunks(trunkLayerG, P, mode, devCenters3D, commOv.route, pal);
      }
      world.append(trunkLayerG);

      const hoverFlowG = svgEl('g', { class: 'wse-flow-layer wse-hover-flow', 'pointer-events': 'none' });
      world.append(hoverFlowG);

      const C = window.WseAtlasComm;
      const ds = C?.getDataset?.();
      if (C && ds) {
        for (const { cg, coreId } of hoverCoreHandlers) {
          cg.addEventListener('pointerenter', () => {
            const hit = C.findCoreInRoute(ds, commOv.kernelId, coreId);
            if (!hit || (!hit.hasRecv && !hit.hasSend)) return;
            const effDir = (hit.hasRecv && hit.hasSend)
              ? (state.commTrafficDir || 'recv')
              : (hit.hasSend ? 'send' : 'recv');
            const idx = effDir === 'send' ? hit.sendIdx : hit.recvIdx;
            const trOv = C.computeTrafficOverlay(ds, commOv.kernelId, idx, effDir);
            if (!trOv) return;
            trunkLayerG.style.opacity = '0.12';
            renderCoreFlowBundle(hoverFlowG, P, mode, coreTop3D, devCenters3D, trOv, pal, true);
          });
          cg.addEventListener('pointerleave', () => {
            hoverFlowG.innerHTML = '';
            trunkLayerG.style.opacity = '1';
          });
        }
      }
    }
  }

  const isEpOperator = id => ['routed', 'router', 'exit'].includes(id);

  function clusterDeployMeta(modelDoc, paint, hwScale) {
    const dims = modelDoc?.model?.dimensions || {};
    const totalExperts = dims.V || 384;
    const routes = dims.L || 6;
    const batch = dims.B || 8;
    const chips = hwScale || 128;
    const perChip = Math.max(1, Math.ceil(totalExperts / chips));
    const perServer = perChip * WseAtlasEngine.CHIPS_PER_SERVER;
    const opId = paint?.op?.id || '';
    const isEpComm = isEpOperator(opId);
    const layerLabel = paint?.layer ? paint.layer.label : '40 Layers';
    const local = Boolean(paint?.op && !isEpComm);
    return { totalExperts, routes, batch, chips, perChip, perServer, isEpComm, local, opId, layerLabel };
  }

  // Spatial Mapping palette. Keep the actual Atlas server and host assignments.
  function clusterFinish(pal) {
    return pal.light
      ? { bus:'#d8dce3', card:'#b7bec9', ink:'#20232a', silver:'#373e49', onSilver:'#fff', wire:'#9298a2', gold:'#a56a09', ep:'var(--wse-ep)', epBus:'#e2d7f5', uplink:'#2769b8' }
      : { bus:'#373a41', card:'#555965', ink:'#eef1f5', silver:'#eef1f5', onSilver:'#17191d', wire:'#878e9b', gold:'#f4ca67', ep:'var(--wse-ep)', epBus:'#46375f', uplink:'#69acff' };
  }
  function clusterText(x,y,label,size,color,weight=600) {
    return `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" font-weight="${weight}" fill="${color}" pointer-events="none">${esc(label)}</text>`;
  }

  // Both rack levels show the same fabric state. Selection is independent of EP traffic.
  function suPlane(slab, x, y, width, label, meta, m, pal, callbacks) {
    const fill = meta.isEpComm ? m.epBus : meta.local ? pal.surface : m.bus;
    const ink = meta.isEpComm ? m.ep : meta.local ? pal.muted : m.ink;
    const plane = svgEl('g', {class:'wse-iso-hit', 'aria-pressed':meta.isEpComm, 'data-su-plane':meta.isEpComm ? 'ep' : meta.local ? 'idle' : 'overview'},
      slab(x,y,width,40,fill) + clusterText(x+width/2,y+27,label,width<300 ? 15 : 18,ink));
    makeInteractive(plane,'SU Plane (EP All-to-All)',callbacks.epLinked ? '取消 EP 算子高亮' : '点击打开计算图，定位 MoE 跨芯 EP 通信算子',callbacks.onSelectEpComm);
    return plane;
  }

  function fabricLink(d, meta, m) {
    const color = meta.isEpComm ? m.ep : meta.local ? m.wire : m.uplink;
    const pulse = meta.isEpComm ? `<path class="wse-flow-pulse is-trunk" d="${d}" stroke-width="4.5"/>` : '';
    return `<g stroke="${color}" stroke-linejoin="round" fill="none">
      <path d="${d}" stroke-width="${meta.local ? 1.6 : 2.8}" opacity="${meta.isEpComm ? .6 : 1}"${meta.local ? ' stroke-dasharray="3 5"' : ''}/>${pulse}</g>`;
  }

  // Racks stand in the X/Z plane. Express the receding -Y edge in that
  // plane so every bus and package has the same depth as the camera turns.
  function rackSlab(P, mode) {
    const [a,b,c,d] = P.axes;
    const depth = Math.min(10, -12*a/c);
    const dx = -depth*c/a, dy = -depth*d-b*dx;
    return (x,y,w,h,fill) => {
      const faces = mode === 'top' ? '' :
        `<path fill="${shade(fill,1.16)}" d="M0 0l${dx} ${dy}h${w}l${-dx} ${-dy}Z"/>
         <path fill="${shade(fill,.62)}" d="M${w} 0l${dx} ${dy}v${h}l${-dx} ${-dy}Z"/>`;
      return `<g class="rack-slab" transform="translate(${x} ${y})">${faces}<rect width="${w}" height="${h}" fill="${fill}"/></g>`;
    };
  }

  function buildSupernodeScene(world, slab, mode, modelDoc, paint, state, pal, callbacks) {
    const meta = clusterDeployMeta(modelDoc, paint, state.hwScale);
    const count = WseAtlasEngine.CHIPS_PER_SERVER;
    const servers = Math.max(2, Math.floor(state.hwScale / count));
    const m = clusterFinish(pal), flat = mode === 'top';
    const width = 116, pitch = 150, span = pitch*(servers-1)+width;
    const {local} = meta;
    const title = paint?.op ? paint.op.name : `整网部署 (EP=${meta.chips})`;
    const detail = meta.isEpComm ? `EP All-to-All · ${servers} 台 Server · 每台 2 个 Frame，每个 Frame 8 芯` : local
      ? `片内本地并行 · ${paint.run.size}/120 核/芯 · ${WseAtlasEngine.formatFlops(paint.op.flops)} · SU Plane 空闲`
      : `${meta.totalExperts} 路由专家 · 每芯 ${meta.perChip} 专家 · 40 层时间复用 · 单击选中，双击 Server 下钻，点 SU Plane 高亮 EP 算子`;
    world.append(svgEl('g', {'pointer-events':'none'},
      clusterText(span/2,-81,`UBL${meta.chips} Supernode · ${title}`,27,pal.ink) +
      clusterText(span/2,-49,detail,17,pal.muted,500)));
    const rowPitch = flat ? 25 : 32;
    const bottom = 94 + (count/2-1)*rowPitch + 20;
    const suLabel = local ? 'SU Plane 空闲 · 无跨芯通信' : meta.isEpComm
      ? (servers > 2 ? 'SU Plane · EP Dispatch / Combine · 800 GB/s/chip' : 'SU Plane · EP · 800 GB/s/chip')
      : `SU Plane · ${meta.chips} Chips · 800 GB/s/chip`;
    world.append(suPlane(slab,0,0,span,suLabel,meta,m,pal,callbacks));
    for(let i=0;i<servers;i++){
      const sx=i*pitch, selected=i+1===state.hwServer;
      const eStart=i*meta.perServer,eEnd=Math.min(meta.totalExperts-1,eStart+meta.perServer-1);
      let art=`<rect y="72" width="128" height="${bottom-40}" fill="transparent"/>`;
      for(let frame=1;frame>=0;frame--){
        const x=frame*62;
        art+=`<g data-rack-frame="${frame+1}">${fabricLink(`M${x+27} 40V62`,meta,m)}`+
          clusterText(x+27,78,'F'+(frame+1),14,meta.isEpComm ? m.ep : pal.muted);
        for(let row=count/2-1;row>=0;row--){
          const chip=frame*count/2+row+1,y=94+row*rowPitch;
          const current=selected && state.hwChip===chip;
          const fill=current ? m.silver : selected ? (pal.light ? '#858d9a' : '#939aa6') : m.card;
          art+=`<g data-slot="${chip}">${slab(x,y,54,20,fill)}${clusterText(x+27,y+15,String(chip).padStart(2,'0'),14,current ? m.onSilver : selected ? '#17191d' : m.ink)}</g>`;
        }
        art+='</g>';
      }
      art+=clusterText(58,bottom+38,'S'+(i+1),22,selected?pal.ink:pal.muted) +
        clusterText(58,bottom+61,local ? `${paint.run.size}C` : `E${eStart}–${eEnd}`,15,pal.muted,500);
      const g=svgEl('g',{class:'wse-iso-hit','data-server':i+1,transform:`translate(${sx} 0)`},art);
      drillTarget(g,`Server ${i+1}`,`Server S${i+1} · ${count} WSE-lite Chips · 驻留路由专家 E${eStart}–${eEnd} (${meta.perChip} 专家/芯) + 全 40 层公共权重 · 本地 B=${meta.batch} tokens/芯 · 单击选中，双击下钻 S${i+1}`,()=>callbacks.onPickHardware({hwServer:i+1}),()=>callbacks.onZoomHw('server',{serverIdx:i+1}));
      world.append(g);
    }
  }

  function buildServerScene(world, slab, modelDoc, paint, state, pal, callbacks) {
    const meta=clusterDeployMeta(modelDoc,paint,state.hwScale);
    const count=WseAtlasEngine.CHIPS_PER_SERVER;
    const serverIdx=Math.max(1,Math.min(Math.floor(state.hwScale/count),state.hwServer||1));
    const srvBaseChip=(serverIdx-1)*count, lo=srvBaseChip*meta.perChip;
    const host=WseAtlasEngine.HOSTS[state.hwHost]||WseAtlasEngine.HOSTS['1:1'];
    const perCpu=Number(state.hwHost.split(':')[1])||1;
    const m=clusterFinish(pal), pitch=84;
    // The approved device symbol stays on the front of its package.
    const device = (kind,cx,y) => slab(cx-32,y,64,48,pal.light ? '#959fab' : '#636872') +
      `<use href="#deployment-hw-${kind}" x="${cx-32}" y="${y}" width="64" height="48"/>`;
    const x=i=>i*pitch+Math.floor(i/8)*68;
    const center=x(count-1)/2;
    const rowLabelX=x(0)-74;
    const status = meta.isEpComm ? `${paint.op.name} · Full Mesh + SU Plane 执行 EP All-to-All`
      : meta.local ? `${paint.op.name} · 片内并行 · ${paint.run.size}/120 核/芯` : '单击选中，双击芯片下钻';
    const uplink = meta.isEpComm ? 'EP Dispatch / Combine → SU Plane · 800 GB/s per chip'
      : meta.local ? 'SU Plane 空闲 · 无跨芯通信' : 'Uplink → SU Plane · 800 GB/s per chip';
    world.append(suPlane(slab,-36,-61,center*2+72,uplink,meta,m,pal,callbacks));
    world.append(svgEl('g',{'pointer-events':'none'},
      clusterText(center,-153,`Server S${serverIdx} · ${count} Chips · E${lo}–${Math.min(meta.totalExperts-1,lo+meta.perServer-1)}`,30,pal.ink)+
      clusterText(center,-120,`每芯 ${meta.perChip} 个 Routed Experts · 40 层 Attention / Shared · B=${meta.batch} tokens/芯 · ${status}`,18,pal.muted,500)+
      clusterText(center,-92,`${host.name} · ${host.part} · ${host.memory} · H2D ${host.h2d}`,18,pal.ink)+
      clusterText(rowLabelX,89,'CPU',20,pal.ink)+
      clusterText(rowLabelX,191,'GPU',20,pal.ink)));
    // One host glyph per configured CPU, even when it serves several chips.
    for(let i=0;i<count;i+=perCpu){
      const cx=(x(i)+x(i+perCpu-1))/2;
      let art=device('cpu',cx,58);
      for(let j=i;j<i+perCpu;j++){
        const color=state.hwChip===j+1 ? m.gold : m.wire;
        art+=`<path d="M${cx} 106V130H${x(j)}V160" fill="none" stroke="${color}" stroke-width="2.4"/>`;
      }
      world.append(svgEl('g',{'data-cpu':i/perCpu+1,'pointer-events':'none'},art+
        clusterText(cx,87,perCpu===1 ? i+1 : `${i+1}–${i+perCpu}`,perCpu===1 ? 16 : 11,'#17191d')));
    }
    for(let base=0;base<count;base+=8){
      const frame=base/8+1, mid=x(base)+3.5*pitch;
      const links=svgEl('g',{'data-frame':frame,'pointer-events':'none'});
      // A frame owns the uplink, not the CPU or any single chip in the row.
      const route=meta.isEpComm ? m.ep : meta.local ? m.wire : m.uplink;
      const rail=`M${x(base)-32} 26V9H${x(base+7)+32}V26`;
      links.append(svgEl('g',{'data-uplink':frame},
        fabricLink(`M${mid} -21V9`,meta,m)+
        `<path d="${rail}" fill="none" stroke="${route}" stroke-width="2"/>
         <circle cx="${mid}" cy="9" r="4" fill="${route}"/>`+
        clusterText(mid,35,`Frame ${frame} · #${base+1}–${base+8}`,19,meta.isEpComm ? m.ep : m.ink)));
      for(let i=0;i<8;i++)for(let j=i+1;j<8;j++){
        const a=base+i+1,b=base+j+1;
        const active=a===state.hwChip||b===state.hwChip;
        const lane=258+(j-i-1)*26+i*3;
        const start=x(a-1)+(4-j+i)*7,end=x(b-1)+(j-i-4)*7;
        const wire=svgEl('path',{'data-pair':a+'-'+b,'data-incident':active,
          d:`M${start} 208V${lane}H${end}V208`,fill:'none',stroke:active?m.gold:meta.isEpComm?m.ep:m.wire,
          'stroke-dasharray':meta.isEpComm&&!active?'6 4':null,
          'stroke-width':active?3:meta.isEpComm?2:1.5,opacity:active ? 1 : meta.isEpComm ? .72 : meta.local ? .25 : .48,'stroke-linejoin':'round'});
        if(active)links.append(wire);else links.prepend(wire);
      }
      world.append(links,svgEl('g',{'pointer-events':'none'},
        clusterText(mid,462,`Frame ${frame} · 8-Card Full Mesh`,22,meta.isEpComm ? m.ep : pal.ink)+
        clusterText(mid,490,`784 GB/s (7 × UB X4) · ${meta.perChip*8} Experts`,17,pal.muted,500)));
    }
    for(let i=0;i<count;i++){
      const id=i+1,sel=state.hwChip===id;
      const eLo=(srvBaseChip+i)*meta.perChip,eHi=Math.min(meta.totalExperts-1,eLo+meta.perChip-1);
      const g=svgEl('g',{class:'wse-iso-hit','data-chip':id,transform:`translate(${x(i)} 160)`},
        device('npu',0,0)+
        `<rect x="-29" y="14" width="58" height="20" rx="2" fill="${sel?m.silver:'#a7adb7'}"/>`+
        clusterText(0,30,'#'+id,16,sel?m.onSilver:'#17191d')+
        `<rect x="-37" y="55" width="74" height="22" rx="4" fill="${pal.bg}"/>`+
        clusterText(0,72,`E${eLo}–${eHi}`,14,sel?m.gold:pal.ink));
      drillTarget(g,`S${serverIdx} · Chip #${id} (E${eLo}-${eHi})`,`S${serverIdx} / Chip #${id} · 驻留路由专家 E${eLo}–${eHi} (${meta.perChip} 个) + 全 40 层公共权重 + 本地 B=${meta.batch} tokens · 单击选中，双击下钻`,()=>callbacks.onPickHardware({hwChip:id}),()=>callbacks.onZoomHw('chip',{serverIdx,chipIdx:id}));
      world.append(g);
    }
  }

  function buildChipScene(world, P, mode, hw, modelDoc, paint, state, pal, callbacks) {
    const pkg = hw?.packages?.[0];
    if (!pkg) return;
    const meta = clusterDeployMeta(modelDoc, paint, state.hwScale);
    const region = WseAtlasEngine.bailuRegion(hw, pkg);
    const option = WseAtlasEngine.bailuOption(pkg, region);
    const bailuLabel = option ? WseAtlasEngine.decimalGB(option.capacityB) : 'Off';
    const W = 420, D = 250;

    const serverIdx = state.hwServer || 1;
    const chipIdx = state.hwChip || 1;
    const globalChip = (serverIdx - 1) * WseAtlasEngine.CHIPS_PER_SERVER + (chipIdx - 1);
    const eLo = globalChip * meta.perChip;
    const eHi = Math.min(meta.totalExperts - 1, eLo + meta.perChip - 1);

    world.append(svgEl('g', { 'pointer-events': 'none' },
      blockMarkup(P, mode, 0, 0, 0, W, D, 14, pal.die, { stroke: pal.reticleStroke, strokeWidth: 1 }) +
      wireframeMarkup(P, mode, 0, 0, 0, W, D, 56, pal.wire, 1.3, '6 5') +
      `<g transform="${mode === 'top' ? isoTextTransform(P, mode, 0, -34, 0, 'right') : isoTextTransform(P, mode, 0, D * 0.88, 66, 'right')}">` +
        `<text font-size="21" font-weight="700" fill="${pal.ink}">S${serverIdx} / Chip #${chipIdx} · E${eLo}–E${eHi}</text>` +
        `<text y="19" font-size="11" fill="${pal.muted}">片内 4 Devices (40 层时间复用 · B=${meta.batch}) + Bailu (${bailuLabel} 历史 KV/索引) · 单击 Device 下钻</text>` +
      `</g>`
    ));

    [[14, 'Bailu L'], [W - 58, 'Bailu R']].forEach(([bx, lbl]) => {
      world.append(svgEl('g', { 'pointer-events': 'none' },
        blockMarkup(P, mode, bx, 26, 14, 44, D - 52, option ? 28 : 12, option ? pal.bailu : pal.gated, { stroke: pal.wire, strokeWidth: 0.9 }) +
        `<text transform="${isoTextTransform(P, mode, bx + 22, D / 2, option ? 43 : 27, 'top')}" text-anchor="middle" dominant-baseline="central" font-size="10.5" font-weight="700" fill="${option ? '#1a1204' : pal.muted}">${lbl}</text>`
      ));
    });

    if (pkg.ioSides?.left) world.append(svgEl('g', { 'pointer-events': 'none' }, blockMarkup(P, mode, 66, 26, 14, 24, D - 52, 18, pal.host)));
    if (pkg.ioSides?.right) world.append(svgEl('g', { 'pointer-events': 'none' }, blockMarkup(P, mode, W - 90, 26, 14, 24, D - 52, 18, pal.host)));

    const rx0 = 104, ry0 = 26, rw = 98, rd = 92, rgap = 16;
    pkg.reticles.forEach((ret, idx) => {
      const cx = rx0 + (idx % 2) * (rw + rgap), cy = ry0 + Math.floor(idx / 2) * (rd + rgap);
      const total = ret.rows * ret.columns, enabled = ret.enabled ?? total, physical = ret.physical ?? total;
      const dName = String(ret.id || '').replace(/^R(\d+)$/, 'Device $1');
      const g = svgEl('g', { class: 'wse-iso-hit' },
        blockMarkup(P, mode, cx, cy, 14, rw, rd, 32, pal.data, { stroke: pal.light ? '#1b6d4a' : '#85e3ba', strokeWidth: 1.1 }) +
        `<text transform="${isoTextTransform(P, mode, cx + rw / 2, cy + rd * 0.42, 47, 'top')}" text-anchor="middle" font-size="13" font-weight="700" fill="#0b1016" pointer-events="none">${esc(dName)}</text>` +
        `<text transform="${isoTextTransform(P, mode, cx + rw / 2, cy + rd * 0.64, 47, 'top')}" text-anchor="middle" font-size="9.5" font-family="var(--font-mono)" fill="#0b1016" pointer-events="none">${enabled}/${physical} cores</text>`
      );
      makeInteractive(g, dName, `${dName} · ${enabled}/${physical} cores · 点击下钻`, () => callbacks.onZoomHw('reticle', { reticleId: ret.id }));
      world.append(g);
    });
  }

  function buildReticleScene(world, P, mode, pkg, paint, state, pal, callbacks) {
    if (!pkg) return;
    const retIdx = Math.max(0, pkg.reticles.findIndex(r => r.id === state.hwReticle));
    const reticle = pkg.reticles[retIdx] || pkg.reticles[0];
    const cell = 42, gap = 10, padX = 34, padY = 34;
    const retW = reticle.columns * cell + (reticle.columns - 1) * gap + padX * 2;
    const retD = reticle.rows * cell + (reticle.rows - 1) * gap + padY * 2;
    const total = reticle.rows * reticle.columns, physical = reticle.physical ?? total, enabled = reticle.enabled ?? physical;
    const nonCore = total - physical, gated = physical - enabled;
    const named = (reticle.sites || []).length > 0;
    const sites = new Map((reticle.sites || []).map(s => [`${s.row},${s.column}`, s]));

      const dName = String(reticle.id || '').replace(/^R(\d+)$/, 'Device $1');
      world.append(svgEl('g', { 'pointer-events': 'none' },
        blockMarkup(P, mode, 0, 0, 0, retW, retD, 16, pal.reticle, { stroke: pal.reticleStroke, strokeWidth: 1.1 }) +
        wireframeMarkup(P, mode, 0, 0, 0, retW, retD, 50, pal.wire, 1.3, '6 5') +
        `<g transform="${mode === 'top' ? isoTextTransform(P, mode, 0, -34, 0, 'right') : isoTextTransform(P, mode, 0, retD * 0.9, 62, 'right')}">` +
          `<text font-size="21" font-weight="700" fill="${pal.ink}">S${state.hwServer || 1} / #${state.hwChip || 1} / ${esc(dName)} · ${reticle.rows}×${reticle.columns}</text>` +
          `<text y="19" font-size="11" fill="${pal.muted}">${enabled} 使能 / ${physical} 物理核 · 点击使能核下钻 Core 3D 封装</text>` +
        `</g>`
      ));

    for (let r = 0; r < reticle.rows; r++) {
      for (let c = 0; c < reticle.columns; c++) {
        const cx = padX + c * (cell + gap), cy = padY + r * (cell + gap);
        const physId = 'c' + (retIdx * (reticle.rows * reticle.columns) + r * reticle.columns + c);
        let role = 'effective', label = physId, coreId = physId;
        if (!named) {
          const place = (reticle.columns - 1 - c) * reticle.rows + r;
          if (place < nonCore) role = 'non-core';
          else if (place < nonCore + gated) role = 'gated';
        } else {
          const site = sites.get(`${r},${c}`);
          if (site?.core) { role = 'core'; coreId = site.core; label = site.core; }
          else if (site?.state === 'disabled') role = 'gated';
          else if (site?.state === 'non-core') role = 'non-core';
        }
        const active = role === 'core' || role === 'effective';
        const runs = active && paint?.run?.has(coreId);
        const holds = active && paint?.hold?.has(coreId);
        const isCurrent = active && state.hwCore === coreId;
        let fill = active ? ((r + c) % 2 === 0 ? pal.core : pal.coreAlt) : (role === 'gated' ? pal.gated : pal.die);
        let h = active ? 20 : 8;
        let stroke = active ? pal.compute : pal.line, sw = active ? 1.0 : 0.6;
        if (runs && holds) { fill = pal.data; h = 28; stroke = pal.compute; sw = 2.0; }
        else if (holds) { fill = pal.data; h = 24; stroke = pal.light ? '#1b6d4a' : '#85e3ba'; sw = 1.3; }
        else if (runs) { fill = pal.compute; h = 24; stroke = pal.light ? '#1b5399' : '#8ec4ff'; sw = 1.4; }
        if (isCurrent) { stroke = pal.focus; sw = 2.4; }
        const g = svgEl('g', { class: active ? 'wse-iso-hit' : '' },
          blockMarkup(P, mode, cx, cy, 16, cell, cell, h, fill, { stroke, strokeWidth: sw }) +
          (active ? `<text transform="${isoTextTransform(P, mode, cx + cell / 2, cy + cell / 2, 16 + h + 0.8, 'top')}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="700" font-family="var(--font-mono)" fill="${runs || holds ? '#0b1016' : pal.ink}" pointer-events="none">${esc(label)}</text>` : '')
        );
        if (active) {
          makeInteractive(g, `Core ${label}`, `${dName} · ${label} (r${r}c${c}) · 点击下钻 Core 3D 封装`, () => callbacks.onZoomHw('core', { reticleId: reticle.id, coreId }));
        }
        world.append(g);
      }
    }
  }

  function buildCoreIsoScene(world, P, state, pal, callbacks) {
    const graphite = isLight() ? lightFinish : darkFinish;
    const W = 290, D = 250, coreLabel = state.hwCore || 'c0';
    // Exploded Core view. Allow for the entire projected depth of the PE
    // field under L1, and keep both memory labels on their own front faces.
    const l1Z = 300, l1H = 22, l2Z = l1Z + l1H + 14, l2H = 30;
    const H = l2Z + l2H + 20;
    world.append(svgEl('g', { 'pointer-events': 'none' },
      graphiteBlock(P, 4, 4, 0, W - 8, D - 8, 10, graphite.base, { edge: '#96989d' }) +
      `<text transform="${isoTextTransform(P, '2.5d', 18, D - 3.5, 5, 'left')}" font-size="9.5" font-family="var(--font-mono)" fill="${pal.ink}">Logic Die · ${esc(coreLabel)} 计算基片</text>`
    ));

    const guides=svgEl('g',{'data-pe-guides':'','pointer-events':'none'});
    world.append(guides);
    const peW = 112, peD = 94, peGapX = 24, peGapY = 20;
    const startX = (W - (peW * 2 + peGapX)) / 2, startY = (D - (peD * 2 + peGapY)) / 2;
    [{ id: 0, gx: 0, gy: 0 }, { id: 1, gx: 1, gy: 0 }, { id: 2, gx: 0, gy: 1 }, { id: 3, gx: 1, gy: 1 }].forEach(pos => {
      const px = startX + pos.gx * (peW + peGapX), py = startY + pos.gy * (peD + peGapY);
      const lit = pos.id === state.hwPe;
      // Give each label its own opaque top, including the PE-local memory.
      function part(name,x,y,w,d,h) {
        const z=34;
        const ink=pal.light?'#17191d':'#fafafa';
        return graphiteBlock(P,px+x,py+y,z,w,d,h,graphite.cap,{finish:name==='L0'?'bright':'matte'})+
          `<text transform="${isoTextTransform(P,'2.5d',px+x+w/2,py+y+d/2,z+h+.4)}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="600" fill="${ink}" pointer-events="none">${name}</text>`;
      }
      // Attach at the rear edge of the cap and stop at the visible underside
      // of L1. The two projected axes change together with the view dial.
      const guide = x => {
        const y=py+8;
        const [a,b,c,d]=P.axes;
        const travel=Math.min((W-18-x)/-c,(D-18-y)/a);
        const zEnd=l1Z-travel*(a*d-b*c);
        return line3D(P,[x,y,51],[x,y,zEnd+1],lit?pal.focus:pal.muted,1,'3 5');
      };
      guides.append(svgEl('g',{},guide(px+17)+guide(px+peW-17)));
      const g = svgEl('g', { class: 'wse-iso-hit' },
        graphiteBlock(P, px, py, 12, peW, peD, 22, graphite.body, { lit }) +
        part('Cube',6,6,47,32,16) + part('Vector',59,6,47,32,16) +
        part('Scalar',6,44,100,19,13) + part('L0',6,69,100,19,11) +
        `<text transform="${isoTextTransform(P, '2.5d', px + 8, py + peD + 0.5, 24, 'left')}" font-size="13" font-weight="700" font-family="var(--font-mono)" fill="${lit ? '#111122' : pal.ink}" pointer-events="none">PE${pos.id}</text>`
      );
      if (P.materials) g.setAttribute('data-pe-body', pos.id);
      drillTarget(g, `PE${pos.id}`, `${coreLabel} · PE${pos.id} · 单击选中，双击下钻`, () => callbacks.onPickHardware({hwPe:pos.id}), () => callbacks.onZoomHw('pe', { pe: pos.id }));
      world.append(g);
    });

    world.append(svgEl('g', { 'pointer-events': 'none' },
      graphiteBlock(P, 18, 18, l1Z, W - 36, D - 36, l1H, graphite.body, { opacity: 0.8 }) +
      `<text transform="${isoTextTransform(P, '2.5d', 28, D - 17.5, l1Z + l1H/2, 'left')}" font-size="11" font-weight="600" fill="${pal.ink}">L1 · Shared Tile / ShareTileReg</text>` +
      graphiteBlock(P, 12, 12, l2Z, W - 24, D - 24, l2H, graphite.memory, { opacity: 0.94, grid: true, edge: '#96989d' }) +
      `<text transform="${isoTextTransform(P, '2.5d', 24, D - 11.5, l2Z + l2H/2, 'left')}" font-size="12" font-weight="700" fill="${pal.ink}">L2 · ${esc(coreLabel)} 3D 堆叠 SRAM Die (142 MB)</text>` +
      `<g transform="${isoTextTransform(P, '2.5d', 0, D * 0.86, H + 12, 'right')}">` +
        `<text font-size="21" font-weight="700" fill="${pal.ink}">${esc(coreLabel)}</text>` +
        `<text y="19" font-size="11" fill="${pal.muted}">3D 封装：Logic Die(4 PE) 在下 · SRAM Die 堆叠在上 · 切换「正视」看剖面</text>` +
      `</g>`
    ));
  }

  function buildCoreFrontScene(world, state, pal, callbacks) {
    const coreLabel = state.hwCore || 'c0', W = 680, x0 = 24, innerW = W - x0 * 2;
    const yL2 = 76, hL2 = 54, yL1 = 162, hL1 = 42, yPeTop = 240, hPe = 124, yDie = 372, hDie = 24;

    world.append(svgEl('g', { 'pointer-events': 'none' },
      `<text x="${x0}" y="28" font-size="20" font-weight="700" fill="${pal.ink}">${esc(coreLabel)} · 3D 封装正视剖面图</text>` +
      `<text x="${x0}" y="46" font-size="11" fill="${pal.muted}">Logic Die (PE0..PE3) 在下 · L1 Shared Tile &amp; L2 3D 堆叠 SRAM (142 MB) 在上</text>` +
      `<rect x="${x0}" y="${yL2}" width="${innerW}" height="${hL2}" rx="6" fill="${pal.sram}"/>` +
      `<text x="${x0 + 16}" y="${yL2 + 23}" font-size="13.5" font-weight="700" fill="#fff">L2 · ${esc(coreLabel)} 3D 堆叠 SRAM Die (142 MB · 4 SRAM Dies)</text>` +
      `<text x="${x0 + 16}" y="${yL2 + 41}" font-size="10" fill="rgba(255,255,255,0.88)">Local 读 ≈1.4 TB/s · NoC 跨核 ≈245 GB/s · Bailu 共享 ≈18 GB/s</text>` +
      `<rect x="${x0 + 10}" y="${yL1}" width="${innerW - 20}" height="${hL1}" rx="6" fill="${pal.sharedMem}"/>` +
      `<text x="${x0 + 26}" y="${yL1 + 25}" font-size="12.5" font-weight="600" fill="#fff">L1 · Shared Tile / ShareTileReg（核内 4 PE 共享高速层）</text>`
    ));

    let tsv = '';
    for (let i = 0; i < 8; i++) {
      const tx = x0 + 44 + i * ((innerW - 88) / 7);
      tsv += `<line x1="${tx.toFixed(1)}" y1="${yL2 + hL2}" x2="${tx.toFixed(1)}" y2="${yL1}" stroke="${pal.sram}" stroke-width="2" stroke-dasharray="4 3"/>`;
    }
    world.append(svgEl('g', { 'pointer-events': 'none' }, tsv));

    const peGap = 14, peW = (innerW - peGap * 3) / 4;
    for (let i = 0; i < PES_PER_CORE; i++) {
      const px = x0 + i * (peW + peGap), pad = 8, unitY = yPeTop + 42, unitH = 52, unitW = (peW - pad * 2 - 8) / 3;
      const g = svgEl('g', { class: 'wse-iso-hit' },
        `<line x1="${(px + peW * 0.5).toFixed(1)}" y1="${yL1 + hL1}" x2="${(px + peW * 0.5).toFixed(1)}" y2="${yPeTop}" stroke="${i===state.hwPe ? pal.focus : pal.bus}" stroke-width="2" stroke-dasharray="3 3" pointer-events="none"/>` +
        `<rect class="wse-focus-ring" x="${px.toFixed(1)}" y="${yPeTop}" width="${peW.toFixed(1)}" height="${hPe}" rx="6" fill="${i === state.hwPe ? (pal.light ? '#aab0b9' : '#666973') : pal.pe}"/>` +
        `<rect x="${(px + 5).toFixed(1)}" y="${yPeTop + 6}" width="${(peW - 10).toFixed(1)}" height="28" rx="4" fill="${pal.localMem}"/>` +
        `<text x="${(px + peW / 2).toFixed(1)}" y="${yPeTop + 24}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#ffffff" pointer-events="none">L0 · PE${i} Local</text>` +
        `<rect x="${(px + pad).toFixed(1)}" y="${unitY}" width="${unitW.toFixed(1)}" height="${unitH}" rx="3.5" fill="${pal.cube}"/>` +
        `<text x="${(px + pad + unitW / 2).toFixed(1)}" y="${unitY + 30}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#101820" pointer-events="none">Cube</text>` +
        `<rect x="${(px + pad + unitW + 4).toFixed(1)}" y="${unitY}" width="${unitW.toFixed(1)}" height="${unitH}" rx="3.5" fill="${pal.vector}"/>` +
        `<text x="${(px + pad + unitW + 4 + unitW / 2).toFixed(1)}" y="${unitY + 30}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#101a0b" pointer-events="none">Vec</text>` +
        `<rect x="${(px + pad + (unitW + 4) * 2).toFixed(1)}" y="${unitY}" width="${unitW.toFixed(1)}" height="${unitH}" rx="3.5" fill="${pal.scalar}"/>` +
        `<text x="${(px + pad + (unitW + 4) * 2 + unitW / 2).toFixed(1)}" y="${unitY + 30}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#1e1505" pointer-events="none">Sca</text>` +
        `<text x="${(px + peW / 2).toFixed(1)}" y="${yPeTop + hPe - 10}" text-anchor="middle" font-size="12" font-weight="700" font-family="var(--font-mono)" fill="${pal.ink}" pointer-events="none">PE${i}</text>`
      );
      drillTarget(g, `PE${i}`, `${coreLabel} · PE${i} · 单击选中，双击下钻`, () => callbacks.onPickHardware({hwPe:i}), () => callbacks.onZoomHw('pe', { pe: i }));
      world.append(g);
    }

    const segs = [['Attention 26.1M', 26.1, pal.compute], ['Expert 39.3M', 39.3, '#9c7cf0'], ['Head 5.2M', 5.2, pal.host], ['Ovh 8M', 8, pal.line], ['Index & KV 63M', 63, pal.data]];
    const totalMb = segs.reduce((s, item) => s + item[1], 0);
    let sx = x0, segHtml = '';
    segs.forEach(([lbl, mb, col]) => {
      const w = (mb / totalMb) * innerW;
      segHtml += `<rect x="${sx.toFixed(1)}" y="434" width="${Math.max(4, w - 2).toFixed(1)}" height="28" rx="4" fill="${col}"/>`;
      if (w > 64) segHtml += `<text x="${(sx + w / 2).toFixed(1)}" y="452" text-anchor="middle" font-size="9.5" font-weight="700" fill="#0b1016">${lbl}</text>`;
      sx += w;
    });
    world.append(svgEl('g', { 'pointer-events': 'none' },
      `<rect x="${x0}" y="${yDie}" width="${innerW}" height="${hDie}" rx="4" fill="${pal.die}" stroke="${pal.reticleStroke}" stroke-width="1"/>` +
      `<text x="${x0 + innerW / 2}" y="${yDie + 16}" text-anchor="middle" font-size="11" font-family="var(--font-mono)" fill="${pal.muted}">Logic Die · ${esc(coreLabel)} 计算硅片（底层）</text>` +
      `<text x="${x0}" y="426" font-size="10.5" font-family="var(--font-mono)" fill="${pal.muted}">参考片上 142 MB L1 SRAM 占用切分（N=128, FP8）</text>` + segHtml
    ));
  }

  function buildPeIsoScene(world, P, state, pal, callbacks) {
    const graphite = isLight() ? lightFinish : darkFinish;
    const coreLabel = state.hwCore || 'c0', W = 310, D = 250, zBase = 12;
    // Clear the highest rear corner of Cube even as the view rotates.
    const [a,b,c,d] = P.axes;
    const l0Z = zBase + 66 + (W-22-26)*b + (D-22-28)*d + 28;
    const l1Z = l0Z+50, l2Z = l1Z+52, H = l2Z+52;
    const guide = (x, h) => {
      const y = 86;
      const travel = Math.min((W-22-x)/-c, (D-22-y)/a);
      return line3D(P, [x,y,zBase+h], [x,y,l0Z-travel*(a*d-b*c)], pal.focus, 1.6, '4 5');
    };
    world.append(svgEl('g', { 'pointer-events': 'none' }, graphiteBlock(P, 6, 6, 0, W - 12, D - 12, 10, graphite.base, { edge: '#96989d' })));

    const addUnit = (id, x, y, z, w, d, h, title, sub, opacity) => {
      const spec = WseAtlasEngine.COMPUTE_UNITS.find(u => u.id === id);
      const sel = state.hwUnit === id;
      const g = svgEl('g', { class: 'wse-iso-hit' },
        graphiteBlock(P, x, y, z, w, d, h, opacity ? graphite.memory : graphite.body, {
          lit: sel, grid: id === 'core-sram', opacity
        }) +
        `<text transform="${isoTextTransform(P, '2.5d', x + 10, y + d + 0.5, z + h * 0.52, 'left')}" font-size="11" font-weight="700" fill="${sel ? '#111122' : pal.ink}" pointer-events="none">${title}</text>` +
        (sub ? `<text transform="${isoTextTransform(P, '2.5d', x + w + 0.5, y + d - 12, z + h * 0.52, 'right')}" font-size="9" fill="${pal.ink}" pointer-events="none">${sub}</text>` : '')
      );
      makeInteractive(g, spec.name, `${spec.name} · ${spec.desc}`, () => callbacks.onSelectUnit(id));
      world.append(g);
    };

    addUnit('cube', 26, 28, zBase, 118, 110, 66, 'Cube 矩阵单元', 'MatMul');
    addUnit('vector', 168, 28, zBase, 116, 110, 54, 'Vector 向量', '128B SIMD');
    addUnit('scalar', 26, 168, zBase, 258, 54, 40, 'Scalar 标量控制单元', 'Dispatch');
    world.append(svgEl('g', { 'pointer-events': 'none' },
      guide(84,66) + guide(226,54)
    ));
    addUnit('local-mem', 22, 22, l0Z, W - 44, D - 44, 22, `L0 · PE${state.hwPe} 私有 Local`, 'GMOV / M32', 0.32);
    addUnit('shared-mem', 18, 18, l1Z, W - 36, D - 36, 22, 'L1 · Shared Tile', '4 PE Shared', 0.32);
    addUnit('core-sram', 14, 14, l2Z, W - 28, D - 28, 28, `L2 · ${coreLabel} 3D SRAM`, '142 MB', 0.79);
    world.append(svgEl('g', { 'pointer-events': 'none' },
      `<g transform="${isoTextTransform(P, '2.5d', 0, D * 0.84, H + 12, 'right')}">` +
        `<text font-size="20" font-weight="700" fill="${pal.ink}">${esc(coreLabel)} · PE${state.hwPe}</text>` +
        `<text y="19" font-size="10.5" fill="${pal.muted}">3D 封装：Logic 在下 · 多层 SRAM 堆叠在上</text>` +
      `</g>`
    ));
  }

  function buildPeFrontScene(world, state, pal, callbacks) {
    const coreLabel = state.hwCore || 'c0', W = 680, x0 = 24, innerW = W - x0 * 2;
    const yL2 = 72, hL2 = 48, yL1 = 148, hL1 = 44, yL0 = 220, hL0 = 44, yComp = 302, hComp = 84, yDie = 394, hDie = 24;
    world.append(svgEl('g', { 'pointer-events': 'none' },
      `<text x="${x0}" y="28" font-size="20" font-weight="700" fill="${pal.ink}">${esc(coreLabel)} · PE${state.hwPe} · 正视剖面图</text>` +
      `<text x="${x0}" y="46" font-size="11" fill="${pal.muted}">点击任意计算单元或片上存储层查看职责与带宽规格</text>`
    ));

    const addBand = (id, x, y, w, h, color, title, sub, darkInk) => {
      const spec = WseAtlasEngine.COMPUTE_UNITS.find(u => u.id === id);
      const sel = state.hwUnit === id;
      const g = svgEl('g', { class: 'wse-iso-hit' },
        `<rect class="wse-focus-ring" x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${sel ? '#eef1f5' : color}"/>` +
        `<text x="${x + 16}" y="${y + (h > 60 ? 32 : 20)}" font-size="${h > 60 ? 13.5 : 12.5}" font-weight="700" fill="${sel || darkInk ? '#101820' : '#ffffff'}" pointer-events="none">${title}</text>` +
        `<text x="${x + 16}" y="${y + (h > 60 ? 54 : 36)}" font-size="10" fill="${sel || darkInk ? 'rgba(16,24,32,0.82)' : 'rgba(255,255,255,0.88)'}" pointer-events="none">${sub}</text>`
      );
      makeInteractive(g, spec.name, `${spec.name} · ${spec.desc}`, () => callbacks.onSelectUnit(id));
      world.append(g);
    };

    addBand('core-sram', x0, yL2, innerW, hL2, pal.sram, `L2 · ${coreLabel} 3D 堆叠 SRAM Die (GM)`, '142 MB / Core · Local ≈1.4 TB/s · TLOAD / TSTORE', false);
    addBand('shared-mem', x0 + 12, yL1, innerW - 24, hL1, pal.sharedMem, 'L1 · Shared Tile / ShareTileReg', 'SharedMatrixLeft / Right · 核内 4 PE 共享', false);
    addBand('local-mem', x0 + 24, yL0, innerW - 48, hL0, pal.localMem, `L0 · PE${state.hwPe} 私有 Local / CellReg`, 'M32 / M16 / CUBE_M32 · GMOV 跨 PE 直连', false);

    const compGap = 16, cw = (innerW - compGap * 2) / 3;
    addBand('cube', x0, yComp, cw, hComp, pal.cube, 'CUBE 矩阵单元', 'MatMul / QK / PV / FFN', true);
    addBand('vector', x0 + cw + compGap, yComp, cw, hComp, pal.vector, 'VECTOR 向量单元', '128B SIMD / Norm / Softmax', true);
    addBand('scalar', x0 + (cw + compGap) * 2, yComp, cw, hComp, pal.scalar, 'SCALAR 标量控制', '寻址 / TLSU / SYNC.CORE', true);

    world.append(svgEl('g', { 'pointer-events': 'none' },
      `<line x1="${x0 + cw / 2}" y1="${yComp}" x2="${x0 + cw / 2}" y2="${yL0 + hL0}" stroke="${pal.localMem}" stroke-width="2" stroke-dasharray="4 3"/>` +
      `<line x1="${x0 + cw * 1.5 + compGap}" y1="${yComp}" x2="${x0 + cw * 1.5 + compGap}" y2="${yL0 + hL0}" stroke="${pal.localMem}" stroke-width="2" stroke-dasharray="4 3"/>` +
      `<line x1="${x0 + innerW / 2}" y1="${yL0}" x2="${x0 + innerW / 2}" y2="${yL1 + hL1}" stroke="${pal.sharedMem}" stroke-width="2" stroke-dasharray="4 3"/>` +
      `<line x1="${x0 + innerW / 2}" y1="${yL1}" x2="${x0 + innerW / 2}" y2="${yL2 + hL2}" stroke="${pal.sram}" stroke-width="2" stroke-dasharray="4 3"/>` +
      `<rect x="${x0}" y="${yDie}" width="${innerW}" height="${hDie}" rx="4" fill="${pal.die}" stroke="${pal.reticleStroke}" stroke-width="1"/>` +
      `<text x="${x0 + innerW / 2}" y="${yDie + 16}" text-anchor="middle" font-size="11" font-family="var(--font-mono)" fill="${pal.muted}">Logic Die · PE${state.hwPe} 计算硅片（底层）</text>`
    ));
  }

  return {
    svgEl,
    palette,
    attachPanZoom,
    buildModelStackScene,
    buildLayerFrontScene,
    buildMiniDieSvg,
    buildMiniStackSvg,
    isEpOperator,
    buildHardwareStage
  };
})();
window.WseAtlasViews = WseAtlasViews;
