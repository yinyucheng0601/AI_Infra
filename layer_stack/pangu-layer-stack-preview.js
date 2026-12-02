(()=>{
'use strict';
const NS='http://www.w3.org/2000/svg';
// Foreshorten the horizontal basis for perceptually narrower matrix cells.
let projectionX=.72,projectionY=.46*projectionX;
const planeWidth=340,planeHeight=380;
const layerStepX=40,layerSpan=48*layerStepX;
let layerStepY=12;
// Calibrate to the unlifted matrix geometry, not the SVG element or side panels.
// Freeze this frame across hover, selection and inspector transitions.
const modelBounds={left:170,right:170+layerSpan+planeWidth*projectionX,top:365-48*layerStepY,bottom:365+planeWidth*projectionY+planeHeight};
const modelCenter={x:(modelBounds.left+modelBounds.right)/2,y:(modelBounds.top+modelBounds.bottom)/2};
document.getElementById('scene').setAttribute('viewBox',`${modelCenter.x-1590} ${modelCenter.y-774} 3180 1548`);
const planes=document.getElementById('planes'),annotation=document.getElementById('annotation'),nav=document.getElementById('layer-list');
const atlasInitial=LayerAtlasSelection.initial(location.search,49);
let observation='query';
let mbCompleted=0,weightUpdated=false,mbRow=0;
let mbPlaying=false,mbFrame=0,mbElapsed=0,mbStarted=0,mbCursor=-1;
let lossHolding=false;
const demoLosses=[2.438,2.391,2.417,2.362],lossHoldMs=300;
const mbTickMs=32,mbTotalTicks=4*2*49,mbFinishMs=14244;
let stepDemo=true;
const stepTensorCache=new Map();
const mbFactors=[.7,.9,1.1,1.3],demoLearningRate=.01;
let selected=0,mode='activation',scenario='propagation',showAnomaly=true;const layers=[],buttons=[],cells=[],groups=[],labels=[],bars=[],textures=[];let summaries=[],blocks=[],maximum=1,currentData=[],blockLimit=1;
const modes={weight:{name:'权重',code:'W',axes:'输出维度 × 输入维度'},gradient:{name:'参数梯度',code:'dL/dW',axes:''},activation:{name:'激活',code:'H',axes:'Token × 特征维度 · 单样本示意'}};
function el(tag,attrs={},text){const n=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n}
// Neutral grayscale shared by both matrices and RMS charts; orange-red is reserved for alerts.
const heatStops=[[0,[51,51,51]],[.25,[80,80,80]],[.5,[136,136,136]],[.75,[188,188,188]],[1,[238,238,238]]];
function shade(v){const t=Math.pow(Math.max(0,Math.min(1,v)),.8);let i=0;while(i<heatStops.length-2&&t>heatStops[i+1][0])i++;const [a,ca]=heatStops[i],[b,cb]=heatStops[i+1],f=(t-a)/(b-a);return 'rgb('+ca.map((x,j)=>Math.round(x+(cb[j]-x)*f)).join(',')+')'}

// Hover changes geometry only; selection owns the tensor inspector.
let hovered=null,focusPosition=selected,animationFrame=0,lastFrameTime=0;
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
const displayedPositions=[],sideRmsLabels=[];
const sideRmsGroup=document.getElementById('side-rms');
function position(l,focus=focusPosition){
 const x=170+l*layerStepX,y=365-l*layerStepY;
 return window.layerNeighborDock(x,y,l-focus);
}
// Test the label footprint / top-left corner against foreground parallelograms.
// Painter order is L48 ... L0, so only lower-index planes can occlude this layer.
function labelIsOccluded(l){
 const p=displayedPositions[l]??position(l);
 const samples=[[p.x-14,p.y-14],[p.x-23,p.y-14],[p.x+4,p.y+8]];
 for(let front=0;front<l;front++){
 const q=displayedPositions[front]??position(front);
 for(const [x,y] of samples){const localX=(x-q.x)/projectionX,localY=y-q.y-projectionY*localX;
 if(localX>=0&&localX<=planeWidth&&localY>=0&&localY<=planeHeight)return true;}
 }
 return false;
}
function paintGeometry(){
 for(const l of layers){const p=displayedPositions[l]??position(l),g=groups[l],label=labels[l];displayedPositions[l]=p;
 g.setAttribute('transform',`matrix(${projectionX} ${projectionY} 0 1 ${p.x} ${p.y})`);
 const preview=l===hovered;g.classList.toggle('preview',preview);
 label.setAttribute('x',p.x-8);label.setAttribute('y',p.y-8);
 const numberSize=l===selected||preview?18:13;
 label.setAttribute('font-size',numberSize);
 const side=projectionX===.035,rms=sideRmsLabels[l],ready=layerContentReady(l);
 rms.setAttribute('transform',`translate(${p.x+planeWidth*projectionX/2} ${p.y-34}) rotate(-90)`);
 rms.setAttribute('fill',l===selected?'#fff':'#aaa');
 rms.textContent=ready?g.querySelector('.layer-rms-value').textContent:'—';
 rms.style.display=side?'':'none';
 g.querySelector('.layer-rms-value').style.display=side?'none':'';
 label.setAttribute('fill',l===selected?'#ffffff':preview?'#dddddd':showAnomaly&&buttons[l].classList.contains('has-alert')?'#FD5644':'#a0a0a0');
 const occluded=labelIsOccluded(l);label.setAttribute('opacity',occluded?'.28':'1');label.classList.toggle('occluded',occluded);
 }
 updateBoundaryArrows();
}
function animateGeometry(time){
 const target=hovered??selected,dt=lastFrameTime?Math.min(40,time-lastFrameTime):16.7;lastFrameTime=time;
 const blend=1-Math.exp(-dt/(mbPlaying?12:55));let moving=false;focusPosition=target;
 // Interpolate each plane toward its own destination. Do not sweep a focus
 // index through unrelated layers when switching between distant targets.
 for(const l of layers){const dest=position(l,target),from=displayedPositions[l]??dest;
 if(reducedMotion.matches||Math.hypot(dest.x-from.x,dest.y-from.y)<.15)displayedPositions[l]=dest;
 else{displayedPositions[l]={x:from.x+(dest.x-from.x)*blend,y:from.y+(dest.y-from.y)*blend};moving=true;}}
 paintGeometry();
 if(moving)animationFrame=requestAnimationFrame(animateGeometry);
 else{animationFrame=0;lastFrameTime=0;}
}
function requestGeometry(){
 if(reducedMotion.matches){if(animationFrame)cancelAnimationFrame(animationFrame);animationFrame=0;lastFrameTime=0;focusPosition=hovered??selected;for(const l of layers)displayedPositions[l]=position(l,focusPosition);paintGeometry();return;}
 if(!animationFrame)animationFrame=requestAnimationFrame(animateGeometry);
}
function previewLayer(l){if(hovered===l)return;hovered=l;requestGeometry();if(l===null)document.getElementById('hover-preview').hidden=true}
// Only physical pointer movement selects a new hover target, so geometry moving
// underneath a stationary cursor cannot trigger a pointerenter feedback loop.
function bindDockSurface(surface){
 let lastX=null,lastY=null;
 surface.addEventListener('pointermove',e=>{
 if(e.pointerType==='touch'||(e.clientX===lastX&&e.clientY===lastY))return;
 lastX=e.clientX;lastY=e.clientY;
 const target=e.target.closest('.plane[data-layer]');
 previewLayer(target&&surface.contains(target)?Number(target.dataset.layer):null);
 });
 surface.addEventListener('pointerleave',()=>{lastX=lastY=null;previewLayer(null)});
 surface.addEventListener('pointercancel',()=>previewLayer(null));
}

for(let l=0;l<49;l++){
 const g=el('g',{'class':'plane','data-layer':l});g.append(el('rect',{x:0,y:0,width:planeWidth,height:planeHeight,fill:'#131313',stroke:'#393939','class':'outline'}));
 const rmsLabel=el('text',{'font-family':'monospace','font-size':36,fill:'#ddd','dominant-baseline':'middle','class':'side-rms-value'});sideRmsLabels.push(rmsLabel);sideRmsGroup.append(rmsLabel);
 const label=el('text',{fill:'#a0a0a0','font-size':13,'font-family':'monospace','text-anchor':'end','class':'external-layer-number'},String(l));label.dataset.layer=String(l);label.style.cursor='pointer';label.addEventListener('click',()=>choose(l));labels.push(label);
 const matrix=el('g',{'data-matrix':l});cells[l]=[];
 const texture=el('image',{x:40,y:92,width:260,height:260,'preserveAspectRatio':'none','pointer-events':'none'});matrix.append(texture);textures.push(texture);
 g.append(el('text',{x:24,y:65,fill:'#eee','font-size':36,'font-family':'monospace','class':'layer-rms-value','pointer-events':'none'},'—'));
 g.append(matrix);g.addEventListener('click',()=>choose(l));groups.push(g);layers.push(l);
 const b=document.createElement('button');b.type='button';b.dataset.layer=String(l);b.className='layer-button';const track=document.createElement('span');track.className='bar-track';track.setAttribute('aria-hidden','true');const bar=document.createElement('span');bar.className='layer-bar';const numberLabel=document.createElement('span');numberLabel.className='bar-value';bar.append(numberLabel);track.append(bar);bars.push(bar);const number=document.createElement('span');number.className='layer-number';number.textContent="L"+l;b.append(track,number);b.setAttribute('aria-label',`Layer ${l}`);b.setAttribute('aria-pressed','false');b.addEventListener('click',()=>choose(l));nav.append(b);buttons.push(b);
}
// Fixed painter order preserves the layer sequence while the dock wave moves.
for(let l=48;l>=0;l--)planes.append(groups[l]);
const guide=document.getElementById('guides');for(const[x,y]of [[100,280],[1290,280],[100,660],[1290,660]])guide.append(el('path',{d:`M${x-6},${y}h12 M${x},${y-6}v12`,stroke:'#2f2f2f','stroke-width':1}));
const propagationSource=18;
let propagationEnd=18,propagationTimer=null;
const dataSource=window.LayerAtlasData.layerDataSource;
let cache={},baseline={},limits={},propagationMeta=[];
function queryContext(){return {runId:'demo-step-1280',step:1280,microbatch:3,layerCount:49,scenario,mode}}
function setDataState(kind,message=''){
 const state=document.getElementById('data-state');state.dataset.state=kind;state.textContent=message;
 document.querySelector('main').setAttribute('aria-busy',String(kind==='loading'));
}
async function syncScenarioData(){
 setDataState('loading','正在加载采样数据…');
 try{
  const results=await Promise.all(Object.keys(modes).map(requestedMode=>dataSource.queryTensor({...queryContext(),mode:requestedMode})));
  const missing=results.find(result=>result.status==='missing');
  if(missing){currentData=[];setDataState('empty',missing.message);return false}
  for(const result of results){cache[result.context.mode]=result.layers;baseline[result.context.mode]=result.references;limits[result.context.mode]=result.limits;if(result.propagation)propagationMeta=result.propagation}
  stepTensorCache.clear();setDataState('ready','');return true;
 }catch(error){currentData=[];setDataState('error','数据加载失败，请重试');console.error(error);return false}
}
function stopPropagation(){if(propagationTimer!==null)clearInterval(propagationTimer);propagationTimer=null;document.getElementById('prop-play').textContent='播放路径'}
function propagationStatus(l){if(l<propagationSource)return '注入点之前 · 参考状态';if(l===propagationSource)return '扰动注入点';return alertCount(l)>0?'传播后触发阈值':'受到影响 · 当前未超阈值'}
function updatePropagationUI(){const active=scenario==='propagation'&&mode==='activation';document.getElementById('propagation-controls').hidden=!active;document.getElementById('path-demo').hidden=!active||stepDemo;document.getElementById('prop-step').value=propagationEnd;document.getElementById('prop-progress').textContent=`L18 → L${propagationEnd}`;const state=document.getElementById('prop-layer-state');state.hidden=scenario!=='propagation';state.textContent=active?propagationStatus(selected):'保留原有单层异常示例 · 与激活传播独立';if(active&&selected>=18){const meta=propagationMeta[selected];state.textContent+=` · 扰动 RMS ${format(meta.deltaRms)}`}}
function advancePropagation(end,follow=true){propagationEnd=Math.max(18,Math.min(48,end));if(follow){selected=propagationEnd;hovered=null}redraw()}
function referenceAt(layer,row,col){return baseline[mode][layer].stats[Math.floor(row/4)*16+Math.floor(col/4)].values[(row%4)*4+col%4]}
function referenceMax(layer){return Math.max(...baseline[mode][layer].stats.map(s=>Math.max(Math.abs(s.min),Math.abs(s.max))))}
function isAbnormal(layer,row,col){const v=sampleAtLayer(layer,row,col);return !Number.isFinite(v)||Math.abs(v)>limits[mode][layer]}
function rawAlertCount(layer){let n=0;for(let r=0;r<64;r++)for(let c=0;c<64;c++)if(isAbnormal(layer,r,c))n++;return n}
let layerAlertCounts=[];
function alertCount(layer){return layerContentReady(layer)?(layerAlertCounts[layer]??0):0}
function drawDiagnosis(){
 const count=alertCount(selected),total=layers.filter(l=>alertCount(l)>0),limit=limits[mode][selected],ref=baseline[mode][selected];
 document.getElementById('alert-summary').textContent=total.length?`! ${total.length} 个异常层`:'无采样告警';
 document.getElementById('jump-alert').disabled=!total.length;document.getElementById('jump-alert').hidden=!total.length;
 const diag=document.getElementById('diagnosis');diag.replaceChildren();diag.hidden=count===0;diag.classList.toggle('has-alert',count>0);
 const h=document.createElement('h3');h.className=count?'flag':'';h.textContent=count?`! L${selected} · ${scenario==='propagation'&&mode==='activation'?(selected===18?'注入点 · 激活异常':'传播后 · 激活异常'): {weight:'权重局部偏移',gradient:'参数梯度局部突增',activation:'激活局部突增'}[mode]}`:`L${selected} · 未触发采样规则`;diag.append(h);
 const dl=document.createElement('dl');for(const [k,v] of [['超阈值采样点',`${count} / 4096`],['当前 / 参考 RMS',format(currentData[selected].rms)+' / '+format(ref.rms)],['RMS 相对参考',(currentData[selected].rms/ref.rms).toFixed(2)+'×'],['单点绝对值阈值',format(limit)]]){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;dl.append(dt,dd)}
 if(scenario==='propagation'&&mode==='activation'){for(const [k,v] of [['扰动 RMS',format(propagationMeta[selected].deltaRms)],['本层扰动增益',propagationMeta[selected].gain.toFixed(2)+'×'],['影响的采样点',String(propagationMeta[selected].affected)]]){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;dl.append(dt,dd)}}
 const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='数值、规则与排查建议';details.append(summary,dl);const brief=document.createElement('div');brief.className='diagnosis-brief';brief.textContent=count?`${count} 个采样点超阈值 · RMS 为参考的 ${(currentData[selected].rms/ref.rms).toFixed(2)}×`:'当前采样未超出参考阈值';diag.append(brief,details);
 for(const t of ['规则：|当前值| > 3 × 参考快照的最大绝对值，或出现 NaN / Inf。前向传播的参考为同一输入、同层且未注入扰动的对照；权重、参数梯度及单层激活示例的参考为 Step 1279 模拟快照。3× 为演示阈值。',count?'已定位到橙红采样位置；悬停可对照当前值与参考值。该信号提示进一步排查，不能单独确认为梯度爆炸或损失异常。':'未触发规则只说明当前 4096 个采样点未超阈值，不等同于训练健康。',{weight:'此页 ΔW 为独立 SGD 教学模拟；真实训练需核对实际优化器状态与更新量。',gradient:'下一步：关联 loss、裁剪前后梯度范数与溢出记录，确认是局部尖峰还是持续放大。',activation:'下一步：检查对应 token / 特征、输入分布及相邻计算的激活，核对是否持续偏移。'}[mode]]){const p=document.createElement('p');p.textContent=t;details.append(p)}
}

const modeHelp={weight:'权重 RMS 表示参数的整体幅度。开发者关注其分布是否偏移、是否有少数极端参数，以及实际更新量相对权重是否过大。高值本身不是异常。',gradient:'参数梯度 RMS 表示损失对参数的整体敏感程度。开发者关注梯度相对权重是否过大、是否接近零，以及是否出现非有限值；需结合历史变化和损失判断，实际更新还取决于优化器。',activation:'激活 RMS 较大表示这些中间特征的数值幅度较大，可能是整体放大，也可能被少数极端值抬高。开发者关注幅度是否沿层放大或衰减、是否集中在少数 token 或通道，以及是否影响后续计算的数值稳定性和低精度表示。应结合分布、历史基线、梯度与损失判断；它不是 token 重要性。'};
let rawLimit=1;
function format(v){return Math.abs(v)<.001&&v!==0?v.toExponential(2):v.toFixed(4)}
const whole=document.getElementById('whole-matrix');
let selectedSample=null;
function sampleAtLayer(layer,row,col){return currentData[layer].stats[Math.floor(row/4)*16+Math.floor(col/4)].values[(row%4)*4+col%4]}
function sampleAt(row,col){return sampleAtLayer(selected,row,col)}
function sampleColor(layer,row,col){if(showAnomaly&&isAbnormal(layer,row,col))return '#FD5644';return shade(Math.abs(sampleAtLayer(layer,row,col))/blockLimit)}
const textureCache={};
function layerTexture(layer){const key=mode+':'+(stepDemo?observedMB():'static')+':'+weightUpdated+':'+scenario+':'+showAnomaly+':'+layer;if(textureCache[key])return textureCache[key];const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d');ctx.fillStyle='#111111';ctx.fillRect(0,0,512,512);for(let r=0;r<64;r++)for(let c=0;c<64;c++){ctx.fillStyle=sampleColor(layer,r,c);ctx.fillRect(c*8,r*8,7.75,7.75)}return textureCache[key]=canvas.toDataURL('image/png')}
function inspectSample(row,col){
 const active=mode==='activation',v=sampleAt(row,col),r=row*(active?512:16),c=col*(active?16:40);
 let text=`${active?'Token':'输出'} ${r} · ${active?'输出':'输入'} ${c} · ${modes[mode].code} = ${v.toPrecision(6)}`;
 if(mode==='gradient')text+=' · W = '+cache.weight[selected].stats[Math.floor(row/4)*16+Math.floor(col/4)].values[(row%4)*4+col%4].toPrecision(6);
 text+=' · 参考 = '+referenceAt(selected,row,col).toPrecision(6)+(isAbnormal(selected,row,col)?' · ! 超阈值':' · 未超阈值');document.getElementById('sample-readout').textContent=text;
}
function drawWhole(){
 whole.replaceChildren();const data=currentData[selected],active=mode==='activation',all=[];

 for(let k=0;k<64;k+=8){whole.append(el('text',{x:62+k*32+16,y:42,fill:'#aaa','font-size':22,'text-anchor':'middle'},String(k*(active?16:40))));whole.append(el('text',{x:52,y:62+k*32+20,fill:'#aaa','font-size':22,'text-anchor':'end'},String(k*(active?512:16))))}
 for(let r=0;r<64;r++)for(let c=0;c<64;c++){
 const v=sampleAt(r,c);all.push(v);const g=el('g',{'data-row':r,'data-col':c}),tone=Math.abs(v)/blockLimit;
 const rect=el('rect',{x:62+c*32,y:62+r*32,width:31,height:31,fill:sampleColor(selected,r,c)});g.append(rect);
 const label=(v>=0?'+':'')+(mode==='gradient'?v.toExponential(1):v.toFixed(3));
 g.append(el('text',{x:62+c*32+15.5,y:62+r*32+17.5,'text-anchor':'middle','font-family':'monospace','font-size':10,fill:showAnomaly&&isAbnormal(selected,r,c)?'#111111':tone<.36?'#eeeeee':'#111111','pointer-events':'none'},label));

 g.addEventListener('pointerenter',()=>inspectSample(r,c));g.addEventListener('click',()=>{selectedSample=[r,c];inspectSample(r,c)});whole.append(g);
 }
 const fields=[['采样数','4096'],['RMS',format(data.rms)],['带符号均值',format(all.reduce((a,v)=>a+v,0)/4096)],['最小 / 最大',format(Math.min(...all))+' / '+format(Math.max(...all))],['负值比例',(100*all.filter(v=>v<0).length/4096).toFixed(1)+'%']];
 if(mode==='gradient')fields.push(['梯度 RMS / 权重 RMS',(data.rms/cache.weight[selected].rms).toFixed(4)]);
 const dl=document.getElementById('whole-stats');dl.replaceChildren();for(const[k,v]of fields){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;dl.append(dt,dd)}
 if(selectedSample)inspectSample(...selectedSample);else document.getElementById('sample-readout').textContent='悬停或点击格子查看精确数值';
}
function drawDetail(){
 document.getElementById('info-location').textContent='Query 降维投影 · 全局逻辑形状';
 const active=mode==='activation';
 document.getElementById('detail-title').textContent=`Layer ${selected} / ${modes[mode].name}`;
 document.getElementById('detail-purpose').textContent={weight:'输入特征怎样参与输出计算',gradient:'对应参数怎样影响损失',activation:'这次输入计算出了什么'}[mode];
 document.getElementById('detail-title').title=document.getElementById('detail-purpose').textContent;
 document.getElementById('detail-shape').textContent=active?'32768 × 1024':'1024 × 2560';
 document.getElementById('detail-axis').textContent=active?'行 ↓ Token 位置 0–32767　列 → 输出特征 0–1023':'行 ↓ 输出特征 0–1023　列 → 输入特征 0–2559';
 rawLimit=blockLimit;drawWhole();
 document.getElementById('matrix-tip').textContent='左右使用同一组采样数据和同一数值→热力颜色映射，范围 0–'+format(blockLimit)+'。左右均呈现同一张 64×64 采样矩阵，每格以数值绝对值着色，位置、范围和颜色逐一对应。左侧经过透视缩小并受前层遮挡，右侧额外显示数字。低值为深灰，随幅度增大逐渐变为浅灰和近白；颜色表示幅度，不表示正负或异常等级。橙红覆盖表示该点超出参考阈值，白色表示选中；关闭异常显示可查看原始幅度色。色标固定为参考快照全层最大绝对值的 3 倍，避免异常拉伸色标。边框概括该层张量的 RMS，底部轨道用于定位。'+modeHelp[mode];
 document.getElementById('bar-tip').textContent='每根柱表示该层 Query 降维投影所选张量的采样 RMS，柱顶为原数值，不是百分比、最大元素值或异常分数。最高柱表示当前 49 层中该统计量最大，不代表整层所有张量，也不自动代表异常。'+modeHelp[mode];
 document.getElementById('bar-metric').textContent='Query 投影 · '+modes[mode].name+' RMS';document.getElementById('legend-metric').textContent=' · '+modes[mode].name+'绝对值';
}
// Border severity uses threshold-exceeding sample counts, never raw RMS.
function updateLayerBorder(layer){
 const g=groups[layer],outline=g.querySelector('.outline');
 const count=showAnomaly?alertCount(layer):0;
 g.classList.toggle('has-anomaly',count>0);
 outline.setAttribute('stroke',count?'#FD5644':layer===selected?'#fff':'#393939');
 const counts=layerAlertCounts.filter(n=>n>0),low=Math.min(...counts),high=Math.max(...counts);
 const severity=high>low?(count-low)/(high-low):1;
 outline.setAttribute('stroke-opacity',count?String(.16+.84*severity):'1');
}
// Activations and gradients become available independently for each microbatch.
// Weights already exist before the step and remain visible until the shared update.
function layerContentReady(layer){
 if(!stepDemo||mode==='weight')return true;
 if(mbCursor<0)return false;
 const state=stepState(mbCursor),phase=observedMB()*2+(mode==='gradient'?1:0);
 return phase<state.phase||phase===state.phase&&(state.backward?layer>=state.layer:layer<=state.layer);
}
function syncLayerContent(){
 for(const l of layers){
 const ready=layerContentReady(l),g=groups[l];
 g.querySelector('[data-matrix]').style.visibility=ready?'':'hidden';
 g.querySelector('.layer-rms-value').style.visibility=ready?'':'hidden';
 updateLayerBorder(l);
 g.dataset.computed=String(ready);
 buttons[l].classList.toggle('has-alert',showAnomaly&&ready&&alertCount(l)>0);
 }
 const total=layers.filter(l=>alertCount(l)>0).length;
 document.getElementById('alert-summary').textContent=total?`! ${total} 个异常层`:'无采样告警';
 document.getElementById('jump-alert').hidden=!total;document.getElementById('jump-alert').disabled=!total;
}
function drawMatrices(){const data=mode==='weight'?weightSnapshot():stepDemo&&mode==='gradient'?mbGradientSnapshot():cache[mode];currentData=data;summaries=data.map(d=>d.rms);blocks=data.map(d=>d.blocks);maximum=Math.max(...summaries);const blockMax=3*Math.max(...baseline[mode].flatMap(d=>d.stats.map(s=>Math.max(Math.abs(s.min),Math.abs(s.max)))));blockLimit=blockMax;rawLimit=blockMax;layerAlertCounts=layers.map(rawAlertCount);
 for(const l of layers){labels[l].textContent=String(l);groups[l].querySelector('.layer-rms-value').textContent=format(summaries[l]);textures[l].setAttribute('href',layerTexture(l));
 bars[l].querySelector('.bar-value').textContent=format(summaries[l]);bars[l].style.height=(summaries[l]/maximum*76)+'px';bars[l].style.background='var(--bar-normal)';buttons[l].setAttribute('aria-label',`Layer ${l}，${modes[mode].name} RMS ${summaries[l].toFixed(4)}`);
 }document.getElementById('rms-range').textContent=`最高 L${summaries.indexOf(maximum)} · RMS ${format(maximum)}`;
}
function redraw(){
 for(const l of layers){const on=l===selected,g=groups[l];g.classList.toggle('chosen',on);g.querySelector('.outline').setAttribute('fill',on?'#1b1b1b':'#131313');updateLayerBorder(l);buttons[l].setAttribute('aria-pressed',String(on));buttons[l].classList.toggle('has-alert',showAnomaly&&alertCount(l)>0);}
 if(!annotation.childElementCount)for(const l of layers){labels[l].setAttribute('aria-label',`Layer ${l}`);annotation.append(labels[l])}
 syncLayerContent();requestGeometry();
 document.getElementById('selected-summary').textContent=`Layer ${selected} / ${modes[mode].name}矩阵 · RMS ${format(summaries[selected])}`;
 drawDetail();drawDiagnosis();updatePropagationUI();renderObservation();syncIdentity();
}

// Structural boundaries are separate from the sampled Query projection tensors.
const flowPorts=document.getElementById('flow-ports'),flowGuides=document.getElementById('guides');
// Anchor the depth axis to each plane's bottom-right corner, with a fixed gap.
// Layer l is at x=layerStepX*l; boundary h_k lies halfway between layers k-1 and k.
const ground={x:170+planeWidth*projectionX,y:365+planeWidth*projectionY+planeHeight+50,xx:1,xy:-layerStepY/layerStepX,yx:0,yy:1};
function groundPoint(x,y){return {x:ground.x+x+ground.yx*y,y:ground.y+ground.xy*x+ground.yy*y}}
function groundTransform(x=0,y=0){const p=groundPoint(x,y);return `matrix(1 ${ground.xy} 0 1 ${p.x} ${p.y})`}
const rails=el('g',{'class':'ground-rail',transform:groundTransform()});document.getElementById('scene').append(rails);
const boundaryArrows=[];
const layerAxisMarks=[];
function groundRail(reverse){
 const y=0,g=el('g');
 g.append(el('title',{},'计算依赖方向，非执行时间轴；反向传递激活梯度，不是参数梯度'));
 g.append(el('path',{d:`M${-layerStepX/2},${y} H${layerSpan+layerStepX/2}`,fill:'none',stroke:'currentColor','stroke-width':1,opacity:.22}));
 for(let l=0;l<49;l++){
 const tick=el('path',{d:`M${l*layerStepX},-5 v10`,stroke:'#666','stroke-width':1,'pointer-events':'none'});
 const link=el('path',{fill:'none',stroke:'#999','stroke-width':1,'stroke-dasharray':'3 5','pointer-events':'none'});
 g.append(tick,link);layerAxisMarks.push({layer:l,tick,link});
 }
 for(let boundary=1;boundary<49;boundary++){
 const arrow=el('g',{'class':'boundary-arrow',role:'button',tabindex:0,'data-boundary':boundary,'data-direction':reverse?'B':'F','aria-pressed':'false'});
 const title=el('title'),halo=el('path',{'class':'boundary-halo',d:'M-4,-5 L2,0 L-4,5'}),ink=el('path',{'class':'boundary-ink',d:'M-4,-5 L2,0 L-4,5'}),hit=el('rect',{x:-9,y:-11,width:18,height:22,fill:'transparent'});
 arrow.append(title,halo,ink,hit);g.append(arrow);boundaryArrows.push({boundary,reverse,g:arrow,title,ink});
 const open=()=>{stopPropagation();selected=boundary-1;hovered=null;observation=reverse?'backward':'out';redraw()};
 arrow.addEventListener('click',open);arrow.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}});
 }
 g.append(el('text',{x:layerSpan/2,y:35,fill:'currentColor','font-size':17,'font-weight':400,'text-anchor':'middle'},reverse?'B · 反向':'F · 前向'));
 rails.append(g);return g;
}
const forwardRail=groundRail(false),backwardRail=groundRail(true);
const weightRail=el('g',{'aria-label':'Microbatch 梯度累积与权重更新示例'});rails.append(weightRail);
function weightSnapshot(){
 if(!weightUpdated)return baseline.weight;
 return baseline.weight.map((d,l)=>{
 const stats=d.stats.map((b,k)=>{const values=b.values.map((v,i)=>v-demoLearningRate*cache.gradient[l].stats[k].values[i]);return {...b,values,min:Math.min(...values),max:Math.max(...values),rms:Math.sqrt(values.reduce((sum,v)=>sum+v*v,0)/values.length)}});
 return {stats,blocks:stats.map(b=>b.rms),rms:Math.sqrt(stats.reduce((sum,b)=>sum+b.rms*b.rms,0)/stats.length)};
 });
}
// Timeline positions are pure data: F runs 0→48; B runs 48→0.
function stepState(cursor){
 const t=Math.max(0,Math.min(mbTotalTicks,cursor));
 if(t===mbTotalTicks)return {mb:3,phase:8,backward:false,layer:0,completed:4};
 const phase=Math.floor(t/49),backward=phase%2===1;
 return {mb:Math.floor(phase/2),phase,backward,layer:backward?48-t%49:t%49,completed:Math.floor(t/98)};
}
// Each microbatch has a brief loss evaluation between forward and backward.
function playbackPosition(elapsed){
 const forwardMs=49*mbTickMs,cycleMs=forwardMs*2+lossHoldMs;
 const mb=Math.floor(elapsed/cycleMs),local=elapsed-mb*cycleMs;
 if(mb>=4)return {cursor:mbTotalTicks,loss:false};
 if(local<forwardMs)return {cursor:mb*98+Math.floor(local/mbTickMs),loss:false};
 if(local<forwardMs+lossHoldMs)return {cursor:mb*98+48,loss:true};
 return {cursor:mb*98+49+Math.floor((local-forwardMs-lossHoldMs)/mbTickMs),loss:false};
}
function contributionsAt(layer){const state=stepState(mbCursor);return state.completed+(mbCursor>=0&&mbCursor<mbTotalTicks&&state.backward&&layer>=state.layer?1:0)}
function observedMB(){return !mbPlaying&&mbRow<8?Math.floor(mbRow/2):stepState(mbCursor).mb}
function mbGradientSnapshot(){
 const mb=observedMB();
 if(!stepTensorCache.has(mb)){const factor=mbFactors[mb];stepTensorCache.set(mb,cache.gradient.map(d=>({rms:d.rms*factor,blocks:d.blocks.map(v=>v*factor),stats:d.stats.map(b=>({...b,values:b.values.map(v=>v*factor),rms:b.rms*factor,min:b.min*factor,max:b.max*factor,mean:b.mean*factor}))})));}
 return stepTensorCache.get(mb);
}
const lossNode=el('g',{'pointer-events':'none',transform:`translate(${layerSpan+22} 420)`});
const lossCaption=el('text',{x:0,y:5,fill:'#aaa','font-size':13,'font-family':'monospace'},'STEP LOSS');
const lossValue=el('text',{'class':'loss-emphasis',x:195,y:5,fill:'#eee','font-size':13,'font-family':'monospace'});
const lossContext=el('text',{x:0,y:45,fill:'#999','font-size':12},'');
lossNode.append(lossCaption,lossValue,lossContext);weightRail.append(lossNode);
const mbLossNode=el('g',{'pointer-events':'none',transform:`translate(${layerSpan+55} -125)`});
const mbLossCaption=el('text',{fill:'#aaa','font-size':13,'font-family':'monospace'});
const mbLossValue=el('text',{'class':'loss-emphasis',y:34,fill:'#eee','font-size':30,'font-family':'monospace'});
mbLossNode.append(mbLossCaption,mbLossValue,el('text',{y:76,fill:'#999','font-size':12},'示例值 · 反向传播起点'));weightRail.append(mbLossNode);
function lossReached(mb){const state=stepState(mbCursor);return mbCursor>=0&&(state.phase>mb*2||state.phase===mb*2&&lossHolding)}
const lossRecords=[];
const stepMarks=[],stepRows=[];
const stepNames=['MB 01 · F','MB 01 · B','MB 02 · F','MB 02 · B','MB 03 · F','MB 03 · B','MB 04 · F','MB 04 · B','累计梯度','权重更新'];
function drawWeightRail(){
 const visible=stepDemo||mode==='weight';
 weightRail.style.display=visible?'':'none';flowPorts.style.display=visible?'none':'';
 document.getElementById('mb-process').hidden=false;
 const info=document.getElementById('mb-inspection');info.hidden=!visible;
 const state=stepState(mbCursor);
 document.getElementById('mb-progress').textContent=!stepDemo?'顺序执行 · 前向 / 反向 / 更新':weightUpdated?'4 MB 完成 · 权重更新 1 次':mbCursor<mbTotalTicks?`MB ${String(state.mb+1).padStart(2,'0')} · ${state.backward?'反向':'前向'} · L${state.layer}`:'累计完毕 · 等待统一更新';
 const next=document.getElementById('mb-next'),controlLabel=mbPlaying?'暂停':weightUpdated?'播放完成':stepDemo?'继续播放':'播放完整 Step';next.setAttribute('aria-label',controlLabel);next.title=controlLabel;next.disabled=weightUpdated;document.getElementById('playback-symbol').setAttribute('d',mbPlaying?'M8 5v14M16 5v14':'M7 4l14 8-14 8z');
 if(!visible)return;
 lossNode.style.display=weightUpdated?'':'none';
 lossNode.setAttribute('transform',`translate(${layerSpan+22} ${projectionX===.035?292:420})`);
 lossValue.textContent=(demoLosses.reduce((a,b)=>a+b,0)/4).toFixed(3);
 lossContext.textContent='STEP 1280 · 4 MB 均值 · 示例';
 mbLossNode.style.display=state.phase<8&&lossReached(state.mb)?'':'none';
 mbLossCaption.textContent=`MB ${String(state.mb+1).padStart(2,'0')} LOSS`;
 mbLossValue.textContent=demoLosses[state.mb].toFixed(3);
 mbLossValue.setAttribute('fill',lossHolding?'#fff':'#bbb');
 if(!stepMarks.length)for(let row=0;row<10;row++){
 const y=row<8?Math.floor(row/2)*84+(row%2)*36:row===8?342:384;
 const rowGroup=el('g',{'data-step-row':row});weightRail.append(rowGroup);stepRows.push(rowGroup);
 if(row<8&&row%2===0){const record=el('text',{x:layerSpan+22,y:y+10,fill:'#aaa','font-size':30,'font-family':'monospace'},`LOSS ${demoLosses[row/2].toFixed(3)}`);rowGroup.append(record);lossRecords.push(record);}

 rowGroup.append(el('text',{x:-24,y:y+10,'text-anchor':'end','class':'mb-axis-label'},stepNames[row]));
 rowGroup.append(el('path',{d:`M0,${y} H${layerSpan}`,stroke:'#333',fill:'none','stroke-width':.7}));
 for(let l=0;l<49;l++){
 const x=l*layerStepX,g=el('g',{'class':'mb-mark',role:'button',tabindex:0});
 const mark=el('path',{'class':row<8?'mb-flow-arrow':'mb-accumulation-mark',d:row<8?(row%2?`M${x+4},${y-4} l-6,4 l6,4`:`M${x-4},${y-4} l6,4 l-6,4`):`M${x-5},${y} h10`,fill:'none','pointer-events':'none'});
 g.append(el('rect',{x:x-10,y:y-10,width:20,height:20,fill:'transparent'}),mark);
 const open=()=>{pauseMB();mbRow=row;observation='query';mode=row<8?(row%2?'gradient':'activation'):'weight';syncModeTabs();drawMatrices();choose(l);openInspector.click()};
 g.addEventListener('click',open);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}});rowGroup.append(g);stepMarks.push({row,l,g,mark});
 }
 }
 lossRecords.forEach((record,mb)=>record.style.display=lossReached(mb)?'':'none');
 stepRows.forEach((group,row)=>{const reached=mbCursor>=0&&(row<8?row<=state.phase:row===8?state.phase>=1:weightUpdated);group.style.display=reached?'':'none';
 // Reserve the F/B pair of each reached MB, then place accumulation directly below it.
 const revealedMBs=Math.min(4,Math.floor(state.phase/2)+1);
 const side=projectionX===.035;
 const originalY=row<8?Math.floor(row/2)*84+(row%2)*36:row===8?342:384;
 const targetY=side?(row<8?Math.floor(row/2)*56+(row%2)*24:row===8?revealedMBs*56+6:revealedMBs*56+36):(row<8?originalY:originalY+(revealedMBs-4)*84);
 group.setAttribute('transform',`translate(0 ${targetY-originalY})`);
 });
 for(const {row,l,g,mark} of stepMarks){
 const contributions=contributionsAt(l),passed=row<state.phase||row===state.phase&&(state.backward?l>=state.layer:l<=state.layer);
 const ready=row<8?mbCursor>=0&&passed:row===8?contributions>0:weightUpdated;
 const active=row===mbRow&&l===selected,accumulating=row===8&&mbPlaying&&state.backward&&l===state.layer;
 mark.setAttribute('stroke',active||accumulating?'#fff':!ready?'#444':row===8?(contributions===4?'#aaa':'#606060'):'#888');mark.setAttribute('stroke-width',active||accumulating?3:2);mark.setAttribute('stroke-dasharray',ready?'none':'2 3');
 g.setAttribute('aria-pressed',String(active));g.setAttribute('aria-label',`${stepNames[row]} · L${l} · ${row===8?'已累积 '+contributions+'/4':ready?'已完成':'等待'}`);
 }
 const count=contributionsAt(selected),sum=mbFactors.slice(0,count).reduce((a,b)=>a+b,0),grad=cache.gradient[selected].rms;
 info.textContent=`L${selected} · 已累积 ${count}/4 · 累计梯度 RMS ${format(grad*sum)}。${weightUpdated?'更新完成，ΔW RMS '+format(demoLearningRate*grad):'所有 MB 使用同一份更新前权重。'} 顺序教学模拟：F 箭头表示前向依赖，B 箭头表示反向依赖；反向 tab 展示各层参数梯度，不是层间激活梯度。各 MB 使用同一激活模板，梯度模板乘 0.7 / 0.9 / 1.1 / 1.3；累积求和后除以 4，执行一次学习率 0.01 的 SGD。未模拟真实微批输入、归约或裁剪。`;
}
function syncModeTabs(){document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)))}
function pauseMB(){if(mbPlaying)mbElapsed=performance.now()-mbStarted;mbPlaying=false;cancelAnimationFrame(mbFrame);mbFrame=0;publishTrainingState();}
function followMBLayer(l){
 selected=l;hovered=null;
 for(const k of layers){const on=k===l;groups[k].classList.toggle('chosen',on);updateLayerBorder(k);groups[k].querySelector('.outline').setAttribute('fill',on?'#1b1b1b':'#131313');buttons[k].setAttribute('aria-pressed',String(on));}
 // Keep animation light: do not rebuild 4096 inspector cells on every layer tick.
 syncLayerContent();requestGeometry();drawWeightRail();syncIdentity();
}
function playMBFrame(now){
 if(!mbPlaying)return;
 const elapsed=now-mbStarted,playback=playbackPosition(elapsed),cursor=playback.cursor;
 const lossChanged=lossHolding!==playback.loss;lossHolding=playback.loss;
 if(cursor!==mbCursor){
 const previous=stepState(mbCursor).phase;mbCursor=cursor;
 const state=stepState(cursor);mbCompleted=state.completed;mbRow=state.phase;
 const nextMode=cursor===mbTotalTicks?'weight':state.backward?'gradient':'activation';
 if(mode!==nextMode||previous!==state.phase){mode=nextMode;observation='query';syncModeTabs();drawMatrices();redraw();}
 followMBLayer(state.layer);
 }
 if(lossChanged){drawWeightRail();publishTrainingState();}
 if(elapsed>=mbFinishMs){mbPlaying=false;mbElapsed=mbFinishMs;weightUpdated=true;mbRow=9;mode='weight';syncModeTabs();drawMatrices();redraw();return;}
 mbFrame=requestAnimationFrame(playMBFrame);
}
function startMB(restart=false){
 pauseMB();stopPropagation();
 if(restart||!stepDemo){stepDemo=true;lossHolding=false;mbElapsed=0;mbCursor=-1;mbCompleted=0;weightUpdated=false;mbRow=0;observation='query';selected=0;mode='activation';syncModeTabs();drawMatrices();redraw();}
 inspector.hidden=true;openInspector.setAttribute('aria-expanded','false');hideMagnifier();
 mbPlaying=true;mbCursor=-1;mbStarted=performance.now()-mbElapsed;playMBFrame(performance.now());
}
document.getElementById('mb-next').addEventListener('click',()=>{if(mbPlaying){pauseMB();redraw()}else startMB()});
document.getElementById('mb-reset').addEventListener('click',()=>{resetSceneView();startMB(true)});



