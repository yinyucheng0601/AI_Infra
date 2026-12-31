window.AtlasUI = window.AtlasUI || {};
// Enhance the original native button. Icon hosts may keep their own artwork and badges.
window.AtlasUI.mountButton = function mountButton(button, {
  mode = 'action', pressed = false, controlled = false, onChange,
  variant = 'host', icon, fullWidth = false, type = button.type, label, name, disabled, onClick
} = {}) {
  if (!['action', 'toggle'].includes(mode)) throw new TypeError('Unknown button mode');
  const classes = {
    primary: fullWidth ? ['primary-btn'] : ['primary-btn', 'ui-action'], secondary: ['secondary-btn', 'ui-action'],
    login: ['primary-btn', 'login-submit'],
    icon: [], back: ['to-back'], attachment: ['ag-mini-btn'],
    assistant: ['ui-assistant'], close: [], host: []
  };
  if (!Object.hasOwn(classes, variant)) throw new TypeError('Unknown button variant');
  if (classes[variant].length) button.classList.add(...classes[variant]);
  // Action, layout and artwork are independent. Existing callers can still use
  // back and attachment. Icon-only controls never submit a surrounding form.
  const iconOnly = ['icon','close','back','attachment'].includes(variant);
  if (iconOnly) {
    button.classList.add('ui-icon-button');
    type = 'button';
    if (variant === 'close') icon = 'close';
    else if (variant === 'back') icon = 'back';
    else if (variant === 'attachment') icon = 'plus';
    name ??= button.getAttribute('aria-label') || button.title || (icon === 'close' ? '关闭' : null);
  }
  function drawIcon(key) {
    const symbol = document.getElementById('ui-' + key);
    if (symbol?.localName !== 'symbol') throw new TypeError('Unknown button icon: ' + key);
    const doc = button.ownerDocument;
    const svg = doc.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.classList.add('ui-icon');
    svg.setAttribute('aria-hidden','true');
    if (doc === document) {
      const use = doc.createElementNS(svg.namespaceURI,'use');
      use.setAttribute('href','#' + symbol.id);
      svg.append(use);
    } else {
      // SVG references cannot resolve the parent sprite across a frame boundary.
      svg.setAttribute('viewBox',symbol.getAttribute('viewBox'));
      for (const shape of symbol.children) svg.append(doc.importNode(shape,true));
    }
    if (['prev','next','back','close'].includes(key)) button.dataset.uiAction = key;
    else if (['prev','next','back'].includes(button.dataset.uiAction)) delete button.dataset.uiAction;
    // Close replaces a legacy text cross. Other icons preserve counters and glass layers.
    if (variant === 'close') {
      svg.setAttribute('viewBox',symbol.getAttribute('viewBox'));
      button.replaceChildren(svg);
    } else {
      const previous = button.querySelector(':scope > svg.ui-icon');
      if (previous) previous.replaceWith(svg);
      else button.prepend(svg);
    }
  }
  button.type = type;
  if (name != null) button.setAttribute('aria-label', name);
  const toggle = mode === 'toggle';
  function update({label, disabled, pressed, icon}) {
    if (iconOnly && icon) drawIcon(variant === 'close' ? 'close' : icon);
    if (toggle && pressed != null) {
      const value = String(Boolean(pressed));
      if (button.getAttribute('aria-pressed') !== value) button.setAttribute('aria-pressed', value);
    }
    if (label != null) {
      if (iconOnly) button.setAttribute('aria-label', label);
      else button.textContent = label;
    }
    if (disabled != null) button.disabled = Boolean(disabled);
  }
  update({label, disabled, pressed, icon});
  if (toggle) {
    button.onclick = () => {
      const next = button.getAttribute('aria-pressed') !== 'true';
      // Controlled hosts render the next value on a replacement node.
      if (!controlled) update({pressed:next});
      onChange?.(next);
    };
  } else if (onClick) button.onclick = onClick;
  return {update, focus: options => button.focus(options)};
};

// Pair the two split-pane actions without changing either host callback.
window.AtlasUI.mountPaneActions = function mountPaneActions(solo, close, {onSolo, onClose}) {
  if (solo) AtlasUI.mountButton(solo, {variant:'icon', icon:'fit', onClick:onSolo});
  if (close) AtlasUI.mountButton(close, {variant:'close', onClick:onClose});
};

// The element remains the source of truth for values, native validation and autofill.
(function (ui) {
  const bindings = new WeakMap();
  function mount(field, events) {
    bindings.get(field)?.abort();
    const group = new AbortController();
    bindings.set(field, group);
    for (const [name, listener] of Object.entries(events)) {
      if (listener) field.addEventListener(name, listener, {signal: group.signal});
    }
    return {destroy: () => group.abort(), focus: options => field.focus(options)};
  }
  ui.mountInput = (field, {onInput, onKeyDown, onFocus} = {}) =>
    mount(field, {input:onInput, keydown:onKeyDown, focus:onFocus});
  ui.mountSelect = (field, onChange) => mount(field, {
    change: event => onChange(field.value, event)
  });

  // Read only on submit. Keep coercion and trimming in the calling form.
  ui.readFields = (form, attribute, read = field => field.value) =>
    Object.fromEntries(Array.from(form.querySelectorAll('[' + attribute + ']'),
      field => [field.getAttribute(attribute), read(field)]));
})(window.AtlasUI = window.AtlasUI || {});


