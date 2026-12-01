/* Product-specific titles, navigation and root layout; graph facts remain in each asset. */
(function (global) {
  'use strict';
  const v41 = {
    id: 'v41',
    title: 'DeepSeek V4.1',
    version: 'Flash · 1017',
    backbone: 'v41/backbone',
    layerPrefix: 'v41/layer/',
    layerId: index => 'v41/layer/' + index,
    alwaysOpen: ['v41/vision', 'v41/backbone', 'view/encoder', 'view/decoder'],
    nodeLabel(n) {
      const match = n.id.match(/^v41\/layer\/(\d+)(\/attn)?$/);
      if (!match) return;
      if (!match[2]) return (Number(match[1]) < 20 ? 'Causal Encoder' : 'Decoder') + ' Layer · L' + match[1];
      const a = n.attrs;
      return 'Attention · ' + (a.compress_ratio ? 'CSA2 · r' + a.compress_ratio + ' · ' + (a.kv_source ? 'Full' : a.index_source ? 'Reindex' : 'Reuse') : 'SWA');
    },
    backboneLabel: index => index < 20 ? 'Causal Encoder' : 'Decoder',
    layerOption(index) {
      return 'L' + index + ([1,14].includes(index) ? ' · Engram' : '') + ([2,8,14,20].includes(index) ? ' · KV 源' : [24,28,32,36].includes(index) ? ' · 索引源' : '');
    },
    scopes: [
      {id:'vision', label:'视觉编码器', node:()=>'v41/vision'},
      {id:'engram', label:'Engram', node:i=>'v41/layer/'+i+'/engram', layer:i=>[1,14].includes(i)?i:14},
      {id:'dspark', label:'DSpark', node:()=>'v41/dspark'},
    ],
    summary(data, layer) {
      const ratio = data.metadata.config.compress_ratios[layer];
      return 'L' + layer + ' · ' + (ratio ? '压缩比 ' + ratio : '窗口注意力') + ' · 40 主干层 / 32 层 ViT / 3 阶段 DSpark';
    },
    analysisHref: '../../../../../reports/llm-compute/deepseek-v41-architecture/index.html',
    residualLabel: 'Mix B · 4→4',
    placeRoots({boxes,place,backbone,H,W,GAP}) {
      const vision=boxes.get('v41/vision');
      const axis=vision.width+240+backbone.flowX,visionAxis=vision.flowX+80;
      place('v41/images',visionAxis,80);place('v41/vision',visionAxis,80+H+GAP);
      place('v41/tokens',axis,80);place('v41/embed',axis,80+H+GAP);
      place('v41/embed_weight',axis+W/2+GAP+boxes.get('v41/embed_weight').width/2,80+H+GAP);
      place('v41/hash',axis+W/2+GAP+boxes.get('v41/hash').width/2,80);
      place('v41/merge',axis,80+2*(H+GAP));place('v41/expand',axis,80+3*(H+GAP));
      place('v41/identity',axis+W/2+GAP+boxes.get('v41/identity').width/2,80+3*(H+GAP));
      let y=80+4*(H+GAP);place('v41/backbone',axis,y);y+=backbone.height+GAP;
      for(const id of ['v41/collapse','v41/norm','v41/head','v41/logits','v41/sample','v41/output']){place(id,axis,y);if(id==='v41/head')place('v41/head_weight',axis+W/2+GAP+boxes.get('v41/head_weight').width/2,y);y+=boxes.get(id).height+GAP;}
      const side=axis+backbone.width-backbone.flowX+160+boxes.get('v41/dspark').flowX;
      place('v41/main_hidden',side,80+4*(H+GAP));place('v41/dspark',side,80+5*(H+GAP));
      return {references:['v41/vision','v41/images'],visionAxis,visionHeight:vision.height};
    },
  };
  const pangu = {
    id: 'pangu',
    title: 'OpenPanGu V2',
    version: '92B · 配置样本',
    backbone: 'pangu/backbone',
    layerPrefix: 'pangu/layer/',
    layerId: index => 'pangu/layer/' + index,
    alwaysOpen: ['pangu/backbone'],
    foldLayerRanges: true,
    fitOnOpen: 'overview',
    nodeLabel: n => n.displayLabel,
    layerOption: (index, data) => 'L' + index + ' · ' + data.metadata.layerKinds[index].join(' / '),
    scopes: [
      {id:'attention', label:'当前层 · Attention', fitHeight:true, node:i=>'pangu/layer/'+i+'/attention'},
      {id:'ffn', label:'当前层 · FFN', fitHeight:true, node:i=>'pangu/layer/'+i+'/ffn'},
      {id:'mtp', label:'MTP 预测分支', node:()=>'pangu/mtp'},
    ],
    summary(data, layer) {
      return this.layerOption(layer, data) + ' · ' + data.metadata.layerIds.length + ' 主干层 / ' + data.metadata.config.num_nextn_predict_layers + ' 个 MTP 预测层';
    },
    legend: [
      '输入 → Embedding → 主干 → LM Head → Logits。选择主干层查看 Attention 和 FFN。',
      'L0–L1 使用 Dense FFN，L2 起使用 MoE。DSA／SWA 及 Block Post Norm 按配置选层。',
      'mHC 旁路连接残差与 HC Post。点击节点核对源码，融合与调度条件见 Inspector。',
      'MTP 为单独的推测解码分支。此图依据仓库中的 92B 测试配置与实现源码。',
    ],
    validationHref: '../../../../model-architecture-pangu/model_architecture_validation.md',
    residualLabel: 'mHC 残差流',
    placeRoots({boxes,place,backbone,GAP}) {
      const axis = backbone.flowX + 80;
      let top = 60;
      for (const key of ['tokens','embed','expand','backbone','collapse','norm','head','logits']) {
        const id = 'pangu/' + key;
        place(id, axis, top);
        if (key === 'embed' || key === 'head') {
          const parameter = id + '_weight';
          place(parameter, axis + boxes.get(id).width / 2 + GAP + boxes.get(parameter).width / 2, top);
        }
        if (key === 'backbone') {
          const branch = boxes.get('pangu/mtp');
          place('pangu/mtp', axis + backbone.width - backbone.flowX + GAP * 2 + branch.flowX, top + 64);
        }
        top += boxes.get(id).height + GAP * .7;
      }
    },
  };
  const qwen = {
    id: 'qwen',
    title: 'Qwen3-14B',
    version: 'Dense · GQA',
    backbone: 'qwen/backbone',
    layerPrefix: 'qwen/layer/',
    layerId: index => 'qwen/layer/' + index,
    alwaysOpen: ['qwen/backbone'],
    foldLayerRanges: true,
    fitOnOpen: 'overview',
    fitLayerHeight: true,
    nodeLabel: n => n.kind === 'module' && n.attrs.layer_index !== undefined
      ? 'Decoder Layer · L' + n.attrs.layer_index : n.displayLabel,
    layerOption: index => 'L' + index,
    scopes: [
      {id:'attention', label:'当前层 · Attention', node:i=>'qwen/layer/'+i+'/attn'},
      {id:'ffn', label:'当前层 · SwiGLU', fitHeight:true, node:i=>'qwen/layer/'+i+'/mlp'},
    ],
    summary(data, layer) {
      const {num_attention_heads:q, num_key_value_heads:kv, head_dim:d, num_hidden_layers:count} = data.metadata.config;
      return 'L' + layer + ' · ' + count + ' 层 · GQA ' + q + 'Q / ' + kv + 'KV · D ' + d + ' · Dense SwiGLU';
    },
    legend: [
      'Token IDs → Embedding → 40 层 Decoder → Final RMSNorm → LM Head → Logits。',
      '选择主干层后可展开 GQA 和 SwiGLU。两条残差旁路分别跨越 Attention 和 FFN。',
      'Attention 内部按 eager 路径展开。KV Cache 按层更新，实际注意力后端取决于运行配置。',
      '点选节点核对源码和张量。B 为批次，T 为当前序列长度，S 为参与注意力的 KV 序列长度。',
    ],
    residualLegend: '加重连线表示残差旁路。圆形 + 表示逐元素相加。悬停查看关联节点与连线。',
    validationHref: '../../../../model-architecture-qwen3-14b/model_architecture_validation.md',
    residualLabel: 'Residual',
    placeRoots({boxes,place,backbone,GAP}) {
      const axis = backbone.flowX + 80;
      let top = 60;
      for (const key of ['tokens','embed','backbone','norm','head','logits']) {
        const id = 'qwen/' + key;
        const box = boxes.get(id);
        place(id, axis, top);
        const weight = boxes.get(id + '_weight');
        if (weight) place(id + '_weight', axis + box.width / 2 + GAP + weight.width / 2, top);
        top += box.height + GAP * .7;
      }
    },
  };
  global.PtoArchitectureModels = {v41, pangu, qwen};
})(window);
