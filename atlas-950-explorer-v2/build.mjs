import {readFileSync,writeFileSync} from 'node:fs'
import {layout} from './src/data/layout.mjs'
import {configurations} from './src/data/specifications.mjs'
import {createCollectives} from './src/data/collectives.mjs'
import {createTrace} from './src/data/trace.mjs'
import {createFleet} from './src/data/fleet.mjs'
import {createOperators} from './src/data/operators.mjs'
import {createFabric} from './src/data/optical.mjs'
import {renderNavigation} from './src/navigation.mjs'
import {renderSpecs} from './src/specs.mjs'
const read=(p,enc='utf8')=>readFileSync(new URL(p,import.meta.url),enc)
const emit=(path,data)=>{
  if(process.argv.includes('--check')){
    if(read(path)!==data)throw Error('Outdated file: '+path)
  }else writeFileSync(new URL(path,import.meta.url),data)
}
const {modules,assets}=JSON.parse(read('src/resources.json'))
const bundle={
 modules:Object.fromEntries(modules.map(k=>{
   const js=read(k.replace('atlas/','dist/vendor/')).replaceAll("from './","from 'atlas/")
   return [k,Buffer.from(js).toString('base64')]
 })),
 assets:Object.fromEntries(Object.entries(assets).map(([k,type])=>[k,[type,read('dist/'+k,'base64')]]))
}
const base=read('src/index.html').replace('<!-- NAVIGATION -->',renderNavigation()).replace('<!-- SPECS -->',()=>renderSpecs(read('src/credits.html')))
const parts=['mechanics','package','silicon','zoom','explosion','pcb','blades','rack','inspection','hover','optical','communication','operators','trace','fleet','estimates'].map(name=>read('src/models/'+name+'.js'))
const fabric='const fabricMap=('+createFabric.toString()+')('+JSON.stringify(configurations)+')'
const lab=['const cpuSample='+JSON.stringify(JSON.parse(read('src/data/cpu-sample.json'))),
 'const moe=('+createTrace.toString()+')()','const fleetData=('+createFleet.toString()+')()']
const app=read('src/app.js').replace('/* MECHANICAL ASSEMBLY */',()=>['const geometry='+JSON.stringify(layout),fabric,'const collectives=('+createCollectives.toString()+')()','const operations=('+createOperators.toString()+')(collectives)',...lab,...parts].join('\n'))
const css=read('src/explorer.css')+'\n'+read('src/specs.css')+'\n'+read('src/optical.css')+'\n'+read('src/communication.css')+'\n'+read('src/operators.css')+'\n'+read('src/lab.css')
const render=(style,entry)=>base.replace('<!-- STYLE -->',()=>style).replace('<!-- APP -->',()=>entry)
emit('dist/style.css',css)
emit('dist/app.js',app)
emit('dist/index.html',render('<link rel="stylesheet" href="./style.css">',`
<script type="importmap">{"imports":{"three":"./vendor/three.module.js","atlas/":"./vendor/"}}</script>
<script type="module" src="./app.js"></script>`))
emit('index.html',render('<style>'+css+'</style>',`<script id="atlas-bundled-resources" type="application/json">${JSON.stringify(bundle)}</script>
<script id="atlas-app-source" type="text/plain">${app}</script>
<script>${read('src/offline.js')}</script>`))
console.log('Atlas 950 Explorer V2 · '+modules.length+' modules, '+Object.keys(assets).length+' assets · '+(process.argv.includes('--check')?'verified':'built'))
