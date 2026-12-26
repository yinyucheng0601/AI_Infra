// WSE adapter for Rank Material 3D (layer_stack/box-3d.js).
// Preserve Atlas painter order for translucent memory plates. All inputs are
// the same XYZ boxes used by the SVG projector, including state-dependent heights.
window.WseChipMaterial = (() => {
  const vertex = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 origin;
    layout(location=1) in vec3 size;
    layout(location=2) in vec4 finish;
    layout(location=3) in vec4 extra;
    layout(location=4) in float vertexIndex;
    uniform vec4 camera;
    uniform vec4 axes;
    uniform vec2 viewport;
    out vec3 pos, point3;
    out vec2 uv;
    flat out vec3 N, extent;
    flat out vec4 material, detail;
    vec2 project(vec3 v) { return axes.xy*v.x+axes.zw*v.y-vec2(0.,v.z); }
    void main(){
      int face=int(vertexIndex)/6;
      int k=int[6](0,1,2,2,1,3)[int(vertexIndex)%6];
      uv=vec2(k%2,k/2);
      if(face==0){N=vec3(0,1,0);pos=vec3(uv.x,1.,uv.y);}
      else if(face==1){N=vec3(1,0,0);pos=vec3(1.,uv);}
      else{N=vec3(0,0,1);pos=vec3(uv,1.);}
      extent=size; material=finish; detail=extra;
      point3=origin+pos*size;
      vec2 projected=project(point3);
      // A light plane is drawn immediately behind its source. Nearer hardware
      // then covers it in exactly the same order as the original SVG.
      if(finish.x==9.){
        pos=vec3((uv-.5)*(size.x+size.y+1.9),0.);
        projected=project(origin+vec3(size.xy*.5,0.))+pos.xy;
      }
      vec2 xy=projected*camera.xy+camera.zw;
      gl_Position=vec4(xy/viewport*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
    }`;

  const fragment = `#version 300 es
    precision highp float;
    in vec3 pos,point3;
    in vec2 uv;
    flat in vec3 N,extent;
    flat in vec4 material,detail;
    uniform vec4 axes;
    uniform vec3 source;
    uniform vec2 baseSize;
    uniform float power;
    uniform bool silver;
    uniform vec4 footprints[8];
    uniform int count;
    out vec4 frag;
    const vec3 pigment=vec3(.81,1.,.015);
    // Shared Rank emitter spectrum and four-sample area light.
    vec3 lamp(float u){
     // One sweep across both faces. The seam at the front corner is cyan.
     vec3 violet=vec3(.71,.34,1.);
     vec3 blue=vec3(.26,.48,1.);
     vec3 cyan=vec3(.07,.9,1.);
     vec3 mint=vec3(.05,1.,.67);
     vec3 c=mix(violet,blue,smoothstep(-.91,-.37,u));
     c=mix(c,cyan,smoothstep(-.5,.06,u));
     c=mix(c,mint,smoothstep(-.03,.43,u));
     return mix(c,pigment,smoothstep(.31,.94,u));
    }
    vec3 incident(){
     vec3 flux=vec3(0.);
     // Integrate the footprint with four area samples, including angle of
     // incidence, natural falloff and a short range in the rack.
     for(int i=0;i<4;i++){
      vec2 corner=vec2((i==0||i==2)?-1.:1.,i<2?-1.:1.);
      vec3 ray=source+vec3(corner*baseSize*.32,0.)-point3;
      float r2=dot(ray,ray);
      vec3 L=ray*inversesqrt(max(r2,.0001));
      float diffuse=max(0.,dot(N,L));
      float spread=exp(-.085*r2)/(1.+.23*r2);
      // A broad diffuse response keeps the emitter local without a specular spot.
      float lateral=length(ray-N*dot(ray,N));
      float lobe=exp(-1.7*lateral*lateral);
      // A source behind a glass box is visible along the nearest exposed
      // corner, without lighting the entire outward-facing wall.
      vec2 through=max(-L.xy,vec2(0.))*exp(-6.*pos.xy);
      float transmission=dot(through,vec2(.62))*(.28+.72*lobe);
      flux+=lamp(L.y-L.x)*spread*(diffuse*(.26+.85*lobe)+transmission+.015);
     }
     return power*flux*.52;
    }

    float segment(vec2 p,vec2 dir){
      return length(p-dir*clamp(dot(p,dir)/dot(dir,dir),0.,1.));
    }
    vec4 bloom(){
      vec2 x=extent.x*axes.xy, y=extent.y*axes.zw;
      vec2 v=pos.xy-.5*(x+y);
      float d=min(segment(v,-x),segment(v,-y));
      float along=clamp(v.x/(v.x<0.?-y.x:x.x),-1.,1.);
      float halo=.60*exp(-d*19.)+.46*exp(-d*3.8)+.125*exp(-d*1.65);
      // Fade to zero before the nearest edge of the light plane (.95 units).
      // The cutoff follows the two segments, never the quad boundary.
      halo*=1.-smoothstep(.43,.94,d);
      return vec4(lamp(along),min(1.,halo)*power);
    }
    // Each landing surface receives a soft shadow from the blocks above it.
    float shadow(vec2 delta, vec2 halfSize){
      float d=length(max(abs(delta)-halfSize,0.));
      float penumbra=length(max(abs(delta-vec2(.035,-.065))-halfSize,0.));
      return .36*exp(-d*28.)+.38*exp(-penumbra*8.);
    }
    float occlusion(float kind){
      if(N.z<.5) return 1.-.26*exp(-pos.z*6.)-.14*exp(-(1.-pos.z)*10.);
      float shade=0.;
      if(kind==1.){
        for(int i=0;i<count;i++)
          shade=max(shade,shadow(point3.xy-footprints[i].xy,footprints[i].zw));
      }else if(kind==2.||kind==3.){
        vec2 u=pos.xy*extent.xy;
        vec2 center=clamp(round((u-detail.z)/detail.w),vec2(0.),round((extent.xy-2.*detail.z)/detail.w));
        shade=shadow(u-detail.z-center*detail.w,vec2(.5));
      }
      return 1.-shade;
    }
    void main(){
      float kind=material.x;
      if(kind==9.){frag=bloom();return;}
      float tone=material.y;
      bool emitting=kind==4. || (kind==8. && detail.w>0.);
      float key=max(0.,dot(N,normalize(vec3(-.28,.92,.41))));
      float cover=exp(-18.*(detail.y+(1.-pos.z)*extent.z));
      float ao=occlusion(kind)*(1.-cover*(.21+.36*N.z));
      float diffuse=.147+.215*key+.021*pos.z+.018*N.z*(pos.y-pos.x);
      vec3 color=vec3(.986,.995,1.012)*diffuse;
      // Low-contrast satin response across a face, with a narrow machined bevel.
      color*=.9+.13*uv.y+.08*(1.-uv.x);
      // Spatial Mapping: graphite substrates, satin sites and silver selection.
      if(kind==1.)color*=.52;
      if(kind==2.)color*=.76;
      if(kind==3.)color*=1.26;
      if(kind==5.)color*=1.85;
      if(kind==6.)color*=1.06;
      if(kind==7.)color=vec3(.99,.33,.26)*dot(N,vec3(.8,1.,.91));
      if(emitting){
        color=vec3(.828,.844,.875)*dot(N,vec3(.58,.86,1.))*(.93+.13*uv.y+.06*(1.-uv.x));
        ao=mix(ao,1.,.84);
      }
      // Task and SRAM colors share the same lighting as the graphite array.
      if(kind==8.){
        vec3 rgb=mod(floor(detail.z / vec3(65536.,256.,1.)),256.)/255.;
        color=rgb*(.58+1.45*diffuse);
        // Reduced strength represents a dimmed core. Fade toward silver in daylight.
        if(silver && tone<.55){
          color=mix(vec3(.90,.93,.97)*dot(N,vec3(.62,.78,1.)),color,.28);
          tone=1.;
        }
      }
      // Light substrate, brushed sidewalls and bright caps. Keep data encodings intact.
      if(silver && kind<7.){
        float face=dot(N,vec3(.57,.72,.94));
        float finish=kind==1. ? .80 : kind==2. ? .87 : kind==5. ? 1.08 : 1.;
        vec3 metal=vec3(.961,.98,1.)*face*finish*(.956+.048*uv.y+.045*(1.-uv.x));
        if(kind==3.)metal*=.8;
        if(emitting)metal*=.73;
        color=metal;
        tone=.82+.18*tone;
      }
      color*=ao;
      vec2 dist=min(uv,1.-uv)/max(fwidth(uv),vec2(.00001));
      float edge=min(dist.x,dist.y);
      float rim=1.-smoothstep(.05,1.3,edge);
      color+=vec3(.056,.058,.065)*rim;
      if(detail.x>.5 && N.z>.5){
        // A recessed SRAM cell seam, followed by the lit edge of the next tile.
        vec2 grid=uv*detail.zw, g=fract(grid), fw=max(fwidth(grid),vec2(.00001));
        vec2 a=g/fw,b=(1.-g)/fw;
        float seam=1.-smoothstep(.1,1.35,min(min(a.x,b.x),min(a.y,b.y)));
        float bevel=1.-smoothstep(.15,1.25,min(b.x,b.y));
        color=color*(1.-.32*seam)+.08*bevel;
      }
      vec3 cell=point3*164.;
      vec3 seed=fract(floor(cell)*vec3(.1031,.1030,.0973));
      seed+=dot(seed,seed.yzx+33.33);
      float grain=fract((seed.x+seed.y)*seed.z)-.5;
      color+=.025*grain*(1.-smoothstep(.55,1.4,length(fwidth(cell))));
      if(power>0. && emitting && N.z<.5){
        float lip=1.-smoothstep(0.,max(.017,2.6*fwidth(pos.z)*extent.z),pos.z*extent.z);
        color=mix(color,lamp(pos.x-pos.y)*1.12+.055,lip);
      }else if(power>0. && !emitting){
        vec3 light=incident();
        // Dense PE stacks have very little clearance. Limit the incident
        // response without bleaching the material of the source itself.
        float response = kind==5. ? 0. : kind==1. ? .54 : .72;
        color+=response*.68*(1.-exp(-light/.68))*(1.-.56*color);
      }
      float alpha=N.z>.5 ? material.z : material.w;
      frag=vec4(color*tone,alpha);
    }`;

  function programFor(gl) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    return program;
  }

  // Finish IDs correspond to the material branches in the fragment shader.
  const finishes = { matte: 0, base: 1, reticle: 2, 'reticle-lit': 3, lit: 4, bright: 5, wing: 6, alert: 7, semantic: 8 };
  function prepare({ blocks, level, axes }) {
    const stack = level === 'pe' || level === 'core';
    const unit = stack ? 112 : 28;
    const front = b => b.x + b.y + b.z + (b.w + b.d + b.h) / 2;
    const depths = blocks.map(front);
    const near = Math.max(...depths), span = Math.max(1, near - Math.min(...depths));
    const substrate = blocks[0];
    const supports = blocks.filter(b => b.z >= substrate.h && b.z <= substrate.h + 2);
    const footprints = supports.slice(0, 8).flatMap(b => [b.x + b.w/2, b.y + b.d/2, b.w/2, b.d/2].map(n => n/unit));
    const instances = [];
    let lamp = null;
    for (const b of blocks) {
      const { x, y, z, w, d, h, finish, opacity, lit, grid, dim } = b;
      const box = [x, y, z, w, d, h].map(n => n/unit);
      const distance = (near-front(b))/span;
      const tone = (lit || finish === 'bright' || finish === 'alert' ? 1 : 1.04 - .22*distance) * (dim ? .34 : 1);
      const gap = stack ? blocks.reduce((v, a) => {
        if (a.z < z+h || a.x >= x+w || x >= a.x+a.w || a.y >= y+d || y >= a.y+a.d) return v;
        return Math.min(v, (a.z-z-h)/unit);
      }, 2) : 2;
      // The two grid attributes are unused for solid, color-coded cores.
      const cells = finish === 'semantic' ? [parseInt(b.tint.slice(1),16),lit ? 1 : 0] : grid ? [Math.round(w/22), Math.round(d/22)] : [32/unit, 34/unit];
      if (lit) {
        lamp = { box, index: instances.length/14, power: dim ? .25 : stack ? .56 : .18 };
        instances.push(...box, 9, 1, 1, 1, 0, 0, 0, 0);
      }
      instances.push(...box, finishes[finish], tone * (b.strength ?? 1), opacity ?? 1, !lit && opacity != null ? .73 : 1,
        grid ? 1 : 0, gap, ...cells);
    }
    return { unit, axes, vertices: new Float32Array(instances), lamp, footprints };
  }

  function attach(svg) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden','true');
    canvas.id = 'chip-material';
    const gl = canvas.getContext('webgl2', { alpha:true, antialias:true, premultipliedAlpha:true });
    if (!gl) return null;
    let locations, scene, frame = 0;
    function setup(){
      const program = programFor(gl);
      gl.useProgram(program);
      locations = Object.fromEntries(['axes','camera','viewport','source','baseSize','power','silver','footprints[0]','count']
        .map(key => [key, gl.getUniformLocation(program, key)]));
      const corners = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,corners);
      gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({length:18}, (_, i) => i), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4,1,gl.FLOAT,false,0,0);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      [3,3,4,4].forEach((size, i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, size, gl.FLOAT, false, 56, [0,12,24,40][i]);
        gl.vertexAttribDivisor(i, 1);
      });
      gl.enable(gl.BLEND);
    }
    setup();
    const style = document.createElement('style');
    style.textContent = `
      #chip-material{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
      #chip-material + #chip-svg{position:relative}
      #chip-svg.lit .chip-surface polygon{fill:transparent;stroke:none}
      #chip-svg.lit .chip-fallback{display:none}
      #chip-svg.lit .chip-tile{fill-opacity:.74;stroke:none}
      #chip-svg.lit .wse-focus-ring{stroke:#c2c5ca;stroke-width:1.1px;stroke-opacity:.8;vector-effect:non-scaling-stroke}
      #chip-svg.lit :is([data-pe-body],[data-pe-guides]){mask:var(--pe-cover)}
      #chip-svg.lit [data-pe-body] .wse-focus-ring{stroke-opacity:.72}
      #chip-svg.lit .wse-iso-hit:is(:hover,:focus-visible) .chip-surface polygon{fill:rgba(255,255,255,.075)}
      #chip-svg.lit [data-die-pe]:focus-visible{fill:#f4ca67;fill-opacity:1}
    `;
    document.head.append(style);
    canvas.hidden = true;
    svg.before(canvas);
    function visible(on){
      if (canvas.hidden === !on && svg.classList.contains('lit') === on) return;
      canvas.hidden = !on;
      svg.classList.toggle('lit',on);
    }
    function draw(){
      if (!scene || gl.isContextLost()) return;
      const w = svg.clientWidth, h = svg.clientHeight;
      const matrix = svg.getScreenCTM();
      if (!matrix || !w || !h) return;
      const ratio = Math.min(devicePixelRatio, 2);
      visible(true);
      const bounds = canvas.getBoundingClientRect();
      if (canvas.width !== Math.round(w*ratio)) canvas.width = Math.round(w*ratio);
      if (canvas.height !== Math.round(h*ratio)) canvas.height = Math.round(h*ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4fv(locations.axes,scene.axes);
      gl.uniform4f(locations.camera, matrix.a*scene.unit, matrix.d*scene.unit, matrix.e-bounds.left, matrix.f-bounds.top);
      gl.uniform2f(locations.viewport, w, h);
      gl.uniform1i(locations.silver, document.documentElement.dataset.theme==='light' ? 1 : 0);
      const { lamp, vertices } = scene;
      // Keep the selected surface and its geometry, but disable the spectrum,
      // reflected light and additive halo together in the unlit skin.
      const power = document.documentElement.dataset.skin === 'flat' ? 0 : lamp?.power ?? 0;
      gl.uniform1f(locations.power, power);
      const n = vertices.length/14;
      function batch(start, size, halo = false){
        if (!size) return;
        for (let i=0;i<4;i++) gl.vertexAttribPointer(i, i<2?3:4, gl.FLOAT, false, 56, start*56+[0,12,24,40][i]);
        gl.blendFuncSeparate(gl.SRC_ALPHA, halo ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, halo ? 6 : 18, size);
      }
      batch(0, lamp?.index ?? n);
      if (lamp) {
        if (power) batch(lamp.index, 1, true);
        batch(lamp.index+1, n-lamp.index-1);
      }
      if (!frame && svg.getAnimations().some(a => a.playState === 'running')) {
        frame = requestAnimationFrame(() => { frame=0; draw(); });
      }
    }
    function upload(){
      const { vertices, footprints, lamp } = scene;
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
      gl.uniform1i(locations.count, footprints.length/4);
      if (footprints.length) gl.uniform4fv(locations['footprints[0]'], footprints);
      if (lamp) {
        const [x,y,z,w,d] = lamp.box;
        gl.uniform3f(locations.source, x+w/2, y+d/2, z);
        gl.uniform2f(locations.baseSize,w,d);
      }
      draw();
    }
    // One renderer for the persistent SVG, even when the world group is replaced.
    new MutationObserver(draw).observe(svg,{attributes:true,attributeFilter:['viewBox']});
    new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['data-skin']});
    new ResizeObserver(draw).observe(svg);
    svg.addEventListener('animationstart', draw);
    svg.addEventListener('animationend', draw);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); visible(false); });
    canvas.addEventListener('webglcontextrestored', () => { setup(); if (scene) upload(); });
    return data => {
      scene = data?.blocks.length ? prepare(data) : null;
      if (scene && !gl.isContextLost()) upload();
      else visible(false);
    };
  }

  // The gauge, labels and connector lines remain SVG. Cut away the
  // obscured portions, like Rank's native overlay masks, without changing hits.
  function occlude(world) {
    // The guides precede all PEs so each projected body occludes them.
    const groups = [...world.querySelectorAll('[data-pe-guides],[data-pe-body]')];
    if (!groups.length) return;
    const defs = world.querySelector('defs');
    const plates = world.lastElementChild.querySelectorAll('.chip-surface polygon');
    groups.forEach((group, i) => {
      const mask = document.createElementNS(world.namespaceURI,'mask');
      mask.id = 'chip-cover-'+i;
      mask.setAttribute('maskUnits','userSpaceOnUse');
      mask.setAttribute('x',-400);
      mask.setAttribute('y',-400);
      mask.setAttribute('width',800);
      mask.setAttribute('height',800);
      mask.innerHTML='<rect x="-400" y="-400" width="800" height="800" fill="white"/>';
      function cover(face, strength) {
        const poly = document.createElementNS(world.namespaceURI,'polygon');
        poly.setAttribute('points',face.getAttribute('points'));
        poly.setAttribute('fill','black');
        poly.setAttribute('opacity',strength);
        mask.append(poly);
      }
      for (const front of groups.slice(i+1)) {
        for (const face of front.querySelectorAll('.chip-surface polygon')) cover(face,1);
      }
      for (const face of plates) cover(face,Number(face.getAttribute('fill-opacity') ?? 1));
      defs.append(mask);
      group.style.setProperty('--pe-cover','url(#'+mask.id+')');
    });
  }

  let renderer;
  function paint(svg, world){
    try {
      if (!world.chipScene && !renderer) return;
      if (renderer === undefined) renderer = attach(svg);
      if (renderer && world.chipScene?.level === 'core') occlude(world);
      renderer?.(world.chipScene);
    } catch (error) {
      renderer?.(null);
      renderer = null;
      console.warn('Chip material unavailable, using SVG', error);
    }
  }
  return { paint };
})();
