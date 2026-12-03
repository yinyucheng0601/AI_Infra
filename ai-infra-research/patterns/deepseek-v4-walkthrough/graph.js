// Projection of the Pro diagram. Folded branches and their expanded groups share an ID.
(function (root) {
  'use strict';
  const revision='b5968e9190ef611bbf34a7229255be88a0e937c1';
  const model='https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro/blob/'+revision+'/';
  const lines={backbone:769,emb:803,block:688,mixes:673,post:683,attention:436,q:489,window:498,
    comp:279,ape:294,projection:323,grouped:337,overlap:307,buffer:303,update:344,cat:350,roll:353,update128:355,pool:342,norm:362,rope:367,quant:372,write:373,index:380,score:420,select:426,hca:269,mqa:518,out:532,
    gate:546,weights:579,expert:587,moe:609,join:640,head:703,mtp:738,fusion:759};
  function build(view) {
    const level=view.step, layer=view.attentionLayer ?? 4, L='L'+layer, csa=layer>=2 && layer%2===0;
    const nodes=[], clusters=[], edges=[], rows=[];
    const center=1600, pitch=338, opWidth=256;
    let row=-1;
    const groupSpecs=[];
    const op=(id,label,category,source,detail,lane=0,props={})=>{
      const n={id,label,kind:'op',source,detail,lane,row,width:opWidth,height:46,hideTypeLabel:true,
        presentation:{opCategory:category},selectable:true, ...props}; nodes.push(n);return id;
    };
    const next=(...args)=>{row++; rows.push({kind:'op'});return op(...args);};
    const value=(id,label,shape,source,detail,lane=0,cache=false,same=false)=>
      (same?op:next)(id,label,'',source,detail,lane,{kind:'tensor',tensorName:label,tensorDetail:shape,
        valueVariant:cache?'kv-cache':'tensor',width:cache?274:256,height:cache?38:35});
    function edge(a,b,props={}) {edges.push({id:a+'>'+b,source:a,target:b,semanticEdgeType:'activation',...props});}
    function chain(...ids){ids.slice(1).forEach((id,i)=>edge(ids[i],id));}
    function group(id,label,source,detail,draw,outer=false){
      const start=nodes.length;draw();groupSpecs.push({id,label,source,detail,members:nodes.slice(start),outer});
    }
    const streams='[B,T,4,7168]';
    const block='v4/'+L, a=block+'/attention', f=block+'/ffn', att=a+'/attn', moe=f+'/moe';
    const input=block+'/input', middle=block+'/middle', output=block+'/output';
    const comp=att+'/compress', hist=att+'/history', idx=att+'/select', win=att+'/window', q=att+'/q', mqa=att+'/mqa';
    function trunkInput(){
      value('ids','Token IDs','[B,T]','emb','词表共 129280 项。');
      next('embed','Token Embedding','embedding','emb','查词表，得到每个位置的 7168 维向量。');
      next('expand','HC Expand ×4','expand','emb','将嵌入复制到四路，作为第一个 Block 的输入。');chain('ids','embed','expand');
    }
    const compressorFocus={}, stateDetails={};
    function compressor(norm,decode){
      const id=part=>comp+'/'+part;
      const ratio=csa?4:128, width=csa?1024:512;
      const shape=(slots,dim)=>'['+slots+','+dim+']';
      const stateShape=shape(csa?8:128,width), effective=shape(csa?8:128,512);
      const projection=next(id('kv-proj'),'KV Projection','linear','projection','每个 token 的 7168 维输入投影到 '+width+' 个 KV 通道。',-1);
      const gate=op(id('gate-proj'),'Gate Projection','linear','projection','同一输入经独立权重投影，得到每通道的池化分数。');
      const ape=op(id('ape'),'APE · ['+ratio+','+width+']','embedding','ape','可学习的组内位置偏置。当前 token 使用组内位置对应的一行。',1,{kind:'parameter'});
      const add=next(id('ape-add'),'Gate + APE','mix',decode?'update':'grouped','在池化之前，将组内位置偏置加到 Gate 分数上。',0,{residualVariant:'add',width:38,height:38});
      edge(norm,projection);chain(norm,gate,add);edge(ape,add,{semanticEdgeType:'parameter'});
      const updateSource=decode?(csa?'update':'update128'):'grouped';
      const slot=decode?next(id('slot'),csa?'Slot · 4 + pos % 4':'Slot · pos % 128','reshape',updateSource,
        'Decode 当前 token 的写入槽位。KV 与分数同步写入各自缓冲区。',1):null;
      const kvInput=value(id('kv-state'),decode?'kv_state':'KV groups',decode?stateShape:shape(ratio,width),updateSource,
        decode?'每个 batch 项的 FP32 缓冲区。写入槽 '+(csa?'4 + pos % 4。':'pos % 128。'):'完整输入组直接参与批量池化；尾部未满组的 KV 保存给 Decode。',-1);
      const scoreInput=value(id('score-state'),decode?'score_state':'Score groups',decode?stateShape:shape(ratio,width),updateSource,
        decode?'与 KV 同槽写入 Gate + APE，未填分数初始化为负无穷。':'完整组的 Gate 分数加上 APE。未满组的分数随 KV 保留。',0,false,true);
      edge(projection,kvInput);edge(add,scoreInput);
      if(slot){edge(slot,kvInput,{semanticEdgeType:'control'});edge(slot,scoreInput,{semanticEdgeType:'control'});}
      const display=V4CompressorState.describe(csa,decode,view.step===3 && !view.overview);
      const state=next(id('state-layout'),display.label,'reshape',display.source,display.detail,-.5,
        {width:display.width,height:display.height,stateDiagram:display});
      rows[row].diagramHeight=display.height;
      for(const [key,detail] of Object.entries(display.parts))stateDetails[state+'/'+key]=detail;
      edge(kvInput,state);edge(scoreInput,state);
      const kv=value(id('kv-window'),'KV window',effective,display.source,'送入池化的 KV 位置与通道。',-1);
      const score=value(id('score-window'),'Score window',effective,display.source,'每通道独立地在这些位置上归一化。',0,false,true);
      edge(state,kv);edge(state,score);
      compressorFocus.state=[kvInput,scoreInput,state,kv,score];
      const soft=next(id('softmax'),'Softmax · positions','softmax',decode?(csa?'cat':'update128'):'pool',
        '每个通道独立地在 '+(csa?8:128)+' 个位置上归一化分数。');
      const mul=next(id('multiply'),'KV × Weight','gate','pool','按位置、按通道相乘。',-1);
      const sum=next(id('sum'),'Sum · positions','reduce','pool','沿位置求和，每个完整组输出一个 512 维向量。',-1);
      const rms=next(id('rms'),'RMSNorm','norm','norm','池化后沿 512 维向量做 RMSNorm。',-1);
      const rotary=next(id('rope'),'RoPE · last 64','rope','rope','使用组起始位置的相位，旋转最后 64 个通道。',-1);
      const quant=op(id('quant'),'Quant · first 448','compress','quant','对其余 448 个通道按 64 维分块做 FP8 量化模拟。');
      const entry=value(id('write'),'Compressed entry','[1,512]','write','合并同一向量的两个通道段。每完成 '+ratio+' 个位置，向本层主 KV 压缩区写入一条。',-1);
      chain(score,soft,mul,sum,rms,rotary,entry);edge(kv,mul);chain(rms,quant,entry);
      const store=next(id('store'),'Write Compressed KV','cache','write',
        decode?'满组时，将条目写到主缓存的 128 + ⌊pos / ratio⌋ 槽。':'将完整组的条目批量写入窗口区之后，保留尾部未满组的状态。',-1);
      edge(entry,store);
      compressorFocus.projection=[projection,gate,ape,add,kvInput,scoreInput];
      compressorFocus.gating=[kv,score,soft,mul,sum];
      compressorFocus.pool=[rms,rotary,quant,entry,store,hist];
    }
    function attention(norm){
      group(att,L+' · '+(csa?'CSA':'HCA'),'attention','128 个 Q 头共享一组 KV，头维度为 512。',()=>{
        next(q,'Q Down · RMSNorm','linear','q','将隐藏态投影到 1536 维，再归一化。');
        op(win+'/proj','KV Projection','linear','window','将隐藏态投影到共享的 512 维 KV。',1);
        next(q+'/up','Q Up · Norm · RoPE','rope','q','展开为 128 × 512，最后 64 维加入旋转位置编码。');
        op(win+'/norm','KV Norm · RoPE','rope','window','共享 KV 的 64 维 RoPE 分量保留位置编码，其余分量做量化模拟。',1);
        const decoding=view.mode==='decode';
        value(win,decoding?'Window KV Cache':'Window KV',decoding?'[B,128,512]':'[B,T,512]','mqa',decoding?'当前位置写入环形槽 start_pos % 128。':'直接使用本次前向的 KV，保存末尾窗口供后续 Decode 使用。',1,decoding);
        chain(norm,q,q+'/up',mqa);chain(norm,win+'/proj',win+'/norm',win,mqa);
        if(level<3) {
          next(comp,csa?'C4A Compressor':'C128A Compressor','compress','comp','KV 和门控分数投影后按组池化。',-1);edge(norm,comp);
        } else {
          group(comp,csa?'C4A · Overlap':'C128A · Gated Pool','comp','每完成一组，产生一条主 KV。',()=>compressor(norm,decoding));
        }
        value(hist,'Compressed KV',csa?'[B,⌊S/4⌋,512]':'[B,⌊S/128⌋,512]','write','已完成组的逻辑有效历史长度。S 为当前序列长度。',-1,true);
        edge(level>=3?comp+'/store':comp,hist);
        if(level<4){
          next(idx,csa?'Sparse Indexer':'Causal Group IDs',csa?'topk':'reshape',csa?'index':'hca',csa?'输出可见历史中分数最高的位置。':'按压缩比和当前位置生成所有已完成的组号。');
          if(csa){edge(norm,idx);edge(q,idx);}
        }else if(csa){
          group(idx,'Indexer · C4A','index','索引缓存独立于主 KV。这里输出的是位置编号。',()=>{
            next(idx+'/q','Index Q · RoPE · Rotate','rope','index','由同一 1536 维查询中间值产生 64 个 128 维索引头。');
            op(idx+'/compress','Index C4A Compressor','compress','index','从子层输入生成 128 维索引键，旋转并量化。',1);
            value(idx+'/k','Indexer K','[B,⌊S/4⌋,128]','index','仅用于计算检索分数。',1,true);
            next(idx+'/score','Matmul · ReLU','matmul','score','逐头计算 Query 与每个压缩索引键的匹配分数。');
            op(idx+'/weights','Head Weights','linear','score','根据本位置隐藏态生成 64 个头权重。',1);
            next(idx+'/sum','Head-Weighted Sum','reduce','score','对非负分数加权并合并各索引头。');
            next(idx+'/top','Causal Top‑1024','topk','select','从可见条目中最多取 1024 个位置。');
            chain(q,idx+'/q',idx+'/score',idx+'/sum',idx+'/top');chain(norm,idx+'/compress',idx+'/k',idx+'/score');chain(norm,idx+'/weights',idx+'/sum');
          });
        }else{
          group(idx,'HCA · 历史位置','hca','每个查询可以看到当时已完成的全部压缩组。',()=>{
            next(idx+'/count','Completed Groups','reshape','hca','到当前位置为止的完整组数为 ⌊S/128⌋。');
            next(idx+'/ids','Causal Group IDs','reshape','hca','为完成的组生成缓存位置，Prefill 按查询应用因果掩码。');edge(idx+'/count',idx+'/ids');
          });
        }
        next(att+'/gather','Select Compressed KV','topk','attention','读取选中历史位置的共享 KV。实际内核通过位置索引访问缓存。');
        edge(level<4?idx:csa?idx+'/top':idx+'/ids',att+'/gather');chain(hist,att+'/gather',mqa);
        next(mqa,'MQA · Sliding + History','attention','mqa','128 个查询头读取同一个 KV 头。窗口位置和压缩位置参与同一次带 attention sink 的归一化。');
        next(att+'/out','Inverse RoPE · O Projection','linear','out','反向 RoPE 后做 16 组低秩输出投影，每组秩 1024，再恢复 7168 维。');edge(mqa,att+'/out');
      });return att+'/out';
    }
    function experts(norm){
      group(moe,L+' · MoE','moe','每个 token 激活 6 个路由专家和一个共享专家。',()=>{
        const score=next(moe+'/scores','Linear · SqrtSoftplus','linear','gate','从隐藏态算出 384 个原始分数。选择时的偏置不参与权重计算。');
        let ids;
        if(layer<3){
          const token=value(moe+'/token','Token ID','[B,T]','gate','当前输入词元的编号。',1,false,true);
          ids=next(moe+'/ids','Token ID → Expert IDs','embedding','gate','通过冻结的 tid2eid 表选出六个专家编号。',1);
          edge(token,ids);if(level>=6)edge('ids',token);
        }else{
          ids=next(moe+'/ids','Bias · Top‑6 IDs','topk','gate','在原始分数上加专家偏置，取最高的 6 个编号。');
          edge(score,ids);
        }
        const weights=next(moe+'/weights','Gather · Normalize ×2.5','gate','weights','按这六个编号取回原始分数，归一化后乘路由系数 2.5。');
        chain(norm,score,weights);edge(ids,weights);
        const pool=next(moe+'/experts','Routed Experts','router','expert','每个专家执行 Gate、Up、SwiGLU、Down，宽度 7168 → 3072 → 7168。',0,
          {atlasMoe:true,width:DeepSeekAtlasMoe.width,height:DeepSeekAtlasMoe.height,
           expertConfig:{hidden:7168,intermediate:3072,hash:layer<3,base:moe+'/'}});rows[row].kind='moe';
        op(moe+'/shared','Shared Expert','activation','expert','共享专家对每个 token 执行同一套 SwiGLU FFN。',0,{sharedBranch:true});
        next(moe+'/join','Expert Sum','reduce','join','六个路由专家的加权和与共享专家输出逐元素相加。',0,{residualVariant:'add',width:38,height:38});
        chain(weights,pool,moe+'/join');edge(norm,pool);chain(norm,moe+'/shared',moe+'/join');
      });return moe+'/join';
    }
    function sublayer(s,operator,subInput,subOutput,isAtt){
      group(s,L+' · '+(isAtt?'Attention':'FFN')+' 子层','block','独立执行 HC Pre、子层计算及 HC Post。',()=>{
        if(level>=1){
          next(s+'/mixes','HC Mixes / Sinkhorn','mix','mixes','本子层由输入生成 pre[4]、post[4]、comb[4,4]。Sinkhorn 约束 comb；pre 用于当前子层读入。');
          edge(subInput,s+'/mixes');edge(s+'/mixes',s+'/pre');
          edge(s+'/mixes',s+'/post',{semanticEdgeType:'control'});
        }
        next(s+'/pre','HC Pre','mix','mixes','按当前子层的四个 pre 系数，将四路合为一个 7168 维输入。');
        next(s+'/norm','RMSNorm','norm','block','分别使用 Attention 或 FFN 子层的归一化权重。');chain(subInput,s+'/pre',s+'/norm');
        let end;
        if(isAtt && level>=2)end=attention(s+'/norm');
        else if(!isAtt && level>=5)end=experts(s+'/norm');
        else {end=next(operator,isAtt?'Attention':'MoE',isAtt?'attention':'router',isAtt?'attention':'moe',isAtt?'滑窗与本层的压缩历史共同参与注意力。':'384 个路由专家，每个 token 选 6 个，另有 1 个共享专家。');edge(s+'/norm',end);}
        next(s+'/post','HC Post','mix','post','按 post 分配子层输出，并与 comb 混合后的四路残差相加。',0,{residualVariant:'hc-merge',width:38,height:38});
        chain(end,s+'/post',subOutput);edge(subInput,s+'/post',{semanticEdgeType:'residual',residualScope:s});
      },true);
    }
    const head=()=>{
      next('head/hc','HC Head · 4 → 1','mix','head','根据最后主干隐藏态计算四个读出权重。');
      next('head/norm','RMSNorm','norm','head','收拢四路后对隐藏维做归一化。');
      next('head/lm','LM Head','linear','head','最后位置的隐藏向量投影到 129280 词表。');
      value('logits','Logits','[B,129280]','head','普通 Transformer.forward 的输出。');chain('head/hc','head/norm','head/lm','logits');
    };
    if(view.overview){
      trunkInput();
      next('hash','L0–2 · Hash MoE','router','gate','HCA、HCA、CSA。专家编号来自 token ID 查表。');
      next('learned','L3–60 · Learned MoE','router','gate','奇数层 HCA，偶数层 CSA。按门控分数选专家。');head();chain('expand','hash','learned','head/hc');
      op('mtp','MTP ×1 · SWA','attention','mtp','另接主干隐藏态和输入 token 嵌入。',1);edge('learned','mtp');edge('embed','mtp');
    }else{
      if(level>=6){trunkInput();if(layer>0){next('prior','Blocks · L0–'+(layer-1),'attention','backbone','代表层之前的主干 Block。');chain('expand','prior',input);}else edge('expand',input);}
      value(input,'X · '+L,streams,'block','进入 Attention 的四路残差。');
      sublayer(a,att,input,middle,true);
      value(middle,'Y · '+L,streams,'post','Attention 写回后的四路残差，直接作为 FFN 输入。');
      sublayer(f,moe,middle,output,false);
      value(output,'Z · '+L,streams,'post','FFN 写回后的四路残差，传给下一层。');
      if(level>=6){
        next('later','Blocks · L'+(layer+1)+'–60','attention','backbone','余下主干层依序更新四路残差。');
        value('last','L60 Hidden',streams,'backbone','最后主干隐藏态，同时可供 MTP 使用。');chain(output,'later','last','head/hc');head();
        group('mtp','MTP · L61','mtp','单独调用的多 token 预测模块，compress_ratio 为 0。',()=>{
          value('mtp/ids','MTP Input IDs','[B,T]','mtp','调用方提供给 MTP 的输入 token。',1);
          next('mtp/embed','Shared Embedding','embedding','mtp','与主干共享嵌入参数。',1);
          next('mtp/e','E Norm · Projection','linear','fusion','嵌入经独立 RMSNorm 和投影，广播到四路。',1);
          op('mtp/h','H Norm · Projection','linear','fusion','分别处理主干的四路隐藏态。');
          next('mtp/add','Fuse E + H','mix','fusion','将投影后的嵌入加入主干隐藏态。',1,{residualVariant:'add',width:38,height:38});
          next('mtp/block','MTP Block · SWA','attention','mtp','第 62 个压缩配置为 0。这里使用纯滑窗 Attention 和独立 MoE。',1);
          next('mtp/head','HC Head · Shared LM Head','linear','fusion','MTP 使用自己的 HC 读出与 RMSNorm，共享主干词表投影。',1);
          value('mtp/logits','MTP Logits','[B,129280]','fusion','MTPBlock.forward 的预测输出。',1);
          chain('mtp/ids','mtp/embed','mtp/e','mtp/add','mtp/block','mtp/head','mtp/logits');chain('last','mtp/h','mtp/add');
        });
      }
    }
    const byId=new Map(nodes.map(n=>[n.id,n]));
    const ratio=csa?4:128, decode=view.mode==='decode';
    function figure(id,kind,options={}){
      const n=byId.get(id);
      if(n)V4OperationDetails.bind(n,kind,{ratio,decode,...options},rows);
    }
    figure('hash','family',{first:0,last:2});
    figure('learned','family',{first:3,last:60});
    for(const sub of [a,f])figure(sub+'/mixes','mixes');
    figure(q+'/up','query');figure(mqa,'attention');
    figure(comp+'/kv-proj','projection');figure(comp+'/gate-proj','projection',{gate:true});
    figure(comp+'/ape-add','bias');figure(comp+'/store','write');figure(comp+'/sum','pool');figure(comp+'/rms','channels');
    figure(idx+'/sum','indexScore');figure(idx+'/top','selection');figure(idx+'/ids','selection');
    figure(moe+'/shared','expert');figure('head/hc','readout');figure('head/lm','vocab');
    figure('mtp/add','fusion');
    const height=layoutTrainingRows(rows,{opWidth,startY:72,gap:29,expertLayout:DeepSeekAtlasMoe.layout});
    for(const n of nodes){n.x=center+n.lane*pitch+(n.sharedBranch?DeepSeekAtlasMoe.width/2+170:0);n.y=rows[n.row].cy;}
    for(const g of groupSpecs){
      const left=Math.min(...g.members.map(n=>n.x-n.width/2)),right=Math.max(...g.members.map(n=>n.x+n.width/2));
      const pad=g.outer?120:28, top=g.members[0].y-g.members[0].height/2-(g.outer?42:25);
      const bottom=Math.max(...g.members.map(n=>n.y+n.height/2));
      clusters.push({...g,x:left-pad,y:top,width:right-left+2*pad,height:bottom-top+(g.outer?22:12),
        parent:null,children:[],nodes:g.members.map(n=>n.id),selectable:true,collapsible:false});
    }
    clusters.sort((x,y)=>y.height-x.height);
    const standardFocus=[
      [a,f,input,output],[a,f,input,output],[att],[comp,hist],[idx,hist,att+'/gather',mqa],
      [moe],view.mtp?['mtp']:['last','head/hc','logits'],
    ][level];
    const options=[
      [],
      [['coeff','混合系数',[a+'/mixes',a+'/pre']]],
      [['qkv','Query 与 KV',[q,q+'/up',win+'/proj',win+'/norm',win]],['mqa','窗口与历史',[att+'/gather',mqa,att+'/out']]],
      [['projection','输入投影',compressorFocus.projection],['state','状态更新',compressorFocus.state],
       ['gating','门控池化',compressorFocus.gating],['pool','池化写回',compressorFocus.pool]],
      [['indices',csa?'索引打分':'因果组号',csa?[idx+'/score',idx+'/sum',idx+'/top']:[idx+'/count',idx+'/ids',att+'/gather']]],
      [['routing','专家选择',[moe+'/scores',moe+'/ids',moe+'/weights']],['ffn','共享专家 FFN',[moe+'/shared']]],
      [view.mtp?['fusion','嵌入融合',['mtp/e','mtp/h','mtp/add']]:['vocab','词表读出',['head/hc','head/norm','head/lm','logits']]],
    ][level];
    const lenses=view.overview?[]:options;
    let focus=lenses.find(([key])=>key===view.compressorView)?.[2] || standardFocus;
    if(view.overview)focus=nodes.map(n=>n.id);
    const graph={nodes,clusters,edges,width:Math.max(...nodes.map(n=>n.x+n.width/2))+170,height,
      metadata:{layer,stateDetails,lenses,ariaLabel:'DeepSeek V4 Pro 渐进架构图',focus,bundleOffsets:[-4.2,-1.4,1.4,4.2]}};
    DeepSeekProgression.route(graph);
    return graph;
  }
  root.V4ProGraph={build,model,lines};
})(window);