// Keep the value and the selection on the native text control.
window.AtlasUI.mountComposer = function mountComposer(field, {submit, dismiss, onText}) {
  return window.AtlasUI.mountInput(field, {
    onKeyDown(event) {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        submit();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        dismiss();
      }
    },
    onInput() { onText(field.value); }
  });
};

window.AtlasUI.mountFileUpload = function mountFileUpload(zone, {inputs, onDrop}) {
  const group = new AbortController();
  const listen = (el, type, fn) => el.addEventListener(type, fn, {signal:group.signal});
  const leave = () => zone.classList.remove('is-dragover');
  listen(zone, 'dragover', event => {
    event.preventDefault();
    zone.classList.add('is-dragover');
  });
  listen(zone, 'dragleave', leave);
  listen(zone, 'drop', event => {
    event.preventDefault();
    leave();
    const data = event.dataTransfer;
    const entries = [...data.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
    onDrop(data.files, entries);
  });
  for (const [input, receive] of inputs) {
    listen(input, 'change', () => {
      receive(input.files);
      input.value = '';
    });
  }
  return {destroy() { group.abort(); leave(); }};
};

window.AtlasUI.fileSlot = function fileSlot({title, origin, detail, state, status}) {
  const text = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const source = origin == null ? '' : `<span class="artifact-origin">${text(origin)}</span>`;
  const badge = window.AtlasUI.statusTag(status, {kind:'artifact', tone:state.replace(/^is-/, '')});
  return `<div class="artifact-slot ${state}"><div class="artifact-slot-main">
    <div class="artifact-slot-head"><strong>${text(title)}</strong>${source}</div>
    <div class="artifact-slot-desc">${text(detail)}</div>
  </div>${badge}</div>`;
};

// Preserve strict selection and let the native select handle keyboard and form behavior.
window.AtlasUI.renderOptions = function renderOptions(options, current) {
  return options.map(([id, label]) => {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = label;
    option.defaultSelected = id === current;
    return option.outerHTML;
  }).join('');
};

window.AtlasUI = window.AtlasUI || {};
// Bind the current rows, leaving pressed/current flags and rerendering to the host.
window.AtlasUI.mountOptionList = function mountOptionList(root, {attribute, onChange, verticalKeys = false}) {
  const selector = 'button[' + attribute + ']';
  const buttons = [...root.querySelectorAll(selector)];
  if (onChange) for (const button of buttons) {
    button.onclick = event => {
      if (!button.disabled) onChange(button.getAttribute(attribute), button, event);
    };
  }
  if (verticalKeys) root.onkeydown = event => {
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    const n = buttons.length;
    const next = {ArrowDown:(index+1)%n, ArrowUp:(index+n-1)%n, Home:0, End:n-1}[event.key];
    if (next == null) return;
    event.preventDefault();
    buttons[next].focus();
  };
  return buttons;
};

// One template for text segments. Render first, then bind the host callbacks.
window.AtlasUI.renderSegmentedControl = function renderSegmentedControl({
  label, options, value, variant = 'standard', attribute = 'data-segment', className = ''
}) {
  if (!/^data-[a-z][a-z0-9-]*$/.test(attribute)) throw new TypeError('Invalid segment attribute');
  if (!['standard','secondary'].includes(variant)) throw new TypeError('Unknown segment variant');
  const group = document.createElement('div');
  group.className = (className + ' ui-switch').trim();
  group.dataset.segmentVariant = variant;
  group.setAttribute('role','group');
  group.setAttribute('aria-label',label);
  for (const [id, text] of options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute(attribute, id);
    button.setAttribute('aria-pressed',String(id) === String(value));
    button.textContent = text;
    group.append(button);
  }
  return group.outerHTML;
};

// Controlled selection. The host owns business state, including repeated clicks.
// Secondary tabs point to one host-rendered panel. Global views use ViewSwitcher.
window.AtlasUI.mountSegmentedControl = function mountSegmentedControl(root, {
  mode = 'choice', attribute = 'data-segment', value, onChange, activeClass, panel, arrowKeys = false, verticalKeys = false
}) {
  const tabs = mode === 'tabs';
  if (!tabs && mode !== 'choice') throw new TypeError('Unknown segmented control mode');
  if (tabs) {
    if (!panel?.id) throw new TypeError('Tabs require a panel id');
    root.setAttribute('role', 'tablist');
    panel.setAttribute('role', 'tabpanel');
  }
  const buttons = window.AtlasUI.mountOptionList(root, {attribute, onChange, verticalKeys});
  for (const [index, button] of buttons.entries()) {
    if (tabs) {
      button.id ||= panel.id + '-tab-' + index;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', panel.id);
    }
  }
  function update(next) {
    for (const button of buttons) {
      const active = button.getAttribute(attribute) === String(next);
      button.setAttribute('aria-pressed', String(active));
      if (activeClass) button.classList.toggle(activeClass, active);
      if (tabs) {
        button.setAttribute('aria-selected', String(active));
        if (active) panel.setAttribute('aria-labelledby', button.id);
      }
    }
  }
  // Omit value for views that already render pressed state, including independent overlay flags.
  if (value !== undefined || tabs) update(value);
  // Opt in only when the host does not handle these keys.
  if (tabs && arrowKeys) root.onkeydown = event => {
    const enabled = buttons.filter(b => !b.disabled);
    const i = enabled.indexOf(event.target);
    if (i < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
    const n = enabled.length;
    const index = {ArrowLeft:(i+n-1)%n, ArrowRight:(i+1)%n, Home:0, End:n-1}[event.key];
    if (index == null) return;
    event.preventDefault();
    enabled[index].focus();
  };
  return {update};
};

// The host supplies plain text, stable keys and the current selection.
window.AtlasUI.renderOptionCards = function renderOptionCards({attribute, options, value}) {
  if (!/^data-[a-z][a-z0-9-]*$/.test(attribute)) throw new TypeError('Invalid list attribute');
  return options.map(([id, label, badge]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'item-btn ui-card';
    button.setAttribute(attribute, id);
    button.setAttribute('aria-pressed', id === value);
    button.innerHTML = '<span class="item-btn-top"><span></span>' + AtlasUI.statusTag(badge, {kind:'chip'}) + '</span>';
    button.firstElementChild.firstElementChild.textContent = label;
    return button.outerHTML;
  }).join('');
};

/* Liquid Glass Controls v2.0.0 — classic script, no build step. */
(() => {
"use strict";
if (window.LiquidGlassControls) return;
/*
MIT License

Copyright (c) 2026 Riz Roze

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
/**
 * Liquid Glass — Real optical refraction for the web.
 *
 * Uses Canvas 2D to generate displacement maps fed into SVG feDisplacementMap
 * filters. Three separate passes (one per RGB channel) with slightly different
 * scale values create chromatic aberration at the edges.
 *
 * Chromium only. Safari/Firefox fall back to regular backdrop-filter: blur().
 *
 * @see https://github.com/rizzytoday/liquid-glass
 * @license MIT
 */

// Screen-space slab approximation. Separate transmitted face and compressed
// sidewall rays; both sample the live DOM backdrop. No WebGL or fixed tint.
function renderB(el,v,id,r){
 const w=Math.round(el.clientWidth),h=Math.round(el.clientHeight),ss=3;
 // A hidden pane has no surface. ResizeObserver repaints it on reveal.
 if(!w || !h)return;
 const W=w*ss,H=h*ss,scale=Math.max(128,h*1.5),c=document.createElement('canvas');c.width=W;c.height=H;
 const ctx=c.getContext('2d'),face=ctx.createImageData(W,H),rim=ctx.createImageData(W,H),mask=ctx.createImageData(W,H),light=ctx.createImageData(W,H);
 const bezel=Math.min(h*.44,v.bezel*h/74),rimWidth=v.rimWidth*Math.sqrt(h/74),depth=v.depth*h/74;
 const faceGain=.23+1.15*Math.min(1,Math.pow(74/h,4));
 // Focus changes both the radial highlight width and its angular concentration.
 // Keep the approved default (28) as the width reference.
 const focus=Math.max(0,Math.min(100,v.power));
 const spread=Math.exp((28-focus)/45);
 const angularPower=.45+8*Math.pow(focus/100,1.5);
 // Do not encode a small face displacement against the much larger rim range:
 // the previous shared 285px range quantized face offsets to >1 CSS pixel.
 const faceScale=Math.max(8,Math.ceil(depth*(v.strength/60)*faceGain*2.5));
 for(let py=0;py<H;py++)for(let px=0;px<W;px++){
  const x=(px+.5)/ss,y=(py+.5)/ss,i=(py*W+px)*4,d=-sdf(x,y,w,h,r),e=.15;
  let gx=sdf(x+e,y,w,h,r)-sdf(x-e,y,w,h,r),gy=sdf(x,y+e,w,h,r)-sdf(x,y-e,w,h,r),n=Math.hypot(gx,gy)||1;gx/=n;gy/=n;
  let dx=0,dy=0,nx=0,ny=0,nz=1;
  if(d>0&&d<bezel){
   const t=d/bezel,q=1-t,slope=Math.pow(q,3)/Math.pow(Math.max(.0001,1-q**4),.75);
   nz=1/Math.sqrt(1+slope*slope);nx=gx*slope*nz;ny=gy*slope*nz;
   const eta=1/v.ior,f=eta*nz-Math.sqrt(1-eta*eta*(1-nz*nz)),tz=-eta+f*nz;
   const height=depth*(.28+.72*Math.pow(1-q**4,.25));
   const travel=height/Math.max(.1,-tz)*(v.strength/60)*faceGain;
   // feDisplacementMap is an inverse lookup (output -> source), not a forward
   // motion vector. Sample outward to contract the transmitted image at bevels.
   const entry=Math.min(1,d/2),fade=entry*entry*(3-2*entry);
   dx=-f*nx*travel*fade;dy=-f*ny*travel*fade;
  }
  function encode(img,a,b,range=scale){img.data.set([Math.round(127.5+a/range*255),Math.round(127.5+b/range*255),128,255],i)}
  encode(face,dx,dy,faceScale);
  const t=Math.max(0,Math.min(1,d/Math.max(1,rimWidth)));
  // The rim transports an interior strip to the narrow thickness band.
  const reach=Math.max(0,h*.45-d*.8);
  encode(rim,-gx*reach,-gy*reach);
  const aa=Math.min(1,Math.max(0,d*ss+.5));
  // Reserve the outer ~0.8 CSS px for the air/glass highlight. The coloured
  // thickness starts underneath it, rather than painting over the silhouette.
  const colourD=d-.85,colourGate=Math.max(0,Math.min(1,colourD*2));
  const band=(Math.exp(-Math.pow((colourD-rimWidth*.43)/(rimWidth*.36),2))+.16*Math.exp(-Math.pow((colourD-rimWidth*1.15)/(rimWidth*.30),2)))*aa*colourGate;
  mask.data.set([255,255,255,Math.round(255*Math.min(1,band)*v.rim/100)],i);
  const facing=-gx*.56-gy*.83;
  // A nearby upper-left area light also varies with position. Normal-only
  // lighting makes every pixel along a straight top edge equally bright.
  // Broad softbox rather than a very close point light: keep a readable top
  // highlight across long toolbars, with a gentle 1 -> 0.33 horizontal falloff.
  const lightFalloff=Math.exp(-1.1*Math.pow(x/w,.9)-.35*y/h);
  const edge=Math.exp(-Math.pow((d-.48)/(.44*Math.sqrt(spread)),2));
  const bevel=Math.exp(-Math.pow((d-rimWidth*.88)/(rimWidth*.65*spread),2));
  const soft=Math.exp(-Math.pow((d-rimWidth*1.4)/(rimWidth*1.6*spread),2));
  const directional=Math.pow(Math.max(0,facing),angularPower);
  const returnLight=Math.pow(Math.max(0,gx*.62+gy*.78),angularPower);
  const innerReflection=Math.exp(-Math.pow((d-rimWidth*1.7)/(rimWidth*1.2*spread),2));
  // No constant rim term: the highlight must disappear away from the light,
  // otherwise the entire silhouette becomes a white UI border in dark mode.
  const outerWhite=edge*1.2*Math.pow(Math.max(0,facing),Math.max(2,angularPower))*v.shine*lightFalloff;
  const primaryReflection=(bevel*.24*directional+soft*.07*directional)*lightFalloff;
  // Lower-right environment reflection has its own footprint; it must not be
  // attenuated a second time by the upper-left key light's distance field.
  const returnFalloff=Math.exp(-Math.pow((x/w-.91)/.30,2));
  const returnCore=Math.exp(-Math.pow((d-rimWidth*.90)/(rimWidth*.32*spread),2));
  const returnHalo=Math.exp(-Math.pow((d-rimWidth*1.25)/(rimWidth*.50*spread),2));
  const secondaryReflection=(returnCore*.45+returnHalo*.12)*returnLight*returnFalloff;
  const innerWhite=(primaryReflection+secondaryReflection)*v.shine*(h<100?.65:1);
  const white=outerWhite+innerWhite;
  const innerShade=Math.exp(-Math.pow((d-h*.085)/(h*.045),2))*.025*Math.max(0,facing);
  const dark=Math.exp(-Math.pow((d-rimWidth*.8)/.75,2))*(.012+.04*Math.max(0,-facing))+innerShade;
  const a=Math.max(white,dark)*aa;
  const tone=white>=dark?255:35;
  light.data.set([tone,tone,tone,Math.round(Math.min(1,a)*255)],i);
 }
 function url(img){ctx.putImageData(img,0,0);return c.toDataURL()}
 const fURL=url(face),rURL=url(rim),mURL=url(mask),lURL=url(light);
 el.querySelector('.liquid-b-shine').style.backgroundImage=`url(${lURL})`;
 el.querySelector('.liquid-b-shine').style.backgroundSize='100% 100%';
 let svg=document.getElementById(id+'-svg');if(!svg){svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.id=id+'-svg';svg.style.cssText='position:absolute;width:0;height:0;pointer-events:none';document.body.append(svg)}
 const img=(u,result)=>`<feImage href="${u}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="${result}"/>`;
 svg.innerHTML=`<filter id="${id}" color-interpolation-filters="sRGB" x="-30%" y="-100%" width="160%" height="300%">${img(fURL,'rawFaceMap')}<feGaussianBlur in="rawFaceMap" stdDeviation=".35" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="${v.strength===0?0:faceScale}" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="${0.22}" result="face"/><feMorphology in="SourceGraphic" operator="erode" radius="2" result="rimChroma"/><feGaussianBlur in="rimChroma" stdDeviation="1" result="rimBackdrop"/>${img(rURL,'rimMap')}<feDisplacementMap in="rimBackdrop" in2="rimMap" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="sideSample"/><feColorMatrix in="sideSample" type="saturate" values="1.3" result="rimColor"/>${img(mURL,'mask')}<feComposite in="rimColor" in2="mask" operator="in" result="side"/><feComposite in="side" in2="face" operator="over"/></filter>`;
 const filter=/Chrome/.test(navigator.userAgent)?`url(#${id}) blur(${v.blur}px)`:`blur(${v.blur}px)`;el.style.backdropFilter=filter;el.style.webkitBackdropFilter=filter;
}


function sdf(x,y,w,h,r){let qx=Math.abs(x-w/2)-(w/2-r),qy=Math.abs(y-h/2)-(h/2-r);return Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-r}
let slabId=0;
function createLiquidGlass(element,options){
 if(element.dataset.liquidGlass==='panel')return {destroy(){}};
 const id='liquid-slab-'+(++slabId),shine=document.createElement('span');
 shine.className='liquid-b-shine';shine.setAttribute('aria-hidden','true');element.append(shine);
 let raf=0;
 const render=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>renderB(element,activeSettings(),id,options.borderRadius));};
 const resize=new ResizeObserver(render);resize.observe(element);render();
 return {destroy(){resize.disconnect();cancelAnimationFrame(raf);shine.remove();document.getElementById(id+'-svg')?.remove();}};
}

const presets=Object.freeze({
 control:Object.freeze({}),
 panel:Object.freeze({}),
 icon:Object.freeze({})
});
const selector='[data-liquid-glass]:not(.ub-warning)';
const instances=new Map();
const defaults={strength:100,bezel:36,shine:2.2,power:28,depth:37,blur:1,rim:95,rimWidth:2.75,ior:1.5};
const limits={strength:[0,100],bezel:[2,36],shine:[0,6],power:[0,100],depth:[0,48],blur:[0,20],rim:[0,100],rimWidth:[1,6],ior:[1,1.8]};
let tuning={...defaults};
let darkShine=.8;
try{const saved=JSON.parse(localStorage.getItem('liquid-glass-controls-dark-shine'));if(Number.isFinite(saved))darkShine=Math.max(0,Math.min(6,saved));}catch{}
function activeSettings(){return {...tuning,...(document.documentElement.dataset.theme!=='light'?{shine:darkShine}:{})};}
function normalize(values){for(const key of Object.keys(defaults))if(Number.isFinite(values?.[key]))tuning[key]=Math.max(limits[key][0],Math.min(limits[key][1],values[key]));}
try{normalize(JSON.parse(localStorage.getItem('liquid-glass-controls-v2')));}catch{}
const properties=['backdrop-filter','-webkit-backdrop-filter','background'];
let observer=null,frame=0,started=false;
function restore(element,record){
 record.glass.destroy();
 for(const [name,value,priority] of record.styles){
  if(value)element.style.setProperty(name,value,priority);else element.style.removeProperty(name);
 }
}
function remove(element){const record=instances.get(element);if(record){instances.delete(element);restore(element,record);}}
function refresh(){
 if(!started)return;
 const candidates=new Set(document.querySelectorAll(selector));
 for(const element of instances.keys())if(!candidates.has(element))remove(element);
 for(const element of candidates){
  const preset=element.getAttribute('data-liquid-glass');
  const rect=element.getBoundingClientRect(),css=getComputedStyle(element);
  const visible=rect.width>0&&rect.height>0&&css.visibility!=='hidden';
  const radius=Math.min(parseFloat(css.borderTopLeftRadius)||0,rect.width/2,rect.height/2);
  const record=instances.get(element);
  if(record&&(!visible||record.preset!==preset||record.radius!==radius))remove(element);
  if(!visible||!presets[preset]||instances.has(element))continue;
  const styles=properties.map(name=>[name,element.style.getPropertyValue(name),element.style.getPropertyPriority(name)]);
  const glass=createLiquidGlass(element,{...presets[preset],borderRadius:radius});
  instances.set(element,{glass,styles,preset,radius});
 }
}
function schedule(){if(!started||frame)return;frame=requestAnimationFrame(()=>{frame=0;refresh();});}
function start(){
 if(started)return;started=true;
 observer=new MutationObserver(records=>{if(records.some(r=>r.attributeName==='data-theme')){for(const element of [...instances.keys()])remove(element);window.dispatchEvent(new Event('glass-theme-change'));}schedule();});
 observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['data-theme','data-liquid-glass','hidden','class','style']});
 window.addEventListener('resize',schedule);
 refresh();
}
function disconnect(){
 started=false;if(observer)observer.disconnect();observer=null;
 cancelAnimationFrame(frame);frame=0;window.removeEventListener('resize',schedule);
 for(const element of instances.keys())remove(element);
}
window.LiquidGlassControls=Object.freeze({
 version:'2.0.0',
 init(element,preset='control'){
  if(!presets[preset])throw new Error('Unknown liquid glass preset: '+preset);
  element.setAttribute('data-liquid-glass',preset);start();refresh();return element;
 },
 destroy(element){element.removeAttribute('data-liquid-glass');remove(element);},
 getSettings(){return activeSettings();},
 configure(values){const next={...values};if(document.documentElement.dataset.theme!=='light'){if(Number.isFinite(next.shine))darkShine=Math.max(0,Math.min(6,next.shine));delete next.shine;}normalize(next);try{localStorage.setItem('liquid-glass-controls-dark-shine',JSON.stringify(darkShine));localStorage.setItem("liquid-glass-controls-v2",JSON.stringify(tuning));}catch{}for(const element of [...instances.keys()])remove(element);schedule();},
 refresh,start,disconnect
});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
window.addEventListener('pagehide',disconnect);
window.addEventListener('pageshow',start);
})();

