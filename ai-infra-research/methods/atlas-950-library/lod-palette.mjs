// Shared by LOD 1–3 only. LOD 0 keeps the source materials.
// General-purpose symbols. Blade material roles are sampled separately below.
export const gray=Object.freeze({
 recess:'#44484c',frame:'#565b60',sink:'#666b70',board:'#7c8186',
 rail:'#92979c',rib:'#a4a9ae',chip:'#bdc2c7'
})
export const bladePart=id=>['compute-drawer','cpu-drawer','board','tray','plate','dualPlate','npu','cpuSink','fins','grip','face','brace','rail','link'].includes(id)
// Anatomy / #node-root. Use the middle stop of silver-contact for flat marks.
const anatomyDark=Object.freeze({
 board:'#303030',link:'#4c4c4c',rail:'#4c4c4c',brace:'#4c4c4c',frame:'#4c4c4c',
 chip:'#c9c9c9',sink:'#525252',rib:'#626262',recess:'#484848',edge:'#242424'
})
// Anatomy light blade roles: gray-250 PCB, gray-240 plates, neutral-200
// fins and gray-244 hardware. Use neutral-400 for reduced vent marks.
const anatomyLight=Object.freeze({
 board:'#fafafa',link:'#dfdfdf',rail:'#f0f0f0',brace:'#f0f0f0',frame:'#f0f0f0',
 chip:'#ffffff',sink:'#dfdfdf',rib:'#d2d2d2',recess:'#dfdfdf',edge:'#a2a2a2'
})
export const bladePalette=dark=>dark?anatomyDark:anatomyLight
export function bladePaint(kind,color,dark){
 const p=bladePalette(dark)
 switch(kind){
  case 'npu':return color.r>.55?p.chip:p.frame
  case 'fins':return color.r>.06?p.rib:p.sink
  case 'tray':return p.sink
  case 'dualPlate':return p.frame
  case 'plate':return p.chip
  case 'cpuSink':return p.chip
  case 'dimmLoop':case 'ssd':case 'riser':return p.rail
  case 'fan':return p.sink
  case 'face':return p.recess
  case 'grip':return p.rail
  case 'link':return color.r<.04?p.edge:p.link
  default:return p[kind]
 }
}

// Anatomy neutral surface tones. Lengths are local SVG units, so the shadow
// follows the object through zoom, standalone serialization and raster reuse.
export const symbolPaint=dark=>dark?
 {board:'#525252',frame:'#303030',chip:'#c9c9c9',rib:'#808080'}:
 {board:'#d6d6db',frame:'#bcbcc3',chip:'#ffffff',rib:'#eeeef1'}
export function lift(span,dark){
 const blur=Number((span*.012).toPrecision(4))
 return 'drop-shadow(0 '+(blur*.68)+'px '+blur+'px rgba(0,0,0,'+(dark?.29:.17)+'))'
}

export function packageSurface(dark){
 return dark?{rim:'#525252',board:'#303030',memory:'#525252',chip:'#c9c9c9'}:
  {rim:'#f5f5f6',board:'#dfdfe3',memory:'#efeff1',chip:'#ffffff'}
}

// Die substrate, graphite banks and silver compute sites in Anatomy.
export const diePalette=dark=>dark?{
 board:'#272727',bank:'#565656',core:'#adadad',front:'#484848',side:'#393939',contact:'#595959'
}:{
 board:'#bcbcc3',bank:'#dfdfe3',core:'#f9f9fb',front:'#b0b0b8',side:'#92929c',contact:'#ccccd3'
}