for(const cfg of [{key:'root-in',x:-205,y:-30,label:'Hidden In · h₀',sub:'主干输入 / L0 之前'},{key:'root-out',x:layerSpan+layerStepX,y:-30,label:'Hidden Out · h₄₉',sub:'主干输出 / L48 之后'}]){

 const g=el('g',{'class':'flow-port',transform:groundTransform(cfg.x,cfg.y),role:'button',tabindex:0,'aria-label':cfg.label+'，查看 hidden states','aria-pressed':'false','data-port':cfg.key});
 g.append(el('rect',{width:185,height:61,rx:4}),el('text',{x:12,y:25},cfg.label),el('text',{x:12,y:45,'class':'port-sub'},cfg.sub));
 g.append(el('title',{},'查看前向层边界的 hidden states；独立于 Query 投影矩阵'));
 const open=()=>{stopPropagation();observation=cfg.key;renderObservation()};g.addEventListener('click',open);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}});flowPorts.append(g);
}
// Independent, deterministic layer-boundary mock. Boundary k is shared by
// Layer k-1 output and Layer k input, including backbone endpoints 0 and 49.
const hiddenSnapshots=new Map();
function hiddenSnapshot(boundary){return hiddenSnapshots.get(boundary)||{values:[],references:[],rms:0,referenceRms:0,mean:0,peak:0,alerts:0}}
// Reuse exact SVG marks: lens magnifies the displayed matrix without recomputing values.
const lens=document.createElement('div');lens.className='matrix-lens';lens.hidden=true;lens.setAttribute('aria-hidden','true');
lens.innerHTML='<div class="matrix-lens-view"></div>';
const lensSource=document.createElement('div');lensSource.className='matrix-lens-source';lensSource.hidden=true;lensSource.setAttribute('aria-hidden','true');document.body.append(lens,lensSource);
const magnifierBindings=new WeakSet();let lensTarget=null,lensSvg=null,lensDismissed=false;
function hideMagnifier(){lens.hidden=true;lensSource.hidden=true;lensTarget=null;lensSvg=null;}
function bindMagnifier(svg){
 if(magnifierBindings.has(svg))return;magnifierBindings.add(svg);
 const readable=()=>{const scale=svg.getBoundingClientRect().width/svg.viewBox.baseVal.width;svg.querySelectorAll('text').forEach(t=>{t.style.visibility=scale*(Number(t.getAttribute('font-size'))||10)>=10?'visible':'hidden'})};
 new ResizeObserver(readable).observe(svg);new MutationObserver(readable).observe(svg,{childList:true});readable();
 svg.addEventListener('pointerenter',()=>{lensDismissed=false});
 svg.addEventListener('pointermove',e=>{
 if(e.pointerType==='touch'||lensDismissed)return;
 const cell=e.target.closest('g')?.querySelector('rect');
 if(!cell||!svg.contains(cell)){hideMagnifier();return;}
 const cx=Number(cell.getAttribute('x')),cy=Number(cell.getAttribute('y')),cw=Number(cell.getAttribute('width')),ch=Number(cell.getAttribute('height'));
 const rect=svg.getBoundingClientRect(),vb=svg.viewBox.baseVal;
 if(!rect.width||!rect.height)return;
 if(lensTarget!==svg){
 lensTarget=svg;lensSvg=svg.cloneNode(true);lensSvg.removeAttribute('id');lensSvg.removeAttribute('style');lensSvg.removeAttribute('width');lensSvg.removeAttribute('height');lensSvg.setAttribute('aria-hidden','true');lensSvg.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));lensSvg.querySelectorAll('title').forEach(n=>n.remove());lens.querySelector('.matrix-lens-view').replaceChildren(lensSvg);
 }
 const size=Math.min(256,window.innerWidth-24,window.innerHeight-60),sourceSize=size/4;
 // Keep the hovered cell at the lens center, including at matrix edges.
 const w=sourceSize*vb.width/rect.width,h=sourceSize*vb.height/rect.height;
 const x=cx+cw/2-w/2,y=cy+ch/2-h/2;
 const sx=rect.left+(x-vb.x)*rect.width/vb.width,sy=rect.top+(y-vb.y)*rect.height/vb.height;
 lensSvg.setAttribute('viewBox',`${x} ${y} ${w} ${h}`);lensSvg.setAttribute('preserveAspectRatio','none');
 lensSvg.querySelectorAll('text').forEach(t=>{t.style.visibility='visible';const n=Number(t.textContent);if(Number.isFinite(n)&&t.textContent.length>5)t.textContent=n.toPrecision(2);const cell=t.parentElement?.querySelector(':scope > rect');if(cell){const width=Number(cell.getAttribute('width'))||32,height=Number(cell.getAttribute('height'))||32,fit=Math.min(height*.42,(width-4)/(Math.max(1,t.textContent.length)*.62));t.setAttribute('font-size',String(Math.max(1,fit)))}else t.setAttribute('font-size',String(Number(t.getAttribute('font-size'))||10))});
 lensSvg.querySelectorAll('.lens-active-cell').forEach(n=>n.remove());
 for(const [stroke,width] of [['#111',4],['#fff',2]])lensSvg.append(el('rect',{'class':'lens-active-cell',x:cx,y:cy,width:cw,height:ch,fill:'none',stroke,'stroke-width':width,'vector-effect':'non-scaling-stroke','pointer-events':'none'}));
 const clip=svg.parentElement.getBoundingClientRect(),sl=Math.max(sx,rect.left,clip.left),st=Math.max(sy,rect.top,clip.top),sr=Math.min(sx+sourceSize,rect.right,clip.right),sb=Math.min(sy+sourceSize,rect.bottom,clip.bottom);
 Object.assign(lensSource.style,{left:sl+'px',top:st+'px',width:Math.max(0,sr-sl)+'px',height:Math.max(0,sb-st)+'px'});
 const view=lens.querySelector('.matrix-lens-view');view.style.width=size+'px';view.style.height=size+'px';
 let lx=sx+sourceSize+16;if(lx+size+2>innerWidth-10)lx=sx-size-18;
 lx=Math.max(10,Math.min(lx,innerWidth-size-12));const ly=Math.max(10,Math.min(e.clientY-size/2,innerHeight-size-12));
 lens.style.left=lx+'px';lens.style.top=ly+'px';lens.hidden=false;lensSource.hidden=false;
 });
 svg.addEventListener('pointerleave',hideMagnifier);svg.addEventListener('pointercancel',hideMagnifier);
}
document.addEventListener('scroll',hideMagnifier,true);window.addEventListener('resize',hideMagnifier);window.addEventListener('blur',hideMagnifier);
document.addEventListener('keydown',e=>{if(e.key==='Escape'){hideMagnifier();lensDismissed=true}});
document.addEventListener('change',hideMagnifier);
function drawHiddenMock(body,boundary,source,target){
 const d=hiddenSnapshot(boundary),prev=hiddenSnapshot(Math.max(0,boundary-1));
 body.innerHTML=`<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px"><span>h${boundary} · 64 × 64 采样</span></div><div class="whole-scroll" id="hidden-scroll"></div><p id="hidden-readout" style="min-height:42px;color:#aaa;font-family:monospace">悬停或点击格子查看 token、特征与数值</p>${showAnomaly&&d.alerts?`<div style="border-left:2px solid #FD5644;padding:8px 12px;margin-bottom:18px"><span style="color:#FD5644">! Hidden 局部偏移 · ${d.alerts} 个采样点</span><br>规则：相对本边界参考值的绝对偏移 > 1.00</div>`:''}<h3>层边界采样统计</h3><dl><dt>RMS</dt><dd>${d.rms.toFixed(4)}</dd><dt>参考 RMS</dt><dd>${d.referenceRms.toFixed(4)}</dd><dt>前一边界</dt><dd>${boundary?((d.rms/prev.rms-1)*100).toFixed(1)+'% RMS 变化':'— 主干入口'}</dd><dt>均值</dt><dd>${d.mean.toFixed(4)}</dd><dt>最大绝对值</dt><dd>${d.peak.toFixed(4)}</dd><dt>NaN / Inf</dt><dd>0 / 0（采样内）</dd></dl><details style="margin-top:22px;color:#999"><summary style="cursor:pointer">张量位置与模拟说明</summary><p>${source} → ${target}<br>单样本 · T=32768 · D=2560<br>逻辑形状：32768 × 2560；显示 64 × 64 采样点。固定灰度范围：|值| 0–3；橙红表示超参考阈值。</p><p>独立的普通单流 hidden 教学模拟，未声称是当前盘古版本的实际残差结构，也不与 Query 异常建立因果关系。L18 输出（h19）注入局部偏移，随后放大、衰减；相邻层的输出和输入共享同一份边界快照。数据不会随点击重新随机生成。</p></details>`;
 const svg=el('svg',{viewBox:'0 0 2048 2048',role:'img','aria-label':`h${boundary} 独立模拟 Hidden states 采样矩阵`});
 for(let i=0;i<4096;i++){
 const r=Math.floor(i/64),c=i%64,v=d.values[i],bad=Math.abs(v-d.references[i])>1;
 const g=el('g'),rect=el('rect',{x:c*32,y:r*32,width:32,height:32,fill:showAnomaly&&bad?'#FD5644':shade(Math.abs(v)/3)});
 const token=Math.round(r*32767/63),feature=Math.round(c*2559/63),readout=`Token ${token} · 特征 ${feature} · ${v.toFixed(5)} · 参考 ${d.references[i].toFixed(5)}`;
 g.append(rect,el('text',{x:c*32+16,y:r*32+19,'text-anchor':'middle','font-size':10,'font-family':'monospace',fill:Math.abs(v)>1.2||showAnomaly&&bad?'#111':'#ddd','pointer-events':'none'},v.toFixed(2)));
 const inspect=()=>{body.querySelector('#hidden-readout').textContent=readout};g.addEventListener('pointerenter',inspect);g.addEventListener('click',inspect);svg.append(g);
 }
 body.querySelector('#hidden-scroll').append(svg);bindMagnifier(svg);
}
// Original F/B strip is now the only boundary-arrow surface.
function updateBoundaryArrows(){
 const active=observation==='out'||observation==='backward'?selected+1:observation==='in'?selected:-1;
 for(const {layer,tick,link} of layerAxisMarks){
 const p=displayedPositions[layer]??position(layer),x=layer*layerStepX;
 const bottom=p.y+planeWidth*projectionY+planeHeight,axisY=groundPoint(x,0).y;
 tick.setAttribute('stroke',layer===selected?'#eee':'#555');
 link.setAttribute('d',`M${x},${bottom-axisY} V-8`);
 link.setAttribute('visibility',layer===selected||layer===0||layer===48?'visible':'hidden');
 link.setAttribute('opacity',layer===selected?'.7':'.25');
 }
 for(const {boundary,reverse,g,title,ink} of boundaryArrows){
 const x=(boundary-.5)*layerStepX;
 g.setAttribute('transform',`translate(${x} 0)${reverse?' scale(-1 1)':''}`);
 const count=reverse?0:hiddenSnapshot(boundary).alerts;
 const label=reverse?`B · h${boundary} 的激活梯度 · L${boundary} → L${boundary-1} · 尚未采集`:`F · h${boundary} · L${boundary-1} 输出 → L${boundary} 输入 · ${count?count+' 个异常采样点':'无超阈值采样点'}`;
 g.setAttribute('aria-label',label);title.textContent=label;
 g.setAttribute('aria-pressed',String(active===boundary&&(reverse?observation==='backward':observation!=='backward')));
 ink.setAttribute('stroke',showAnomaly&&count?'#FD5644':'#888');
 }
}
function renderObservation(){
 LayerAtlasSelection.updateReference(document.getElementById('layer-structure-reference'),atlasInitial,selected,observation);
 hideMagnifier();
 updateBoundaryArrows();
 drawWeightRail();
 forwardRail.style.display=mode==='activation'&&!stepDemo?'':'none';backwardRail.style.display=mode==='gradient'&&!stepDemo?'':'none';forwardRail.style.color='#a0a0a0';backwardRail.style.color='#a0a0a0';
 const hidden=observation!=='query',panel=document.querySelector('.tensor-detail'),body=document.getElementById('hidden-observation');panel.classList.toggle('hidden-mode',hidden);body.hidden=!hidden;
 document.querySelectorAll('[data-observation]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.observation===observation)));
 document.querySelectorAll('[data-port]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.port===observation)));
 if(!hidden)return;
 if(observation==='backward'){
 document.getElementById('detail-title').textContent=`层间反向 / h${selected+1} 的梯度`;
 document.getElementById('detail-purpose').textContent=`L${selected+1} → L${selected} · dLoss/dh${selected+1}`;
 document.getElementById('info-location').textContent='反向层边界 · 激活梯度';document.getElementById('detail-shape').textContent='尚未采集';document.getElementById('detail-axis').textContent='不等同于参数梯度';
 body.innerHTML='<h3>激活梯度 · 反向边界</h3><div class="hidden-empty">尚未采集此边界的激活梯度。</div><p>当前参数梯度矩阵是 dLoss/dW，不能替代层间传递的 dLoss/dh；前向 hidden mock 的异常也不用于反向箭头判定。</p>';return;
 }
 const root=observation.startsWith('root'),input=observation==='in'||observation==='root-in',boundary=LayerAtlasSelection.boundary(selected,observation,49);
 document.getElementById('detail-title').textContent=root?`主干${input?'输入':'输出'} / Hidden states`:`Layer ${selected} / ${input?'输入':'输出'} Hidden states`;
 document.getElementById('detail-purpose').textContent='前向层边界 · h'+boundary+' · 模拟采样';
 document.getElementById('info-location').textContent='Hidden states · h'+boundary+' · 独立模拟';
 document.getElementById('detail-shape').textContent='32768 × 2560';
 document.getElementById('detail-axis').textContent='行：Token 0–32767 · 列：特征 0–2559';
 const source=boundary===0?'Embedding / 上游特征处理':`Layer ${boundary-1} 输出`,target=boundary===49?'最终归一化 / 输出头':`Layer ${boundary} 输入`;
 drawHiddenMock(body,boundary,source,target);
}
document.querySelectorAll('[data-observation]').forEach(b=>b.addEventListener('click',()=>{observation=b.dataset.observation;drawDetail();renderObservation()}));

function choose(l){if(mbPlaying)pauseMB();selected=Math.max(0,Math.min(48,l));hovered=null;if(observation.startsWith('root'))observation='query';redraw()}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',async()=>{pauseMB();stopPropagation();mode=b.dataset.mode;observation='query';document.querySelectorAll('[data-mode]').forEach(other=>other.setAttribute('aria-pressed',String(other===b)));if(await syncScenarioData()){drawMatrices();redraw()}}));
document.getElementById('jump-alert').addEventListener('click',()=>{const next=layers.find(l=>l>selected&&alertCount(l)>0)??layers.find(l=>alertCount(l)>0);if(next!==undefined)choose(next)});
nav.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();choose(selected+(e.key==='ArrowRight'?1:-1));buttons[selected].focus()}});
document.getElementById('path-demo').addEventListener('toggle',e=>{if(!e.target.open)stopPropagation()});
document.getElementById('prop-step').addEventListener('input',e=>{stopPropagation();advancePropagation(Number(e.target.value))});
document.getElementById('prop-reset').addEventListener('click',()=>{stopPropagation();advancePropagation(18)});
document.getElementById('prop-play').addEventListener('click',()=>{if(propagationTimer!==null){stopPropagation();return}if(propagationEnd>=48)advancePropagation(18);document.getElementById('prop-play').textContent='暂停';propagationTimer=setInterval(()=>{advancePropagation(propagationEnd+1);if(propagationEnd>=48)stopPropagation()},800)});
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopPropagation();if(mbPlaying){pauseMB();redraw()}}});
bindDockSurface(document.getElementById('scene'));
window.addEventListener('blur',()=>previewLayer(null));
document.addEventListener('keydown',e=>{if(e.key==='Escape')previewLayer(null)});
reducedMotion.addEventListener('change',requestGeometry);
document.querySelectorAll('.help').forEach(b=>b.addEventListener('click',()=>b.classList.toggle('open')));
document.querySelector('.ramp').style.background='linear-gradient(90deg,'+Array.from({length:33},(_,i)=>shade(i/32)+' '+(100*i/32)+'%').join(',')+')';
bindMagnifier(whole);