// The host decides which panes can open and how a third choice changes the pair.
window.AtlasUI = window.AtlasUI || {};
window.AtlasUI.mountViewSwitcher = function mountViewSwitcher(container, props) {
  let group;
  function update({items, pressed, onToggle, exclusive = false, label = '视角单屏或双屏开关'}) {
    const single = pressed.length === 1;
    const next = document.createElement('div');
    next.className = 'view-toggles';
    next.dataset.liquidGlass = 'control';
    next.setAttribute('role', 'group');
    next.setAttribute('aria-label', label);
    for (const {id, label} of items) {
      const active = pressed.includes(id);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'view-toggle-btn';
      button.dataset.view = id;
      button.setAttribute('aria-pressed', String(active));
      button.title = exclusive ? label : active
        ? (single ? `当前全屏视图：${label}` : `点击关闭「${label}」，另一视图自动全屏`)
        : (single ? `点击分屏打开「${label}」` : `点击将右侧分屏切换为「${label}」`);
      button.innerHTML = `
        <i class="vt-dot" aria-hidden="true"></i>
        <span></span>
        ${!exclusive && !active && single ? '<span class="vt-plus" aria-hidden="true">+</span>' : ''}
      `;
      button.querySelector('span').textContent = label;
      button.onclick = () => {
        if (exclusive) select(id);
        onToggle(id);
      };
      next.append(button);
    }
    // Retain the host's original replacement, focus and glass refresh behavior.
    container.replaceChildren(next);
    group = next;
  }
  function select(id) {
    for (const button of group.querySelectorAll('[data-view]')) {
      button.setAttribute('aria-pressed', String(button.dataset.view === id));
    }
  }
  update(props);
  return { update, select, destroy() { group.remove(); } };
};


