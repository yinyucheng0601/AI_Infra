// Reuse the PanGu renderer and position spring across Atlas SVG scene rebuilds.
import {createStack3D} from './stack-3d.js';
const svg = document.getElementById('atlas-svg');
const canvas = document.getElementById('stack-slabs');
const items = [];
let stack, scene, ready = false;

function show(ok) {
  ready = ok;
  canvas.hidden = !scene || scene.flat || !ok;
  svg.classList.toggle('stack-lit', !canvas.hidden);
}
function mount(world) {
  const previous = scene;
  scene = world?.stackScene;
  if (!scene) {
    stack?.stop();
    show(ready);
    return;
  }
  if (items.length !== scene.items.length) {
    stack?.dispose();
    stack = null;
    show(false);
  }
  items.splice(0,items.length,...scene.items);
  if (!stack) {
    stack = createStack3D({
      svg, canvas, items,
      layout: {x:170,y:365},
      onFrame: (positions,height) => scene?.paint(positions,height),
      onReady: show
    });
  }
  show(ready);
  const instant = !previous || previous.params.px !== scene.params.px;
  stack.update(scene.params,{instant});
  // Fit against the destination, independent of the current spring frame.
  const target=items.map((_,i)=>stack.position(i,scene.params));
  function place(points,height){
    items.forEach((item,i)=>{
      const {x,y}=points[i], {px,py}=scene.params;
      item.setAttribute('transform',`matrix(${px} ${py} 0 1 ${x} ${y})`);
    });
    scene.paint(points,height);
  }
  place(target,462);
  world.stackBounds=world.getBBox();
  if (!instant) place(stack.positions,stack.moving ? 0 : 462);
}
function preview(hover) {
  if (!scene || scene.params.hover === hover) return;
  scene.params.hover = hover;
  stack.update(scene.params);
}
svg.addEventListener('pointermove',e=>{
  if(e.buttons || e.pointerType==='touch')return;
  const plane=e.target.closest('.plane[data-layer]');
  preview(plane ? Number(plane.dataset.layer) : null);
});
svg.addEventListener('pointerleave',()=>preview(null));
window.WseStack={mount};
mount(svg.querySelector('[data-atlas-world]'));
