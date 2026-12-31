import * as k from '/Users/yin/.codex/skills/anatomy/kit/iso-kit.mjs';
export {k};
export const topView=process.argv.includes('--top-scene');
export const P=topView?{origin:[0,0],scale:1,azimuth:90,elevation:90}:{origin:[0,0],scale:1,azimuth:48,elevation:30};
export const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
export const g=(content,attrs='')=>`<g ${attrs}>${content}</g>`;
export const tip=(name,content,attrs='')=>g(content,`data-tip="${name}" ${attrs}`);
export const rect=(x,y,w,h,fill,r=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
export const dot=(x,y,r,fill)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
export const mark=(text,x,y,size,fill='var(--print)')=>`<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" text-anchor="middle" dominant-baseline="central" class="engraved">${text}</text>`;
export const screw=(x,y,r=3)=>dot(x,y,r,'var(--fastener)');
export function drawing(projection){
  const P=projection;
  const at=p=>k.iso(p,P);
  const plane=(x,y,z,content,side='top')=>topView&&side!=='top'?'':g(content,`transform="${side==='top'?k.topMatrix([x,y],z,P):k.sideMatrix([x,y],z,P,side)}"`);
  function inset(x,y,z,w,d,r=4){
    return k.lineSvg(k.planOutline({x:x-w/2,y:y-d/2,w,d,r},z,P,4),{tone:'faint'});
  }
  const translate=(p,body,sc=1)=>g(body,`transform="translate(${at(p)}) scale(${sc})"`);
  const use=(id,x=0,y=0)=>`<use href="#${id}" x="${x}" y="${y}"/>`;
  function slab(x,y,z,w,d,h,material='alloy',r=1){
    if(topView)return plane(x,y,z,`<rect class="plan-slab iso-top iso-edge ${material}" x="${-w/2}" y="${-d/2}" width="${w}" height="${d}" rx="${r}"/>`);
    const plan={x:x-w/2,y:y-d/2,w,d,r:Math.min(r,w/2,d/2)};
    return k.solidSvg(k.slabOf(plan,z,h,P,3,Math.min(h/4,r/2)),{tone:material==='subject'?'hi':'mid',className:material});
  }
  function bounds(x,y,z,w,d,h,pad=0){
    const pts=k.boxCorners({x:x-w/2,y:y-d/2,w,d,r:0},z,z+h).map(at);
    const [xs,ys]=[0,1].map(i=>pts.map(p=>p[i]));
    return [Math.min(...xs)-pad,Math.min(...ys)-pad,Math.max(...xs)-Math.min(...xs)+2*pad,Math.max(...ys)-Math.min(...ys)+2*pad];
  }
  return {at,plane,inset,translate,use,slab,bounds};
}
export const {at,plane,inset,translate,use,slab,bounds}=drawing(P);
export const shade=(x,y,w,d)=>plane(x,y,0,rect(-w/2,-d/2,w,d,'var(--floor-color,#161821)',28),'top');
