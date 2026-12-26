(function (global) {
  'use strict';
  const layer = (index, suffix = '') => 'v41/layer/' + index + suffix;
  const windowNode = mode => '/attn/window/' + (mode === 'decode' ? 'cache' : 'values');
  const attention = (index, mode) => ({
    layer: index,
    open: [layer(index, '/attn'), layer(index, '/attn/window'), ...(index===2 ? [layer(2, '/attn/compress')] : [])],
    focus: [layer(index, '/attn/window'), layer(index, '/attn/sparse'), layer(index, '/attn/query')],
    highlight: [layer(index, windowNode(mode)), ...(index === 2 ? [layer(2, '/attn/cache'), layer(2, '/attn/index')] : [])],
  });
  const context = {
    prefill: 'Prefill：Query 读取当前块的窗口可见域，并为后续 Decode 准备窗口状态。',
    decode: 'Decode：新位置写入 128 槽滑窗环。',
  };
  const stages = [
    {title: '模型架构', initialChoice:2, choices: [{label: '双子层', view: () => ({
      layer: 24, sublayers: true,
      note: 'L24 的 Attention 和 FFN（MoE）依次更新四路残差流。四条旁路线携带同一 token 的四个 5120 维向量。HC Post 将混合后的四路残差与子层输出合并。',
    })}, {label: '整网', view: () => ({
      overview: true, layer: 24,
      note: '点选层位追踪主 KV 和 Top-K 下标。Full 生成两者，Reuse 复用两者，Reindex 读取共享 KV 并重新选位置。SWA 只读本层滑窗。',
    })}, {label:'视觉输入', view: () => ({
      layer:24, note:'图像经 32 层 ViT 编码，Aligner 将视觉特征映射到 5120 维并写入序列中的图像位置。合并后的序列展开为四路，进入 L0。'
    })}]},
    {title: 'Block', choices: [{label: 'L24', view: () => ({
      layer: 24,
      focus: [layer(24)],
      note: '沿虚线看权重的两个去向。本层 HC Post 用它们混合残差、写回四路。下一子层的 HC Pre 用读入权重把四路合成一路。',
    })}]},
    {title: 'Attention', phase: true, choices: [24, 0, 2].map(index => ({
      label: 'L' + index,
      view: mode => ({
        ...attention(index, mode),
        note: (index === 24 ? '沿 L24 的 Attention 展开 Query、滑窗 KV 与稀疏注意力。' : index === 0 ? '对照 L0：本层只走滑窗。' : '对照 L2：本层将滑窗与选出的压缩历史合并。') + context[mode] +
          (index === 2 && mode === 'decode' ? '每完成 2 个位置，压缩器写入一条历史。' : ''),
      }),
    }))},
    {title: 'KV 共享', phase: true, initialChoice: 1, choices: [3, 24].map(index => ({
      label: index === 3 ? 'L2 → L3' : 'L20 → L24',
      view: mode => ({
        ...attention(index, mode),
        open: [layer(index, '/attn'), layer(index, '/attn/window'), ...(index === 24 ? [layer(24, '/attn/index')] : [])],
        focus: index === 24
          ? [layer(24, '/attn/shared_kv'), layer(24, '/attn/index/shared_k'), layer(24, '/attn/index/top'), layer(24, '/attn/sparse')]
          : [layer(3, '/attn/shared_kv'), layer(3, '/attn/shared_indices'), layer(3, '/attn/sparse')],
        highlight: [layer(index, windowNode(mode)), layer(index, '/attn/shared_kv'), ...(index === 24
          ? [layer(24, '/attn/index/shared_k'), layer(24, '/attn/index/top'), layer(24, '/attn/index/positions')]
          : [layer(3, '/attn/shared_indices')])],
        trace: true,
        note: (index === 24
          ? 'L24 读 L20 的压缩主 KV 和 Indexer K，使用本层 Query 重算 Top-K。'
          : 'L3 读 L2 的压缩主 KV，直接复用 L2 的 Top-K。') +
          (mode === 'decode' ? '本层滑窗写入环形缓存。' : '本层滑窗读取当前块的 KV。'),
        evidence: [layer(index, '/attn/shared_kv'), ...(index === 24
          ? [layer(24, '/attn/index/shared_k'), layer(24, '/attn/index/top')]
          : [layer(3, '/attn/shared_indices')])],
      }),
    }))},
    {title: 'MoE', choices: [{label: 'L24', view: () => ({
      layer: 24,
      open: [layer(24, '/moe'), layer(24, '/moe/gate')],
      focus: [layer(24, '/moe')],
      highlight: [layer(24, '/moe/gate/top'), layer(24, '/moe/experts'), layer(24, '/moe/shared'), layer(24, '/moe/join')],
      note: '每个 token 从 384 个路由专家中选 6 个，汇总后与 1 个共享专家相加。图中 EP8 和六条高亮路径为配置示例。',
      expertPool: true,
    })}]},
    {title: '输入与记忆', choices: [
      {label: 'Vision', view: () => ({
        layer: 14, open: ['v41/vision'],
        focus: ['v41/vision', 'v41/merge'],
        highlight: ['v41/vision/patch', 'v41/vision/blocks', 'v41/vision/align', 'v41/merge'],
        note: '图像经 Patch Projection、ViT 和 Aligner，映射到主干宽度后汇入输入序列。',
      })},
      ...[1, 14].map(index => ({label: 'Engram · L' + index, view: () => ({
        layer: index, open: [layer(index, '/engram')],
        focus: [layer(index, '/engram'), layer(index, '/input')],
        highlight: [layer(index, '/engram/lookup'), layer(index, '/engram/gate'), layer(index, '/engram/add')],
        note: 'Engram 读取 n‑gram 查表结果，通过门控在 L' + index + ' 注入主干。本模型也在另一处 Engram 层使用同类结构。',
      })})),
    ]},
    {title: '输出与 DSpark', initialChoice: 1, choices: [
      {label: 'LM Head', view: () => ({
        layer: 39, focus: ['v41/collapse', 'v41/norm', 'v41/head', 'v41/output'],
        highlight: ['v41/collapse', 'v41/head', 'v41/logits', 'v41/sample'],
        note: '主干最后经 HC 收拢、RMSNorm、LM Head 和采样，得到输出 token。',
      })},
      {label: 'DSpark', view: () => ({
        layer: 39, open: ['v41/dspark'],
        focus: ['v41/main_hidden', 'v41/dspark'],
        highlight: ['v41/main_hidden', 'v41/dspark/project', 'v41/dspark/head', 'v41/dspark/result'],
        note: 'Decode 时，L37–39 的特征进入三个 DSpark Block，一次得到五个位置的基础 logits。Markov Head 依次采样；解码引擎结合置信度和吞吐选择送验长度，由目标模型验证前缀。',
      })},
    ]},
  ];
  global.DeepSeekArchitectureStages = stages;
})(typeof window === 'undefined' ? globalThis : window);
