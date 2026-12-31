// A single function supplies both the running example and its copyable source.
const components = {
 Button(host,variant){
   const button=document.createElement('button');
   host.className='fit-panel';
   host.append(button);
   if(variant==='开关'){
     button.className='vl-row';
     button.innerHTML='<span>显示连线</span><i class="vl-switch"></i>';
     AtlasUI.mountButton(button,{mode:'toggle',pressed:true});
   }else{
     AtlasUI.mountButton(button,{variant:({'次操作':'secondary','助手':'assistant'})[variant]||'primary',
       label:variant==='助手'?'问助手':variant==='次操作'?'取消':'开始分析',disabled:variant==='禁用',
       onClick:()=>button.textContent='已点击'});
   }
 },
 IconButton(host){
   const actions={settings:'设置',send:'发送',minus:'缩小',plus:'放大',fit:'适配',close:'关闭',prev:'上一个',next:'下一个',back:'返回'};
   const output=document.createElement('output');
   for(const [icon,name] of Object.entries(actions)){
     const b=document.createElement('button');
     b.title=name;
     AtlasUI.mountButton(b,{variant:'icon',icon,name,onClick:()=>output.textContent=name});
     host.append(b);
   }
   host.append(output);
 },
 SegmentedControl(host,variant){
   const secondary=variant==='次要';
   host.innerHTML=AtlasUI.renderSegmentedControl({label:secondary?'权重精度':'数据来源',
     variant:secondary?'secondary':'standard',options:secondary?[['a','FP8'],['b','BF16']]:[['a','示例工程'],['b','本地文件']],value:'a'});
   const control=AtlasUI.mountSegmentedControl(host.firstChild,{onChange:value=>control.update(value)});
 },
 Input(host,variant){
   host.innerHTML='<div id="login-screen"><label class="login-field"></label></div>';
   const field=document.createElement('input');
   field.type=({'密码':'password','数值':'number'})[variant]||'text';
   field.placeholder='输入'+variant;
   field.setAttribute('aria-label',variant);
   host.querySelector('label').append(field);
   AtlasUI.mountInput(field,{onInput:()=>host.dataset.filled=String(!!field.value)});
 },
 Select(host){
   host.innerHTML='<select class="ui-select" aria-label="模型层"></select>';
   const field=host.firstChild;
   field.innerHTML=AtlasUI.renderOptions([['1','第 1 层'],['2','第 2 层'],['3','第 3 层']],'1');
   AtlasUI.mountSelect(field,value=>host.dataset.layer=value);
 },
 Search(host){
   host.innerHTML='<label class="ui-search"><input type="search" aria-label="查找视图" placeholder="搜索视图"></label><div hidden></div>';
   const field=host.querySelector('input');
   AtlasUI.mountSearch(field,host.lastChild,{wrap:host,render(term,menu){
     for(const name of ['结构视图','连接视图','资源视图'].filter(t=>t.includes(term))){
       const button=document.createElement('button');
       AtlasUI.mountButton(button,{variant:'secondary',label:name});
       menu.append(button);
     }
     if(!menu.children.length)menu.textContent='无匹配结果';
   },onSelect(button,close){field.value=button.textContent;close()}});
 },
 Menu(host){
   host.className='fit-panel';
   host.innerHTML='<button>选择操作</button><div hidden><button>复制</button><button>粘贴</button></div>';
   const [button,menu]=host.children;
   const control=AtlasUI.mountMenu(menu,{trigger:button,onSelect:item=>{
     button.textContent=item.textContent;control.setOpen(false);button.focus();
   }});
   AtlasUI.mountButton(button,{variant:'primary',onClick:()=>control.setOpen(menu.hidden)});
   for(const b of menu.children)AtlasUI.mountButton(b,{variant:'secondary'});
   host.onkeydown=e=>{if(e.key==='Escape'){control.setOpen(false);button.focus()}};
 },
 OptionList(host){
   host.className='fit-panel';
   host.innerHTML=AtlasUI.renderOptionCards({attribute:'data-item',options:[['a','概要','2 项'],['b','详情','4 项']],value:'a'});
   AtlasUI.mountOptionList(host,{attribute:'data-item',verticalKeys:true,onChange:(value,b)=>{
     for(const item of host.children)item.setAttribute('aria-pressed',item===b);
   }});
 },
 FileUpload(host){
   host.innerHTML='<label class="artifact-dropzone">拖放或选择文件<input type="file" hidden tabindex="-1"><button type="button">选择文件</button></label>';
   const zone=host.firstChild, input=host.querySelector('input');
   const show=files=>zone.firstChild.textContent=files[0]?.name||'请选择文件';
   AtlasUI.mountButton(host.querySelector('button'),{variant:'secondary',onClick:()=>input.click()});
   AtlasUI.mountFileUpload(zone,{inputs:[[input,show]],onDrop:show});
 },
 Dialog(host){
   host.className='fit-panel';
   host.innerHTML='<button>打开对话框</button><dialog><h3>确认操作</h3><button>关闭</button></dialog>';
   const [button,panel]=host.children;
   const close=panel.querySelector('button');
   const dialog=AtlasUI.mountDialog(panel,{trigger:button,name:'确认操作',closeButtons:[close]});
   AtlasUI.mountButton(close,{variant:'secondary'});
   AtlasUI.mountButton(button,{variant:'primary',onClick:()=>dialog.setOpen(true)});
 },
 Breadcrumb(host){
   host.innerHTML=AtlasUI.renderBreadcrumb(['项目','模型','图层'].map((label,level)=>({label,level,current:level===2})));
   AtlasUI.mountOptionList(host,{attribute:'data-hwlv',onChange:(value,b)=>{
     host.querySelector('[aria-current]')?.removeAttribute('aria-current');
     b.setAttribute('aria-current','location');
   }});
 },
 Divider(host){
   host.innerHTML='<div id="ws-divider" tabindex="0" aria-label="调整分屏" role="separator"></div>';
   const bar=host.firstChild;
   const set=p=>{
     bar.style.left=p+'%';
     bar.setAttribute('aria-valuenow',p);
     host.style.background='linear-gradient(to right,var(--wash) '+p+'%,var(--bg) '+p+'%)';
   };
   set(50);
   AtlasUI.mountDivider(bar,{min:20,max:80,onChange:set,onCommit(){},onReset:()=>set(50)});
   bar.onkeydown=e=>{
     const step={ArrowLeft:-5,ArrowRight:5}[e.key];
     if(step)set(Math.min(80,Math.max(20,Number(bar.getAttribute('aria-valuenow'))+step)));
   };
 },
 KeyValue(host){
   host.className='fit-panel';
   host.innerHTML=AtlasUI.renderKeyValue([['处理器','8 核'],['内存','32 GB']]);
 },
 Metric(host,variant){
   host.innerHTML=AtlasUI.renderMetrics([['完成','24'],['等待','8']],{inline:variant==='行内'});
 },
 Legend(host){
   host.innerHTML=AtlasUI.legendItem('已完成',{color:'var(--tag-green)'})+AtlasUI.legendItem('待处理',{color:'var(--muted)'});
 },
 Progress(host){
   host.innerHTML='<div class="track">'+AtlasUI.barSegment(64,{color:'var(--ink)'})+'</div>64%';
 }
};
const variants={
 Button:['主操作','次操作','助手','开关','禁用'],Input:['文本','密码','数值'],
 SegmentedControl:['标准','次要'],Metric:['块级','行内'],ViewSwitcher:['多选','单选'],ProjectionDial:['多视角','双视角']
};
const direct={
 '容量选项':['SegmentedControl','次要'],'禁用按钮':['Button','禁用'],'下拉选择':['Select'],
 '播放控制条':['atlasTransport'],'视角切换':['ProjectionDial','双视角'],'播放路径':['ViewSwitcher','单选'],'拆解播放':['atlasTransport'],
 'button':['Button'],'icon-button':['IconButton'],'segmented-control':['SegmentedControl'],'dial':['ProjectionDial'],'switcher':['ViewSwitcher']
};
const {tiers,phases,families}=atlasTemplates;
const filters=$('#tierFilters'),query=$('#assetSearch');
let tier=-1,active;
stage.classList.add('libraryGrid');
function source(f,variant) {
 if(f.key==='atlasTransport'||variant==='单选'||variant==='双视角')return atlasCanvasExamples.source(f.key,root.dataset.theme);
 const setup=components[f.key]||examples[f.live];
 const files=['atlas','swimlane-panel','visual','panel-ui','design/popover','design/inspector','design/status-tag','design/zoom-toolbar'];
 const deps=['status-tag','inspector','popover','tooltip','data-display','zoom-toolbar','dialog','menu'];
 return `<!doctype html>
<html lang="zh-CN" data-theme="${root.dataset.theme}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${files.map(name=>'<link rel="stylesheet" href="ui/'+name+'.css">').join('\n')}
<link rel="stylesheet" href="canvas-controls.css">
<link rel="stylesheet" href="demo.css">
<body id="${f.key==="ViewSwitcher"?"top-chrome":"workspace-stage"}" data-example="${f.key}">
<div id="host"></div>
<script src="canvas-controls.js"></script>
${deps.map(name=>'<script src="ui/design/'+name+'.js"></script>').join('\n')}
<script src="templates.js"></script>
<script>
document.body.insertAdjacentHTML('afterbegin','<svg width="0" height="0" aria-hidden="true">'+atlasTemplates.symbols.join('')+'</svg>');
const setup = function ${setup.toString()};
const host = document.getElementById('host');
${f.key==='ViewSwitcher'?"host.id='global-nav';":''}
setup(host, ${JSON.stringify(variant)});
</script>
</body></html>`;
}
function render(){
 $('#flatCode:popover-open')?.hidePopover();
 const previous=new Map([...stage.querySelectorAll('[data-variant]')].map(card=>[card.dataset.family,card.dataset.variant]));
 const term=query.value.trim().toLowerCase();
 const matches=families.filter(f=>[f.key,f.name,...(variants[f.key]||[]),...Object.keys(direct).filter(k=>direct[k][0]===f.key),f.key==='ViewSwitcher'?'Liquid Glass':f.key==='ProjectionDial'?'2.5D Top':''].join(' ').toLowerCase().includes(term));
 filters.innerHTML=['全部组件',...tiers].map((name,i)=>`<button data-tier="${i-1}" aria-pressed="${tier===i-1}">${name} <small>${matches.filter(f=>!i||f.level===i-1).length}</small></button>`).join('');
 stage.replaceChildren();
 let count=0;
 tiers.forEach((title,level)=>{
  const rows=matches.filter(f=>f.level===level);
  if(!rows.length||tier!==-1&&tier!==level)return;
  stage.insertAdjacentHTML('beforeend','<div class="levelTitle heading"><h3>'+title+'</h3></div>');
  for(const f of rows){
   count++;
   const card=document.createElement('section');
   card.className='sample recordCard';card.dataset.family=f.key;card.dataset.tier=f.level;
   const modes=variants[f.key]||[];
   card.innerHTML=`<div class="heading"><h3>${f.name} <small>${f.key}</small></h3><button class="api" aria-label="${f.name}调用代码">‹/›</button></div>
    ${modes.length?'<div class="templateConfig"><label>变体<select class="ui-select">'+modes.map(v=>'<option>'+v+'</option>').join('')+'</select></label></div>':''}
    <div class="assetPicture"><iframe title="${f.name}"></iframe></div>
    <div class="caption"><span data-phase="${f.phase}">${phases[f.phase]}</span></div>`;
   stage.append(card);
   const select=card.querySelector('select'),frame=card.querySelector('iframe');
   if(select&&previous.has(f.key))select.value=card.dataset.variant=previous.get(f.key);
   if(select&&active?.[0]===f.key&&active[1])select.value=card.dataset.variant=active[1];
   const draw=()=>{
    const html=source(f,select?.value);
    frame.srcdoc=html;
    bindAtlasCode(card.querySelector('.api'),f.name+' · '+f.key,()=>codeBlock('HTML · 在设计系统目录内运行',html));
   };
   frame.onload=()=>{
     if(!frame.isConnected)return;
     const d=frame.contentDocument;
     if(['ViewSwitcher','Popover','Inspector','ZoomToolbar','ProjectionDial'].includes(f.key)){
       const style=d.createElement('style');
       style.textContent='html[data-preview] body{background-image:url("canvas.png")!important;background-size:180% auto!important;background-position:50% 40%!important}html[data-theme=dark][data-preview] body{background-color:var(--muted)!important;background-blend-mode:difference}';
       d.head.append(style);
       d.documentElement.toggleAttribute('data-preview',!stage.classList.contains('plain'));
       frame.parentElement.classList.add('canvasDemo');
     }
     frame.dataset.ready='true';
   };
   if(select)select.onchange=()=>{active=null;card.dataset.variant=select.value;draw()};
   draw();
  }
 });
 $('#assetCount').textContent=count+' 组';
 $('#inventory').textContent=count?'':'没有匹配的组件';
}
function locate(){
 const [page,name]=decodeURI(location.hash.slice(1)).split('/');
 if(page==='tokens'||page==='home'||!page){
   if(page==='tokens'){area=name==='all'?areas.length:Number(name)||0;search.value='';renderTokens()}
   window.scrollTo(0,0);return;
 }
 active=direct[decodeURIComponent(name||'')];
 tier=page==='library'&&name!==undefined?Number(name):-1;
 query.value='';render();
 const target=active&&stage.querySelector('[data-family="'+active[0]+'"]');
 (target||$('#library')).scrollIntoView({block:target?'center':'start'});
}
filters.onclick=e=>{
 const btn=e.target.closest('button');if(!btn)return;
 const hash='#library'+(btn.dataset.tier==='-1'?'':'/'+btn.dataset.tier);
 if(location.hash===hash)locate();else location.hash=hash;
};
query.oninput=()=>{tier=-1;render()};
theme.addEventListener('click',render);
$('#backdrop').addEventListener('click',()=>{
 for(const frame of stage.querySelectorAll('.canvasDemo iframe'))frame.contentDocument.documentElement.toggleAttribute('data-preview',!stage.classList.contains('plain'));
});
window.addEventListener('hashchange',locate);
if(!/^#(components|case|library)/.test(location.hash))render();
locate();
