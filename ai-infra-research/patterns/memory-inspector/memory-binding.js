'use strict';

const {readFileSync} = require('node:fs');
const {createHash} = require('node:crypto');
const vm = require('node:vm');
const path = require('node:path');

function readSnapshot(folder = __dirname) {
  const manifest = JSON.parse(readFileSync(path.join(folder,'artifact-manifest.json'),'utf8'));
  const html = readFileSync(path.join(folder,manifest.snapshot),'utf8');
  if (createHash('sha256').update(html).digest('hex') !== manifest.sha256) {
    throw new Error('Memory Inspector snapshot does not match its manifest.');
  }
  // Read the single embedded JSON literal without executing the bundle.
  const literals = [...html.matchAll(/JSON\.parse\((\x60(?:\\[\s\S]|[^\x60\\])*\x60)\)/g)]
    .map(match=>match[1]).filter(text=>text.startsWith('`[{"name":') && text.slice(0,500).includes('"src_start"'));
  if (literals.length !== 1 || literals[0].includes('${')) {
    throw new Error('Unable to identify the compiled memory snapshot payload.');
  }
  const functions = JSON.parse(vm.runInNewContext(literals[0],{}, {timeout:100}));
  return {manifest,functions};
}

function bindMemory({manifest,functions},{functionName,space,tileIndex,line}){
  const fn = functions.find(item=>item.name===functionName);
  if (!fn) throw new RangeError('Function is not in the memory snapshot: '+functionName);
  const spaces = new Map(fn.spaces.map(item=>[item.space,item]));
  if (space && !spaces.has(space)) throw new RangeError('Memory space is not present in '+functionName+': '+space);
  if (line != null && (!Number.isInteger(line) || line<fn.src_start || line>fn.src_end)) {
    throw new RangeError('Source line is outside '+functionName+': '+line);
  }
  const boxes = fn.boxes.map((box,index)=>{
    const data = spaces.get(box.space);
    if (!data) throw new Error('Missing memory space for '+box.name);
    const end = box.offset+box.size;
    return {...box,index,address:[box.offset,end],overflow:end>data.limit};
  });
  const visible = space ? boxes.filter(box=>box.space===space) : boxes;
  const tile = tileIndex == null ? null : visible.find(box=>box.index===tileIndex);
  if (tileIndex != null && !tile) throw new RangeError('Tile is outside the requested memory view: '+tileIndex);
  const source = tile ? fn.source.slice(tile.start-fn.src_start,tile.end-fn.src_start+1)
    .map((text,i)=>({line:tile.start+i,text})) : null;
  return {
    entry:manifest.entry, route:manifest.snapshot+manifest.route, artifactSha256:manifest.sha256,
    functionName:fn.name, functionType:fn.ftype, sourceRange:[fn.src_start,fn.src_end],
    spaces:space ? [spaces.get(space)] : fn.spaces,
    summary:{tiles:visible.length,views:visible.filter(box=>box.view).length,
      conflicts:visible.filter(box=>box.conflict).length,overflow:visible.filter(box=>box.overflow).length},
    selectedTile:tile, source,
    liveAt:line == null ? null : {
      line, text:fn.source[line-fn.src_start],
      tiles:visible.filter(box=>box.start<=line && line<=box.end).map(box=>box.index)
    }
  };
}
module.exports = {readSnapshot,bindMemory};

if (require.main === module) {
  const [functionName,space,tileIndex,line] = process.argv.slice(2);
  try {
    const selected = bindMemory(readSnapshot(),{functionName,space:space||undefined,
      tileIndex:tileIndex===undefined ? undefined : Number(tileIndex),line:line===undefined ? undefined : Number(line)});
    console.log(JSON.stringify(selected,null,2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
