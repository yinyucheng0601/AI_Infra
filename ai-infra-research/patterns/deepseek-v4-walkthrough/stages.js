(function (root) {
  'use strict';
  const layers = [4, 3, 2, 0];
  const isCSA = layer => layer >= 2 && layer % 2 === 0;
  const variants = (title, describe, extra = {}) => ({
    title, choiceGroup: 'block', ...extra,
    choices: layers.map(layer => ({
      label: 'L' + layer + ' · ' + (isCSA(layer) ? 'CSA' : 'HCA'),
      view: mode => ({layer, mode, expertPool: !!extra.expertPool, note: describe(layer, mode)}),
    })),
  });
  root.DeepSeekArchitectureStages = [
    {title:'模型架构', choices:[
      {label:'双子层', view:() => ({layer:4, note:'沿一个 token 向下看。Attention 和 MoE 各自读入四路残差，完成计算后写回四路，每路宽度为 7168。'})},
      {label:'整网', view:() => ({overview:true, layer:4, note:'61 个主干 Block 使用同一种双子层骨架。L0–2 通过 Token ID 选专家，L3–60 通过门控分数选专家。MTP 另有一个预测层。'})},
    ]},
    {title:'四路残差', choices:[{label:'mHC',view:() => ({layer:4,
      note:'每个子层根据自己的输入计算三组系数。Pre 把四路读成一路；Post 将子层输出写回，与 4×4 矩阵混合后的残差相加。'})}]},
    variants('混合注意力', l => 'L'+l+' 使用 '+(isCSA(l)?'CSA，每 4 个位置新增一条压缩历史，Indexer 选择可见条目。':'HCA，每 128 个位置新增一条压缩历史，读取全部因果可见条目。')+'两者都保留最近 128 个位置，并与压缩历史共用一次注意力计算。'),
    variants('KV 压缩', (l,mode) => (mode==='decode'?'Decode 逐 token 更新滑窗环。':'Prefill 直接读取当前块 KV，并保存最近窗口。')+(isCSA(l)?'C4A 每满 4 个位置写一条主 KV；门控池化可同时取前后两组，共 8 个位置。':'C128A 每满 128 个位置，对该组做门控池化并写入一条主 KV。'),{phase:true}),
    variants('历史选择', (l,mode) => isCSA(l)?'Indexer 用 64 个 128 维查询头给独立的索引缓存打分。最多选 1024 个压缩位置，再用这些位置读取 512 维主 KV。'+(mode==='prefill'?'Prefill 按查询位置屏蔽未来组。':'Decode 只对已经完成的组打分。'):'HCA 根据组号直接生成因果可见的历史位置，与滑窗位置合并后送入 MQA。这个分支无需学习式 Indexer。',{phase:true}),
    variants('专家路由', l => (l<3?'L'+l+' 用 Token ID 查表取 6 个专家编号。':'L'+l+' 用加偏置的门控分数选出 6 个专家。')+'两种路由都用原始分数计算权重，再加上共享专家的输出。图中 8 组及高亮专家为一个分组示例。',{expertPool:true}),
    {title:'输出与 MTP',choices:[
      {label:'LM Head',view:() => ({layer:60,note:'L60 输出四路隐藏态。HC Head 学习如何收拢四路，再经 RMSNorm 和词表投影，得到最后位置的 129280 维 logits。'})},
      {label:'MTP',view:() => ({layer:61,mtp:true,note:'MTP 接收主干隐藏态与输入 token 的嵌入。两者分别归一化、投影后相加，再经过自己的滑窗 Block 和共享词表头。主干 forward 可以独立返回 logits。'})},
    ]},
  ];
})(window);