const inspector=document.getElementById('tensor-inspector'),openInspector=document.getElementById('open-inspector');
// The model playback owns time; secondary views receive immutable context only.
// Teaching mapping: four equal column shards, assigned to ranks 0–3.
// Statistics come from the same selected 64 × 64 samples as the inspector.
function selectedShardSnapshot(){
 const shards=Array.from({length:4},(_,rank)=>({rank,count:0,sumSquares:0,alerts:0}));
 for(let r=0;r<64;r++)for(let c=0;c<64;c++){
  const shard=shards[Math.floor(c/16)],value=sampleAtLayer(selected,r,c);
  shard.count++;shard.sumSquares+=value*value;if(isAbnormal(selected,r,c))shard.alerts++;
 }
 const columns=mode==='activation'?1024:2560;
 return {layer:selected,mode,rms:summaries[selected],shards:shards.map(shard=>({rank:shard.rank,
  rms:Math.sqrt(shard.sumSquares/shard.count),alerts:shard.alerts,
  start:shard.rank*columns/4,end:(shard.rank+1)*columns/4-1}))};
}
function publishTrainingState(){
 const state=stepState(mbCursor);
 const context=Object.freeze({runId:'demo-step-1280',step:1280,layerCount:49,
   cursor:mbCursor,microbatch:state.mb+1,completedMicrobatches:state.completed,
   phase:weightUpdated?'complete':mbCursor<0?'ready':mbCursor>=mbTotalTicks?'update':lossHolding?'loss':state.backward?'backward':'forward',
   activeLayer:state.layer,selectedLayer:selected,mode,observation,playing:mbPlaying,
   weightUpdated,inspectedMicrobatch:observedMB()+1,
   anomaly:window.RankShardInspection&&showAnomaly&&alertCount(selected)>0?selectedShardSnapshot():null});
 window.LayerAtlasTrainingState=context;
 window.dispatchEvent(new CustomEvent('layer-atlas:training-state',{detail:context}));
}
function syncIdentity(){
 document.getElementById('identity-layer').textContent='L'+selected;
 document.getElementById('identity-context').textContent=mode==='weight'?`OPTIMIZER STEP 1280 · ${weightUpdated?'更新后':'累积 '+mbCompleted+'/4 · 更新前'}`:stepDemo?`STEP 1280 · MICROBATCH ${String(observedMB()+1).padStart(2,'0')}`:'STEP 1280 · MICROBATCH 03';
 document.getElementById('identity-name').textContent=observation==='query'?'Query / '+(mode==='activation'?'输出激活':modes[mode].name):document.getElementById('detail-title').textContent;
 document.getElementById('identity-shape').textContent=document.getElementById('detail-shape').textContent;
 publishTrainingState();
 if(window.LayerFront){
  const ready=layerContentReady(selected),anomalySamples=[];
  if(ready&&showAnomaly&&alertCount(selected)>0){
   for(let r=0;r<64;r++)for(let c=0;c<64;c++)if(isAbnormal(selected,r,c))anomalySamples.push(r*64+c);
  }
  window.LayerFront.update({layer:selected,mode,ready,anomalySamples,rms:summaries[selected]});
 }
}
window.addEventListener('layer-front:inspect-query',()=>{
 if(mbPlaying)pauseMB();observation='query';redraw();
 inspector.hidden=false;openInspector.setAttribute('aria-expanded','true');document.getElementById('close-inspector').focus();
});
openInspector.addEventListener('click',()=>{if(mbPlaying){pauseMB();redraw()}inspector.hidden=false;openInspector.setAttribute('aria-expanded','true');document.getElementById('close-inspector').focus()});
function closeInspector(){hideMagnifier();if(inspector.classList.contains('expanded')){inspector.classList.remove('expanded');document.getElementById('expand-inspector').textContent='放大查看 ↗';return}inspector.hidden=true;openInspector.setAttribute('aria-expanded','false');openInspector.focus()}
document.getElementById('close-inspector').addEventListener('click',closeInspector);
document.getElementById('expand-inspector').addEventListener('click',e=>{const expanded=inspector.classList.toggle('expanded');e.target.textContent=expanded?'返回浮窗 ↙':'放大查看 ↗';hideMagnifier()});
document.getElementById('matrix-zoom').addEventListener('input',e=>{inspector.style.setProperty('--matrix-zoom',e.target.value);document.getElementById('zoom-value').textContent=e.target.value+'×';hideMagnifier()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!inspector.hidden)closeInspector()});

