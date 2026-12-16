// V4 Flash host, independent of investigation data. DeepSeek-V4-Flash-Official/
// inference-config.json: n_routed_experts=256, n_activated_experts=6, n_shared_experts=1.
// EP16 is the Atlas logical placement, not a measurement of token assignments.
window.FlashExperts=(()=>{
  const grid=layoutTrainingExperts(256,16);
  const byOwner=Array.from({length:16},(_,i)=>grid.cards.filter(c=>c.owner===i));
  const name=id=>"E"+String(id).padStart(2,"0");
  const left=-grid.halfWidth, right=grid.halfWidth, shared=right+96;
  const rowY=c=>170+(c.y-220)*.78;
  const bottom=rowY(grid.cards.at(-1))+122;
  const center=377;
  let inspected=null;
  function select(id){
    const root=get("front-graph").querySelector("[data-node-id=routed]");
    if(!root)return;
    inspected=id;
    root.querySelectorAll("[data-expert]").forEach(g=>g.setAttribute("aria-pressed",String(+g.dataset.expert===id)));
    const path=root.querySelector("[data-route-focus]");
    const c=grid.cards[id];
    if(!c){path.removeAttribute("d");return;}
    const x=c.x,y=rowY(c),h=c.width*91/71;
    path.setAttribute("d",`M0 98 V110 H${left+8} V${y-10} H${x} V${y}
       M${x} ${y+h} V${y+h+7} H${right-8} V${bottom-18} H0 V${bottom}`);
  }
  function draw(svg,glyph,line,y,previous){
    const group=el("g",{"data-node-id":"routed",transform:`translate(${center} ${y})`});
    svg.append(group);
    const wire=d=>group.append(el("path",{d,fill:"none",stroke:"var(--muted)","stroke-width":1.5}));
    const text=(x,y,t,size=18)=>group.append(el("text",{x,y,"text-anchor":"middle",fill:"var(--ink)","font-size":size},t));
    line(`M425 ${previous+34} V${y-12} H${center} V${y}`,true);
    line(`M425 ${y-12} H${center+shared} V${y+44}`,true);
    glyph("router",center-108,y,216,34,(selected<3?"Hash Router":"Router")+" · Top-6","router");
    glyph("dispatch",center-108,y+64,216,34,"Dispatch · 256 Experts","exchange");
    wire("M0 34 V64");
    const inputBus=left+8,outputBus=right-8;
    wire(`M0 98 V110 H${inputBus} V${rowY(grid.cards.at(-1))-10}`);
    wire(`M${outputBus} 222 V${bottom-18} H0 V${bottom}`);
    for(const cards of byOwner){
      const a=cards[0],b=cards.at(-1),x=a.x-a.width/2-12,top=rowY(a)-42;
      group.append(el("rect",{x,y:top,width:b.x+b.width/2+12-x,height:rowY(b)-top+58,rx:12,fill:"var(--ink)","fill-opacity":.045}));
      text((a.x+b.x)/2,top+20,`EP ${String(a.owner).padStart(2,"0")}  ·  ${name(a.id)}–${name(b.id)}`,16);
      wire(`M${a.owner%2?outputBus:inputBus} ${top+35} H${a.owner%2?b.x+b.width/2+12:x}`);
      for(const card of cards){
        const id=card.id;
        const label=`${name(id)} · EP ${card.owner} · 查看分发与合并路径`;
        const g=el("g",{"data-expert":id,role:"button",tabindex:id===0?0:-1,"aria-label":label,"data-tooltip":label});
        g.innerHTML=expertGlyph(id,card.x,rowY(card),card.width);
        g.onclick=e=>{
          e.stopPropagation();
          select(id);
          window.inferenceScenes?.cases.chooseExpert(id);
        };
        g.onkeydown=e=>{
          const offset={ArrowLeft:-1,ArrowRight:1,ArrowDown:8,ArrowUp:-8}[e.key];
          if(offset){
            e.preventDefault();e.stopPropagation();
            const next=group.querySelector(`[data-expert="${id+offset}"]`);
            if(next){g.setAttribute("tabindex",-1);next.setAttribute("tabindex",0);next.focus({preventScroll:true});}
          }else if(["Enter"," "].includes(e.key)){e.preventDefault();g.onclick(e);}
        };
        group.append(g);
      }
    }
    const sharedNode=el("g",{"data-node-id":"shared","data-tooltip":"Shared Expert · 所有 token 共享"});
    sharedNode.innerHTML=expertGlyph("shared",shared,44,52,"S");
    group.append(sharedNode);
    text(shared,140,"Shared Expert",16);
    glyph("combine",center-108,y+bottom,216,34,"Combine · 加权合并","mix");
    const end=y+bottom+86;
    line(`M${center} ${y+bottom+34} v28 H425 V${end}`,true);
    line(`M${center+shared} ${y+154} V${end-24} H425`);
    group.append(el("path",{"data-route-focus":"",fill:"none",stroke:"var(--ink)","stroke-width":3,"pointer-events":"none"}));
    const bounds={x:center+left-40,y:y-105,width:shared-left+228,height:end-y+186};
    group.dataset.bounds=JSON.stringify(bounds);
    select(window.inferenceScenes?.cases.selectedExpert()??inspected);
    return {end,bounds};
  }
  return {draw,select,reset(){inspected=null;}};
})();
