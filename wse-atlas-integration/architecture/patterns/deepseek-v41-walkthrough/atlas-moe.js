// The bank uses the same drawMoe fragment and expert layout as index_training.html.
// EP8 and the selected token are explicit display inputs, independent of model weights.
(function (root) {
  'use strict';
  const ownerCount=8, perWindow=8, perOwner=48, oh=48;
  const layout=layoutTrainingExperts(ownerCount*perWindow,ownerCount);
  const height=layout.combineY+oh, width=layout.halfWidth*2;
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const example=[2,51,97,196,246,341];
  const routes=['#B1EF6B','#BCA0F3'];
  function render(page, {base='v41/layer/24/moe/', hidden=5120, intermediate=2304, hash=false} = {}) {
    const expert=slot=>Math.floor(slot/perWindow)*perOwner+page*perWindow+slot%perWindow;
    const chosen=layout.cards.filter(card=>example.includes(expert(card.id))).map(card=>card.id);
    const text=(x,y,t,cls='small',anchor='start')=>'<text class="atlas-'+cls+'" x="'+x+'" y="'+y+'" text-anchor="'+anchor+'">'+esc(t)+'</text>';
    function inspectable(id,body,tip,extra='') {
      return '<g tabindex="0" role="button" data-inspect="'+base+id+'" data-control-tip="'+esc(tip)+'" aria-label="'+esc(tip)+'" '+extra+'>'+body+'</g>';
    }
    const ops={
      'moe-router':['gate/top',hash?'Hash Router · 6 IDs':'Router · Top-6',hash?'Token ID 查表取得 6 个专家编号，门控分数决定权重。':'384 个候选专家，按 token 选出 6 个，随后归一化路由权重。'],
      'moe-dispatch':['experts','Expert Dispatch','按选中的专家编号分组，交给拥有该专家的 Rank。'],
      'moe-combine':['reduce','Weighted Sum · AllReduce','参考实现对本地专家的加权输出求和，跨 Rank 执行 AllReduce。'],
    };
    const weightedOutput='y₀ = Σ w₀,e · Eₑ(x₀)';
    const html=renderAtlasMoeSource({
      parameterState:{token:0},moeRoute:()=>({chosen}),experts:layout.cards.length,
      CTX:{rank:0,config:{topk:6}},cf:0,H:hidden,F:intermediate,ep:ownerCount,oh,expertLayout:layout,
      window:{TrainingModel:{representative:(_,source,e)=>Math.floor(e/perWindow),owners:()=>[]}},
      port:(id,x,y)=>({id,x,y}),registry:{},positions:{},remember:()=>{},
      glyph:(id,x,y,name,category,body,docs,comm)=>{
        const [key,label,tip]=ops[id];
        const caption=id==='moe-dispatch'?'Token 0 · x₀ → 6 experts':id==='moe-combine'?weightedOutput:'';
        const detail=caption?text(x+152,y+29,caption,'small'):'';
        return inspectable(key,detail+PtoOpGlyph.render({id,category,label,x:x-128,y,width:256,height:oh}),tip,comm?'class="atlas-communication"':'');
      },
      matrixNode:(id,x,y)=>inspectable('gate/score',RankApprovedGlyphs.draw('matrix',x-42,y+7,'',routes[1],.42)
        +text(x+49,y+23,'Wr','weight')+text(x+49,y+46,'[384, '+hidden+']','small'),'Router 权重 · [384, '+hidden+']'),
      edge:(id,a,b,col,dash,via)=>'<path data-atlas-edge="'+id+'" d="'+(via||'M'+a.x+' '+a.y+'V'+b.y)+'" fill="none" stroke="'+routes[col==='w'?1:0]+'" stroke-width="1.8" '+(dash?'stroke-dasharray="6 5"':'')+' marker-end="url(#atlas-guide-arrow)"/>',
      text:(x,y,t,cls,anchor)=>text(x,y,t.replace(/ · ETP1$/,''),cls,anchor),
      expertGlyph:(slot,x,y,w)=>expertGlyph(expert(slot),x,y,w),
      hit:(id,body)=>{
        const slot=Number(id.slice('moe-e'.length)), e=expert(slot);
        const tip='E'+e+' · 示例 Rank '+Math.floor(e/perOwner)+' · Gate/Up 投影 '+hidden+' → '+intermediate+'，Down 投影 '+intermediate+' → '+hidden;
        const contribution=chosen.includes(slot)?' · Token 0 输入 x₀，返回贡献 w₀,'+e+' × E'+e+'(x₀)':'';
        return inspectable('experts',body,tip+contribution,'data-expert-id="'+e+'"');
      },
    });
    return '<g class="atlas-moe" transform="translate(0 '+(-height/2)+')">'+html+'</g>';
  }
  root.DeepSeekAtlasMoe={width,height,render,layout:{height,combineY:height-oh},pages:perOwner/perWindow};
})(window);