let navDragging=false;
function selectFromPointer(e){const rect=nav.getBoundingClientRect(),l=Math.max(0,Math.min(48,Math.floor((e.clientX-rect.left)/rect.width*49)));if(l!==selected)choose(l)}
nav.addEventListener('pointerdown',e=>{if(e.button!==0)return;navDragging=true;nav.setPointerCapture(e.pointerId);selectFromPointer(e)});
nav.addEventListener('pointermove',e=>{if(navDragging)selectFromPointer(e)});
nav.addEventListener('pointerup',()=>navDragging=false);nav.addEventListener('pointercancel',()=>navDragging=false);
let pan=null;
inspector.addEventListener('pointerdown',e=>{const scroll=e.target.closest('.whole-scroll');if(!scroll||e.button!==0)return;pan={scroll,x:e.clientX,y:e.clientY,left:scroll.scrollLeft,top:scroll.scrollTop};scroll.classList.add('dragging')});
inspector.addEventListener('pointermove',e=>{if(pan){if(Math.hypot(pan.x-e.clientX,pan.y-e.clientY)>4)pan.scroll.setPointerCapture(e.pointerId);pan.scroll.scrollLeft=pan.left+pan.x-e.clientX;pan.scroll.scrollTop=pan.top+pan.y-e.clientY;hideMagnifier()}});
function endPan(){if(pan)pan.scroll.classList.remove('dragging');pan=null}inspector.addEventListener('pointerup',endPan);inspector.addEventListener('pointercancel',endPan);
new MutationObserver(syncIdentity).observe(document.getElementById('detail-title'),{childList:true});

