'use strict';
const app = document.querySelector('#app');
const root = document.documentElement;
const theme = document.querySelector('#theme');
// Use live computed values, including active theme aliases. The old catalog stays frozen for regression.
function readTokens(){
 const styles=getComputedStyle(root);
 return atlasTemplates.tokenNames.map(name=>[name,styles.getPropertyValue(name).trim()||'—']);
}
const symbols = atlasTemplates.symbols.map(svg=>svg.match(/id="([^"]+)"/)[1]);
document.body.insertAdjacentHTML('afterbegin','<svg width="0" height="0" style="position:absolute" aria-hidden="true">'+atlasTemplates.symbols.join('')+'</svg>');
const esc = v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const $ = selector=>document.querySelector(selector);
const light=()=>root.dataset.theme==='light';
const value=t=>t[1];
const jump=(label,url)=>`<a class="link" href="${url}">${label} ↗</a>`;
const sourceRoot='ui/design/';
const areas=['界面颜色','状态与标签','画布与硬件','文字样式','尺寸与间距','基础值','效果与动效','中性灰'];
const neutralNames=new Set(atlasTemplates.neutralNames);
function group([name,dark,l]){
 if(neutralNames.has(name))return areas.length-1;
 if(/^--ref-/.test(name))return 5;
 if(/^--(tag-(?!height|radius|inset)|status-|hot|ready|danger|focus)/.test(name))return 1;
 if(/^--(plot-|comm-|viz-|wse-|task-|trim-|path-|dependency-)/.test(name))return 2;
 if(/^--(font-|ui-(heading|caption|body|label|amount)$)/.test(name))return 3;
 if(/(shadow|blur|motion|glow|edge|border)/.test(name))return 6;
 if(/px|^calc|^min\(/.test(dark))return 4;
 return 0;
}
const codeBlock=(label,text)=>`<section class="snippet"><div><span>${label}</span><button class="copy">复制代码</button></div><pre><code>${esc(text).replace(/('[^'\n]*'|\b(?:const|let|function|return|if|else|new|AtlasUI)\b)/g,'<em>$1</em>')}</code></pre></section>`;
let timer;
app.addEventListener('click',async e=>{
 const button=e.target.closest('[data-copy],.copy');
 if(!button)return;
 const text=button.dataset.copy??button.closest('.snippet').querySelector('code').textContent;
 let status='已复制';
 try{await navigator.clipboard.writeText(text)}catch{
   const input=document.createElement('textarea');input.value=text;app.append(input);input.select();
   if(!document.execCommand('copy')){status='请手动复制';window.prompt(status,text)}
   input.remove();
 }
 const toast=$('#toast');toast.textContent=status;toast.hidden=false;
 clearTimeout(timer);timer=setTimeout(()=>toast.hidden=true,1500);
});
let area=0;
const search=$('#search'), stage=$('#samples'), viewer=$('#viewer');
const ids=['switcher','zoom','tag','tooltip','inspector','popover','dial'];
const material={
 switcher:'Liquid Glass',zoom:'Liquid Glass',inspector:'Blur 24 · 1px',popover:'Blur 24 · 1px',
 tag:'语义色',tooltip:'Blur 16',dial:'SVG'
};
function renderTokens(){
 const tokens=readTokens();
 const q=search.value.trim().toLowerCase();
 const list=tokens.filter(t=>q?t.join(' ').toLowerCase().includes(q):area===areas.length||group(t)===area);
 $('#count').textContent=list.length+' / '+tokens.length;
 const groups=$('#filters');
 if(!groups.children.length){
  groups.innerHTML=[...areas,'全部变量'].map((name,i)=>`<button data-group="${i}">${name}</button>`).join('');
 }
 for(const b of groups.children)b.setAttribute('aria-pressed',String(!q&&area===Number(b.dataset.group)));
 const scale=!q&&area===areas.length-1;
 $('#list').classList.toggle('neutralScale',scale);
 function swatch(t){
   const n=t[0],v=value(t),css='var('+n+')',color=CSS.supports('color',v)||v.startsWith('linear-gradient');
   const style=color?'background:'+(neutralNames.has(n)&&v.includes('/')?'linear-gradient('+css+','+css+'),linear-gradient(90deg,var(--ref-neutral-950) 50%,var(--ref-neutral-50) 50%)':css):group(t)===3?(n.startsWith('--font')?'font-family:':'font:')+css:'';
   const mark=color?'':group(t)===3?'Aa':v.endsWith('px')?`<i style="width:min(100%,${v})"></i>`:'ƒ';
   return `<div class="token"><button class="swatch" style="${style}" data-copy="${esc(v)}" title="复制 ${esc(v)}" ${v==='—'?'disabled':''} aria-label="复制 ${n} 的值">${mark}</button>
   <button class="var" data-copy="${css}" title="${css}　${esc(v)}"><span>${n}</span><small>${esc(v)}</small></button></div>`;
 }
 if(scale){
  const common=[],alpha=[],fine=[];
  for(const t of list){
   (t[1].includes('/')?alpha:t[0].startsWith('--ref-neutral-')?common:fine).push(t);
  }
  const section=(name,items)=>`<details><summary>${name} <small>${items.length}</small></summary><div>${items.map(swatch).join('')}</div></details>`;
  $('#list').innerHTML=`<h3>常用灰阶 <small>${common.length}</small></h3>`+common.map(swatch).join('')+section('透明叠色',alpha)+section('细分灰阶',fine);
 }else $('#list').innerHTML=list.map(swatch).join('')||'<span>没有匹配的变量</span>';
 $('#list').scrollTop=0;
}
$('#filters').onclick=e=>{
 const key=e.target.dataset.group;
 if(key===undefined)return;
 const hash='#tokens/'+(Number(key)===areas.length?'all':key);
 if(location.hash===hash)locate();else location.hash=hash;
};
search.oninput=renderTokens;
$('.icons').innerHTML=symbols.map(id=>`<button title="${id}" aria-label="复制 ${id}" data-copy="${esc('<svg class="ui-icon" aria-hidden="true"><use href="#'+id+'"/></svg>')}"><svg class="ui-icon"><use href="#${id}"/></svg></button>`).join('');
function show(title,html){
 $('#viewer b').textContent=title;$('#content').innerHTML=html;
 viewer.showModal();
}
AtlasUI.mountButton($('#dismiss'),{variant:'close',onClick:()=>viewer.close()});
AtlasUI.mountButton($('#menuClose'),{variant:'close'});
AtlasUI.mountButton($('#menuToggle'),{variant:'icon'});
viewer.onclose=()=>{
 if(viewer.open)return;
 $('#content').replaceChildren();
 if(/^#(case|round)\//.test(location.hash))history.replaceState(null,'','#library');
};
viewer.onclick=e=>{if(e.target===viewer)viewer.close()};
function paint(){
 $('#guideLink').href='guide.html?theme='+root.dataset.theme;
 theme.textContent=light()?'☀ 浅色':'☾ 深色';
 renderTokens();
}
theme.onclick=()=>{
 root.dataset.theme=light()?'dark':'light';
 try{localStorage.atlasDocsTheme=root.dataset.theme}catch{}
 paint();
};
$('#backdrop').onclick=e=>{
 const plain=stage.classList.toggle('plain');
 e.currentTarget.setAttribute('aria-pressed',String(!plain));
};
paint();
