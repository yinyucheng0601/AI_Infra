// Shared by the guide iframe and compiled port graphs. Layout and drawing use
// the same graph units. Only the camera scales text, textures and hit areas.
window.WseTensorNode = (() => {
  const height=48, maxWidth=288, minWidth=208, gap=24;
  const font='system-ui, sans-serif';
  const measure=document.createElement('canvas').getContext('2d');
  function lineWidth(text,size,weight){
    measure.font=weight+' '+size+'px '+font;
    return measure.measureText(text).width;
  }
  function width(columns=1,available=1180){
    return Math.max(minWidth,Math.min(maxWidth,Math.floor((available-(columns-1)*gap)/columns)));
  }
  function port(t){
    const shape=t.resolved?.map(v=>v.toLocaleString('en-US')).join(' × ');
    const size=WseAtlasEngine.formatBytes(WseAtlasEngine.byteCount(t));
    return {id:t.id,label:t.label,metadata:[shape,t.dtype,size].filter(Boolean).join(' · '),
      variant:t.kind==='cache'?'kv-cache':'tensor',parameter:t.kind==='parameter'};
  }
  function append(parent,{id,label,metadata='',width:w=maxWidth,variant='tensor',parameter=false,active=false}){
    const svg=WseAtlasViews.svgEl;
    const cache=variant==='kv-cache';
    const color=parameter?(active?'#ad82ff':'#bca0f3'):active?'#47beff':cache?'#aed3f8':'#8bd7fc';
    const box=svg('svg',{class:'ai-role-tensor','data-atlas-tensor':variant,'data-object':id,
      width:w,height,viewBox:'0 0 '+w+' '+height,role:'img','aria-label':[label,metadata].filter(Boolean).join(' · ')});
    box.style.setProperty('--data-role',color);
    box.append(svg('rect',{width:w,height,rx:6,fill:cache?'#94aecc':'color-mix(in srgb,var(--data-role) 65%,white)'}));
    const pad=4,space=1.4,rows=3,dy=(height-2*pad+space)/rows;
    const cols=Math.round((w-2*pad+space)/dy),dx=(w-2*pad+space)/cols;
    let d='';
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
      const x=pad+c*dx,y=pad+r*dy;
      d+=cache?'M'+(x+dx/2-5)+' '+(y+dy/2-0.7)+'a4.4 4.4 0 1 0 8.8 0a4.4 4.4 0 1 0 -8.8 0':
        'M'+x+' '+y+'h'+(dx-space)+'v'+(dy-space)+'h-'+(dx-space)+'Z';
    }
    box.append(svg('path',{d,fill:color,'pointer-events':'none'}));
    function line(value,y,size,weight,role){
      const text=svg('text',{x:w/2,y,'text-anchor':'middle','data-tensor-line':role});
      text.style.cssText='font:'+weight+' '+size+'px '+font+';fill:#080b0b;stroke:none';
      text.textContent=value;
      if(lineWidth(value,size,weight)>w-16){
        text.setAttribute('textLength',w-16);
        text.setAttribute('lengthAdjust','spacingAndGlyphs');
      }
      box.append(text);
    }
    line(label,metadata?20:29,15,600,'name');
    if(metadata)line(metadata,37,12,550,'metadata');
    parent.append(box);
  }
  return Object.freeze({height,width,gap,port,append});
})();
