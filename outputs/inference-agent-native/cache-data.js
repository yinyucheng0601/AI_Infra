window.cacheEvidence = {
  source: 'https://github.com/hw-native-sys/pypto-serving/pull/319',
  origin: 'PR #319 · Device qualification',
  scopes: [
    {id: 'ordinary', label: '普通 Serving', topology: 'DP4 × TP4'},
    {id: 'disaggregated', label: '异构 P/D', topology: 'P DP4 × TP4 → D DP16 × TP1 · LM-head TP4'}
  ],
  revisions: [
    {id: '294edc3', label: '自然回收验证', restores: true,
     runs: {
       ordinary: {responses: 67, cancels: 1, recovery: '报告自然 HBM 回收后的 DDR KV / State 恢复。'},
       disaggregated: {responses: 140, cancels: 3, recovery: '报告 P、D 各自执行 DDR LOAD。共享 LOAD 取消期间，四个 TP owner 的 native copy 正在执行，存活请求完成。'}
     }},
    {id: '257f84c', label: '后续设备复测', restores: false,
     runs: {
       ordinary: {responses: 45, cancels: 1, recovery: '报告 DDR STORE 与 LRU，本轮未发生 LOAD。'},
       disaggregated: {responses: 47, cancels: 1, recovery: '报告真实交接容量拒绝和释放后的重试，本轮未发生 LOAD。'}
     }}
  ]
};