// Orthographic presets retain the exploded layer spacing for navigation.
const viewPresets=[
 {name:'2.5D',px:.72,py:.3312,stepY:12,angle:-35,cube:['M74 45 99 59 74 74 49 59Z','M49 59 74 74 74 103 49 88Z','M74 74 99 59 99 88 74 103Z']},
 {name:'Front',px:1,py:0,stepY:0,angle:0,cube:['M49 49H99V99H49Z','M49 49H99V99H49Z','M49 49H99V99H49Z']},
 {name:'Side',px:.035,py:0,stepY:0,angle:90,cube:['M49 49H99V99H49Z','M49 49H99V99H49Z','M49 49H99V99H49Z']}
];
let viewIndex=0;
document.getElementById('cycle-view').addEventListener('click',()=>{
 viewIndex=(viewIndex+1)%viewPresets.length;const v=viewPresets[viewIndex];
 document.body.classList.toggle('front-view',v.name==='Front');
 if(window.LayerFront)window.LayerFront.setVisible(v.name==='Front');
 projectionX=v.px;projectionY=v.py;layerStepY=v.stepY;
 document.getElementById('scene').dataset.view=v.name.toLowerCase();
 ground.x=170+planeWidth*projectionX;ground.y=365+planeWidth*projectionY+planeHeight+50;ground.xy=-layerStepY/layerStepX;
 rails.setAttribute('transform',groundTransform());
 for(const port of flowPorts.children){const input=port.dataset.port==='root-in';port.setAttribute('transform',groundTransform(input?-205:layerSpan+layerStepX,-30))}
 if(animationFrame)cancelAnimationFrame(animationFrame);animationFrame=0;lastFrameTime=0;
 for(const l of layers)displayedPositions[l]=position(l);
 paintGeometry();drawWeightRail();hideMagnifier();
 const centerX=(170+170+layerSpan+planeWidth*projectionX)/2,centerY=(365-48*layerStepY+365+planeWidth*projectionY+planeHeight)/2;
 resetSceneView();
 document.getElementById('scene').setAttribute('aria-label',`盘古 LLM 全部 49 层的 ${v.name} 视角展开图；通过下方层编号可选择任意层`);
 document.getElementById('view-name').textContent=v.name;
 document.getElementById('cycle-view').setAttribute('aria-label',`当前视角 ${v.name}，点击切换 ${viewPresets[(viewIndex+1)%viewPresets.length].name}`);
 document.getElementById('dial-marker').setAttribute('transform',`rotate(${v.angle} 74 74)`);
 document.querySelectorAll('#dial-cube path').forEach((p,i)=>{p.setAttribute('d',v.cube[i]);p.setAttribute('fill',v.name==='Side'?'#515151':['#353535','#202020','#515151'][i])});
});