// The host controls the allowed split and the per-pane refit strategy.
window.AtlasUI.mountDivider = function mountDivider(div, {min, max, onChange, onCommit, onReset}) {
  const controller = new AbortController();
  const listen = (name, handler) => div.addEventListener(name, handler, {signal: controller.signal});
  let dragging = false;
  listen('pointerdown', event => {
    if (event.button !== 0) return;
    dragging = true;
    div.setPointerCapture(event.pointerId);
    div.classList.add('dragging');
  });
  listen('pointermove', event => {
    if (!dragging) return;
    const pct = Math.round((event.clientX / window.innerWidth) * 100);
    onChange(Math.max(min, Math.min(max, pct)));
  });
  function stop() {
    if (!dragging) return;
    dragging = false;
    div.classList.remove('dragging');
    onCommit();
  }
  listen('pointerup', stop);
  listen('pointercancel', stop);
  listen('dblclick', onReset);
  return {destroy() { controller.abort(); div.classList.remove('dragging'); }};
};

window.AtlasUI = window.AtlasUI || {};
// Reuse the existing SVG. Additional panes get independent markers, without duplicate IDs.
window.AtlasUI.mountProjectionDial = function mountProjectionDial(template, {id, parent} = {}) {
  const dial = parent ? template.cloneNode(true) : template;
  if (parent) {
    dial.id = id;
    dial.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    parent.append(dial);
  }
  const button = dial.querySelector('.dial-btn');
  const caption = dial.querySelector('.dial-caption');
  const marker = dial.querySelector('g:has(.dial-marker)');
  const paths = dial.querySelectorAll('.dial-cube path');
  const defaultAngle = {iso:-35, front:0, side:90};
  const cube = ['M74 45 99 59 74 74 49 59Z', 'M49 59 74 74 74 103 49 88Z', 'M74 74 99 59 99 88 74 103Z'];
  function update(mode, {flatLabel = 'Front', angle = defaultAngle[mode], title, includeValue = false} = {}) {
    const isoLabel = angle === defaultAngle.iso ? '2.5D' : angle + '°';
    caption.textContent = mode === 'iso' ? isoLabel : mode === 'front' ? flatLabel : 'Side';
    marker.setAttribute('transform', 'rotate(' + angle + ' 74 74)');
    paths.forEach((path, i) => path.setAttribute('d', mode === 'iso' ? cube[i] : 'M49 49H99V99H49Z'));
    if (title) {
      button.title = title;
      button.setAttribute('aria-label', includeValue ? caption.textContent + ' · ' + title : title);
    }
  }
  return { element: dial, button, update };
};

