/* WSE Atlas — Cross-Core Traffic & Task Role Analysis Engine (PR #3898 L25 C1 Reuse) */
(function (global) {
  'use strict';

  const KERNEL_ORDER = [201, 229, 1, 18, 14, 20, 226, 137, 216, 221, 134, 26, 101, 234, 238, 244];

  const KERNEL_META = {
    201: { label: 'Pre-attention mix · 归一化计算', opId: 'pre', from: null, to: [229, 1], ioNote: '输入本层残差流，产出归一化结果供隐藏态汇总与查询压缩投影' },
    229: { label: 'Pre-attention mix · 隐藏态汇总搬运', opId: 'pre', from: [201], to: [18], ioNote: '由 80 个归一化核产出，两两汇总搬给 40 个键值投影核' },
    1:   { label: 'Queries and window · 查询压缩投影', opId: 'window', from: [201], to: [14, 234], ioNote: '就地读取归一化结果，产出压缩查询与残差混合系数' },
    18:  { label: 'Queries and window · 键值投影', opId: 'window', from: [229], to: [20], ioNote: '在 40 个核上完成键值投影，结果交给 32 个核准备窗口分片' },
    14:  { label: 'Queries and window · 查询归一化', opId: 'window', from: [1], to: [226], ioNote: '在 80 个核上对压缩查询做归一化，准备供 64 个头收集' },
    20:  { label: 'Queries and window · 键值缓存准备', opId: 'window', from: [18], to: [221], ioNote: '在每个 Device 底部 8 核（共 32 核）算完 32 份新窗口更新分片，交给窗口缓存更新外发' },
    226: { label: 'Queries and window · 查询特征收集', opId: 'window', from: [14], to: [137], ioNote: '64 个头核从 80 个查询归一化核收集完整查询特征' },
    137: { label: 'Queries and window · 查询投影计算', opId: 'window', from: [226], to: [216], ioNote: '64 个头核各自算出查询向量，交给查询重排分发' },
    216: { label: 'Queries and window · 查询重排分发', opId: 'window', from: [137], to: [134], ioNote: '把 64 个头核算完的查询重排分发给 80 个稀疏注意力核' },
    221: { label: 'Reuse C1 selections · 窗口缓存更新', opId: 'reuse1', from: [20], to: [134], ioNote: '把「键值缓存准备」在 32 核（每个 Device 底部 8 核）算完的新分片分发给 80 个注意力核更新窗口' },
    134: { label: 'Sparse attention · 稀疏注意力计算', opId: 'sparse_reuse', from: [216, 221], to: [26], ioNote: '在 80 个注意力核上结合重排后的查询与更新好的窗口缓存计算注意力' },
    26:  { label: 'Output projection · 注意力输出汇集', opId: 'wo', from: [134], to: [101], ioNote: '把 16 个注意力根核的归约结果拆给 64 个输出投影核' },
    101: { label: 'Output projection · 输出投影计算', opId: 'wo', from: [26], to: [234], ioNote: '64 个核完成输出投影并归约回 80 个残差融合核' },
    234: { label: 'Post-attention mix · 残差融合', opId: 'residual', from: [101, 1], to: [238], ioNote: '在 80 个核上融合注意力输出与残差流，产出前馈输入' },
    238: { label: 'Expert gate · 专家路由打分与分发', opId: 'router', from: [234], to: [244], ioNote: '80 个核本地打分，4 个槽分发根核汇总全部分片并选出路由专家' },
    244: { label: 'Routed experts · 专家前馈计算', opId: 'routed', from: [238], to: null, ioNote: '各专家槽并行完成前馈计算，Down 角色从本槽根核补读路由计数' }
  };

  const ROUTE_META = {
    229: { label: 'Pre-attention mix → 键值分支（隐藏态汇总）', opId: 'pre' },
    226: { label: 'Queries and window · 查询特征收集', opId: 'window' },
    216: { label: 'Queries and window → Sparse attention（查询重排）', opId: 'window' },
    221: { label: 'Reuse C1 selections → Sparse attention（窗口更新）', opId: 'reuse1' },
    26:  { label: 'Sparse attention → Output projection（输出汇集）', opId: 'wo' },
    238: { label: 'Post-attention mix → Expert gate（路由分发）', opId: 'router' },
    244: { label: 'Expert gate → Routed experts（专家计数读取）', opId: 'routed' }
  };

  const STEP_MAP = {
    pre:    [201, 201],
    window: [18, 18, 18, 20, 1, 14, 137, 216],
    reuse1: [221],
    sparse_reuse: [134],
    wo:     [26, 101, 101],
    residual: [234, 234, 234],
    router: [238, 238],
    shared: [244, 244, 244],
    routed: [244, 244, 244],
    exit:   [244, 244, 244]
  };

  const STEP_ROUTE_MAP = {
    pre:    [229, 229],
    window: [229, 229, 229, 221, 226, 226, 226, 216],
    reuse1: [221],
    sparse_reuse: [216],
    wo:     [26, 26, 26],
    residual: [238, 238, 238],
    router: [238, 238],
    shared: [244, 244, 244],
    routed: [244, 244, 244],
    exit:   [244, 244, 244]
  };

  const ROLE_COLORS = {
    '计算': '#3b82f6',
    '外发': '#d97706',
    '接收': '#10b981',
    '收发': '#8b5cf6',
    '同步': '#64748b',
    '通信': '#64748b'
  };

  const TRAFFIC_COLORS = {
    local: '#2dd4bf', // 同核（青绿，与角色色区分）
    near: '#38bdf8',  // 同 Device 异核（天蓝）
    far: '#f43f5e'    // 跨 Device（玫红热点）
  };

  function getDataset() {
    return global.DSV41_L25_COMM_DATA || null;
  }

  function coreIdOf(dev, localCore) {
    return 'c' + (Number(dev) * 30 + Number(localCore));
  }

  function parseCoreId(coreId) {
    const m = /^c(\d+)$/.exec(String(coreId || ''));
    if (!m) return null;
    const idx = Number(m[1]);
    return { idx, dev: Math.floor(idx / 30), local: idx % 30 };
  }

  function fmtBytes(n) {
    const v = Number(n) || 0;
    if (v >= 1024 * 1024) return (v / (1024 * 1024)).toFixed(2) + ' MiB';
    if (v >= 1024) return (v / 1024).toFixed(1) + ' KiB';
    return v.toLocaleString('en-US') + ' B';
  }

  function fmtInt(n) {
    return (Number(n) || 0).toLocaleString('en-US');
  }

  function kernelDisplayName(ds, k) {
    return KERNEL_META[k]?.label || ds?.nodes?.[k] || `K${k}`;
  }

  function routeDisplayLabel(r) {
    return ROUTE_META[r.k]?.label || r.label || `K${r.k}`;
  }

  function opIdForKernel(k) {
    return KERNEL_META[Number(k)]?.opId || null;
  }

  function opIdForRoute(routeK) {
    return ROUTE_META[Number(routeK)]?.opId || KERNEL_META[Number(routeK)]?.opId || null;
  }

  function kernelList(ds) {
    if (!ds || !ds.nodes) return [];
    const commSet = new Set(ds.communication || []);
    const routes = routeList(ds);
    const routeByK = new Map(routes.map(r => [r.k, r]));
    const ordered = KERNEL_ORDER.filter(k => ds.nodes[k] != null);
    for (const key of Object.keys(ds.nodes)) {
      const num = Number(key);
      if (!ordered.includes(num)) ordered.push(num);
    }
    return ordered.map(k => {
      const rt = routeByK.get(k) || null;
      return {
        k,
        name: ds.nodes[k] || `K${k}`,
        displayName: kernelDisplayName(ds, k),
        opId: opIdForKernel(k),
        isComm: commSet.has(k),
        hasRoute: Boolean(rt),
        routeTotal: rt ? rt.total : 0
      };
    });
  }

  function routeList(ds) {
    if (!ds || !Array.isArray(ds.routes)) return [];
    return ds.routes.map(r => {
      const split = r.split || [0, 0, 0];
      const total = split[0] + split[1] + split[2];
      return {
        ...r,
        displayLabel: routeDisplayLabel(r),
        opId: opIdForRoute(r.k),
        total,
        rule: ds.rules?.[r.k] || '',
        shares: total > 0 ? split.map(v => v / total) : [0, 0, 0]
      };
    });
  }

  function resolveKernelForOp(ds, opId, fallbackK, stepIdx = null) {
    if (!ds) return fallbackK || 134;
    if (opId && stepIdx != null && STEP_MAP[opId]?.[stepIdx] != null) return STEP_MAP[opId][stepIdx];
    if (opId && ds.opToKernel && ds.opToKernel[opId] != null) return ds.opToKernel[opId];
    return fallbackK || 134;
  }

  function resolveRouteForOp(ds, opId, fallbackRouteK, stepIdx = null) {
    if (!ds || !ds.routes?.length) return fallbackRouteK || 216;
    if (opId && stepIdx != null && STEP_ROUTE_MAP[opId]?.[stepIdx] != null) return STEP_ROUTE_MAP[opId][stepIdx];
    if (opId && ds.opToRoute && ds.opToRoute[opId] != null) return ds.opToRoute[opId];
    return fallbackRouteK || ds.routes[0].k;
  }

  function computeRoleOverlay(ds, kernelId) {
    if (!ds || !Array.isArray(ds.ranks)) return null;
    const k = Number(kernelId) || 134;
    const isComm = (ds.communication || []).includes(k);
    const receivers = new Set();
    const providers = new Set();
    const matchingRoutes = (ds.routes || []).filter(r => r.k === k);
    for (const transfer of matchingRoutes) {
      for (const row of (transfer.rows || [])) {
        const dest = row[1];
        const inputs = row[2] || [];
        receivers.add(coreIdOf(dest[0], dest[1]));
        for (const inp of inputs) providers.add(coreIdOf(inp[0], inp[1]));
      }
    }

    function roleAt(cid) {
      if (receivers.has(cid)) return providers.has(cid) ? '收发' : '接收';
      if (providers.has(cid)) return '外发';
      if (!isComm) return '计算';
      return receivers.size ? '同步' : '通信';
    }

    const byCore = new Map();
    const counts = new Map();
    let taskCount = 0;
    let blockCount = 0;
    let activeCores = 0;

    ds.ranks.forEach((rank, dev) => {
      const nCores = rank.cores || 30;
      const perCore = Array.from({ length: nCores }, () => []);
      for (const [tid, t] of Object.entries(rank.tasks || {})) {
        if (!(t.kernels || []).includes(k)) continue;
        taskCount += 1;
        const owners = t.owners || [];
        blockCount += owners.length;
        owners.forEach((localCore, blockIdx) => {
          if (localCore >= 0 && localCore < nCores) {
            perCore[localCore].push({ tid, block: blockIdx });
          }
        });
      }

      perCore.forEach((items, localCore) => {
        const cid = coreIdOf(dev, localCore);
        const active = items.length > 0;
        if (active) activeCores += 1;
        const role = active ? roleAt(cid) : '未参与';
        const mixed = active && !isComm && role !== '计算';
        const description = mixed ? `计算 + ${role}` : role;
        const legendKey = mixed ? `计算 + ${role}` : role;
        counts.set(legendKey, (counts.get(legendKey) || 0) + 1);
        const blockLabel = active ? `${items[0].block}${items.length > 1 ? '+' : ''}` : '·';
        byCore.set(cid, {
          coreId: cid,
          dev,
          localCore,
          active,
          role,
          mixed,
          description,
          color: active ? (ROLE_COLORS[role] || '#3b82f6') : null,
          secondaryColor: mixed ? ROLE_COLORS['计算'] : null,
          blockLabel,
          items,
          pesPerBlock: rank.pes || 4
        });
      });
    });

    const src = ds.sources?.[k] || null;
    const allRoutes = routeList(ds);
    const routeObj = allRoutes.find(r => r.k === k) || null;
    const hasRoute = Boolean(routeObj);
    const meta = KERNEL_META[k] || {};
    const upstream = (meta.from || []).map(fk => ({ k: fk, label: kernelDisplayName(ds, fk) }));
    const downstream = (meta.to || []).map(tk => ({ k: tk, label: kernelDisplayName(ds, tk) }));

    return {
      mode: 'roles',
      layerId: ds.layerId || `L${ds.layer ?? 25}`,
      pr: ds.pr || '',
      kernelId: k,
      kernelName: ds.nodes?.[k] || `K${k}`,
      displayName: kernelDisplayName(ds, k),
      opId: opIdForKernel(k),
      ioNote: meta.ioNote || '',
      upstream,
      downstream,
      isComm,
      hasRoute,
      route: routeObj,
      routes: allRoutes,
      sourcePath: src ? `operators/${src[0]}/kernels/${src[1]}` : null,
      taskCount,
      blockCount,
      activeCores,
      counts,
      byCore,
      roleColors: ROLE_COLORS
    };
  }

  function buildRouteSenders(route) {
    const map = new Map();
    const rows = route?.rows || [];
    rows.forEach((row, rowIdx) => {
      const receiverLabel = row[0] || '';
      const destDev = row[1][0];
      const destLocal = row[1][1];
      const destCoreId = coreIdOf(destDev, destLocal);
      for (const [sd, sc] of (row[2] || [])) {
        const sid = coreIdOf(sd, sc);
        let entry = map.get(sid);
        if (!entry) {
          entry = {
            coreId: sid,
            dev: sd,
            localCore: sc,
            label: `D${sd} ${sid}`,
            dests: [],
            destCoreSet: new Set()
          };
          map.set(sid, entry);
        }
        entry.dests.push({ destDev, destLocal, destCoreId, receiverLabel, rowIdx });
        entry.destCoreSet.add(destCoreId);
      }
    });
    return [...map.values()]
      .sort((a, b) => (a.dev * 30 + a.localCore) - (b.dev * 30 + b.localCore))
      .map(s => ({
        coreId: s.coreId,
        dev: s.dev,
        localCore: s.localCore,
        label: s.label,
        dests: s.dests,
        sliceCount: s.dests.length,
        uniqueDestCount: s.destCoreSet.size
      }));
  }

  function findCoreInRoute(ds, routeK, coreId) {
    if (!ds || !coreId) return null;
    const routes = routeList(ds);
    const route = routes.find(r => r.k === Number(routeK));
    if (!route) return null;
    const rows = route.rows || [];
    let recvIdx = -1;
    for (let i = 0; i < rows.length; i++) {
      if (coreIdOf(rows[i][1][0], rows[i][1][1]) === coreId) { recvIdx = i; break; }
    }
    const senders = buildRouteSenders(route);
    const sendIdx = senders.findIndex(s => s.coreId === coreId);
    return {
      routeK: route.k,
      hasRecv: recvIdx >= 0,
      recvIdx,
      hasSend: sendIdx >= 0,
      sendIdx
    };
  }

  function computeTrafficOverlay(ds, routeK, peerIdx = 0, dir = 'recv') {
    if (!ds || !Array.isArray(ds.routes) || !ds.routes.length) return null;
    const routes = routeList(ds);
    const route = routes.find(r => r.k === Number(routeK)) || routes[0];
    const rows = route.rows || [];
    const senders = buildRouteSenders(route);
    const modeDir = dir === 'send' ? 'send' : 'recv';

    const destCoreToRowIdx = new Map();
    rows.forEach((row, idx) => {
      const cid = coreIdOf(row[1][0], row[1][1]);
      if (!destCoreToRowIdx.has(cid)) destCoreToRowIdx.set(cid, idx);
    });
    const senderCoreToIdx = new Map();
    senders.forEach((s, idx) => senderCoreToIdx.set(s.coreId, idx));

    let safeIdx = 0;
    let focusLabel = '';
    let focusDev = 0;
    let focusLocal = 0;
    let focusCoreId = 'c0';
    let sliceCount = 0;
    let uniquePeerCount = 0;
    let localPeerCount = 0;
    let nearPeerCount = 0;
    let farPeerCount = 0;
    const peerSet = new Set();

    if (modeDir === 'send' && senders.length) {
      safeIdx = Math.max(0, Math.min(senders.length - 1, Number(peerIdx) || 0));
      const curSender = senders[safeIdx];
      focusDev = curSender.dev;
      focusLocal = curSender.localCore;
      focusCoreId = curSender.coreId;
      focusLabel = curSender.label;
      sliceCount = curSender.sliceCount;
      const seenDest = new Set();
      for (const dst of curSender.dests) {
        peerSet.add(dst.destCoreId);
        if (seenDest.has(dst.destCoreId)) continue;
        seenDest.add(dst.destCoreId);
        if (dst.destDev === focusDev && dst.destLocal === focusLocal) localPeerCount += 1;
        else if (dst.destDev === focusDev) nearPeerCount += 1;
        else farPeerCount += 1;
      }
      uniquePeerCount = seenDest.size;
    } else {
      safeIdx = Math.max(0, Math.min(rows.length - 1, Number(peerIdx) || 0));
      const curRow = rows[safeIdx] || ['', [0, 0], []];
      const [receiverLabel, destPair, sources] = curRow;
      focusLabel = receiverLabel;
      focusDev = destPair[0];
      focusLocal = destPair[1];
      focusCoreId = coreIdOf(focusDev, focusLocal);
      sliceCount = sources.length;
      const seenSrc = new Set();
      for (const [sd, sc] of sources) {
        const cid = coreIdOf(sd, sc);
        peerSet.add(cid);
        if (seenSrc.has(cid)) continue;
        seenSrc.add(cid);
        if (sd === focusDev && sc === focusLocal) localPeerCount += 1;
        else if (sd === focusDev) nearPeerCount += 1;
        else farPeerCount += 1;
      }
      uniquePeerCount = seenSrc.size;
    }

    const byCore = new Map();
    const nDevs = (ds.ranks || []).length || 4;
    for (let d = 0; d < nDevs; d++) {
      const nCores = ds.ranks?.[d]?.cores || 30;
      for (let c = 0; c < nCores; c++) {
        const cid = coreIdOf(d, c);
        const isFocus = cid === focusCoreId;
        const isPeer = peerSet.has(cid);
        const isCandidate = modeDir === 'send' ? senderCoreToIdx.has(cid) : destCoreToRowIdx.has(cid);
        const candidateIdx = isCandidate
          ? (modeDir === 'send' ? senderCoreToIdx.get(cid) : destCoreToRowIdx.get(cid))
          : -1;
        let kind = 'idle';
        let color = null;
        let desc = modeDir === 'send' ? '未接收此外发核数据' : '未参与当前接收读取';

        if (isPeer) {
          if (d !== focusDev) {
            kind = 'far';
            color = TRAFFIC_COLORS.far;
            desc = modeDir === 'send'
              ? `跨 Device 接收核 (D${focusDev} → D${d})`
              : `跨 Device 外发核 (D${d} → D${focusDev})`;
          } else if (isFocus) {
            kind = 'local';
            color = TRAFFIC_COLORS.local;
            desc = modeDir === 'send' ? '同核自发自收' : '同核源 + 接收核';
          } else {
            kind = 'near';
            color = TRAFFIC_COLORS.near;
            desc = modeDir === 'send'
              ? `同 Device 接收核 (D${d} 内接收)`
              : `同 Device 外发核 (D${d} 内跨核读)`;
          }
        } else if (isFocus) {
          kind = 'dest-only';
          color = '#2b394d';
          desc = modeDir === 'send' ? '当前外发核（仅向外发送）' : '当前接收核（纯异核 / 跨 Device 输入）';
        }

        byCore.set(cid, {
          coreId: cid,
          dev: d,
          localCore: c,
          kind,
          isFocus,
          isPeer,
          isCandidate,
          candidateIdx,
          isDest: isFocus,
          isSrc: isPeer,
          isCandidateDest: isCandidate,
          candidateRowIdx: candidateIdx,
          color,
          desc
        });
      }
    }

    const sliceSize = route.size || 0;
    const sliceBytes = sliceCount * sliceSize;
    const routeMeta = KERNEL_META[route.k] || {};
    const upstream = (routeMeta.from || []).map(fk => ({ k: fk, label: kernelDisplayName(ds, fk) }));
    const downstream = (routeMeta.to || []).map(tk => ({ k: tk, label: kernelDisplayName(ds, tk) }));

    return {
      mode: 'traffic',
      dir: modeDir,
      layerId: ds.layerId || `L${ds.layer ?? 25}`,
      pr: ds.pr || '',
      route,
      routes,
      senders,
      ioNote: routeMeta.ioNote || '',
      upstream,
      downstream,
      focusIdx: safeIdx,
      focusLabel,
      focusCoreId,
      focusDev,
      focusLocal,
      receiverIdx: safeIdx,
      receiverLabel: focusLabel,
      destCoreId: focusCoreId,
      destDev: focusDev,
      destLocal: focusLocal,
      destCoreToRowIdx,
      senderCoreToIdx,
      sliceCount,
      uniquePeerCount,
      sliceSize,
      sliceBytes,
      localPeerCount,
      nearPeerCount,
      farPeerCount,
      localSrcCount: localPeerCount,
      nearSrcCount: nearPeerCount,
      farSrcCount: farPeerCount,
      byCore,
      colors: TRAFFIC_COLORS
    };
  }

  global.WseAtlasComm = {
    ROLE_COLORS,
    TRAFFIC_COLORS,
    getDataset,
    coreIdOf,
    parseCoreId,
    fmtBytes,
    fmtInt,
    kernelList,
    routeList,
    kernelDisplayName,
    routeDisplayLabel,
    opIdForKernel,
    opIdForRoute,
    resolveKernelForOp,
    resolveRouteForOp,
    computeRoleOverlay,
    computeTrafficOverlay,
    findCoreInRoute
  };
})(window);