// Zoom the SVG camera only; page controls and inspector retain their size.
const zoomScene=document.getElementById('scene');
let sceneZoom=1;
function resetSceneView(){
 if(window.LayerFront)window.LayerFront.fit();
 const cx=(170+170+layerSpan+planeWidth*projectionX)/2;
 const cy=(365-48*layerStepY+365+planeWidth*projectionY+planeHeight)/2;
 sceneZoom=1;zoomScene.setAttribute('viewBox',`${cx-1590} ${cy-774} 3180 1548`);
 hideMagnifier();
}
zoomScene.addEventListener('wheel',event=>{
 event.preventDefault();
 const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1);
 const next=Math.max(.5,Math.min(4,sceneZoom*Math.exp(-Math.max(-160,Math.min(160,delta))*.0015)));
 if(next===sceneZoom)return;
 const matrix=zoomScene.getScreenCTM();if(!matrix)return;
 const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
 const box=zoomScene.viewBox.baseVal,ratio=sceneZoom/next;
 zoomScene.setAttribute('viewBox',`${point.x+(box.x-point.x)*ratio} ${point.y+(box.y-point.y)*ratio} ${box.width*ratio} ${box.height*ratio}`);
 sceneZoom=next;
 hideMagnifier();previewLayer(null);document.getElementById('hover-preview').hidden=true;
},{passive:false});

async function boot(){
 const hiddenResults=await Promise.all(Array.from({length:50},(_,boundary)=>dataSource.queryHidden(queryContext(),boundary)));
 hiddenResults.forEach((result,boundary)=>{if(result.status!=='missing')hiddenSnapshots.set(boundary,result)});
 if(await syncScenarioData()){
  startMB(true);
  if(atlasInitial.layer!==null || atlasInitial.reference){
   observation=atlasInitial.observation;
   choose(atlasInitial.layer??selected);
   inspector.hidden=false;
   openInspector.setAttribute('aria-expanded','true');
  }
  paintGeometry();
 }
}
boot();
})();
