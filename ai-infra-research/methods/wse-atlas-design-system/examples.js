// These functions are both the running examples and their displayed source.
const examples = {
 switcher(host) {
   let pressed = ['graph'];
   const items = [{id:'graph', label:'计算图'}, {id:'chip', label:'芯片'}, {id:'swimlane', label:'泳道'}];
   function onToggle(id) {
     if (pressed.includes(id)) {
       if (pressed.length === 1) return;
       pressed = pressed.filter(x => x !== id);
     } else pressed = [pressed[0], id];
     view.update({items, pressed, onToggle});
   }
   const view = AtlasUI.mountViewSwitcher(host, {items, pressed, onToggle});
   return () => view.destroy();
 },
 zoom(host) {
   host.classList.add('hw-tools', 'ui-zoom');
   host.setAttribute('role', 'group');
   host.setAttribute('aria-label', '芯片缩放');
   host.dataset.liquidGlass = 'control';
   let step = 0;
   const zoom = AtlasUI.mountZoomToolbar(host, {
     label: '芯片', readout: '100%',
     onAction(action) {
       step = action === 'fit' ? 0 : step + (action === 'in' ? 1 : -1);
       zoom.update({readout: Math.round(100 * 1.2 ** step) + '%',
         disabled: step === -3 ? ['out'] : step === 5 ? ['in'] : []});
     }
   });
   return () => zoom.destroy();
 },
 inspector(host) {
   const open = document.createElement('button');
   open.textContent = '打开硬件详情';
   const panel = document.createElement('aside');
   panel.className = 'fit-panel float-panel';
   panel.id = 'hw-inspector';
   host.append(open, panel);
   open.onclick = () => {
     open.hidden = true;
     panel.hidden = false;
     AtlasUI.renderInspector(panel, {
       titleHTML: '硬件 · CHIP', closeId: 'close-hardware',
       badgeHTML: AtlasUI.statusTag('8 核', {kind:'chip'}),
       bodyHTML: '<dl class="kv-list"><dt>使能/物理核</dt><dd>8/16</dd><dt>片上 L1</dt><dd>128 MB</dd><dt>内存</dt><dd>64 GB</dd></dl>',
       onClose() { panel.hidden = true; open.hidden = false; }
     });
   };
   open.click();
 },
 popover(host) {
   host.innerHTML = `<button>图层选项</button>
     <aside class="view-layers-popover" id="view-layers-popover">
       <div class="vl-head"><h4>模型视图与图层</h4>
         <button class="vl-close" aria-label="收起图层面板"></button>
       </div>
       <div class="vl-group"><div class="vl-label">画布图层</div>
         <div class="vl-rows"><button class="vl-row" aria-pressed="true"><span>跨层依赖连线</span><i class="vl-switch"></i></button></div>
       </div>
     </aside>`;
   const [trigger, panel] = host.children;
   const toggle = panel.querySelector('.vl-row');
   function set(open) {
     AtlasUI.setPopoverOpen(panel, trigger, open);
     trigger.hidden = open;
   }
   set(true);
   trigger.onclick = () => { set(true); toggle.focus(); };
   AtlasUI.mountButton(toggle, {mode:'toggle', pressed:true});
   AtlasUI.mountButton(panel.querySelector('.vl-close'), {variant:'close', onClick:() => { set(false); trigger.focus(); }});
   panel.onkeydown = e => { if (e.key === 'Escape') panel.querySelector('.vl-close').click(); };
 },
 tooltip(host) {
   host.innerHTML = '<div class="ui-switch"><span class="modes"><button data-tooltip="保留算子分组，展开 Task">算子 × Task</button></span>'
     + '<button data-tooltip="查看 SRAM 占用">SRAM</button></div>';
   const tip = document.createElement('div');
   tip.id = 'ui-tooltip';
   tip.hidden = true;
   host.append(tip);
   return AtlasUI.mountTooltip(tip, {modeGroup: '.modes'});
 },
 tag(host) {
   host.classList.add('fit-panel');
   host.innerHTML = [
     AtlasUI.statusTag('PASS', {kind:'handoff', tone:'ok'}),
     AtlasUI.statusTag('8 核', {kind:'chip'}),
     AtlasUI.statusTag('预警', {kind:'sram', tone:'warn'}),
     AtlasUI.statusTag('超限', {kind:'sram', tone:'over'})
   ].join('');
 },
 dial(host) {
   host.innerHTML = atlasTemplates.dial;
   const dial = AtlasUI.mountProjectionDial(host.firstElementChild);
   const modes = ['iso', 'front', 'side'];
   let i = 0;
   dial.update(modes[i]);
   dial.button.onclick = () => dial.update(modes[++i % modes.length]);
 }
};