window.AtlasUI = window.AtlasUI || {};
// Two camera poses on the existing product dial. The scene owns its geometry.
window.AtlasUI.mountProjectionSwitch = function(host, {value='iso', onChange}={}) {
  if(!host.matches('.view-dial')){
    if(!AtlasUI.projectionDialTemplate)throw Error('Load the canvas kit or provide the product .view-dial element');
    const template=document.createElement('template');
    template.innerHTML=AtlasUI.projectionDialTemplate;
    const el=template.content.firstElementChild;
    el.removeAttribute('id');
    el.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
    host.replaceChildren(el);
    host=el;
  }
  const dial=AtlasUI.mountProjectionDial(host);
  let flatLabel='Top';
  function update(mode,label=flatLabel) {
    flatLabel=label;
    value=mode;
    dial.element.dataset.projection=mode;
    dial.update(mode==='top'?'front':'iso',{
      flatLabel, includeValue:true,
      title:mode==='top'?'切换到 2.5D':'切换到 '+flatLabel
    });
  }
  dial.button.onclick=()=>{
    update(value==='iso'?'top':'iso');
    onChange?.(value);
  };
  update(value);
  return {...dial, update, get flatLabel(){return flatLabel}};
};

AtlasUI.projectionDialTemplate="<div id=\"view-dial\" class=\"view-dial\">\n        <button type=\"button\" id=\"dial-btn\" class=\"dial-btn\" title=\"切换视角：2.5D 整网 / Front 层内计算图 / Side 侧视\">\n          <svg viewBox=\"0 0 148 148\" aria-hidden=\"true\">\n            \n<path class=\"dial-ring\" d=\"M86 19 A56 56 0 0 1 129 62 M129 86 A56 56 0 0 1 86 129 M62 129 A56 56 0 0 1 19 86 M19 62 A56 56 0 0 1 62 19\"/>\n<text class=\"dial-label\" x=\"74\" y=\"21\">0°</text><text class=\"dial-label\" x=\"135\" y=\"77\">90°</text><text class=\"dial-label\" x=\"74\" y=\"134\">180°</text><text class=\"dial-label\" x=\"13\" y=\"77\">-90°</text>\n<g id=\"dial-marker\" transform=\"rotate(-35 74 74)\"><rect class=\"dial-marker\" x=\"70\" y=\"14\" width=\"8\" height=\"8\"/></g>\n\n            <g id=\"dial-cube\" class=\"dial-cube\">\n              <path d=\"M74 45 99 59 74 74 49 59Z\" fill=\"var(--surface)\" stroke=\"var(--ink)\" stroke-width=\"1.4\" stroke-linejoin=\"round\"/>\n              <path d=\"M49 59 74 74 74 103 49 88Z\" fill=\"var(--panel)\" stroke=\"var(--ink)\" stroke-width=\"1.4\" stroke-linejoin=\"round\"/>\n              <path d=\"M74 74 99 59 99 88 74 103Z\" fill=\"var(--line)\" stroke=\"var(--ink)\" stroke-width=\"1.4\" stroke-linejoin=\"round\"/>\n            </g>\n          </svg>\n        </button>\n        <span id=\"dial-caption\" class=\"dial-caption\">2.5D</span>\n      </div>";
(()=>{const find = selector => document.querySelector(selector);
// DeepSeek V4 Flash Decode State transport icons
const [playIcon,pauseIcon,restartIcon] = [
`<svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20"><path d="M5 3Q5 1 7 2L18 9Q19 10 18 11L7 18Q5 19 5 17Z"/></svg>`,
`<svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20"><rect x="4" y="3" width="4" height="14" rx="1"/><rect x="12" y="3" width="4" height="14" rx="1"/></svg>`,
`<svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20"><path d="M3 8A7.2 7.2 0 1 1 4.4 14M3 3V8H8"/></svg>`
];

// One transport for both tensor views. Each view owns its clock.
window.atlasTransport = {
  render(name) {
    const icons = {playIcon,restartIcon};
    return `        <div class="tensor-transport training-progress" role="group" aria-label="${name}播放">
          <div class="mb-process">
            <button type="button" data-ts-play title="播放${name}" aria-label="播放${name}">${icons.playIcon}</button>
            <button type="button" data-ts-reset aria-label="从头播放${name}" title="从头播放">${icons.restartIcon}</button>
          </div>
          <div class="request-track"><input type="range" data-ts-progress min="0" max="100" step="any" value="0" aria-label="${name}进度"></div>
          <output class="ts-pct" data-ts-pct></output>
          <button type="button" data-ts-rate aria-label="切换播放速度" title="切换播放速度">1×</button>
        </div>
`;
  },
  bind(root, {onPlay, onReset, onSeek, getRate, onRate}) {
    const control = name => root.querySelector('[data-ts-'+name+']');
    const range = control('progress');
    const rate = control('rate');
    rate.textContent = getRate() + '×';
    AtlasUI.mountButton(control('play'), {variant:'icon', onClick:onPlay});
    AtlasUI.mountButton(control('reset'), {variant:'icon', onClick:onReset});
    range.oninput = () => onSeek(Number(range.value));
    rate.onclick = () => {
      const current = getRate();
      const next = current === 1 ? 2 : current === 2 ? .5 : 1;
      rate.textContent = next + '×';
      onRate(next);
    };
  },
  update(root, progress, playing, name) {
    const bar = root.querySelector('.tensor-transport');
    if (!bar) return;
    const range = bar.querySelector('[data-ts-progress]');
    range.value = progress;
    range.style.setProperty('--played',progress+'%');
    bar.querySelector('[data-ts-pct]').textContent = Math.round(progress)+'%';
    const play = bar.querySelector('[data-ts-play]');
    if (play.dataset.playing !== String(playing)) {
      play.dataset.playing = String(playing);
      play.innerHTML = playing ? pauseIcon : playIcon;
    }
    play.title = (playing ? '暂停' : progress >= 100 ? '重播' : '播放') + name;
    play.setAttribute('aria-label',play.title);
  }
};

})();
// Host supplies measurements and presentation tokens. Never accept raw label HTML.
(function (ui) {
  const text = v => String(v ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const attr = (name,value) => value == null ? '' : ` ${name}="${text(value)}"`;
  const cls = value => attr('class',value);

  ui.renderCrumb = ({label, current, id, level, title, className}) =>
    `<button type="button"${attr('id',id)}${attr('data-hwlv',level)}${cls(className)}${current?' aria-current="location"':''}${attr('title',title)}>${text(label)}</button>`;

  ui.renderMetric = (label,value,{box,tone,key,title,hidden=false,containerKey,inline=false}={}) => {
    if (inline) return `<span${cls(box)}${attr('title',title)}><b>${text(value)}</b> ${text(label)}</span>`;
    return `<div${cls(box)}${attr('data-sw',containerKey)}${hidden?' hidden':''}${attr('title',title)}><span>${text(label)}</span><strong${cls(tone)}${attr('data-sw',key)}>${text(value)}</strong></div>`;
  };

  ui.legendItem = (label,{color,marker,wrapper,value}={}) => {
    const style = color ? attr('style','background:'+color) : '';
    const count = value == null ? '' : ` <b>${text(value)}</b>`;
    return `<span${cls(wrapper)}><i${cls(marker)}${style}></i>${text(label)}${count}</span>`;
  };

  // Denominators, visibility and any minimum widths stay with the measurement.
  ui.barSegment = (percent,{color,className,decimals=1,title,compact=false}={}) => {
    const tag = compact ? 'i' : 'span';
    const style = 'width:'+percent.toFixed(decimals)+'%'+(color?';background:'+color:'');
    return `<${tag}${cls(className)}${attr('style',style)}${attr('title',title)}></${tag}>`;
  };
})(window.AtlasUI = window.AtlasUI || {});

// Reuse the same row templates with host-specific labels and measurements.
window.AtlasUI.renderBreadcrumb = function renderBreadcrumb(items) {
  return items.map(window.AtlasUI.renderCrumb).join('<span class="sep">›</span>');
};
window.AtlasUI.renderMetrics = function renderMetrics(rows, defaults = {}) {
  return rows.map(([label, value, options]) =>
    window.AtlasUI.renderMetric(label, value, {...defaults, ...options})).join('');
};

window.AtlasUI = window.AtlasUI || {};
(() => {
  // Preserve distinct compact handoff pills and standard inspector tags.
  const variants = {
    handoff: 'td-dev-pill',
    chip: 'chip-tag ui-tag',
    sram: 'sram-pill ui-tag',
    metric: 'ui-tag diag-metric',
    evidence: 'ui-tag diag-ev-tag',
    artifact: 'artifact-status-pill',
    shard: 'sw-l3-shard-chip'
  };
  const entities = {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};
  // Counts inside existing toolbar buttons keep their node and native visibility.
  window.AtlasUI.updateStatusTag = function updateStatusTag(node, text, {hidden, error} = {}) {
    node.textContent = String(text ?? '');
    if (hidden != null) node.hidden = Boolean(hidden);
    if (error != null) node.classList.toggle('is-error', Boolean(error));
  };
  window.AtlasUI.statusTag = function statusTag(text, {kind, tone = ''}) {
    if (!Object.hasOwn(variants, kind)) throw new TypeError('Unknown status tag variant');
    const suffix = /^[a-z][\w-]*$/i.test(tone) ? ' ' + (tone === 'compute' ? tone : 'is-' + tone) : '';
    const label = String(text ?? '').replace(/[&<>"']/g, char => entities[char]);
    return '<span class="' + variants[kind] + suffix + '">' + label + '</span>';
  };
})();
