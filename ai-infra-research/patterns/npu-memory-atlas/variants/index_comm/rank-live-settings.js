// Only installed in the material variant. Use the workbench's validation,
// repair/overflow actions, model and render path for every accepted edit.
export function installLiveSettings(){
 const panel=$('rank-settings-panel'), fields=$('parallel-config');

 const done=$('apply-config'),cancel=$('config-cancel'),status=$('config-status');
 const actions=fields.querySelector('.config-actions');
 const footer=document.createElement('div');
 footer.className='live-settings-footer';
 done.textContent='完成';
 actions.append(done);
 footer.append(status,actions);
 panel.append(footer);
 const refill=cancel.onclick;
 const controls=[...fields.querySelectorAll('input[type=number]')];
 const sameConfig=c=>Object.keys(c).every(k=>c[k]===atlasConfig[k]);
 let saved,updating=false,timer=null;
 function refresh(){
  clearTimeout(timer);
  timer=null;
  const missing=controls.find(el=>el.value==='');
  if(missing){
   status.dataset.state='error';
   status.textContent='请填写'+missing.labels[0].textContent+'，画布保留上一次有效配置。';
   missing.setAttribute('aria-invalid','true');
   return false;
  }
  const draft=configValues();
  if(sameConfig(draft)){refill();return true}
  // A normal commit closes the popover. Leave it mounted during live edits
  // so keyboard focus, scroll and partially typed numbers survive.
  updating=true;
  try{return RankWorkbench.applyConfig(draft)}
  finally{updating=false}
 }
 function queue(e){
  clearTimeout(timer);
  status.textContent='';
  for(const el of controls)el.removeAttribute('aria-invalid');
  if(e.target.value===''){
   if(['cfg-tp','cfg-dp','cfg-pp','cfg-cp','cfg-ep'].includes(e.target.id))$('cfg-world').textContent='—';
   if(['cfg-mbs','cfg-ga','cfg-dp','cfg-ep'].includes(e.target.id))$('cfg-batch').textContent='—';
  }
  // Let the host convert DP on EP mode changes before reading the draft.
  if(e.type==='change')refresh();
  else timer=setTimeout(refresh,200);
 }
 fields.addEventListener('input',queue);
 fields.addEventListener('change',queue);

 const toggle=setSettingsOpen;
 setSettingsOpen=function(open){
  if(updating&&!open)return;
  if(open&&panel.hidden){
   saved={config:{...atlasConfig},selectedRank,relationRank,zoom,pan:[...pan],simTime};
  }else if(!open&&!panel.hidden){
   if(timer!==null)refresh();
   refill();
   saved=null;
  }
  toggle(open);
 };
 done.onclick=()=>{if(refresh()){setSettingsOpen(false);settingsToggle.focus()}};
 cancel.onclick=()=>{
  clearTimeout(timer);
  timer=null;
  if(saved&&!sameConfig(saved.config)){
   updating=true;
   try{
    RankWorkbench.applyConfig(saved.config,true);
    ({selectedRank,relationRank,zoom,pan,simTime}=saved);
    cameras[scope]={zoom,pan:[...pan]};
    render();
   }finally{updating=false}
  }
  refill();
 };
 fields.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();done.click()}
 });
 // The physical tab has its own existing capacity control and layout path.
 const capacity=$('ep-cabinet-ranks'),physical=$('ep-apply-physical');
 capacity.addEventListener('input',()=>{
  if(capacity.value&&capacity.validity.valid)physical.onclick();
  else $('ep-physical-status').textContent='每柜 Rank 数请输入 1–32 的整数。';
 });
}
